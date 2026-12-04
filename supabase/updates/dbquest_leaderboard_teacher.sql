-- =============================================================
-- อัปเดต: อันดับ ม.5 ให้ครูดูได้ (เลือกห้อง / ทุกห้อง)
-- = migrations/20261028000033_dbquest_leaderboard_teacher.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

-- =============================================================
-- 033 อันดับ ม.5: ครูดูได้ (เดิมครูเห็นว่างเพราะไม่ได้อยู่ห้องไหน)
--   dbq_leaderboard(p_classroom_id)
--     นักเรียน: เหมือนเดิม ห้องของตัวเอง 10 อันดับแรก + ตัวเอง (ไม่สนพารามิเตอร์)
--     ครู: เลือกห้องได้ (null = ทุกห้อง ม.5) เห็นทุกคน + ชื่อห้อง + รายชื่อห้องให้เลือก
--     ปิดอันดับในตั้งค่า: นักเรียนเห็นว่าปิด · ครูยังเห็น (บอกว่าปิดอยู่ผ่าน enabled = false)
-- =============================================================

drop function if exists public.dbq_leaderboard();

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
        'rank', r.rank, 'nickname', r.nickname, 'avatar', r.avatar, 'classroom_name', r.room,
        'gold', r.gold, 'silver', r.silver, 'bronze', r.bronze, 'is_me', coalesce(r.id = v_sid, false)
      ) order by r.rank, r.room, r.nickname)
      from (
        select t.*, rank() over (order by t.gold desc, t.silver desc, t.bronze desc) as rank
        from (
          select st.id, coalesce(nullif(st.nickname, ''), st.first_name) as nickname, st.avatar, c.name as room, mc.gold, mc.silver, mc.bronze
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

revoke execute on function public.dbq_leaderboard(uuid) from public, anon;
grant execute on function public.dbq_leaderboard(uuid) to authenticated;

commit;
