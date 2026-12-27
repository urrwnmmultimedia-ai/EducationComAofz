-- =============================================================
-- 042 Realtime คะแนน/วิวัฒนาการ ทั้ง ม.3 และ ม.5
--   score_ticks: บอกแค่ว่า "ของใครเปลี่ยน เมื่อไร" (ไม่มีคะแนนหรือชื่อ) หน้าเว็บได้สัญญาณแล้วโหลดใหม่เอง
--   key = id นักเรียน · key ศูนย์ล้วน = เปลี่ยนของส่วนกลาง (งาน คาบ การตั้งค่า)
-- รันซ้ำได้
-- =============================================================

create table if not exists public.score_ticks (
  key uuid primary key,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.score_ticks enable row level security;
revoke all on public.score_ticks from anon, authenticated;
grant select on public.score_ticks to authenticated;
drop policy if exists score_ticks_read on public.score_ticks;
create policy score_ticks_read on public.score_ticks for select to authenticated using (true);

create or replace function public._tick_score(p_key uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.score_ticks (key) values (p_key)
  on conflict (key) do update set updated_at = clock_timestamp()
$$;
revoke execute on function public._tick_score(uuid) from public, anon, authenticated;

create or replace function public._tick_score_student()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_key uuid := (v_row ->> tg_argv[0])::uuid;
begin
  if v_key is not null then
    perform public._tick_score(v_key);
  end if;
  return null;
end;
$$;

create or replace function public._tick_score_everyone()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public._tick_score('00000000-0000-0000-0000-000000000000');
  return null;
end;
$$;

do $$
declare
  t text;
begin
  -- ทุกตารางที่เก็บข้อมูลรายนักเรียน (งาน เกม ความคืบหน้า XP สอบ เหรียญ ของทั้งสองวิชา)
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'student_id' and c.data_type = 'uuid'
  loop
    execute format('drop trigger if exists score_tick on public.%I', t);
    execute format('create trigger score_tick after insert or update or delete on public.%I for each row execute function public._tick_score_student(''student_id'')', t);
  end loop;

  -- ของส่วนกลางที่กระทบคะแนนของทุกคน
  foreach t in array array['assignments', 'class_sessions', 'classroom_session_unlocks', 'games', 'app_settings', 'dbq_settings',
                           'dbq_assignments', 'dbq_sessions', 'dbq_session_unlocks', 'dbq_games'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('drop trigger if exists score_tick_all on public.%I', t);
    execute format('create trigger score_tick_all after insert or update or delete on public.%I for each statement execute function public._tick_score_everyone()', t);
  end loop;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'score_ticks') then
    alter publication supabase_realtime add table public.score_ticks;
  end if;
end $$;

-- รูป ชื่อ ห้อง ของนักเรียน (ไม่รวมการอัปเดตเวลาเข้าระบบ ฯลฯ)
drop trigger if exists score_tick on public.students;
create trigger score_tick after update of avatar, nickname, classroom_id, number, is_active, photo_path, photo_bonus_at on public.students
  for each row execute function public._tick_score_student('id');
