-- =============================================================
-- อัปเดต: คะแนนพิเศษรูปประจำตัว +3 (ครูอนุมัติครั้งแรก)
-- = migrations/20261028000035_photo_bonus.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

-- =============================================================
-- 035 คะแนนพิเศษรูปประจำตัว: ครูอนุมัติรูปหน้าตัวเองครั้งแรก = +3 คะแนน (ม.3 และ ม.5)
--   ได้ครั้งเดียว เก็บเวลาไว้ที่ students.photo_bonus_at (ลบรูปทีหลังคะแนนยังอยู่)
--   ม.5: บวกในคะแนนรวมของ dbq_student_scores (ไม่เกิน 100) · ม.3: คำนวณที่เว็บ (lib/scoring.ts) จาก photo_bonus_at / my_photo().bonus
-- =============================================================

alter table public.students add column if not exists photo_bonus_at timestamptz;
update public.students set photo_bonus_at = now() where photo_path is not null and photo_bonus_at is null;

create or replace function public.photo_bonus(p_sid uuid)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select case when exists (select 1 from public.students where id = p_sid and photo_bonus_at is not null) then 3 else 0 end::numeric
$$;
revoke execute on function public.photo_bonus(uuid) from public, anon, authenticated;

create or replace function public.admin_review_photo(p_student_id uuid, p_approve boolean)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_st public.students;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_st from public.students where id = p_student_id for update;
  if v_st.id is null or v_st.photo_pending is null then
    return jsonb_build_object('remove', '[]'::jsonb);
  end if;
  if p_approve then
    update public.students
       set avatar_cartoon = case when avatar like 'photo:%' then avatar_cartoon else avatar end,
           avatar = 'photo:' || v_st.photo_pending,
           photo_path = v_st.photo_pending,
           photo_pending = null, photo_pending_at = null,
           photo_bonus_at = coalesce(photo_bonus_at, now())
     where id = p_student_id;
    return jsonb_build_object('remove', case when v_st.photo_path is null then '[]'::jsonb else jsonb_build_array(v_st.photo_path) end);
  end if;
  update public.students set photo_pending = null, photo_pending_at = null where id = p_student_id;
  return jsonb_build_object('remove', jsonb_build_array(v_st.photo_pending));
end;
$$;

create or replace function public.my_photo()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
begin
  if v_sid is null then
    return jsonb_build_object('photo', null, 'pending', null, 'using_photo', false, 'bonus', 0);
  end if;
  return (
    select jsonb_build_object('photo', photo_path, 'pending', photo_pending, 'using_photo', avatar like 'photo:%', 'bonus', public.photo_bonus(id))
    from public.students where id = v_sid
  );
end;
$$;

create or replace function public.dbq_student_scores(p_sid uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_w      jsonb := coalesce((select value from public.dbq_settings where key = 'score_weights'), '{}'::jsonb);
  v_cat    text;
  v_earned numeric;
  v_max    numeric;
  v_pct    numeric;
  v_weight numeric;
  v_cats   jsonb := '{}'::jsonb;
  v_total  numeric := 0;
  v_avail  numeric := 0;
  v_ratio  numeric;
  v_sf_sum numeric := 0;
  v_sf_w   numeric := 0;
  v_quizzes int := (select count(distinct k.session_no) from public.dbq_answer_keys k where k.item_type = 'quiz' and k.session_no is not null);
  v_ms     numeric;
  v_mm     numeric;
  v_unit   text;
begin
  foreach v_cat in array array['worksheet', 'unit_quiz', 'game', 'activity', 'project', 'attendance', 'midterm', 'final'] loop
    v_weight := coalesce((v_w ->> v_cat)::numeric, 0);
    v_unit := case when v_cat in ('worksheet', 'game', 'activity') then 'session' end;
    if v_cat = 'activity' then
      -- กิจกรรมในคาบ: คาบเรียนละส่วนเท่ากัน = ขั้นกิจกรรมที่ทำครบ / ขั้นกิจกรรมของคาบ (ยังไม่ทำ = 0)
      select coalesce(sum(x.ratio), 0), count(*)
        into v_earned, v_max
      from public.dbq_activity_ratios(p_sid) x;
    elsif v_cat = 'worksheet' then
      with slots as (
        select 's' || l.session_no as k from public.dbq_lessons l where l.kind = 'lesson'
        union
        select coalesce('s' || a.session_no, 'a' || a.id) from public.dbq_assignments a where a.max_score > 0
      ),
      per_slot as (
        select coalesce('s' || a.session_no, 'a' || a.id) as k,
               coalesce(sum(s.score) filter (where s.graded_at is not null), 0) / sum(a.max_score) as ratio
        from public.dbq_assignments a
        left join public.dbq_submissions s on s.assignment_id = a.id and s.student_id = p_sid
        where a.max_score > 0
        group by 1
      )
      select coalesce(sum(p.ratio), 0), count(*)
        into v_earned, v_max
      from slots sl left join per_slot p on p.k = sl.k;
    elsif v_cat = 'game' then
      with slots as (
        select l.session_no, l.game_key from public.dbq_lessons l where l.kind = 'lesson' or l.game_key is not null
      )
      , best as (
        select gs.game_key, max(gs.score) as best from public.dbq_game_scores gs
        where gs.student_id = p_sid group by gs.game_key
      )
      select coalesce(sum(least(coalesce(b.best, 0), 100)), 0) / 100.0, count(*)
        into v_earned, v_max
      from slots sl
      left join best b on b.game_key = sl.game_key;
    elsif v_cat = 'unit_quiz' and v_quizzes > 0 then
      -- คาบละส่วนเท่ากัน: คะแนนสอบ / คะแนนเต็ม (ยังไม่สอบ = 0)
      select coalesce(sum(r.score::numeric / r.max_score), 0), count(*)
        into v_earned, v_max
      from (select distinct k.session_no from public.dbq_answer_keys k where k.item_type = 'quiz' and k.session_no is not null) q
      left join public.dbq_quiz_results r on r.session_no = q.session_no and r.student_id = p_sid;
      select m.score, m.max_score into v_ms, v_mm
      from public.dbq_manual_scores m where m.student_id = p_sid and m.category = 'unit_quiz';
      if found and coalesce(v_mm, 0) > 0 then
        v_earned := v_earned + v_ms / v_mm;
        v_max := v_max + 1;
      end if;
      v_unit := 'session';
    else
      select m.score, m.max_score into v_earned, v_max
      from public.dbq_manual_scores m where m.student_id = p_sid and m.category = v_cat;
      if not found then
        v_earned := null;
        v_max := null;
      end if;
    end if;

    v_earned := round(v_earned, 2);
    v_pct := case when coalesce(v_max, 0) > 0 then round(100 * v_earned / v_max, 2) end;
    v_cats := v_cats || jsonb_build_object(v_cat, jsonb_build_object(
      'weight', v_weight,
      'earned', v_earned,
      'max', v_max,
      'unit', v_unit,
      'pct', v_pct,
      'points', case when v_pct is null then null else round(v_pct * v_weight / 100, 2) end
    ));
    if v_pct is not null then
      v_total := v_total + v_pct * v_weight / 100;
      v_avail := v_avail + v_weight;
    end if;

    -- คะแนนที่ทำได้ตอนนี้ (วิวัฒนาการ): เฉพาะคาบที่เปิดให้ห้องแล้ว
    v_ratio := null;
    if v_weight > 0 then
      if v_cat = 'activity' then
        select avg(x.ratio) into v_ratio
        from public.dbq_activity_ratios(p_sid) x
        where public.dbq_is_session_open(p_sid, x.session_no);
      elsif v_cat = 'worksheet' then
        select avg(x.ratio) into v_ratio from (
          select coalesce(sum(s.score) filter (where s.graded_at is not null), 0)
                 / sum(a.max_score) filter (where s.id is null or s.graded_at is not null) as ratio
          from public.dbq_assignments a
          left join public.dbq_submissions s on s.assignment_id = a.id and s.student_id = p_sid
          where a.max_score > 0 and a.session_no is not null and public.dbq_is_session_open(p_sid, a.session_no)
          group by a.session_no
        ) x where x.ratio is not null;
      elsif v_cat = 'game' then
        select avg(least(coalesce(b.best, 0), 100) / 100.0) into v_ratio
        from public.dbq_lessons l
        left join (
          select gs.game_key, max(gs.score) as best from public.dbq_game_scores gs where gs.student_id = p_sid group by gs.game_key
        ) b on b.game_key = l.game_key
        where l.game_key is not null and public.dbq_is_session_open(p_sid, l.session_no);
      elsif v_cat = 'unit_quiz' and v_quizzes > 0 then
        -- คาบที่เปิดและมีสอบ (ยังไม่สอบ = 0) + คะแนนที่ครูกรอก (ถ้ามี)
        select avg(x.ratio) into v_ratio from (
          select coalesce(r.score::numeric / r.max_score, 0) as ratio
          from (select distinct k.session_no from public.dbq_answer_keys k where k.item_type = 'quiz' and k.session_no is not null) q
          left join public.dbq_quiz_results r on r.session_no = q.session_no and r.student_id = p_sid
          where public.dbq_is_session_open(p_sid, q.session_no)
          union all
          select m.score / m.max_score from public.dbq_manual_scores m
          where m.student_id = p_sid and m.category = 'unit_quiz' and m.max_score > 0
        ) x;
      elsif v_pct is not null then
        v_ratio := v_pct / 100;
      end if;
      if v_ratio is not null then
        v_sf_sum := v_sf_sum + v_ratio * v_weight;
        v_sf_w := v_sf_w + v_weight;
      end if;
    end if;
  end loop;

  -- คะแนนพิเศษ (034/035): รูปประจำตัวที่ครูอนุมัติ +3 รวมแล้วไม่เกิน 100
  return jsonb_build_object(
    'categories', v_cats,
    'bonus', public.photo_bonus(p_sid),
    'total', least(100, round(v_total + public.photo_bonus(p_sid), 2)),
    'available', v_avail,
    'current_pct', case when v_avail > 0 then round(100 * v_total / v_avail, 2) end,
    'so_far', case when v_sf_w > 0 then round(100 * v_sf_sum / v_sf_w, 2) else 0 end
  );
end;
$$;

commit;
