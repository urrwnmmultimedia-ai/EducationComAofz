-- อัปเดต DB Quest: ครูส่งใบงานคืนให้แก้ (= migrations/20261028000028_dbquest_return_worksheet.sql)
-- SQL Editor → วางทั้งไฟล์ → Run (รันซ้ำได้)
-- ⚠️ Deploy หน้าเว็บรุ่นใหม่ก่อนรันไฟล์นี้ (หน้าเว็บรุ่นเก่าไม่รู้จักสถานะ 'returned' หน้าคะแนนจะเปิดไม่ได้)
-- =============================================================

begin;

-- =============================================================
-- 028 DB Quest (ม.5): ครูส่งใบงานคืนให้นักเรียนแก้
--   * dbq_submissions.returned_at: เวลาที่ครูส่งคืน (null = ไม่ได้ถูกส่งคืน)
--   * dbq_admin_return_submission(id, คอมเมนต์): ส่งคืน = ล้างคะแนน/การตรวจ เก็บคอมเมนต์ว่าต้องแก้อะไร (บังคับเขียน)
--   * dbq_submit_worksheet: ส่งฉบับแก้ไข = ล้าง returned_at กลับเข้ารายการ "รอตรวจ"
--   * dbq_admin_grade_submission: ให้คะแนน = ล้าง returned_at
--   * dbq_admin_submissions: ตัวกรอง returned (รอตรวจ ไม่รวมงานที่ส่งคืนแล้วยังไม่แก้) + คืน returned_at
--   * สถานะงาน 'returned' ใน dbq_admin_gradebook และ dbq_my_scores · dbq_session_state คืน returned_at
--   ไม่กระทบคะแนน: งานที่ส่งคืนไม่มีคะแนน (เหมือนรอตรวจ)
-- =============================================================

alter table public.dbq_submissions add column if not exists returned_at timestamptz;

create or replace function public.dbq_admin_return_submission(p_submission_id uuid, p_feedback text)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_fb text := btrim(coalesce(p_feedback, ''));
begin
  perform public.dbq_require_admin();
  if length(v_fb) = 0 then
    raise exception 'feedback_required' using errcode = '22023';
  end if;
  if length(v_fb) > 2000 then
    raise exception 'feedback_too_long' using errcode = '22023';
  end if;
  update public.dbq_submissions
  set score = null, graded_at = null, feedback = v_fb, returned_at = now()
  where id = p_submission_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true, 'returned', true);
end;
$$;

create or replace function public.dbq_submit_worksheet(p_item_id text, p_content jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.dbq_student_id();
  v_asg public.dbq_assignments%rowtype;
  v_old public.dbq_submissions%rowtype;
  v_xp  int;
begin
  if v_sid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_asg from public.dbq_assignments where item_id = p_item_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_asg.session_no is not null and not public.dbq_is_session_open(v_sid, v_asg.session_no) then
    raise exception 'locked' using errcode = '42501';
  end if;
  if v_asg.type <> 'text' then
    raise exception 'unsupported_type' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_content ->> 'text', ''))) = 0 or octet_length(p_content::text) > 30000 then
    raise exception 'invalid_content' using errcode = '22023';
  end if;
  select * into v_old from public.dbq_submissions where assignment_id = v_asg.id and student_id = v_sid;
  if found and v_old.graded_at is not null then
    raise exception 'already_graded' using errcode = '42501';
  end if;
  insert into public.dbq_submissions (assignment_id, student_id, content, submitted_at)
  values (v_asg.id, v_sid, jsonb_build_object('text', p_content ->> 'text'), now())
  on conflict (assignment_id, student_id) do update set content = excluded.content, submitted_at = now(), returned_at = null;
  v_xp := public.dbq_award_xp(v_sid, 'worksheet:' || p_item_id, 15);
  return jsonb_build_object('ok', true, 'xp', v_xp);
end;
$$;

create or replace function public.dbq_admin_grade_submission(p_submission_id uuid, p_score numeric, p_feedback text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_max numeric;
begin
  perform public.dbq_require_admin();
  select a.max_score into v_max
  from public.dbq_submissions s join public.dbq_assignments a on a.id = s.assignment_id
  where s.id = p_submission_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_score is not null and (p_score < 0 or p_score > v_max) then
    raise exception 'invalid_score' using errcode = '22023';
  end if;
  if length(coalesce(p_feedback, '')) > 2000 then
    raise exception 'feedback_too_long' using errcode = '22023';
  end if;
  update public.dbq_submissions
  set score = p_score,
      feedback = nullif(btrim(coalesce(p_feedback, '')), ''),
      graded_at = case when p_score is null then null else now() end,
      returned_at = null
  where id = p_submission_id;
  return jsonb_build_object('ok', true, 'score', p_score, 'graded', p_score is not null);
end;
$$;

create or replace function public.dbq_admin_submissions(p_filter jsonb default '{}'::jsonb)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_status text := coalesce(p_filter ->> 'status', 'pending');
begin
  perform public.dbq_require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id,
      'assignment', jsonb_build_object('id', a.id, 'item_id', a.item_id, 'title', a.title, 'max_score', a.max_score, 'session_no', a.session_no),
      'student', public.dbq_student_brief(st.id),
      'content', s.content,
      'score', s.score,
      'feedback', s.feedback,
      'submitted_at', s.submitted_at,
      'graded_at', s.graded_at,
      'returned_at', s.returned_at,
      'rubric', k.rubric,
      'sample', k.answer -> 'sample'
    ) order by s.submitted_at)
    from public.dbq_submissions s
    join public.dbq_assignments a on a.id = s.assignment_id
    join public.students st on st.id = s.student_id
    join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
    left join public.dbq_answer_keys k on k.item_id = a.item_id
    where (v_status = 'all'
           or (v_status = 'pending' and s.graded_at is null and s.returned_at is null)
           or (v_status = 'graded' and s.graded_at is not null)
           or (v_status = 'returned' and s.returned_at is not null))
      and (p_filter ->> 'session_no' is null or a.session_no = (p_filter ->> 'session_no')::int)
      and (p_filter ->> 'classroom_id' is null or st.classroom_id = (p_filter ->> 'classroom_id')::uuid)
      and (p_filter ->> 'item_id' is null or a.item_id = p_filter ->> 'item_id')
  ), '[]'::jsonb);
end;
$$;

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
        'feedback', s.feedback, 'submitted_at', s.submitted_at, 'graded_at', s.graded_at,
        'returned_at', s.returned_at))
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
            'status', case when s.id is null then 'missing' when s.returned_at is not null then 'returned' when s.graded_at is null then 'submitted' else 'graded' end,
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

create or replace function public.dbq_my_scores()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.dbq_student_id();
begin
  perform public.dbq_require_member();
  if v_sid is null then
    return jsonb_build_object('preview', true);
  end if;
  return jsonb_build_object(
    'preview', false,
    'scores', public.dbq_student_scores(v_sid),
    'medals', public.dbq_session_medals(v_sid),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', a.item_id,
        'title', a.title,
        'session_no', a.session_no,
        'max_score', a.max_score,
        'open', a.session_no is null or public.dbq_is_session_open(v_sid, a.session_no),
        'status', case when s.id is null then 'missing' when s.returned_at is not null then 'returned' when s.graded_at is null then 'submitted' else 'graded' end,
        'score', s.score,
        'feedback', s.feedback,
        'submitted_at', s.submitted_at,
        'graded_at', s.graded_at
      ) order by a.session_no nulls last, a.sort_order)
      from public.dbq_assignments a
      left join public.dbq_submissions s on s.assignment_id = a.id and s.student_id = v_sid
    ), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(jsonb_build_object(
        'game_key', l.game_key,
        'session_no', l.session_no,
        'best_score', (select max(g.score) from public.dbq_game_scores g where g.student_id = v_sid and g.game_key = l.game_key),
        'best_stars', (select max(g.stars) from public.dbq_game_scores g where g.student_id = v_sid and g.game_key = l.game_key),
        'plays', (select count(*) from public.dbq_game_scores g where g.student_id = v_sid and g.game_key = l.game_key)
      ) order by l.session_no)
      from public.dbq_lessons l where l.game_key is not null
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.dbq_admin_return_submission(uuid, text) from public, anon;
grant execute on function public.dbq_admin_return_submission(uuid, text) to authenticated;

commit;

select exists (select 1 from information_schema.columns where table_name = 'dbq_submissions' and column_name = 'returned_at') as has_returned_at,
       exists (select 1 from pg_proc where proname = 'dbq_admin_return_submission') as has_return_rpc;
