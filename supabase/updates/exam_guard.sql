-- =============================================================
-- 039 กันสลับหน้าจอตอนสอบ (สอบกลางภาค ม.3/ม.5 และสอบท้ายคาบ ม.5)
--   * เก็บจำนวนครั้ง + เวลาที่ออกจากหน้าสอบ รายคน รายชุด (หน้าเว็บส่งอัตโนมัติครั้งที่ 3)
--   * ครูดูได้ทุกคน และล้างจำนวนครั้งได้ · ครูรีเซ็ตให้สอบใหม่ = ล้างให้เอง
--   * รันซ้ำได้
-- =============================================================

create table if not exists public.exam_leaves (
  student_id   uuid not null references public.students(id) on delete cascade,
  exam_key     text not null check (exam_key ~ '^(midterm|quiz-[0-9]{1,2})$'),
  leaves       int not null default 0 check (leaves >= 0),
  away_seconds int not null default 0 check (away_seconds >= 0),
  updated_at   timestamptz not null default now(),
  primary key (student_id, exam_key)
);
alter table public.exam_leaves enable row level security;
revoke all on public.exam_leaves from anon, authenticated;

-- p_leave = เพิ่งออกจากหน้าสอบ (+1) · p_away = วินาทีที่หายไป · (false, 0) = อ่านอย่างเดียว
create or replace function public.exam_leave(p_key text, p_leave boolean, p_away int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid    uuid;
  v_add    int := case when p_leave then 1 else 0 end;
  v_away   int := least(greatest(coalesce(p_away, 0), 0), 3600);
  v_leaves int := 0;
  v_total  int := 0;
begin
  if public.is_admin() then
    return jsonb_build_object('leaves', 0, 'away_seconds', 0);
  end if;
  v_sid := public.current_student_id();
  if v_sid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if v_add > 0 or v_away > 0 then
    insert into public.exam_leaves as l (student_id, exam_key, leaves, away_seconds)
    values (v_sid, p_key, v_add, v_away)
    on conflict (student_id, exam_key) do update
      set leaves = l.leaves + v_add, away_seconds = l.away_seconds + v_away, updated_at = now();
  end if;

  select l.leaves, l.away_seconds into v_leaves, v_total
  from public.exam_leaves l where l.student_id = v_sid and l.exam_key = p_key;
  return jsonb_build_object('leaves', coalesce(v_leaves, 0), 'away_seconds', coalesce(v_total, 0));
end;
$$;

create or replace function public.exam_leaves_list(p_key text, p_course text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'student_id', st.id,
      'name', btrim(st.first_name || ' ' || st.last_name),
      'room', c.name,
      'number', st.number,
      'leaves', l.leaves,
      'away_seconds', l.away_seconds
    ) order by c.sort_order, c.name, st.number nulls last, st.student_code)
    from public.exam_leaves l
    join public.students st on st.id = l.student_id
    join public.classrooms c on c.id = st.classroom_id
    where l.exam_key = p_key and c.course = p_course
  ), '[]'::jsonb);
end;
$$;

create or replace function public.exam_leaves_clear(p_student_id uuid, p_key text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.exam_leaves where student_id = p_student_id and exam_key = p_key;
end;
$$;

-- ครูรีเซ็ตให้สอบใหม่ (ลบผลสอบ) = เริ่มนับใหม่
create or replace function public._exam_leaves_reset()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.exam_leaves
  where student_id = old.student_id
    and exam_key = case when tg_table_name = 'midterm_results' then 'midterm'
                        else 'quiz-' || (to_jsonb(old) ->> 'session_no') end;
  return old;
end;
$$;

drop trigger if exists exam_leaves_reset on public.midterm_results;
create trigger exam_leaves_reset after delete on public.midterm_results
  for each row execute function public._exam_leaves_reset();
drop trigger if exists exam_leaves_reset on public.dbq_quiz_results;
create trigger exam_leaves_reset after delete on public.dbq_quiz_results
  for each row execute function public._exam_leaves_reset();

revoke execute on function public._exam_leaves_reset() from public, anon, authenticated;
revoke execute on function public.exam_leave(text, boolean, int) from public, anon;
revoke execute on function public.exam_leaves_list(text, text) from public, anon;
revoke execute on function public.exam_leaves_clear(uuid, text) from public, anon;
grant execute on function public.exam_leave(text, boolean, int) to authenticated;
grant execute on function public.exam_leaves_list(text, text) to authenticated;
grant execute on function public.exam_leaves_clear(uuid, text) to authenticated;
