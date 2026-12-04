-- =============================================================
-- อัปเดต: แข่งวิวัฒนาการในห้อง (ม.3 ลิง → คน · ม.5 ทุย → คน)
-- = migrations/20261028000032_evolution_race.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

-- =============================================================
-- 032 แข่งวิวัฒนาการในห้อง (ม.3 ลิง → คน · ม.5 ทุย → คน)
--   คะแนนรวม 0–100 ที่ใช้กับวิวัฒนาการคิดในหน้าเว็บ (สูตรเดียวกับสมุดคะแนน)
--   หน้าเว็บของนักเรียนรายงานคะแนนของตัวเองเก็บไว้ (evo_score) เพื่อให้เทียบกับเพื่อนในห้องได้
--   evo_race() คืนคะแนนของเพื่อนในห้องแบบไม่ระบุชื่อ (ใช้ดูว่าเพื่อนอยู่ขั้นไหนบ้าง ไม่เปิดเผยว่าใครได้เท่าไร)
--   ใช้การตั้งค่าเดียวกับลีดเดอร์บอร์ด: ครูซ่อนอันดับ = ซ่อนการแข่งด้วย
-- =============================================================

alter table public.students add column if not exists evo_score numeric(5, 2);
alter table public.students add column if not exists evo_updated_at timestamptz;

-- นักเรียนรายงานคะแนนวิวัฒนาการของตัวเอง (ครู/ไม่ได้ล็อกอิน = ไม่ทำอะไร)
create or replace function public.report_evo(p_score numeric)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
  v_score numeric := round(greatest(0, least(100, coalesce(p_score, 0))), 2);
begin
  if v_sid is null then
    return;
  end if;
  update public.students
  set evo_score = v_score, evo_updated_at = now()
  where id = v_sid and evo_score is distinct from v_score;
end;
$$;

-- คะแนนวิวัฒนาการของเพื่อนในห้อง (ไม่มีชื่อ) + ของฉัน
create or replace function public.evo_race()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid    uuid := public.current_student_id();
  v_room   uuid;
  v_course text;
  v_on     boolean;
begin
  if v_sid is null then
    return jsonb_build_object('enabled', false, 'me', null, 'others', '[]'::jsonb);
  end if;
  select st.classroom_id, coalesce(c.course, 'design_m3') into v_room, v_course
  from public.students st left join public.classrooms c on c.id = st.classroom_id
  where st.id = v_sid;

  v_on := case
    when v_course = 'dbquest_m5' then
      coalesce((select (value #>> '{}')::boolean from public.dbq_settings where key = 'leaderboard_enabled'), true)
    else
      coalesce((select leaderboard_mode from public.app_settings where id = 1), 'all') <> 'hidden'
  end;
  if not v_on then
    return jsonb_build_object('enabled', false, 'me', null, 'others', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'enabled', true,
    'me', (select evo_score from public.students where id = v_sid),
    'others', coalesce((
      select jsonb_agg(st.evo_score order by st.evo_score desc)
      from public.students st
      where st.classroom_id = v_room and st.is_active and st.id <> v_sid and st.evo_score is not null
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.report_evo(numeric), public.evo_race() from public, anon;
grant execute on function public.report_evo(numeric), public.evo_race() to authenticated;

commit;
