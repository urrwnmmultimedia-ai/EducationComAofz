-- =============================================================
-- 037 สอบกลางภาค (คาบ 7) ม.3 และ ม.5 — ระบบเดียวใช้ทั้งสองวิชา
--   * ข้อสอบ 4 ตัวเลือก เก็บในฐานข้อมูล นักเรียนได้เฉพาะคำถาม+ตัวเลือก (ไม่มีเฉลย) เมื่อครูเปิดคาบแล้ว
--   * ส่งได้ครั้งเดียว ตรวจที่เซิร์ฟเวอร์ คืนเฉพาะคะแนนรวม ไม่บอกเฉลยหรือข้อไหนถูก
--   * คะแนนลงช่อง "กลางภาค" เดิมเอง: ม.3 = งาน category midterm (เทียบสัดส่วนตามคะแนนเต็มของงาน)
--     ม.5 = dbq_manual_scores หมวด midterm
--   * ครูรีเซ็ตให้สอบใหม่ได้
-- =============================================================

create table if not exists public.midterm_papers (
  course     text primary key check (course in ('design_m3', 'dbquest_m5')),
  session_no int not null,
  title      text not null,
  questions  jsonb not null,  -- [{"id":"q01","prompt":"…","choices":["…","…","…","…"]}]
  answers    jsonb not null,  -- {"q01": 2}  (ดัชนีใน choices)
  updated_at timestamptz not null default now()
);

create table if not exists public.midterm_results (
  student_id   uuid primary key references public.students(id) on delete cascade,
  course       text not null,
  answers      jsonb not null default '{}'::jsonb,
  score        int not null check (score >= 0),
  max_score    int not null check (max_score > 0),
  submitted_at timestamptz not null default now()
);

alter table public.midterm_papers enable row level security;
alter table public.midterm_results enable row level security;
revoke all on public.midterm_papers from anon, authenticated;
revoke all on public.midterm_results from anon, authenticated;

-- นักเรียนคนนี้เข้าสอบชุดของวิชานี้ได้ไหม (ถูกวิชา + ครูเปิดคาบให้ห้องแล้ว)
create or replace function public._midterm_student(p_course text, p_session int)
returns uuid
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
begin
  if v_sid is null or not exists (
    select 1 from public.students st join public.classrooms c on c.id = st.classroom_id
    where st.id = v_sid and c.course = p_course
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not (case when p_course = 'design_m3' then public.is_session_unlocked(p_session)
               else public.dbq_is_session_open(v_sid, p_session) end) then
    raise exception 'locked' using errcode = '42501';
  end if;
  return v_sid;
end;
$$;

create or replace function public.midterm_state(p_course text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_paper public.midterm_papers%rowtype;
  v_sid   uuid;
  v_res   jsonb;
begin
  select * into v_paper from public.midterm_papers where course = p_course;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if public.is_admin() then
    return jsonb_build_object(
      'preview', true, 'title', v_paper.title, 'questions', v_paper.questions, 'result', null,
      'answers', v_paper.answers, -- เฉลย: ส่งให้ครูเท่านั้น
      'results', coalesce((
        select jsonb_agg(jsonb_build_object(
          'student_id', st.id,
          'name', btrim(st.first_name || ' ' || st.last_name),
          'room', c.name,
          'number', st.number,
          'score', r.score,
          'max', r.max_score
        ) order by c.sort_order, c.name, st.number nulls last, st.student_code)
        from public.midterm_results r
        join public.students st on st.id = r.student_id
        join public.classrooms c on c.id = st.classroom_id
        where r.course = p_course
      ), '[]'::jsonb));
  end if;

  v_sid := public._midterm_student(p_course, v_paper.session_no);
  select jsonb_build_object('score', r.score, 'max', r.max_score) into v_res
  from public.midterm_results r where r.student_id = v_sid;

  return jsonb_build_object(
    'preview', false, 'title', v_paper.title,
    'questions', case when v_res is null then v_paper.questions else '[]'::jsonb end,
    'result', v_res);
end;
$$;

-- p_answers = {"q01": 0, "q02": 3, …} ข้อที่ไม่ได้ตอบ = ผิด
create or replace function public.midterm_submit(p_course text, p_answers jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_paper public.midterm_papers%rowtype;
  v_sid   uuid;
  v_score int;
  v_max   int;
  v_asg   uuid;
  v_amax  numeric;
begin
  select * into v_paper from public.midterm_papers where course = p_course;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text) > 4000 then
    raise exception 'invalid_content' using errcode = '22023';
  end if;
  if not public.is_admin() then
    v_sid := public._midterm_student(p_course, v_paper.session_no);
  end if;

  select count(*) filter (where (p_answers ->> k.key) = k.value), count(*)
    into v_score, v_max
  from jsonb_each_text(v_paper.answers) k;

  if v_sid is null then
    -- ครูลองทำ: ตรวจให้ดูแต่ไม่บันทึก
    return jsonb_build_object('score', v_score, 'max', v_max);
  end if;

  insert into public.midterm_results (student_id, course, answers, score, max_score)
  values (v_sid, p_course, p_answers, v_score, v_max)
  on conflict (student_id) do nothing;
  if not found then
    raise exception 'already_submitted' using errcode = '22023';
  end if;

  if p_course = 'design_m3' then
    select a.id, a.max_score into v_asg, v_amax from public.assignments a
    where a.category = 'midterm' and a.max_score > 0
    order by (a.session_no is not distinct from v_paper.session_no) desc, a.sort_order limit 1;
    if v_asg is not null then
      insert into public.submissions (assignment_id, student_id, status, score, submitted_at)
      values (v_asg, v_sid, 'graded', round(v_score::numeric / v_max * v_amax, 2), now())
      on conflict (assignment_id, student_id) do update
        set score = excluded.score, status = 'graded', submitted_at = excluded.submitted_at;
    end if;
    insert into public.session_progress (student_id, session_no, completed_steps)
    values (v_sid, v_paper.session_no, array['work'])
    on conflict (student_id, session_no) do update set completed_steps = array['work'], updated_at = now();
  else
    insert into public.dbq_manual_scores (student_id, category, score, max_score, updated_at)
    values (v_sid, 'midterm', v_score, v_max, now())
    on conflict (student_id, category) do update
      set score = excluded.score, max_score = excluded.max_score, updated_at = now();
  end if;

  return jsonb_build_object('score', v_score, 'max', v_max);
end;
$$;

create or replace function public.midterm_admin_reset(p_student_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_course  text;
  v_session int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.midterm_results where student_id = p_student_id returning course into v_course;
  if v_course is null then
    return;
  end if;
  select session_no into v_session from public.midterm_papers where course = v_course;
  if v_course = 'design_m3' then
    delete from public.submissions s using public.assignments a
    where s.assignment_id = a.id and a.category = 'midterm' and s.student_id = p_student_id;
    delete from public.session_progress where student_id = p_student_id and session_no = v_session;
  else
    delete from public.dbq_manual_scores where student_id = p_student_id and category = 'midterm';
  end if;
end;
$$;

-- ม.3: ครูล้างคะแนนคาบจากหน้าอื่น (ลบการส่งงานกลางภาค) = ให้สอบใหม่ได้ด้วย
create or replace function public._midterm_submission_removed()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.assignments a where a.id = old.assignment_id and a.category = 'midterm') then
    delete from public.midterm_results where student_id = old.student_id and course = 'design_m3';
  end if;
  return old;
end;
$$;

drop trigger if exists midterm_submission_removed on public.submissions;
create trigger midterm_submission_removed after delete on public.submissions
  for each row execute function public._midterm_submission_removed();

revoke execute on function public._midterm_student(text, int) from public, anon, authenticated;
revoke execute on function public._midterm_submission_removed() from public, anon, authenticated;
revoke execute on function public.midterm_state(text) from public, anon;
revoke execute on function public.midterm_submit(text, jsonb) from public, anon;
revoke execute on function public.midterm_admin_reset(uuid) from public, anon;
grant execute on function public.midterm_state(text) to authenticated;
grant execute on function public.midterm_submit(text, jsonb) to authenticated;
grant execute on function public.midterm_admin_reset(uuid) to authenticated;
