-- =============================================================
-- อัปเดต DB Quest: สอบท้ายคาบ ตรวจอัตโนมัติ (= migrations/20261028000027_dbquest_session_quiz.sql)
-- SQL Editor → วางทั้งไฟล์ → Run (รันซ้ำได้) · แล้วรัน dbquest_content.sql เพื่อเพิ่มข้อสอบคาบ 3
-- ⚠️ Deploy หน้าเว็บรุ่นใหม่ก่อนรันไฟล์นี้ (หน้าเว็บรุ่นเก่าไม่รู้จักขั้น 'quiz' จะเปิดคาบ 3 ไม่ได้)
-- =============================================================

begin;

-- =============================================================
-- 027 DB Quest (ม.5): สอบท้ายคาบ ตรวจอัตโนมัติ เก็บคะแนนหมวด "ทดสอบท้ายหน่วย (unit_quiz)"
--   * ขั้นใหม่ 'quiz' (ระหว่างใบงานกับปิดคาบ) มีเฉพาะคาบที่มีเฉลย item_type = 'quiz'
--   * dbq_submit_quiz: ส่งคำตอบทุกข้อครั้งเดียว ตรวจที่เซิร์ฟเวอร์ ทำได้ 1 ครั้ง (ครูรีเซ็ตคาบให้ทำใหม่ได้)
--     คืนแค่คะแนน + ถูก/ผิดรายข้อ (ไม่คืนเฉลย/คำอธิบาย กันส่งต่อให้เพื่อนที่ยังไม่สอบ)
--   * dbq_student_scores: unit_quiz = คาบละส่วนเท่ากัน (คะแนนสอบ / คะแนนเต็ม ของแต่ละคาบที่มีสอบ ยังไม่สอบ = 0)
--     ถ้าครูกรอกคะแนนหมวดนี้เองไว้ด้วย นับเป็นอีก 1 ส่วน · ยังไม่มีคาบไหนมีสอบ = ใช้คะแนนที่ครูกรอกเหมือนเดิม
--   * dbq_session_state คืนผลสอบของตัวเอง · dbq_admin_reset_session ล้างผลสอบด้วย
--   * dbq_admin_gradebook คืนผลสอบรายคาบของแต่ละคน (quiz)
--   * dbq_session_medals: เหรียญรายคาบนับสอบท้ายคาบด้วย (เฉลี่ยกับใบงานและเกมของคาบนั้น)
-- =============================================================

create table if not exists public.dbq_quiz_results (
  student_id   uuid not null references public.students(id) on delete cascade,
  session_no   int not null references public.dbq_lessons(session_no) on delete cascade,
  score        int not null check (score >= 0),
  max_score    int not null check (max_score > 0),
  responses    jsonb not null default '{}'::jsonb,
  detail       jsonb not null default '{}'::jsonb,   -- {item_id: true/false}
  submitted_at timestamptz not null default now(),
  primary key (student_id, session_no)
);
alter table public.dbq_quiz_results enable row level security;
revoke all on public.dbq_quiz_results from anon, authenticated;

-- ---------- ขั้นที่ต้องทำในคาบ (+ สอบท้ายคาบ) ----------
create or replace function public.dbq_applicable_steps(p_session int)
returns text[]
language sql stable security definer
set search_path = ''
as $$
  select case when l.kind <> 'lesson' then array[]::text[] else array_remove(array[
    'warmup',
    'lesson',
    case when exists (select 1 from public.dbq_answer_keys k where k.session_no = l.session_no and k.item_type = 'practice') then 'practice' end,
    case when l.game_key is not null then 'game' end,
    case when exists (select 1 from public.dbq_assignments a where a.session_no = l.session_no) then 'worksheet' end,
    case when exists (select 1 from public.dbq_answer_keys k where k.session_no = l.session_no and k.item_type = 'quiz') then 'quiz' end,
    'wrapup'
  ], null) end
  from public.dbq_lessons l
  where l.session_no = p_session
$$;

-- ---------- ส่งข้อสอบ ----------
-- p_answers = { "<item_id>": <คำตอบรูปแบบเดียวกับ dbq_check_answer> , … } ต้องตอบครบทุกข้อ
create or replace function public.dbq_submit_quiz(p_session int, p_answers jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid    uuid := public.dbq_student_id();
  v_key    record;
  v_ok     boolean;
  v_score  int := 0;
  v_max    int := 0;
  v_detail jsonb := '{}'::jsonb;
  v_xp     int := 0;
begin
  perform public.dbq_require_member();
  if jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 20000 then
    raise exception 'invalid_content' using errcode = '22023';
  end if;
  if v_sid is not null and not public.dbq_is_session_open(v_sid, p_session) then
    raise exception 'locked' using errcode = '42501';
  end if;
  if not exists (select 1 from public.dbq_answer_keys k where k.session_no = p_session and k.item_type = 'quiz') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_sid is not null and exists (select 1 from public.dbq_quiz_results r where r.student_id = v_sid and r.session_no = p_session) then
    raise exception 'already_submitted' using errcode = '22023';
  end if;

  for v_key in
    select k.item_id, k.grade_type, k.answer from public.dbq_answer_keys k
    where k.session_no = p_session and k.item_type = 'quiz' order by k.item_id
  loop
    if not (p_answers ? v_key.item_id) then
      raise exception 'incomplete' using errcode = '22023';
    end if;
    v_ok := public.dbq_grade(v_key.grade_type, v_key.answer, p_answers -> v_key.item_id);
    v_max := v_max + 1;
    if v_ok then v_score := v_score + 1; end if;
    v_detail := v_detail || jsonb_build_object(v_key.item_id, v_ok);
  end loop;

  if v_sid is null then
    -- ครูดูตัวอย่าง: ตรวจให้ดูแต่ไม่บันทึก
    return jsonb_build_object('ok', true, 'preview', true, 'score', v_score, 'max', v_max, 'detail', v_detail, 'xp', 0);
  end if;

  insert into public.dbq_quiz_results (student_id, session_no, score, max_score, responses, detail)
  values (v_sid, p_session, v_score, v_max, p_answers, v_detail);
  -- XP ตามข้อที่ถูก (ข้อละ 3) ได้ครั้งเดียวต่อคาบ
  v_xp := public.dbq_award_xp(v_sid, format('quiz:%s', p_session), v_score * 3);

  return jsonb_build_object('ok', true, 'score', v_score, 'max', v_max, 'detail', v_detail, 'xp', v_xp);
end;
$$;

-- ---------- จบขั้น (+ ขั้น quiz ต้องส่งข้อสอบแล้ว) ----------
create or replace function public.dbq_complete_step(p_session int, p_step text, p_data jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.dbq_student_id();
  v_steps text[];
  v_xp    int := 0;
  v_pct   int;
  v_unit  int;
  v_game  text;
  v_badges text[] := '{}';
  v_text  text;
begin
  perform public.dbq_require_member();
  if v_sid is null then
    return jsonb_build_object('ok', true, 'preview', true, 'xp', 0, 'pct', null);
  end if;
  if not public.dbq_is_session_open(v_sid, p_session) then
    raise exception 'locked' using errcode = '42501';
  end if;
  v_steps := public.dbq_applicable_steps(p_session);
  if v_steps is null or not (p_step = any (v_steps)) then
    raise exception 'invalid_step' using errcode = '22023';
  end if;
  if octet_length(coalesce(p_data::text, '')) > 8000 then
    raise exception 'data_too_large' using errcode = '22023';
  end if;

  select unit_no, game_key into v_unit, v_game from public.dbq_lessons where session_no = p_session;

  case p_step
    when 'warmup' then
      if jsonb_typeof(p_data -> 'answers') <> 'array' or not exists (
        select 1 from jsonb_array_elements_text(p_data -> 'answers') a where length(btrim(a)) > 0
      ) then
        raise exception 'incomplete' using errcode = '22023';
      end if;
    when 'lesson' then
      if exists (
        select 1 from public.dbq_answer_keys k
        where k.session_no = p_session and k.item_type = 'check'
          and not exists (select 1 from public.dbq_item_attempts a where a.student_id = v_sid and a.item_id = k.item_id and a.correct)
      ) then
        raise exception 'incomplete' using errcode = '22023';
      end if;
    when 'practice' then
      if exists (
        select 1 from public.dbq_answer_keys k
        where k.session_no = p_session and k.item_type = 'practice'
          and not exists (select 1 from public.dbq_item_attempts a where a.student_id = v_sid and a.item_id = k.item_id)
      ) then
        raise exception 'incomplete' using errcode = '22023';
      end if;
    when 'game' then
      if not exists (select 1 from public.dbq_game_scores g where g.student_id = v_sid and g.game_key = v_game) then
        raise exception 'incomplete' using errcode = '22023';
      end if;
    when 'worksheet' then
      if exists (
        select 1 from public.dbq_assignments asg
        where asg.session_no = p_session
          and not exists (select 1 from public.dbq_submissions s where s.assignment_id = asg.id and s.student_id = v_sid)
      ) then
        raise exception 'incomplete' using errcode = '22023';
      end if;
    when 'quiz' then
      if not exists (select 1 from public.dbq_quiz_results r where r.student_id = v_sid and r.session_no = p_session) then
        raise exception 'incomplete' using errcode = '22023';
      end if;
    when 'wrapup' then
      if exists (select 1 from public.dbq_answer_keys k where k.session_no = p_session and k.item_type = 'wrapup') then
        if exists (
          select 1 from public.dbq_answer_keys k
          where k.session_no = p_session and k.item_type = 'wrapup'
            and not exists (select 1 from public.dbq_item_attempts a where a.student_id = v_sid and a.item_id = k.item_id)
        ) then
          raise exception 'incomplete' using errcode = '22023';
        end if;
      else
        v_text := btrim(coalesce(p_data ->> 'reflection', ''));
        if length(v_text) = 0 then
          raise exception 'incomplete' using errcode = '22023';
        end if;
      end if;
  end case;

  insert into public.dbq_progress (student_id, session_no, step, data)
  values (v_sid, p_session, p_step, coalesce(p_data, '{}'::jsonb))
  on conflict (student_id, session_no, step) do update set data = excluded.data;

  v_xp := public.dbq_award_xp(v_sid, format('step:%s:%s', p_session, p_step),
    case p_step when 'warmup' then 5 when 'lesson' then 20 when 'practice' then 15
                when 'game' then 10 when 'worksheet' then 10 when 'quiz' then 10 else 10 end);

  v_pct := public.dbq_session_pct(v_sid, p_session);
  if v_pct = 100 then
    v_xp := v_xp + public.dbq_award_xp(v_sid, format('session:%s', p_session), 20);
    if v_unit is not null and not exists (
      select 1 from public.dbq_lessons l
      where l.unit_no = v_unit and l.kind = 'lesson'
        and coalesce(public.dbq_session_pct(v_sid, l.session_no), 0) < 100
    ) then
      if public.dbq_award_badge(v_sid, 'unit-complete') then v_badges := array_append(v_badges, 'unit-complete'); end if;
      if not exists (
        select 1 from public.dbq_lessons l
        where l.kind = 'lesson' and coalesce(public.dbq_session_pct(v_sid, l.session_no), 0) < 100
      ) and public.dbq_award_badge(v_sid, 'all-units') then
        v_badges := array_append(v_badges, 'all-units');
      end if;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'xp', v_xp, 'pct', v_pct, 'badges', to_jsonb(v_badges));
end;
$$;

-- ---------- สถานะในคาบ (+ ผลสอบของตัวเอง) ----------
create or replace function public.dbq_session_state(p_session int)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.dbq_student_id();
begin
  perform public.dbq_require_member();
  if not exists (select 1 from public.dbq_lessons where session_no = p_session) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_sid is not null and not public.dbq_is_session_open(v_sid, p_session) then
    raise exception 'locked' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'session_no', p_session,
    'steps', to_jsonb(public.dbq_applicable_steps(p_session)),
    'done', coalesce((
      select jsonb_object_agg(p.step, p.data) from public.dbq_progress p
      where p.student_id = v_sid and p.session_no = p_session
    ), '{}'::jsonb),
    'solved', coalesce((
      select jsonb_agg(a.item_id order by a.item_id) from public.dbq_item_attempts a
      join public.dbq_answer_keys k on k.item_id = a.item_id
      where a.student_id = v_sid and k.session_no = p_session and a.correct
    ), '[]'::jsonb),
    'attempted', coalesce((
      select jsonb_agg(a.item_id order by a.item_id) from public.dbq_item_attempts a
      join public.dbq_answer_keys k on k.item_id = a.item_id
      where a.student_id = v_sid and k.session_no = p_session
    ), '[]'::jsonb),
    'submissions', coalesce((
      select jsonb_object_agg(asg.item_id, jsonb_build_object(
        'content', s.content, 'score', s.score, 'max_score', asg.max_score,
        'feedback', s.feedback, 'submitted_at', s.submitted_at, 'graded_at', s.graded_at))
      from public.dbq_assignments asg
      join public.dbq_submissions s on s.assignment_id = asg.id and s.student_id = v_sid
      where asg.session_no = p_session
    ), '{}'::jsonb),
    'quiz', (
      select jsonb_build_object('score', r.score, 'max', r.max_score, 'detail', r.detail, 'responses', r.responses, 'submitted_at', r.submitted_at)
      from public.dbq_quiz_results r where r.student_id = v_sid and r.session_no = p_session
    ),
    'pct', case when v_sid is null then null else public.dbq_session_pct(v_sid, p_session) end,
    'preview', v_sid is null
  );
end;
$$;

-- ---------- คะแนนรวม: unit_quiz จากสอบท้ายคาบ (+ คะแนนที่ครูกรอกเป็นอีก 1 ส่วน) ----------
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
  foreach v_cat in array array['worksheet', 'unit_quiz', 'game', 'project', 'attendance', 'midterm', 'final'] loop
    v_weight := coalesce((v_w ->> v_cat)::numeric, 0);
    v_unit := case when v_cat in ('worksheet', 'game') then 'session' end;
    if v_cat = 'worksheet' then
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
      if v_cat = 'worksheet' then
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

-- ---------- รีเซ็ตคาบ (+ ผลสอบท้ายคาบ) ----------
create or replace function public.dbq_admin_reset_session(p_student_id uuid, p_session int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_steps int;
  v_items int;
  v_xp    int;
  v_ws    int;
  v_games int;
  v_quiz  int;
  v_game  text;
begin
  perform public.dbq_require_admin();
  if not exists (
    select 1 from public.students st join public.classrooms c on c.id = st.classroom_id
    where st.id = p_student_id and c.course = 'dbquest_m5'
  ) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.dbq_lessons where session_no = p_session) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select game_key into v_game from public.dbq_lessons where session_no = p_session;

  delete from public.dbq_progress where student_id = p_student_id and session_no = p_session;
  get diagnostics v_steps = row_count;

  delete from public.dbq_xp_events e
  where e.student_id = p_student_id
    and (
      e.source like format('step:%s:%%', p_session)
      or e.source = format('session:%s', p_session)
      or e.source = format('quiz:%s', p_session)
      or (e.source like 'item:%' and substr(e.source, 6) in (
        select k.item_id from public.dbq_answer_keys k where k.session_no = p_session and k.item_type in ('check', 'practice', 'wrapup')
      ))
      or (e.source like 'worksheet:%' and substr(e.source, 11) in (
        select a.item_id from public.dbq_assignments a where a.session_no = p_session
      ))
      or (v_game is not null and e.source like format('game:%s:%%', v_game))
    );
  get diagnostics v_xp = row_count;

  delete from public.dbq_item_attempts a
  using public.dbq_answer_keys k
  where a.student_id = p_student_id and a.item_id = k.item_id
    and k.session_no = p_session and k.item_type in ('check', 'practice', 'wrapup');
  get diagnostics v_items = row_count;

  delete from public.dbq_submissions s
  using public.dbq_assignments a
  where s.student_id = p_student_id and s.assignment_id = a.id and a.session_no = p_session;
  get diagnostics v_ws = row_count;

  delete from public.dbq_game_scores g
  where g.student_id = p_student_id and v_game is not null and g.game_key = v_game
    and p_session = (select min(session_no) from public.dbq_lessons where game_key = v_game);
  get diagnostics v_games = row_count;

  delete from public.dbq_quiz_results r where r.student_id = p_student_id and r.session_no = p_session;
  get diagnostics v_quiz = row_count;

  return jsonb_build_object('ok', true, 'steps', v_steps, 'items', v_items, 'xp_events', v_xp, 'worksheets', v_ws, 'game_scores', v_games, 'quizzes', v_quiz);
end;
$$;

-- ---------- สมุดคะแนน (+ ผลสอบท้ายคาบรายคาบ) ----------
create or replace function public.dbq_admin_gradebook(p_classroom_id uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  return jsonb_build_object(
    'weights', coalesce((select value from public.dbq_settings where key = 'score_weights'), '{}'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'item_id', a.item_id, 'title', a.title, 'max_score', a.max_score, 'session_no', a.session_no)
        order by a.session_no nulls last, a.sort_order)
      from public.dbq_assignments a
    ), '[]'::jsonb),
    'quizzes', coalesce((
      select jsonb_agg(jsonb_build_object('session_no', q.session_no, 'max_score', q.n) order by q.session_no)
      from (select k.session_no, count(*) as n from public.dbq_answer_keys k
            where k.item_type = 'quiz' and k.session_no is not null group by k.session_no) q
    ), '[]'::jsonb),
    'manual_max', coalesce((
      select jsonb_object_agg(category, max_score) from (
        select distinct on (category) category, max_score from public.dbq_manual_scores order by category, updated_at desc
      ) m
    ), '{}'::jsonb),
    'rows', coalesce((
      select jsonb_agg(public.dbq_student_brief(st.id) || jsonb_build_object(
        'work', coalesce((
          select jsonb_object_agg(a.id, jsonb_build_object(
            'status', case when s.id is null then 'missing' when s.graded_at is null then 'submitted' else 'graded' end,
            'score', s.score,
            'submission_id', s.id
          ))
          from public.dbq_assignments a
          left join public.dbq_submissions s on s.assignment_id = a.id and s.student_id = st.id
        ), '{}'::jsonb),
        'quiz', coalesce((
          select jsonb_object_agg(r.session_no::text, jsonb_build_object('score', r.score, 'max', r.max_score))
          from public.dbq_quiz_results r where r.student_id = st.id
        ), '{}'::jsonb),
        'manual', coalesce((
          select jsonb_object_agg(m.category, jsonb_build_object('score', m.score, 'max', m.max_score))
          from public.dbq_manual_scores m where m.student_id = st.id
        ), '{}'::jsonb),
        'xp', coalesce((select sum(e.amount) from public.dbq_xp_events e where e.student_id = st.id), 0),
        'scores', public.dbq_student_scores(st.id)
      ) order by c.sort_order, c.name, st.number nulls last, st.student_code)
      from public.students st
      join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
      where st.is_active and (p_classroom_id is null or st.classroom_id = p_classroom_id)
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------- เหรียญรายคาบ (+ สอบท้ายคาบ) ----------
-- คาบละ: เฉลี่ย (ใบงานที่ตรวจแล้ว / เต็ม) · (เกมดีที่สุด / 100) · (สอบท้ายคาบ / เต็ม — คาบที่มีสอบ ยังไม่สอบ = 0)
create or replace function public.dbq_session_medals(p_sid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with ws as (
    select a.session_no,
           coalesce(sum(s.score) filter (where s.graded_at is not null), 0) / sum(a.max_score) as ratio
    from public.dbq_assignments a
    left join public.dbq_submissions s on s.assignment_id = a.id and s.student_id = p_sid
    where a.session_no is not null and a.max_score > 0
    group by a.session_no
  ),
  gm as (
    select l.session_no,
           least(coalesce((select max(g.score) from public.dbq_game_scores g where g.student_id = p_sid and g.game_key = l.game_key), 0), 100) / 100.0 as ratio
    from public.dbq_lessons l where l.game_key is not null
  ),
  qz as (
    select q.session_no, coalesce(r.score::numeric / r.max_score, 0) as ratio
    from (select distinct k.session_no from public.dbq_answer_keys k where k.item_type = 'quiz' and k.session_no is not null) q
    left join public.dbq_quiz_results r on r.session_no = q.session_no and r.student_id = p_sid
  ),
  parts as (select * from ws union all select * from gm union all select * from qz),
  per as (select session_no, round(100 * avg(ratio), 2) as pct from parts group by session_no)
  select coalesce(jsonb_agg(jsonb_build_object('session_no', session_no, 'pct', pct, 'tier', public.medal_tier(pct)) order by session_no), '[]'::jsonb)
  from per
$$;

revoke execute on function public.dbq_submit_quiz(int, jsonb) from public, anon;
grant execute on function public.dbq_submit_quiz(int, jsonb) to authenticated;

commit;

-- ตรวจผล (หลังรัน dbquest_content.sql แล้ว): has_quiz_step = true, quiz_items = 10
select 'quiz' = any(public.dbq_applicable_steps(3)) as has_quiz_step,
       (select count(*) from public.dbq_answer_keys where session_no = 3 and item_type = 'quiz') as quiz_items;
