-- =============================================================
-- อัปเดต: หน้าอันดับบอกห้องและเลขที่ (ม.3 + ม.5)
-- = migrations/20261028000036_leaderboard_room_number.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

-- =============================================================
-- 036 หน้าอันดับ: บอกห้องและเลขที่ของแต่ละคน (ม.3 และ ม.5)
--   leaderboard(): เพิ่มคอลัมน์ number (เปลี่ยนชนิดผลลัพธ์ → ต้อง drop ก่อน)
--   dbq_leaderboard(): เพิ่ม number ในแต่ละแถว
-- =============================================================

drop function if exists public.leaderboard(text, uuid);

create or replace function public.leaderboard(p_scope text default 'class', p_classroom_id uuid default null)
returns table (rank int, nickname text, avatar text, classroom_name text, number int, gold int, silver int, bronze int, is_me boolean)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_mode  text;
  v_admin boolean := public.is_admin();
  v_room  uuid;
  v_me    uuid := public.current_student_id();
begin
  if public.current_app_role() is null then
    return;
  end if;
  select leaderboard_mode into v_mode from public.app_settings where id = 1;
  if v_mode = 'hidden' and not v_admin then
    return;
  end if;
  v_room := case when p_scope = 'class' then coalesce(case when v_admin then p_classroom_id end, public.current_classroom_id()) end;

  return query
  with totals as (
    select s.id, coalesce(nullif(s.nickname, ''), s.first_name) as nick, s.avatar, c.name as room, s.number, mc.gold, mc.silver, mc.bronze
    from public.students s
    left join public.classrooms c on c.id = s.classroom_id
    cross join lateral public.medal_counts(public.m3_session_medals(s.id)) mc
    where s.is_active and coalesce(c.course, 'design_m3') = 'design_m3' and (v_room is null or s.classroom_id = v_room)
  ), ranked as (
    select (rank() over (order by t.gold desc, t.silver desc, t.bronze desc))::int as r, t.* from totals t
  )
  select r.r, r.nick, r.avatar, r.room, r.number, r.gold, r.silver, r.bronze, r.id = v_me
  from ranked r
  where v_admin or v_mode <> 'top10' or r.r <= 10 or r.id = v_me
  order by r.r, r.nick;
end;
$$;

create or replace function public.dbq_leaderboard(p_classroom_id uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.dbq_student_id();
  v_admin boolean := public.is_admin();
  v_on    boolean;
  v_room  uuid;
begin
  perform public.dbq_require_member();
  v_on := coalesce((select (value #>> '{}')::boolean from public.dbq_settings where key = 'leaderboard_enabled'), true);
  if not v_on and not v_admin then
    return jsonb_build_object('enabled', false, 'rows', '[]'::jsonb);
  end if;
  v_room := case when v_sid is not null then (select classroom_id from public.students where id = v_sid) else p_classroom_id end;
  -- นักเรียนที่ไม่มีห้อง: ไม่มีใครให้เทียบ (ห้ามกลายเป็นเห็นทุกห้อง)
  if v_sid is not null and v_room is null then
    return jsonb_build_object('enabled', v_on, 'rows', '[]'::jsonb, 'rooms', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'enabled', v_on,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', r.rank, 'nickname', r.nickname, 'avatar', r.avatar, 'classroom_name', r.room, 'number', r.number,
        'gold', r.gold, 'silver', r.silver, 'bronze', r.bronze, 'is_me', coalesce(r.id = v_sid, false)
      ) order by r.rank, r.room, r.nickname)
      from (
        select t.*, rank() over (order by t.gold desc, t.silver desc, t.bronze desc) as rank
        from (
          select st.id, coalesce(nullif(st.nickname, ''), st.first_name) as nickname, st.avatar, c.name as room, st.number, mc.gold, mc.silver, mc.bronze
          from public.students st
          join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
          cross join lateral public.medal_counts(public.dbq_session_medals(st.id)) mc
          where st.is_active and (v_room is null or st.classroom_id = v_room)
        ) t
      ) r
      where v_admin or r.rank <= 10 or r.id = v_sid
    ), '[]'::jsonb),
    -- ห้องให้ครูเลือก (นักเรียนไม่ได้รายการนี้)
    'rooms', case when v_admin then coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
      from public.classrooms c where c.course = 'dbquest_m5'
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

revoke execute on function public.leaderboard(text, uuid) from public, anon;
grant execute on function public.leaderboard(text, uuid) to authenticated;
revoke execute on function public.dbq_leaderboard(uuid) from public, anon;
grant execute on function public.dbq_leaderboard(uuid) to authenticated;

commit;
