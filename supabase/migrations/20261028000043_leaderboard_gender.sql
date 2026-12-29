-- =============================================================
-- 043 หน้าอันดับ: ส่งเพศของตัวละคร (คิดจากคำนำหน้าชื่อ) ให้วาดร่างชาย/หญิง
--   ม.3: leaderboard() ฐานจาก 041 · ม.5: dbq_leaderboard() ฐานจาก 040
-- รันซ้ำได้
-- =============================================================

drop function if exists public.leaderboard(text, uuid);

create or replace function public.leaderboard(p_scope text default 'class', p_classroom_id uuid default null)
returns table (rank int, nickname text, avatar text, classroom_name text, number int, is_me boolean, score numeric, female boolean)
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
    select s.id, coalesce(nullif(s.nickname, ''), s.first_name) as nick, s.avatar, c.name as room, s.number,
           coalesce(m.total, 0) as score,
           coalesce(btrim(s.prefix) ~ '^(เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.|นาง)', false) as female
    from public.students s
    left join public.m3_scores() m on m.student_id = s.id
    left join public.classrooms c on c.id = s.classroom_id
    where s.is_active and coalesce(c.course, 'design_m3') = 'design_m3' and (v_room is null or s.classroom_id = v_room)
  ), ranked as (
    select (rank() over (order by t.score desc))::int as r, t.* from totals t
  )
  select r.r, r.nick, r.avatar, r.room, r.number, coalesce(r.id = v_me, false), r.score, r.female
  from ranked r
  where (r.r <= 10 and r.score > 0) or r.id = v_me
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
        'is_me', coalesce(r.id = v_sid, false), 'score', r.score, 'female', r.female
      ) order by r.rank, r.room, r.nickname)
      from (
        select t.*, rank() over (order by t.score desc) as rank
        from (
          select st.id, coalesce(nullif(st.nickname, ''), st.first_name) as nickname, st.avatar, c.name as room, st.number,
                 coalesce((public.dbq_student_scores(st.id) ->> 'total')::numeric, 0) as score,
                 coalesce(btrim(st.prefix) ~ '^(เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.|นาง)', false) as female
          from public.students st
          join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
          where st.is_active and (v_room is null or st.classroom_id = v_room)
        ) t
      ) r
      where (r.rank <= 10 and r.score > 0) or r.id = v_sid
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
