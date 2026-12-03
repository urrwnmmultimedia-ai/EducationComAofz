-- =============================================================
-- อัปเดต: คะแนนกิจกรรมในคาบ ม.3 และ ม.5
-- = migrations/20261028000030_activity_score.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

-- =============================================================
-- 030 คะแนนกิจกรรมในคาบ (ม.3 และ ม.5)
--   คะแนนรวมสัมพันธ์กับทุกอย่างในคาบ: ใบงาน + เกม + กิจกรรมในคาบ (ทุกคาบ) + สอบกลางภาค/ปลายภาค
--   * หมวดใหม่ "activity" (กิจกรรมในคาบ): คาบละส่วนเท่ากัน = ขั้นกิจกรรมที่ทำครบ / ขั้นกิจกรรมของคาบ
--       ม.5 ขั้นกิจกรรม = warmup, lesson, practice, wrapup (ที่คาบนั้นมี) · เกม/ใบงาน/สอบท้ายคาบมีหมวดของตัวเองแล้ว
--       ม.3 ขั้นกิจกรรม = warmup, content, exit, summary (คิดในหน้าเว็บ จาก session_progress)
--   * น้ำหนัก (ครั้งเดียว เฉพาะตั้งค่าที่ยังไม่มี activity · ครูปรับต่อได้ในตั้งค่า)
--       ม.3: งาน 20→15, โครงงาน 15→10, กิจกรรมในคาบ 10
--       ม.5: ใบงาน 25→20, เข้าเรียน 5→0, กิจกรรมในคาบ 10
-- =============================================================

-- ---------- ม.5: สัดส่วนกิจกรรมรายคาบ ----------
create or replace function public.dbq_activity_ratios(p_sid uuid)
returns table (session_no int, ratio numeric)
language sql stable security definer
set search_path = ''
as $$
  select a.session_no,
         (select count(*) from public.dbq_progress p
          where p.student_id = p_sid and p.session_no = a.session_no and p.step = any(a.steps))::numeric
         / cardinality(a.steps) as ratio
  from (
    select l.session_no,
           array(select s from unnest(public.dbq_applicable_steps(l.session_no)) s
                 where s in ('warmup', 'lesson', 'practice', 'wrapup')) as steps
    from public.dbq_lessons l
    where l.kind = 'lesson'
  ) a
  where cardinality(a.steps) > 0
$$;

revoke execute on function public.dbq_activity_ratios(uuid) from public, anon, authenticated;

-- ---------- ม.5: คะแนนรวม + หมวดกิจกรรมในคาบ ----------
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

  return jsonb_build_object(
    'categories', v_cats,
    'total', round(v_total, 2),
    'available', v_avail,
    'current_pct', case when v_avail > 0 then round(100 * v_total / v_avail, 2) end,
    'so_far', case when v_sf_w > 0 then round(100 * v_sf_sum / v_sf_w, 2) else 0 end
  );
end;
$$;

-- ---------- ม.5: ตั้งค่าน้ำหนักรับหมวดกิจกรรมในคาบ ----------
create or replace function public.dbq_admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_keys text[] := array['worksheet', 'unit_quiz', 'game', 'activity', 'project', 'attendance', 'midterm', 'final'];
  v_sum  numeric := 0;
  v_k    text;
begin
  perform public.dbq_require_admin();
  if p_key not in ('score_weights', 'leaderboard_enabled', 'pin_enabled', 'unlock_threshold_pct') then
    raise exception 'unknown setting %', p_key using errcode = '22023';
  end if;
  if p_key in ('leaderboard_enabled', 'pin_enabled') and jsonb_typeof(p_value) <> 'boolean' then
    raise exception 'invalid_value' using errcode = '22023';
  end if;
  if p_key = 'unlock_threshold_pct' and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 100) then
    raise exception 'invalid_value' using errcode = '22023';
  end if;
  if p_key = 'score_weights' then
    -- หน้าเว็บเก่าที่ยังไม่มีกิจกรรมในคาบส่งมา 7 หมวด = กิจกรรมในคาบ 0
    if jsonb_typeof(p_value) = 'object' and not (p_value ? 'activity') then
      p_value := p_value || '{"activity": 0}'::jsonb;
    end if;
    if jsonb_typeof(p_value) <> 'object' or exists (select 1 from jsonb_object_keys(p_value) k where k <> all (v_keys)) then
      raise exception 'invalid_value' using errcode = '22023';
    end if;
    foreach v_k in array v_keys loop
      if jsonb_typeof(p_value -> v_k) is distinct from 'number' or (p_value ->> v_k)::numeric < 0 then
        raise exception 'invalid_value' using errcode = '22023';
      end if;
      v_sum := v_sum + (p_value ->> v_k)::numeric;
    end loop;
    if v_sum <> 100 then
      raise exception 'weights_must_sum_100' using errcode = '22023';
    end if;
  end if;
  insert into public.dbq_settings (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

-- ---------- น้ำหนัก ม.5 (ครั้งเดียว) ----------
update public.dbq_settings
set value = value || jsonb_build_object(
      'activity', coalesce((value ->> 'attendance')::numeric, 0)
                  + case when coalesce((value ->> 'worksheet')::numeric, 0) >= 5 then 5 else 0 end,
      'attendance', 0,
      'worksheet', case when coalesce((value ->> 'worksheet')::numeric, 0) >= 5
                        then (value ->> 'worksheet')::numeric - 5
                        else coalesce((value ->> 'worksheet')::numeric, 0) end),
    updated_at = now()
where key = 'score_weights' and not (value ? 'activity');

-- ---------- น้ำหนัก ม.3 (ครั้งเดียว) ----------
update public.app_settings
set score_weights = score_weights || jsonb_build_object(
      'activity', case when coalesce((score_weights ->> 'work')::numeric, 0) >= 5
                        and coalesce((score_weights ->> 'project')::numeric, 0) >= 5 then 10 else 0 end,
      'work', case when coalesce((score_weights ->> 'work')::numeric, 0) >= 5
                    and coalesce((score_weights ->> 'project')::numeric, 0) >= 5
                   then (score_weights ->> 'work')::numeric - 5
                   else coalesce((score_weights ->> 'work')::numeric, 0) end,
      'project', case when coalesce((score_weights ->> 'work')::numeric, 0) >= 5
                       and coalesce((score_weights ->> 'project')::numeric, 0) >= 5
                      then (score_weights ->> 'project')::numeric - 5
                      else coalesce((score_weights ->> 'project')::numeric, 0) end),
    updated_at = now()
where not (score_weights ? 'activity');

alter table public.app_settings alter column score_weights set default
  '{"work":15,"game":10,"activity":10,"project":10,"unit_test":15,"midterm":20,"final":20,"affective":0}'::jsonb;

commit;

-- ตรวจผล: ม.5 น้ำหนักมี activity 10 รวม 100 · ม.3 มี activity 10 รวม 100
select 'm5' as course, value as weights from public.dbq_settings where key = 'score_weights'
union all
select 'm3', score_weights from public.app_settings;
