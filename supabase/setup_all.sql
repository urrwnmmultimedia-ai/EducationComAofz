-- =============================================================
-- ติดตั้งฐานข้อมูลทั้งหมดในครั้งเดียว (สร้างอัตโนมัติ — ห้ามแก้ตรง)
-- ใช้กับโปรเจกต์ Supabase ที่ยังว่างเท่านั้น
-- ถ้าเคยติดตั้งแล้วและมี migration ใหม่ ให้รันเฉพาะไฟล์ใหม่ใน supabase/migrations/
-- =============================================================

-- >>>>>>>>>> migrations/20261028000001_schema.sql
-- =============================================================
-- 001 Schema: ตารางทั้งหมดของห้องเรียนเทคโนโลยี ม.3
-- =============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- ตั้งค่า / ความลับ ----------
create table public.app_settings (
  id                   int primary key default 1 check (id = 1),
  school_name          text not null default 'โรงเรียนของเรา',
  term                 int  not null default 1 check (term in (1, 2)),
  year                 int  not null default 2569,
  student_code_length  int  not null default 5 check (student_code_length between 3 and 12),
  score_weights        jsonb not null default
    '{"work":30,"project":15,"unit_test":15,"midterm":20,"final":20,"affective":0}'::jsonb,
  grade_scale          jsonb not null default
    '[{"min":80,"grade":4},{"min":75,"grade":3.5},{"min":70,"grade":3},{"min":65,"grade":2.5},{"min":60,"grade":2},{"min":55,"grade":1.5},{"min":50,"grade":1},{"min":0,"grade":0}]'::jsonb,
  late_penalty_enabled boolean not null default true,
  late_penalty_pct     numeric(5,2) not null default 20 check (late_penalty_pct between 0 and 100),
  device_lock          boolean not null default false,
  leaderboard_mode     text not null default 'top10' check (leaderboard_mode in ('all', 'top10', 'hidden')),
  updated_at           timestamptz not null default now()
);

-- เก็บค่าลับ (admin_code เก็บเป็น bcrypt hash) — ไม่มี policy ใด ๆ ให้ API อ่าน
create table public.app_secrets (
  key   text primary key,
  value text not null
);

-- ---------- ห้องเรียน / นักเรียน ----------
create table public.classrooms (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,             -- ม.3/1
  sort_order int  not null default 0,
  created_at timestamptz not null default now()
);

create table public.students (
  id               uuid primary key default gen_random_uuid(),
  student_code     text not null unique check (student_code ~ '^[0-9]+$'),
  prefix           text not null default '',
  first_name       text not null,
  last_name        text not null default '',
  nickname         text not null default '',
  classroom_id     uuid references public.classrooms(id) on delete set null,
  number           int,
  avatar           text not null default 'non',
  is_active        boolean not null default true,
  bound_auth_uid   uuid,                       -- auth.uid() ล่าสุดที่เข้าด้วยรหัสนี้
  bound_device_key text,                       -- ใช้กับ "ล็อกอุปกรณ์" (คงอยู่แม้ออกจากระบบ)
  created_at       timestamptz not null default now()
);
create index students_classroom_idx on public.students(classroom_id);

-- ---------- การเข้าสู่ระบบ ----------
create table public.sessions (
  auth_uid    uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('admin', 'student')),
  student_id  uuid references public.students(id) on delete cascade,
  device_info jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  check ((role = 'student') = (student_id is not null))
);
create index sessions_student_idx on public.sessions(student_id);

create table public.login_attempts (
  id           bigint generated always as identity primary key,
  auth_uid     uuid not null,
  attempted_at timestamptz not null default now(),
  success      boolean not null
);
create index login_attempts_uid_time_idx on public.login_attempts(auth_uid, attempted_at desc);

-- ---------- เนื้อหารายวิชา ----------
create table public.units (
  id          uuid primary key default gen_random_uuid(),
  no          int  not null unique,
  title       text not null,
  description text not null default '',
  indicators  int[] not null default '{}',
  cover       text
);

create table public.class_sessions (
  id         uuid primary key default gen_random_uuid(),
  session_no int  not null unique,
  unit_id    uuid references public.units(id) on delete set null,
  title      text not null,
  summary    text not null default '',
  work_label text not null default '',
  game_slug  text,
  steps      jsonb not null default '[]'::jsonb
);

create table public.lessons (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid references public.units(id) on delete set null,
  session_no  int references public.class_sessions(session_no) on update cascade on delete set null,
  title       text not null,
  content_md  text not null default '',
  sort_order  int  not null default 0,
  est_minutes int  not null default 30
);
create index lessons_session_idx on public.lessons(session_no);

create table public.classroom_session_unlocks (
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  session_no   int  not null references public.class_sessions(session_no) on update cascade on delete cascade,
  is_unlocked  boolean not null default false,
  unlocked_at  timestamptz,
  primary key (classroom_id, session_no)
);

-- ---------- งาน / การส่งงาน ----------
create table public.assignments (
  id              uuid primary key default gen_random_uuid(),
  session_no      int references public.class_sessions(session_no) on update cascade on delete set null,
  unit_id         uuid references public.units(id) on delete set null,
  title           text not null,
  instructions_md text not null default '',
  type            text not null default 'text' check (type in ('text', 'table', 'file', 'link')),
  max_score       numeric(6,2) not null default 0 check (max_score >= 0),
  rubric          jsonb not null default '[]'::jsonb,
  due_at          timestamptz,
  category        text not null default 'work'
                  check (category in ('work', 'project', 'unit_test', 'midterm', 'final')),
  sort_order      int not null default 0,
  created_at      timestamptz not null default now()
);

create table public.submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id    uuid not null references public.students(id) on delete cascade,
  content       jsonb not null default '{}'::jsonb,
  file_paths    text[] not null default '{}',
  submitted_at  timestamptz,
  score         numeric(6,2),
  feedback      text,
  status        text not null default 'draft' check (status in ('draft', 'submitted', 'returned', 'graded')),
  updated_at    timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index submissions_student_idx on public.submissions(student_id);

-- ---------- คลังข้อสอบ / การสอบ ----------
create table public.questions (
  id             uuid primary key default gen_random_uuid(),
  unit_id        uuid references public.units(id) on delete set null,
  topic          text not null default '',
  indicator      int check (indicator between 1 and 4),
  type           text not null check (type in ('mcq', 'true_false', 'matching', 'ordering', 'fill', 'short')),
  prompt         text not null,
  choices        jsonb not null default '[]'::jsonb,
  correct_answer jsonb,
  explanation    text not null default '',
  difficulty     text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  reviewed       boolean not null default false,
  created_at     timestamptz not null default now()
);
create index questions_unit_idx on public.questions(unit_id);

create table public.exams (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  kind              text not null
                    check (kind in ('exit_ticket', 'unit_test', 'midterm', 'final', 'pretest', 'posttest', 'practice')),
  unit_id           uuid references public.units(id) on delete set null,
  session_no        int references public.class_sessions(session_no) on update cascade on delete set null,
  assignment_id     uuid references public.assignments(id) on delete set null, -- ผูกกับสมุดคะแนน (ถ้ามี)
  question_ids      uuid[] not null default '{}',
  duration_min      int check (duration_min > 0),
  opens_at          timestamptz,
  closes_at         timestamptz,
  shuffle           boolean not null default false,
  shuffle_choices   boolean not null default false,
  max_attempts      int not null default 1 check (max_attempts > 0),
  show_answers      boolean not null default false,
  require_fullscreen boolean not null default false,
  created_at        timestamptz not null default now()
);

create table public.exam_attempts (
  id           uuid primary key default gen_random_uuid(),
  exam_id      uuid not null references public.exams(id) on delete cascade,
  student_id   uuid not null references public.students(id) on delete cascade,
  attempt_no   int not null default 1,
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  answers      jsonb not null default '{}'::jsonb,
  score        numeric(6,2),
  tab_switches int not null default 0,
  unique (exam_id, student_id, attempt_no)
);
create index exam_attempts_student_idx on public.exam_attempts(student_id);

-- ---------- เกม / Gamification ----------
create table public.games (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  unit_id          uuid references public.units(id) on delete set null,
  title            text not null,
  description      text not null default '',
  config           jsonb not null default '{}'::jsonb,
  max_score        int not null default 100 check (max_score > 0),
  max_xp           int not null default 50 check (max_xp between 0 and 500),
  min_duration_sec int not null default 20 check (min_duration_sec >= 0),
  is_active        boolean not null default true
);

create table public.game_plays (
  id           uuid primary key default gen_random_uuid(),
  game_id      uuid not null references public.games(id) on delete cascade,
  student_id   uuid not null references public.students(id) on delete cascade,
  score        int not null,
  duration_sec int not null,
  xp_earned    int not null default 0,
  played_at    timestamptz not null default now()
);
create index game_plays_student_game_idx on public.game_plays(student_id, game_id, played_at desc);

create table public.xp_events (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  source     text not null check (source in ('game', 'assignment', 'exit_ticket', 'attendance', 'badge', 'manual')),
  ref_id     uuid,
  xp         int not null,
  created_at timestamptz not null default now()
);
create index xp_events_student_idx on public.xp_events(student_id);

create table public.badges (
  id   uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  icon text not null default '🏅',
  rule jsonb not null default '{}'::jsonb
);

create table public.student_badges (
  student_id uuid not null references public.students(id) on delete cascade,
  badge_id   uuid not null references public.badges(id) on delete cascade,
  earned_at  timestamptz not null default now(),
  primary key (student_id, badge_id)
);

create table public.attendance (
  student_id   uuid not null references public.students(id) on delete cascade,
  session_no   int  not null references public.class_sessions(session_no) on update cascade on delete cascade,
  classroom_id uuid references public.classrooms(id) on delete set null,
  status       text not null default 'present' check (status in ('present', 'late', 'absent', 'leave')),
  checked_at   timestamptz not null default now(),
  primary key (student_id, session_no)
);

-- ---------- ค่าเริ่มต้นที่ระบบต้องมี ----------
insert into public.app_settings (id) values (1);

-- รหัสแอดมินเริ่มต้น superurrwnm (เก็บแบบ hash) — เปลี่ยนได้ในหน้าตั้งค่า
insert into public.app_secrets (key, value)
values ('admin_code', extensions.crypt('superurrwnm', extensions.gen_salt('bf')));

-- >>>>>>>>>> migrations/20261028000002_auth_functions.sql
-- =============================================================
-- 002 ฟังก์ชันช่วย + RPC เข้าสู่ระบบด้วยรหัส (ไม่มีรหัสผ่าน)
-- ทุกฟังก์ชันใช้ search_path = '' และอ้างชื่อเต็ม schema
-- =============================================================

-- หมายเหตุ: ชื่อ current_role ชนกับ keyword ของ SQL (CURRENT_ROLE)
-- จึงใช้ชื่อ current_app_role() แทน
create or replace function public.current_app_role()
returns text
language sql stable security definer
set search_path = ''
as $$
  select s.role
  from public.sessions s
  left join public.students st on st.id = s.student_id
  where s.auth_uid = auth.uid()
    and (s.role = 'admin' or st.is_active)
$$;

create or replace function public.current_student_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select s.student_id
  from public.sessions s
  join public.students st on st.id = s.student_id
  where s.auth_uid = auth.uid() and s.role = 'student' and st.is_active
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

create or replace function public.current_classroom_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select st.classroom_id from public.students st where st.id = public.current_student_id()
$$;

-- คาบนี้ปลดล็อกให้ห้องของนักเรียนที่ล็อกอินอยู่หรือไม่ (แอดมิน = true เสมอ)
create or replace function public.is_session_unlocked(p_session_no int)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.classroom_session_unlocks u
    where u.session_no = p_session_no
      and u.classroom_id = public.current_classroom_id()
      and u.is_unlocked
  )
$$;

-- ข้อมูลนักเรียนแบบที่ส่งให้ client ได้ (ไม่มี bound_*)
create or replace function public.student_profile_json(p_student_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', st.id,
    'student_code', st.student_code,
    'prefix', st.prefix,
    'first_name', st.first_name,
    'last_name', st.last_name,
    'nickname', st.nickname,
    'number', st.number,
    'avatar', st.avatar,
    'classroom_id', st.classroom_id,
    'classroom_name', c.name
  )
  from public.students st
  left join public.classrooms c on c.id = st.classroom_id
  where st.id = p_student_id
$$;

-- -------------------------------------------------------------
-- login_with_code: ตรวจรหัสฝั่งเซิร์ฟเวอร์เท่านั้น
-- คืน jsonb เสมอ (ไม่ raise) เพื่อให้บันทึก login_attempts ได้
--   { ok: true, role, student }  หรือ  { ok: false, error, retry_after_sec? }
-- error: not_signed_in | rate_limited | not_found | device_locked
-- -------------------------------------------------------------
create or replace function public.login_with_code(p_code text, p_device_key text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_code      text := btrim(coalesce(p_code, ''));
  v_fail      int;
  v_oldest    timestamptz;
  v_hash      text;
  v_student   public.students%rowtype;
  v_lock      boolean;
  v_device    jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;

  -- จำกัดการเดา: ผิดเกิน 10 ครั้งใน 5 นาที ต่อ auth_uid => ล็อก 5 นาที
  select count(*), min(attempted_at) into v_fail, v_oldest
  from public.login_attempts
  where auth_uid = v_uid and not success and attempted_at > now() - interval '5 minutes';

  if v_fail >= 10 then
    return jsonb_build_object(
      'ok', false, 'error', 'rate_limited',
      'retry_after_sec', greatest(1, ceil(extract(epoch from (v_oldest + interval '5 minutes' - now())))::int)
    );
  end if;

  if length(v_code) = 0 or length(v_code) > 64 then
    insert into public.login_attempts (auth_uid, success) values (v_uid, false);
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  v_device := jsonb_build_object(
    'device_key', left(coalesce(p_device_key, ''), 64),
    'user_agent', left(coalesce(current_setting('request.headers', true)::jsonb ->> 'user-agent', ''), 300)
  );

  -- 1) รหัสแอดมิน
  select value into v_hash from public.app_secrets where key = 'admin_code';
  if v_hash is not null and v_hash = extensions.crypt(v_code, v_hash) then
    insert into public.sessions (auth_uid, role, student_id, device_info)
    values (v_uid, 'admin', null, v_device)
    on conflict (auth_uid) do update
      set role = 'admin', student_id = null, device_info = excluded.device_info,
          created_at = now(), last_seen_at = now();
    insert into public.login_attempts (auth_uid, success) values (v_uid, true);
    return jsonb_build_object('ok', true, 'role', 'admin', 'student', null);
  end if;

  -- 2) รหัสนักเรียน
  select * into v_student
  from public.students
  where student_code = v_code and is_active
  for update;

  if not found then
    insert into public.login_attempts (auth_uid, success) values (v_uid, false);
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select device_lock into v_lock from public.app_settings where id = 1;

  if coalesce(v_lock, false)
     and v_student.bound_device_key is not null
     and v_student.bound_device_key is distinct from nullif(p_device_key, '') then
    -- ไม่นับเป็นการเดารหัสผิด แต่ไม่ให้เข้า
    return jsonb_build_object('ok', false, 'error', 'device_locked');
  end if;

  update public.students
  set bound_auth_uid = v_uid,
      bound_device_key = case
        when coalesce(v_lock, false) then coalesce(bound_device_key, nullif(p_device_key, ''))
        else nullif(p_device_key, '')
      end
  where id = v_student.id;

  insert into public.sessions (auth_uid, role, student_id, device_info)
  values (v_uid, 'student', v_student.id, v_device)
  on conflict (auth_uid) do update
    set role = 'student', student_id = excluded.student_id, device_info = excluded.device_info,
        created_at = now(), last_seen_at = now();

  insert into public.login_attempts (auth_uid, success) values (v_uid, true);

  return jsonb_build_object('ok', true, 'role', 'student', 'student', public.student_profile_json(v_student.id));
end;
$$;

-- ใครกำลังล็อกอินอยู่ (ใช้ตอนรีเฟรชหน้า)
create or replace function public.whoami()
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_role text := public.current_app_role();
  v_sid  uuid;
begin
  if v_role is null then
    return jsonb_build_object('role', null, 'student', null);
  end if;
  update public.sessions set last_seen_at = now() where auth_uid = auth.uid();
  v_sid := public.current_student_id();
  return jsonb_build_object(
    'role', v_role,
    'student', case when v_sid is null then null else public.student_profile_json(v_sid) end
  );
end;
$$;

create or replace function public.logout()
returns void
language sql volatile security definer
set search_path = ''
as $$
  delete from public.sessions where auth_uid = auth.uid()
$$;

-- -------------------------------------------------------------
-- RPC ฝั่งแอดมิน
-- -------------------------------------------------------------
create or replace function public.admin_set_admin_code(p_new_code text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_code text := btrim(coalesce(p_new_code, ''));
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if length(v_code) < 6 or v_code ~ '^[0-9]+$' then
    -- ห้ามเป็นตัวเลขล้วน เพื่อไม่ให้ชนกับรหัสนักเรียน
    raise exception 'invalid_admin_code' using errcode = '22023';
  end if;
  update public.app_secrets
  set value = extensions.crypt(v_code, extensions.gen_salt('bf'))
  where key = 'admin_code';
end;
$$;

create or replace function public.admin_reset_device(p_student_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.students set bound_device_key = null, bound_auth_uid = null where id = p_student_id;
  delete from public.sessions where student_id = p_student_id;
end;
$$;

-- -------------------------------------------------------------
-- สิทธิ์เรียกใช้ฟังก์ชัน
-- -------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.current_app_role(),
  public.current_student_id(),
  public.is_admin(),
  public.current_classroom_id(),
  public.is_session_unlocked(int),
  public.login_with_code(text, text),
  public.whoami(),
  public.logout(),
  public.admin_set_admin_code(text),
  public.admin_reset_device(uuid)
to authenticated;

-- student_profile_json ใช้ภายในเท่านั้น
revoke execute on function public.student_profile_json(uuid) from authenticated;

-- >>>>>>>>>> migrations/20261028000003_rls.sql
-- =============================================================
-- 003 Row Level Security + Storage
-- ทุกตารางเปิด RLS; ใช้ current_app_role() / current_student_id()
-- รูปแบบ (select fn()) ช่วยให้ Postgres คำนวณครั้งเดียวต่อ query
-- =============================================================

do $$
declare t text;
begin
  foreach t in array array[
    'app_settings','app_secrets','classrooms','students','sessions','login_attempts',
    'units','class_sessions','lessons','classroom_session_unlocks',
    'assignments','submissions','questions','exams','exam_attempts',
    'games','game_plays','xp_events','badges','student_badges','attendance'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ความลับ: ปิดทุก role (อ่านได้เฉพาะใน SECURITY DEFINER function)
revoke all on public.app_secrets from anon, authenticated;
revoke all on public.login_attempts from anon, authenticated;
grant select on public.login_attempts to authenticated;

-- anon (ยังไม่ได้ sign in แบบ anonymous) ไม่ต้องเข้าถึงอะไรเลย
revoke all on all tables in schema public from anon;

-- ---------- app_settings ----------
create policy app_settings_read on public.app_settings
  for select to authenticated using (true);
create policy app_settings_admin_write on public.app_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- sessions / login_attempts ----------
create policy sessions_read on public.sessions
  for select to authenticated
  using (auth_uid = (select auth.uid()) or (select public.is_admin()));
create policy sessions_admin_delete on public.sessions
  for delete to authenticated using ((select public.is_admin()));

create policy login_attempts_admin_read on public.login_attempts
  for select to authenticated using ((select public.is_admin()));

-- ---------- classrooms / students ----------
create policy classrooms_read on public.classrooms
  for select to authenticated
  using ((select public.is_admin()) or id = (select public.current_classroom_id()));
create policy classrooms_admin_all on public.classrooms
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy students_read on public.students
  for select to authenticated
  using ((select public.is_admin()) or id = (select public.current_student_id()));
create policy students_admin_all on public.students
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- เนื้อหา ----------
create policy units_read on public.units
  for select to authenticated using ((select public.current_app_role()) is not null);
create policy units_admin_all on public.units
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy class_sessions_read on public.class_sessions
  for select to authenticated using (public.is_session_unlocked(session_no));
create policy class_sessions_admin_all on public.class_sessions
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy lessons_read on public.lessons
  for select to authenticated
  using ((select public.is_admin()) or (session_no is not null and public.is_session_unlocked(session_no)));
create policy lessons_admin_all on public.lessons
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy unlocks_read on public.classroom_session_unlocks
  for select to authenticated
  using ((select public.is_admin()) or classroom_id = (select public.current_classroom_id()));
create policy unlocks_admin_all on public.classroom_session_unlocks
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- งาน ----------
create policy assignments_read on public.assignments
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.current_student_id()) is not null
        and (session_no is null or public.is_session_unlocked(session_no)))
  );
create policy assignments_admin_all on public.assignments
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy submissions_read on public.submissions
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy submissions_student_insert on public.submissions
  for insert to authenticated
  with check (student_id = (select public.current_student_id()) and status in ('draft', 'submitted'));
create policy submissions_student_update on public.submissions
  for update to authenticated
  using (student_id = (select public.current_student_id()) and status in ('draft', 'submitted', 'returned'))
  with check (student_id = (select public.current_student_id()) and status in ('draft', 'submitted'));
create policy submissions_admin_all on public.submissions
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- กันนักเรียนแก้คะแนน/คอมเมนต์เอง
create or replace function public.submissions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.score := null;
      new.feedback := null;
    else
      new.score := old.score;
      new.feedback := old.feedback;
      new.assignment_id := old.assignment_id;
      new.student_id := old.student_id;
    end if;
    if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
      new.submitted_at := now();
    elsif tg_op = 'UPDATE' then
      new.submitted_at := old.submitted_at;
    else
      new.submitted_at := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger submissions_guard
  before insert or update on public.submissions
  for each row execute function public.submissions_guard();

-- ---------- ข้อสอบ ----------
-- questions มีเฉลย => แอดมินเท่านั้น (นักเรียนจะอ่านผ่าน view questions_public ใน Phase 4)
create policy questions_admin_all on public.questions
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy exams_read on public.exams
  for select to authenticated using ((select public.current_app_role()) is not null);
create policy exams_admin_all on public.exams
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- เขียน exam_attempts ได้ผ่าน RPC (start_exam/save_exam_answer/submit_exam) เท่านั้น
create policy exam_attempts_read on public.exam_attempts
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy exam_attempts_admin_all on public.exam_attempts
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- เกม / Gamification ----------
create policy games_read on public.games
  for select to authenticated using ((select public.current_app_role()) is not null);
create policy games_admin_all on public.games
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- game_plays / xp_events เขียนผ่าน RPC submit_game_result เท่านั้น
create policy game_plays_read on public.game_plays
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy game_plays_admin_all on public.game_plays
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy xp_events_read on public.xp_events
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy xp_events_admin_all on public.xp_events
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy badges_read on public.badges
  for select to authenticated using ((select public.current_app_role()) is not null);
create policy badges_admin_all on public.badges
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy student_badges_read on public.student_badges
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy student_badges_admin_all on public.student_badges
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy attendance_read on public.attendance
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy attendance_admin_all on public.attendance
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- =============================================================
-- Storage: bucket submissions (private) ไฟล์ <= 10 MB รูป/PDF เท่านั้น
-- path: {student_id}/{assignment_id}/<ชื่อไฟล์>
-- =============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'submissions', 'submissions', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy submissions_files_student_read on storage.objects
  for select to authenticated
  using (bucket_id = 'submissions'
         and (storage.foldername(name))[1] = (select public.current_student_id())::text);

create policy submissions_files_student_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'submissions'
              and (storage.foldername(name))[1] = (select public.current_student_id())::text);

create policy submissions_files_student_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'submissions'
         and (storage.foldername(name))[1] = (select public.current_student_id())::text);

create policy submissions_files_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'submissions' and (select public.is_admin()))
  with check (bucket_id = 'submissions' and (select public.is_admin()));

-- >>>>>>>>>> migrations/20261028000004_lessons_progress.sql
-- =============================================================
-- 004 Phase 2: เนื้อหาหน่วย, ความคืบหน้าคาบ, เช็คชื่ออัตโนมัติ, จัดลำดับคาบ
-- =============================================================

alter table public.units
  add column if not exists objectives text[] not null default '{}',
  add column if not exists mindmap jsonb not null default '[]'::jsonb;  -- [{ "title": "...", "children": ["..."] }]

-- ขั้นตอนในคาบที่นักเรียนทำเสร็จแล้ว (warmup | content | game | work | exit | summary)
create table public.session_progress (
  student_id      uuid not null references public.students(id) on delete cascade,
  session_no      int  not null references public.class_sessions(session_no) on update cascade on delete cascade,
  completed_steps text[] not null default '{}',
  updated_at      timestamptz not null default now(),
  primary key (student_id, session_no)
);

alter table public.session_progress enable row level security;
revoke all on public.session_progress from anon;

create policy session_progress_read on public.session_progress
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select public.current_student_id()));
create policy session_progress_admin_all on public.session_progress
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- -------------------------------------------------------------
-- รายการคาบทั้งหมดของห้องตัวเอง (เห็นชื่อคาบที่ยังล็อกได้ แต่ไม่เห็นเนื้อหา)
-- -------------------------------------------------------------
create or replace function public.my_session_list()
returns table (
  session_no  int,
  unit_id     uuid,
  title       text,
  is_unlocked boolean,
  unlocked_at timestamptz,
  completed_steps text[],
  total_steps int
)
language sql stable security definer
set search_path = ''
as $$
  select
    cs.session_no,
    cs.unit_id,
    cs.title,
    coalesce(u.is_unlocked, false) or public.is_admin(),
    u.unlocked_at,
    coalesce(p.completed_steps, '{}'),
    greatest(jsonb_array_length(cs.steps), 1)
  from public.class_sessions cs
  left join public.classroom_session_unlocks u
    on u.session_no = cs.session_no and u.classroom_id = public.current_classroom_id()
  left join public.session_progress p
    on p.session_no = cs.session_no and p.student_id = public.current_student_id()
  where public.current_app_role() is not null
  order by cs.session_no
$$;

-- -------------------------------------------------------------
-- เช็คชื่ออัตโนมัติ: เปิดหน้าคาบที่ "ครูเพิ่งปลดล็อก" (คาบล่าสุดของห้อง ภายใน 12 ชม.)
-- ได้ attendance = present และ +10 XP ครั้งเดียวต่อคาบ
-- คืน true ถ้าเพิ่งเช็คชื่อครั้งนี้
-- -------------------------------------------------------------
create or replace function public.checkin_session(p_session_no int)
returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid  uuid := public.current_student_id();
  v_room uuid := public.current_classroom_id();
  v_latest int;
  v_at   timestamptz;
  v_rows int;
begin
  if v_sid is null or v_room is null then
    return false;
  end if;

  select u.session_no, u.unlocked_at into v_latest, v_at
  from public.classroom_session_unlocks u
  where u.classroom_id = v_room and u.is_unlocked and u.unlocked_at is not null
  order by u.unlocked_at desc
  limit 1;

  if v_latest is distinct from p_session_no or v_at < now() - interval '12 hours' then
    return false;
  end if;

  insert into public.attendance (student_id, session_no, classroom_id, status)
  values (v_sid, p_session_no, v_room, 'present')
  on conflict (student_id, session_no) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows > 0 then
    insert into public.xp_events (student_id, source, xp)
    values (v_sid, 'attendance', 10);
    return true;
  end if;
  return false;
end;
$$;

-- บันทึกว่าทำขั้นตอนในคาบเสร็จ (เฉพาะคาบที่ปลดล็อก)
create or replace function public.mark_step_done(p_session_no int, p_step text)
returns text[]
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.current_student_id();
  v_steps text[];
begin
  if v_sid is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  if not public.is_session_unlocked(p_session_no) then
    raise exception 'session_locked' using errcode = '42501';
  end if;
  if p_step not in ('warmup', 'content', 'game', 'work', 'exit', 'summary') then
    raise exception 'invalid_step' using errcode = '22023';
  end if;

  insert into public.session_progress (student_id, session_no, completed_steps)
  values (v_sid, p_session_no, array[p_step])
  on conflict (student_id, session_no) do update
    set completed_steps = (
          select array_agg(distinct s order by s)
          from unnest(public.session_progress.completed_steps || array[p_step]) s
        ),
        updated_at = now()
  returning completed_steps into v_steps;
  return v_steps;
end;
$$;

-- -------------------------------------------------------------
-- แอดมิน: สลับลำดับคาบ (ข้อมูลที่ผูกกับคาบย้ายตามผ่าน on update cascade)
-- -------------------------------------------------------------
create or replace function public.admin_swap_sessions(p_a int, p_b int)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_a = p_b then return; end if;
  if (select count(*) from public.class_sessions where session_no in (p_a, p_b)) <> 2 then
    raise exception 'session_not_found' using errcode = '22023';
  end if;
  update public.class_sessions set session_no = -1000000 where session_no = p_a;
  update public.class_sessions set session_no = p_a where session_no = p_b;
  update public.class_sessions set session_no = p_b where session_no = -1000000;
end;
$$;

-- แอดมิน: เปิด/ปิดคาบให้หลายห้องพร้อมกัน (p_classroom_id = null => ทุกห้อง)
create or replace function public.admin_set_session_unlock(p_session_no int, p_unlocked boolean, p_classroom_id uuid default null)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.classroom_session_unlocks (classroom_id, session_no, is_unlocked, unlocked_at)
  select c.id, p_session_no, p_unlocked, case when p_unlocked then now() end
  from public.classrooms c
  where p_classroom_id is null or c.id = p_classroom_id
  on conflict (classroom_id, session_no) do update
    set is_unlocked = excluded.is_unlocked,
        -- คงเวลาเดิมไว้ถ้าเปิดอยู่แล้ว เพื่อไม่ให้เช็คชื่อซ้ำซ้อน
        unlocked_at = case
          when excluded.is_unlocked and public.classroom_session_unlocks.is_unlocked
            then public.classroom_session_unlocks.unlocked_at
          when excluded.is_unlocked then now()
          else public.classroom_session_unlocks.unlocked_at
        end;
end;
$$;

revoke execute on function
  public.my_session_list(),
  public.checkin_session(int),
  public.mark_step_done(int, text),
  public.admin_swap_sessions(int, int),
  public.admin_set_session_unlock(int, boolean, uuid)
from public, anon;

grant execute on function
  public.my_session_list(),
  public.checkin_session(int),
  public.mark_step_done(int, text),
  public.admin_swap_sessions(int, int),
  public.admin_set_session_unlock(int, boolean, uuid)
to authenticated;

-- >>>>>>>>>> migrations/20261028000005_assignments_gradebook.sql
-- =============================================================
-- 005 Phase 3: งาน การส่งงาน การตรวจงาน สมุดคะแนน นำเข้านักเรียน
-- =============================================================

-- score_only = รายการคะแนนที่นักเรียนไม่ต้องส่งงานในเว็บ (สอบ/ครูกรอกคะแนนเอง)
alter table public.assignments drop constraint if exists assignments_type_check;
alter table public.assignments
  add constraint assignments_type_check check (type in ('text', 'table', 'file', 'link', 'score_only'));

-- config ตามประเภทงาน เช่น { "columns": ["ยุค", "ความสามารถ"], "rows": 5 }
alter table public.assignments add column if not exists config jsonb not null default '{}'::jsonb;

-- คะแนนจิตพิสัยจาก XP: ได้เต็มสัดส่วน affective เมื่อมี XP ถึงค่านี้
alter table public.app_settings
  add column if not exists affective_full_xp int not null default 1000 check (affective_full_xp > 0);

create index if not exists submissions_assignment_idx on public.submissions(assignment_id);

-- -------------------------------------------------------------
-- กันนักเรียน (เขียนทับ guard เดิมจาก migration 003)
--   - ห้ามแก้คะแนน/คอมเมนต์
--   - ห้ามส่งงาน score_only หรืองานของคาบที่ยังล็อก
--   - ไฟล์แนบต้องอยู่ในโฟลเดอร์ {student_id}/{assignment_id}/ ของตัวเอง
-- -------------------------------------------------------------
create or replace function public.submissions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type    text;
  v_session int;
  v_prefix  text;
  v_path    text;
begin
  new.updated_at := now();
  if public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.score := null;
    new.feedback := null;
  else
    new.score := old.score;
    new.feedback := old.feedback;
    new.assignment_id := old.assignment_id;
    new.student_id := old.student_id;
  end if;

  select a.type, a.session_no into v_type, v_session from public.assignments a where a.id = new.assignment_id;
  if v_type is null or v_type = 'score_only' then
    raise exception 'assignment_not_submittable' using errcode = '42501';
  end if;
  if v_session is not null and not public.is_session_unlocked(v_session) then
    raise exception 'session_locked' using errcode = '42501';
  end if;

  v_prefix := new.student_id::text || '/' || new.assignment_id::text || '/';
  foreach v_path in array coalesce(new.file_paths, '{}') loop
    if left(v_path, length(v_prefix)) <> v_prefix or v_path like '%..%' then
      raise exception 'invalid_file_path' using errcode = '42501';
    end if;
  end loop;
  if cardinality(new.file_paths) > 10 then
    raise exception 'too_many_files' using errcode = '22023';
  end if;

  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    new.submitted_at := now();
  elsif tg_op = 'UPDATE' then
    new.submitted_at := old.submitted_at;
  else
    new.submitted_at := null;
  end if;
  return new;
end;
$$;

-- ส่งงานตรงเวลาครั้งแรก +30 XP (ครั้งเดียวต่องาน)
create or replace function public.submissions_award_xp()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_due timestamptz;
begin
  if new.status <> 'submitted' or new.submitted_at is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' then
    return new;
  end if;
  select due_at into v_due from public.assignments where id = new.assignment_id;
  if v_due is not null and new.submitted_at > v_due then
    return new;
  end if;
  if not exists (
    select 1 from public.xp_events
    where student_id = new.student_id and source = 'assignment' and ref_id = new.assignment_id
  ) then
    insert into public.xp_events (student_id, source, ref_id, xp) values (new.student_id, 'assignment', new.assignment_id, 30);
  end if;
  return new;
end;
$$;

drop trigger if exists submissions_award_xp on public.submissions;
create trigger submissions_award_xp
  after insert or update of status on public.submissions
  for each row execute function public.submissions_award_xp();

-- -------------------------------------------------------------
-- RPC แอดมิน: ตรวจงาน (ให้คะแนน หรือส่งคืนให้แก้)
-- -------------------------------------------------------------
create or replace function public.grade_submission(
  p_submission_id uuid,
  p_score numeric,
  p_feedback text,
  p_status text default 'graded'
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_max numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('graded', 'returned') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select a.max_score into v_max
  from public.submissions s join public.assignments a on a.id = s.assignment_id
  where s.id = p_submission_id;
  if v_max is null then
    raise exception 'submission_not_found' using errcode = '22023';
  end if;
  if p_score is not null and (p_score < 0 or p_score > v_max) then
    raise exception 'score_out_of_range' using errcode = '22023';
  end if;
  if p_status = 'graded' and p_score is null then
    raise exception 'score_required' using errcode = '22023';
  end if;
  update public.submissions
  set score = p_score, feedback = nullif(btrim(coalesce(p_feedback, '')), ''), status = p_status
  where id = p_submission_id;
end;
$$;

-- RPC แอดมิน: กรอกคะแนนตรงในสมุดคะแนน (p_score = null คือล้างคะแนน)
create or replace function public.admin_set_score(p_assignment_id uuid, p_student_id uuid, p_score numeric)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_max numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select max_score into v_max from public.assignments where id = p_assignment_id;
  if v_max is null then
    raise exception 'assignment_not_found' using errcode = '22023';
  end if;
  if p_score is not null and (p_score < 0 or p_score > v_max) then
    raise exception 'score_out_of_range' using errcode = '22023';
  end if;

  if p_score is null then
    update public.submissions
    set score = null,
        status = case when submitted_at is not null then 'submitted' else 'draft' end
    where assignment_id = p_assignment_id and student_id = p_student_id;
    return;
  end if;

  insert into public.submissions (assignment_id, student_id, score, status)
  values (p_assignment_id, p_student_id, p_score, 'graded')
  on conflict (assignment_id, student_id) do update
    set score = excluded.score, status = 'graded';
end;
$$;

-- -------------------------------------------------------------
-- RPC แอดมิน: นำเข้านักเรียน (สร้างห้องอัตโนมัติ, อัปเดตถ้ารหัสซ้ำ)
-- p_rows: [{ student_code, prefix, first_name, last_name, nickname, classroom, number }]
-- -------------------------------------------------------------
create or replace function public.admin_import_students(p_rows jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_row      jsonb;
  v_room     uuid;
  v_code     text;
  v_inserted int := 0;
  v_updated  int := 0;
  v_was_new  boolean;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_code := btrim(v_row ->> 'student_code');
    if v_code !~ '^[0-9]{3,12}$' or coalesce(btrim(v_row ->> 'first_name'), '') = '' then
      raise exception 'invalid_row: %', v_code using errcode = '22023';
    end if;

    v_room := null;
    if coalesce(btrim(v_row ->> 'classroom'), '') <> '' then
      insert into public.classrooms (name) values (btrim(v_row ->> 'classroom'))
      on conflict (name) do update set name = excluded.name
      returning id into v_room;
    end if;

    insert into public.students (student_code, prefix, first_name, last_name, nickname, classroom_id, number)
    values (
      v_code,
      coalesce(btrim(v_row ->> 'prefix'), ''),
      btrim(v_row ->> 'first_name'),
      coalesce(btrim(v_row ->> 'last_name'), ''),
      coalesce(btrim(v_row ->> 'nickname'), ''),
      v_room,
      nullif(v_row ->> 'number', '')::int
    )
    on conflict (student_code) do update
      set prefix = excluded.prefix,
          first_name = excluded.first_name,
          last_name = excluded.last_name,
          nickname = excluded.nickname,
          classroom_id = coalesce(excluded.classroom_id, public.students.classroom_id),
          number = coalesce(excluded.number, public.students.number),
          is_active = true
    returning (xmax = 0) into v_was_new;

    if v_was_new then v_inserted := v_inserted + 1; else v_updated := v_updated + 1; end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated);
end;
$$;

-- รายการคะแนนทั้งเทอม (นักเรียนเห็นชื่อ/คะแนนเต็มของทุกรายการ แม้คาบยังล็อก เพื่อคำนวณคะแนนรวมได้ถูกต้อง)
create or replace function public.my_gradebook_items()
returns table (id uuid, session_no int, title text, category text, type text, max_score numeric, due_at timestamptz, sort_order int)
language sql stable security definer
set search_path = ''
as $$
  select a.id, a.session_no, a.title, a.category, a.type, a.max_score, a.due_at, a.sort_order
  from public.assignments a
  where public.current_app_role() is not null
$$;

revoke execute on function public.my_gradebook_items() from public, anon;
grant execute on function public.my_gradebook_items() to authenticated;

revoke execute on function
  public.grade_submission(uuid, numeric, text, text),
  public.admin_set_score(uuid, uuid, numeric),
  public.admin_import_students(jsonb),
  public.submissions_award_xp()
from public, anon;

grant execute on function
  public.grade_submission(uuid, numeric, text, text),
  public.admin_set_score(uuid, uuid, numeric),
  public.admin_import_students(jsonb)
to authenticated;

-- >>>>>>>>>> migrations/20261028000006_exams.sql
-- =============================================================
-- 006 Phase 4: คลังข้อสอบ การสอบ ตรวจคำตอบฝั่งเซิร์ฟเวอร์
--
-- รูปแบบข้อมูลคำถาม (ดัชนีอ้างอิงลำดับใน choices ที่เก็บใน DB)
--   type        choices                          correct_answer            คำตอบนักเรียน
--   mcq         ["ก","ข","ค","ง"]                {"index":2}               {"index":2}
--   true_false  []                               {"value":true}            {"value":true}
--   matching    {"left":[..],"right":[..]}       {"pairs":[2,0,1]}         {"pairs":[2,0,1]}   (left[i] จับ right[pairs[i]])
--   ordering    ["ขั้น x","ขั้น y",...] (สลับแล้ว)  {"order":[1,0,2]}         {"order":[1,0,2]}   (ลำดับที่ถูกของดัชนี)
--   fill        []                               {"accept":["คำตอบ",...]}  {"text":"..."}
--   short       []                               null                      {"text":"..."}       (ครูตรวจ)
-- นักเรียนไม่มีสิทธิ์อ่านตาราง questions — ได้คำถาม (ไม่มีเฉลย) ผ่าน start_exam เท่านั้น
-- =============================================================

alter table public.exam_attempts
  add column if not exists question_order uuid[] not null default '{}',
  add column if not exists points jsonb not null default '{}'::jsonb,   -- { question_id: 0..1 | null }
  add column if not exists max_points numeric(6,2),
  add column if not exists needs_review boolean not null default false,
  add column if not exists deadline_at timestamptz,
  add column if not exists saved_at timestamptz;

create index if not exists exam_attempts_exam_idx on public.exam_attempts(exam_id);

-- ฟังก์ชันที่รันในนาม owner (เช่นตอนส่งข้อสอบ) ข้ามตัวกันของนักเรียนได้
create or replace function public.submissions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type    text;
  v_session int;
  v_prefix  text;
  v_path    text;
begin
  new.updated_at := now();
  if public.is_admin() or current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.score := null;
    new.feedback := null;
  else
    new.score := old.score;
    new.feedback := old.feedback;
    new.assignment_id := old.assignment_id;
    new.student_id := old.student_id;
  end if;

  select a.type, a.session_no into v_type, v_session from public.assignments a where a.id = new.assignment_id;
  if v_type is null or v_type = 'score_only' then
    raise exception 'assignment_not_submittable' using errcode = '42501';
  end if;
  if v_session is not null and not public.is_session_unlocked(v_session) then
    raise exception 'session_locked' using errcode = '42501';
  end if;

  v_prefix := new.student_id::text || '/' || new.assignment_id::text || '/';
  foreach v_path in array coalesce(new.file_paths, '{}') loop
    if left(v_path, length(v_prefix)) <> v_prefix or v_path like '%..%' then
      raise exception 'invalid_file_path' using errcode = '42501';
    end if;
  end loop;
  if cardinality(new.file_paths) > 10 then
    raise exception 'too_many_files' using errcode = '22023';
  end if;

  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    new.submitted_at := now();
  elsif tg_op = 'UPDATE' then
    new.submitted_at := old.submitted_at;
  else
    new.submitted_at := null;
  end if;
  return new;
end;
$$;

-- -------------------------------------------------------------
-- ตรวจคำตอบ 1 ข้อ: คืน 0..1 (ได้บางส่วนสำหรับจับคู่/เรียงลำดับ) หรือ null = รอครูตรวจ
-- -------------------------------------------------------------
create or replace function public.normalize_answer(p text)
returns text
language sql immutable
set search_path = ''
as $$
  select lower(regexp_replace(btrim(coalesce(p, '')), '\s+', '', 'g'))
$$;

create or replace function public.grade_answer(p_type text, p_correct jsonb, p_answer jsonb)
returns numeric
language plpgsql immutable
set search_path = ''
as $$
declare
  v_key  text;
  v_n    int;
  v_ok   int := 0;
  v_i    int;
  v_text text;
begin
  if p_type = 'short' then
    if p_answer is null or public.normalize_answer(p_answer ->> 'text') = '' then
      return 0;
    end if;
    return null;
  end if;
  if p_answer is null or jsonb_typeof(p_answer) <> 'object' or p_correct is null then
    return 0;
  end if;

  case p_type
    when 'mcq' then
      return case when (p_answer ->> 'index') = (p_correct ->> 'index') then 1 else 0 end;
    when 'true_false' then
      return case when jsonb_typeof(p_answer -> 'value') = 'boolean' and (p_answer -> 'value') = (p_correct -> 'value') then 1 else 0 end;
    when 'matching', 'ordering' then
      v_key := case when p_type = 'matching' then 'pairs' else 'order' end;
      v_n := coalesce(jsonb_array_length(p_correct -> v_key), 0);
      if v_n = 0 or jsonb_typeof(p_answer -> v_key) is distinct from 'array' then
        return 0;
      end if;
      for v_i in 0 .. v_n - 1 loop
        if (p_answer -> v_key ->> v_i) = (p_correct -> v_key ->> v_i) then
          v_ok := v_ok + 1;
        end if;
      end loop;
      return round(v_ok::numeric / v_n, 2);
    when 'fill' then
      v_text := public.normalize_answer(p_answer ->> 'text');
      if v_text = '' then
        return 0;
      end if;
      return case when exists (
        select 1 from jsonb_array_elements_text(coalesce(p_correct -> 'accept', '[]'::jsonb)) a
        where public.normalize_answer(a) = v_text
      ) then 1 else 0 end;
    else
      return 0;
  end case;
end;
$$;

-- -------------------------------------------------------------
-- ภายใน: ตรวจทั้งชุด + ลงสมุดคะแนน + XP (ไม่เปิดให้เรียกจาก API)
-- -------------------------------------------------------------
create or replace function public._score_attempt(p_attempt_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_att    public.exam_attempts%rowtype;
  v_exam   public.exams%rowtype;
  v_points jsonb := '{}'::jsonb;
  v_sum    numeric := 0;
  v_max    numeric := 0;
  v_review boolean := false;
  v_q      record;
  v_p      numeric;
  v_amax   numeric;
  v_best   public.exam_attempts%rowtype;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id for update;
  select * into v_exam from public.exams where id = v_att.exam_id;

  for v_q in
    select q.id, q.type, q.correct_answer
    from unnest(v_att.question_order) as o(id)
    join public.questions q on q.id = o.id
  loop
    v_max := v_max + 1;
    -- คะแนนที่ครูให้ไว้แล้ว (ข้อเขียน) คงไว้
    if v_q.type = 'short' and (v_att.points ? v_q.id::text) and jsonb_typeof(v_att.points -> v_q.id::text) = 'number' then
      v_p := (v_att.points ->> v_q.id::text)::numeric;
    else
      v_p := public.grade_answer(v_q.type, v_q.correct_answer, v_att.answers -> v_q.id::text);
    end if;
    if v_p is null then
      v_review := true;
      v_points := v_points || jsonb_build_object(v_q.id::text, null);
    else
      v_sum := v_sum + v_p;
      v_points := v_points || jsonb_build_object(v_q.id::text, v_p);
    end if;
  end loop;

  update public.exam_attempts
  set points = v_points,
      score = round(v_sum, 2),
      max_points = v_max,
      needs_review = v_review,
      submitted_at = coalesce(submitted_at, now())
  where id = p_attempt_id;

  -- ลงสมุดคะแนน: ใช้ครั้งที่ได้คะแนนสูงสุด แปลงเป็นคะแนนเต็มของรายการ
  if v_exam.assignment_id is not null then
    select max_score into v_amax from public.assignments where id = v_exam.assignment_id;
    select * into v_best from public.exam_attempts
    where exam_id = v_exam.id and student_id = v_att.student_id and submitted_at is not null and max_points > 0
    order by score / max_points desc, submitted_at asc
    limit 1;
    if v_amax is not null and v_best.id is not null then
      insert into public.submissions (assignment_id, student_id, status, score, submitted_at)
      values (v_exam.assignment_id, v_att.student_id, 'graded', round(v_best.score / v_best.max_points * v_amax, 2), v_best.submitted_at)
      on conflict (assignment_id, student_id) do update
        set score = excluded.score, status = 'graded', submitted_at = excluded.submitted_at;
    end if;
  end if;

  -- Exit ticket ได้เต็ม +20 XP (ครั้งเดียวต่อชุด)
  if v_exam.kind = 'exit_ticket' and v_max > 0 and v_sum >= v_max and not v_review
     and not exists (select 1 from public.xp_events where student_id = v_att.student_id and source = 'exit_ticket' and ref_id = v_exam.id) then
    insert into public.xp_events (student_id, source, ref_id, xp) values (v_att.student_id, 'exit_ticket', v_exam.id, 20);
  end if;
end;
$$;

-- ผลการสอบ (แสดงเฉลยเมื่อชุดสอบเปิดให้ดู)
create or replace function public._attempt_result(p_attempt_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'attempt_id', a.id,
    'exam_id', a.exam_id,
    'attempt_no', a.attempt_no,
    'score', a.score,
    'max_points', a.max_points,
    'needs_review', a.needs_review,
    'submitted_at', a.submitted_at,
    'show_answers', e.show_answers,
    'review', case when e.show_answers then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id,
        'type', q.type,
        'prompt', q.prompt,
        'choices', q.choices,
        'answer', a.answers -> q.id::text,
        'correct', q.correct_answer,
        'points', a.points -> q.id::text,
        'explanation', q.explanation
      ) order by o.ord)
      from unnest(a.question_order) with ordinality as o(id, ord)
      join public.questions q on q.id = o.id
    ), '[]'::jsonb) else null end
  )
  from public.exam_attempts a
  join public.exams e on e.id = a.exam_id
  where a.id = p_attempt_id
$$;

-- -------------------------------------------------------------
-- RPC นักเรียน
-- -------------------------------------------------------------
create or replace function public.start_exam(p_exam_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.current_student_id();
  v_exam  public.exams%rowtype;
  v_att   public.exam_attempts%rowtype;
  v_count int;
  v_order uuid[];
  v_deadline timestamptz;
begin
  if v_sid is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  select * into v_exam from public.exams where id = p_exam_id;
  if not found then
    raise exception 'exam_not_found' using errcode = '22023';
  end if;
  if v_exam.session_no is not null and not public.is_session_unlocked(v_exam.session_no) then
    raise exception 'exam_locked' using errcode = '42501';
  end if;
  if v_exam.opens_at is not null and now() < v_exam.opens_at then
    raise exception 'exam_not_open' using errcode = '42501';
  end if;

  -- ทำต่อจากครั้งที่ค้างไว้ (เน็ตหลุด/รีเฟรช) ถ้ายังไม่หมดเวลา
  select * into v_att from public.exam_attempts
  where exam_id = p_exam_id and student_id = v_sid and submitted_at is null
  order by started_at desc limit 1;
  if found and v_att.deadline_at is not null and now() > v_att.deadline_at + interval '30 seconds' then
    perform public._score_attempt(v_att.id);
    v_att := null;
  end if;

  if v_att.id is null then
    if v_exam.closes_at is not null and now() > v_exam.closes_at then
      raise exception 'exam_closed' using errcode = '42501';
    end if;
    select count(*) into v_count from public.exam_attempts where exam_id = p_exam_id and student_id = v_sid;
    if v_count >= v_exam.max_attempts then
      -- ทำครบแล้ว: คืนผลครั้งล่าสุด (ไม่ raise เพื่อให้การส่งอัตโนมัติด้านบนถูกบันทึก)
      return jsonb_build_object('finished', true, 'result', (
        select public._attempt_result(a.id) from public.exam_attempts a
        where a.exam_id = p_exam_id and a.student_id = v_sid and a.submitted_at is not null
        order by a.submitted_at desc limit 1
      ));
    end if;
    if v_exam.shuffle then
      select array_agg(q order by random()) into v_order from unnest(v_exam.question_ids) q;
    else
      v_order := v_exam.question_ids;
    end if;
    v_deadline := case when v_exam.duration_min is null then v_exam.closes_at
                       else least(now() + make_interval(mins => v_exam.duration_min), coalesce(v_exam.closes_at, 'infinity'::timestamptz)) end;
    insert into public.exam_attempts (exam_id, student_id, attempt_no, question_order, deadline_at)
    values (p_exam_id, v_sid, v_count + 1, coalesce(v_order, '{}'), v_deadline)
    returning * into v_att;
  end if;

  return jsonb_build_object(
    'attempt_id', v_att.id,
    'attempt_no', v_att.attempt_no,
    'started_at', v_att.started_at,
    'deadline_at', v_att.deadline_at,
    'server_now', now(),
    'answers', v_att.answers,
    'tab_switches', v_att.tab_switches,
    'exam', jsonb_build_object(
      'id', v_exam.id, 'title', v_exam.title, 'kind', v_exam.kind,
      'shuffle_choices', v_exam.shuffle_choices, 'require_fullscreen', v_exam.require_fullscreen
    ),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'type', q.type, 'prompt', q.prompt, 'choices', q.choices) order by o.ord)
      from unnest(v_att.question_order) with ordinality as o(id, ord)
      join public.questions q on q.id = o.id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.save_exam_answer(p_attempt_id uuid, p_question_id uuid, p_answer jsonb)
returns timestamptz
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_att public.exam_attempts%rowtype;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id for update;
  if not found or v_att.student_id is distinct from public.current_student_id() then
    raise exception 'attempt_not_found' using errcode = '42501';
  end if;
  if v_att.submitted_at is not null then
    raise exception 'already_submitted' using errcode = '42501';
  end if;
  if v_att.deadline_at is not null and now() > v_att.deadline_at + interval '30 seconds' then
    raise exception 'time_up' using errcode = '42501';
  end if;
  if not (p_question_id = any(v_att.question_order)) then
    raise exception 'question_not_in_exam' using errcode = '22023';
  end if;
  if length(coalesce(p_answer, 'null'::jsonb)::text) > 5000 then
    raise exception 'answer_too_long' using errcode = '22023';
  end if;
  update public.exam_attempts
  set answers = answers || jsonb_build_object(p_question_id::text, p_answer), saved_at = now()
  where id = p_attempt_id;
  return now();
end;
$$;

create or replace function public.record_tab_switch(p_attempt_id uuid)
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  update public.exam_attempts
  set tab_switches = tab_switches + 1
  where id = p_attempt_id and student_id = public.current_student_id() and submitted_at is null
  returning tab_switches into v_n;
  return coalesce(v_n, 0);
end;
$$;

create or replace function public.submit_exam(p_attempt_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_att public.exam_attempts%rowtype;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id;
  if not found or v_att.student_id is distinct from public.current_student_id() then
    raise exception 'attempt_not_found' using errcode = '42501';
  end if;
  if v_att.submitted_at is null then
    perform public._score_attempt(p_attempt_id);
  end if;
  return public._attempt_result(p_attempt_id);
end;
$$;

create or replace function public.exam_result(p_attempt_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_att public.exam_attempts%rowtype;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id;
  if not found or v_att.submitted_at is null
     or (v_att.student_id is distinct from public.current_student_id() and not public.is_admin()) then
    raise exception 'attempt_not_found' using errcode = '42501';
  end if;
  return public._attempt_result(p_attempt_id);
end;
$$;

-- -------------------------------------------------------------
-- RPC แอดมิน
-- -------------------------------------------------------------
-- ให้คะแนนข้อเขียน (0..1 ของข้อ) แล้วคำนวณคะแนนรวมใหม่
create or replace function public.admin_grade_exam_answer(p_attempt_id uuid, p_question_id uuid, p_points numeric)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_points < 0 or p_points > 1 then
    raise exception 'points_out_of_range' using errcode = '22023';
  end if;
  update public.exam_attempts
  set points = points || jsonb_build_object(p_question_id::text, p_points)
  where id = p_attempt_id and submitted_at is not null and p_question_id = any(question_order);
  if not found then
    raise exception 'attempt_not_found' using errcode = '22023';
  end if;
  perform public._score_attempt(p_attempt_id);
  return public._attempt_result(p_attempt_id);
end;
$$;

-- ตรวจใหม่ทั้งชุด (หลังครูแก้เฉลย)
create or replace function public.admin_rescore_exam(p_exam_id uuid)
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_n  int := 0;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for v_id in select id from public.exam_attempts where exam_id = p_exam_id and submitted_at is not null loop
    perform public._score_attempt(v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke execute on function
  public.normalize_answer(text),
  public.grade_answer(text, jsonb, jsonb),
  public._score_attempt(uuid),
  public._attempt_result(uuid),
  public.start_exam(uuid),
  public.save_exam_answer(uuid, uuid, jsonb),
  public.record_tab_switch(uuid),
  public.submit_exam(uuid),
  public.exam_result(uuid),
  public.admin_grade_exam_answer(uuid, uuid, numeric),
  public.admin_rescore_exam(uuid)
from public, anon, authenticated;

grant execute on function
  public.start_exam(uuid),
  public.save_exam_answer(uuid, uuid, jsonb),
  public.record_tab_switch(uuid),
  public.submit_exam(uuid),
  public.exam_result(uuid),
  public.admin_grade_exam_answer(uuid, uuid, numeric),
  public.admin_rescore_exam(uuid)
to authenticated;

-- >>>>>>>>>> migrations/20261028000007_games_gamification.sql
-- =============================================================
-- 007 Phase 5: เกม XP เหรียญ ลีดเดอร์บอร์ด
-- =============================================================

create index if not exists game_plays_game_idx on public.game_plays(game_id);

-- -------------------------------------------------------------
-- เหรียญ: ตรวจกฎทุกเหรียญที่ยังไม่ได้ แล้วมอบให้ (คืนรายการเหรียญใหม่)
-- rule:
--   {"kind":"game_score","slug":"...","min_pct":80}
--   {"kind":"submission_session","session_no":13}
--   {"kind":"unit_complete"}            ส่งงานครบทุกชิ้นของหน่วยใดหน่วยหนึ่ง
--   {"kind":"attendance","count":5}
-- -------------------------------------------------------------
create or replace function public._award_badges(p_student_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_b    public.badges%rowtype;
  v_ok   boolean;
  v_new  jsonb := '[]'::jsonb;
begin
  for v_b in
    select b.* from public.badges b
    where not exists (select 1 from public.student_badges sb where sb.student_id = p_student_id and sb.badge_id = b.id)
  loop
    v_ok := case v_b.rule ->> 'kind'
      when 'game_score' then exists (
        select 1 from public.game_plays gp join public.games g on g.id = gp.game_id
        where gp.student_id = p_student_id and g.slug = v_b.rule ->> 'slug'
          and gp.score * 100 >= coalesce((v_b.rule ->> 'min_pct')::numeric, 80) * g.max_score)
      when 'submission_session' then exists (
        select 1 from public.submissions s join public.assignments a on a.id = s.assignment_id
        where s.student_id = p_student_id and a.session_no = (v_b.rule ->> 'session_no')::int
          and s.status in ('submitted', 'graded'))
      when 'unit_complete' then exists (
        select 1 from public.units u
        where exists (select 1 from public.assignments a where a.unit_id = u.id and a.type <> 'score_only')
          and not exists (
            select 1 from public.assignments a
            where a.unit_id = u.id and a.type <> 'score_only'
              and not exists (
                select 1 from public.submissions s
                where s.assignment_id = a.id and s.student_id = p_student_id and s.status in ('submitted', 'graded'))))
      when 'attendance' then (
        select count(*) from public.attendance at
        where at.student_id = p_student_id and at.status in ('present', 'late')) >= coalesce((v_b.rule ->> 'count')::int, 5)
      else false
    end;
    if v_ok then
      insert into public.student_badges (student_id, badge_id) values (p_student_id, v_b.id) on conflict do nothing;
      v_new := v_new || jsonb_build_object('code', v_b.code, 'name', v_b.name, 'icon', v_b.icon);
    end if;
  end loop;
  return v_new;
end;
$$;

create or replace function public._badges_after_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public._award_badges(new.student_id);
  return new;
end;
$$;

drop trigger if exists submissions_badges on public.submissions;
create trigger submissions_badges after insert or update of status on public.submissions
  for each row execute function public._badges_after_change();
drop trigger if exists attendance_badges on public.attendance;
create trigger attendance_badges after insert or update of status on public.attendance
  for each row execute function public._badges_after_change();

-- -------------------------------------------------------------
-- ส่งผลเกม (กันโกง XP)
--   - คะแนน 0..max_score และเวลาเล่น >= min_duration_sec
--   - เกมต้องอยู่ในคาบที่ปลดล็อก (ถ้าเกมผูกกับคาบ)
--   - XP เต็มครั้งแรก ครั้งต่อไป 20% · วันละ 3 รอบต่อเกมที่ได้ XP (รอบที่เกินเล่นได้แต่ไม่ได้ XP)
--   - กันส่งรัว: ห่างกันอย่างน้อย 5 วินาที
-- -------------------------------------------------------------
create or replace function public.submit_game_result(p_slug text, p_score int, p_duration_sec int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid    uuid := public.current_student_id();
  v_game   public.games%rowtype;
  v_today  int;
  v_first  boolean;
  v_full   int;
  v_xp     int;
  v_play   uuid;
  v_best   int;
  v_day_start timestamptz := (date_trunc('day', now() at time zone 'Asia/Bangkok')) at time zone 'Asia/Bangkok';
begin
  if v_sid is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  select * into v_game from public.games where slug = p_slug and is_active;
  if not found then
    raise exception 'game_not_found' using errcode = '22023';
  end if;
  if exists (select 1 from public.class_sessions where game_slug = p_slug)
     and not exists (select 1 from public.class_sessions cs where cs.game_slug = p_slug and public.is_session_unlocked(cs.session_no)) then
    raise exception 'game_locked' using errcode = '42501';
  end if;
  if p_score is null or p_score < 0 or p_score > v_game.max_score then
    raise exception 'invalid_score' using errcode = '22023';
  end if;
  if p_duration_sec is null or p_duration_sec < v_game.min_duration_sec or p_duration_sec > 7200 then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.game_plays
    where student_id = v_sid and game_id = v_game.id and played_at > now() - interval '5 seconds'
  ) then
    raise exception 'too_fast' using errcode = '42501';
  end if;

  select count(*) into v_today from public.game_plays
  where student_id = v_sid and game_id = v_game.id and played_at >= v_day_start;
  v_first := not exists (select 1 from public.game_plays where student_id = v_sid and game_id = v_game.id);
  v_full := round(v_game.max_xp::numeric * p_score / v_game.max_score);
  v_xp := case when v_today >= 3 then 0 when v_first then v_full else round(v_full * 0.2) end;

  insert into public.game_plays (game_id, student_id, score, duration_sec, xp_earned)
  values (v_game.id, v_sid, p_score, p_duration_sec, v_xp)
  returning id into v_play;
  if v_xp > 0 then
    insert into public.xp_events (student_id, source, ref_id, xp) values (v_sid, 'game', v_play, v_xp);
  end if;
  select max(score) into v_best from public.game_plays where student_id = v_sid and game_id = v_game.id;

  return jsonb_build_object(
    'xp', v_xp,
    'first_play', v_first,
    'plays_today', v_today + 1,
    'daily_limit', 3,
    'capped', v_today >= 3,
    'best_score', v_best,
    'new_badges', public._award_badges(v_sid)
  );
end;
$$;

-- เกมของฉัน: เปิดแล้วหรือยัง สถิติการเล่น
create or replace function public.my_games()
returns table (
  slug text, title text, description text, unit_no int, max_xp int, is_unlocked boolean,
  session_nos int[], plays int, best_score int, plays_today int
)
language sql stable security definer
set search_path = ''
as $$
  select
    g.slug, g.title, g.description, u.no, g.max_xp,
    public.is_admin()
      or not exists (select 1 from public.class_sessions cs where cs.game_slug = g.slug)
      or exists (select 1 from public.class_sessions cs where cs.game_slug = g.slug and public.is_session_unlocked(cs.session_no)),
    coalesce((select array_agg(cs.session_no order by cs.session_no) from public.class_sessions cs where cs.game_slug = g.slug), '{}'),
    (select count(*)::int from public.game_plays gp where gp.game_id = g.id and gp.student_id = public.current_student_id()),
    (select max(gp.score) from public.game_plays gp where gp.game_id = g.id and gp.student_id = public.current_student_id()),
    (select count(*)::int from public.game_plays gp where gp.game_id = g.id and gp.student_id = public.current_student_id()
       and gp.played_at >= (date_trunc('day', now() at time zone 'Asia/Bangkok')) at time zone 'Asia/Bangkok')
  from public.games g
  left join public.units u on u.id = g.unit_id
  where g.is_active and public.current_app_role() is not null
  order by coalesce((select min(cs.session_no) from public.class_sessions cs where cs.game_slug = g.slug), 99), g.title
$$;

-- -------------------------------------------------------------
-- ลีดเดอร์บอร์ด (แสดงเฉพาะชื่อเล่น ห้อง และ XP)
--   p_scope = 'class' (ห้องตัวเอง) | 'all'
--   app_settings.leaderboard_mode: all | top10 (แสดง 10 อันดับ + แถวของฉัน) | hidden (เฉพาะครู)
-- -------------------------------------------------------------
create or replace function public.leaderboard(p_scope text default 'class', p_classroom_id uuid default null)
returns table (rank int, nickname text, avatar text, classroom_name text, xp int, is_me boolean)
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
    select s.id, coalesce(nullif(s.nickname, ''), s.first_name) as nick, s.avatar, c.name as room,
           coalesce((select sum(e.xp) from public.xp_events e where e.student_id = s.id), 0)::int as total
    from public.students s
    left join public.classrooms c on c.id = s.classroom_id
    where s.is_active and (v_room is null or s.classroom_id = v_room)
  ), ranked as (
    select (rank() over (order by t.total desc))::int as r, t.* from totals t
  )
  select r.r, r.nick, r.avatar, r.room, r.total, r.id = v_me
  from ranked r
  where v_admin or v_mode <> 'top10' or r.r <= 10 or r.id = v_me
  order by r.r, r.nick;
end;
$$;

-- สัญญาณให้หน้าลีดเดอร์บอร์ดโหลดใหม่ (Realtime) — แถวเดียว ไม่มีข้อมูลส่วนตัว
create table if not exists public.leaderboard_ticks (
  id int primary key default 1 check (id = 1),
  updated_at timestamptz not null default now()
);
insert into public.leaderboard_ticks (id) values (1) on conflict do nothing;
alter table public.leaderboard_ticks enable row level security;
revoke all on public.leaderboard_ticks from anon;
create policy leaderboard_ticks_read on public.leaderboard_ticks for select to authenticated using (true);

create or replace function public._tick_leaderboard()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.leaderboard_ticks set updated_at = now() where id = 1;
  return null;
end;
$$;
drop trigger if exists xp_events_tick on public.xp_events;
create trigger xp_events_tick after insert or delete on public.xp_events
  for each statement execute function public._tick_leaderboard();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.leaderboard_ticks;
  end if;
end $$;

-- เลือกอวาตาร์
create or replace function public.set_my_avatar(p_avatar text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if public.current_student_id() is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  if p_avatar not in ('non', 'namwan', 'doctor', 'robot', 'cat', 'owl') then
    raise exception 'invalid_avatar' using errcode = '22023';
  end if;
  update public.students set avatar = p_avatar where id = public.current_student_id();
end;
$$;

revoke execute on function
  public._award_badges(uuid),
  public._badges_after_change(),
  public._tick_leaderboard(),
  public.submit_game_result(text, int, int),
  public.my_games(),
  public.leaderboard(text, uuid),
  public.set_my_avatar(text)
from public, anon, authenticated;

grant execute on function
  public.submit_game_result(text, int, int),
  public.my_games(),
  public.leaderboard(text, uuid),
  public.set_my_avatar(text)
to authenticated;

-- >>>>>>>>>> migrations/20261028000008_polish.sql
-- =============================================================
-- 008 Phase 6: เก็บงาน
--   - ครูลบผลสอบ (ให้สอบใหม่) แล้วคะแนนในสมุดคะแนนคำนวณใหม่ทันที
--   - index สำหรับหน้าแดชบอร์ด/สมุดคะแนน
-- =============================================================

create or replace function public._sync_exam_score_after_delete()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_assignment uuid;
  v_amax       numeric;
  v_best       public.exam_attempts%rowtype;
begin
  select assignment_id into v_assignment from public.exams where id = old.exam_id;
  if v_assignment is null then
    return old;
  end if;
  select max_score into v_amax from public.assignments where id = v_assignment;
  select * into v_best from public.exam_attempts
  where exam_id = old.exam_id and student_id = old.student_id and submitted_at is not null and max_points > 0
  order by score / max_points desc, submitted_at asc
  limit 1;

  if v_best.id is null then
    -- ไม่เหลือผลสอบ: ล้างคะแนนรายการนี้ (นักเรียนต้องสอบใหม่)
    delete from public.submissions where assignment_id = v_assignment and student_id = old.student_id;
  else
    update public.submissions
    set score = round(v_best.score / v_best.max_points * v_amax, 2), status = 'graded', submitted_at = v_best.submitted_at
    where assignment_id = v_assignment and student_id = old.student_id;
  end if;
  return old;
end;
$$;

drop trigger if exists exam_attempts_sync_delete on public.exam_attempts;
create trigger exam_attempts_sync_delete after delete on public.exam_attempts
  for each row execute function public._sync_exam_score_after_delete();

revoke execute on function public._sync_exam_score_after_delete() from public, anon, authenticated;

create index if not exists submissions_status_idx on public.submissions(status);
create index if not exists exam_attempts_review_idx on public.exam_attempts(needs_review) where needs_review;
create index if not exists attendance_session_idx on public.attendance(session_no);

-- >>>>>>>>>> migrations/20261028000009_dbquest_schema.sql
-- =============================================================
-- 009 DB Quest (ม.5): แยกวิชาตามห้องเรียน + ตารางของ DB Quest
--   * ใช้ระบบล็อกอินเดิม (login_with_code / sessions / students) ร่วมกับเว็บ ม.3
--   * ห้องเรียนบอกว่านักเรียนเรียนวิชาไหน: classrooms.course
--   * ตาราง DB Quest ทุกตารางขึ้นต้น dbq_ เปิด RLS และ "ไม่มี policy"
--     => anon/authenticated อ่าน-เขียนตรงไม่ได้เลย ต้องผ่าน RPC (SECURITY DEFINER) เท่านั้น
-- =============================================================

-- ---------- วิชาของห้องเรียน ----------
alter table public.classrooms
  add column course text not null default 'design_m3'
  check (course in ('design_m3', 'dbquest_m5'));

-- ห้องที่ถูกสร้างอัตโนมัติตอนนำเข้ารายชื่อ (ไม่ได้ระบุวิชา): ชื่อขึ้นต้น "ม.5" => DB Quest
create or replace function public.classrooms_guess_course()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.course = 'design_m3' and new.name like 'ม.5%' then
    new.course := 'dbquest_m5';
  end if;
  return new;
end;
$$;

create trigger classrooms_guess_course
  before insert on public.classrooms
  for each row execute function public.classrooms_guess_course();

-- เผื่อฟีเจอร์ PIN 4 หลักของนักเรียน (ปิดไว้เป็นค่าเริ่มต้นใน dbq_settings.pin_enabled)
alter table public.students add column pin_hash text;

-- ข้อมูลนักเรียนที่ส่งให้ client: เพิ่ม course (หน้าเว็บใช้เลือกว่าจะพาไปเว็บไหน)
create or replace function public.student_profile_json(p_student_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', st.id,
    'student_code', st.student_code,
    'prefix', st.prefix,
    'first_name', st.first_name,
    'last_name', st.last_name,
    'nickname', st.nickname,
    'number', st.number,
    'avatar', st.avatar,
    'classroom_id', st.classroom_id,
    'classroom_name', c.name,
    'course', coalesce(c.course, 'design_m3')
  )
  from public.students st
  left join public.classrooms c on c.id = st.classroom_id
  where st.id = p_student_id
$$;

-- เปิดคาบของเว็บ ม.3 "ทุกห้อง" = เฉพาะห้อง ม.3 (ไม่ไปเปิดให้ห้อง DB Quest)
create or replace function public.admin_set_session_unlock(p_session_no int, p_unlocked boolean, p_classroom_id uuid default null)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.classroom_session_unlocks (classroom_id, session_no, is_unlocked, unlocked_at)
  select c.id, p_session_no, p_unlocked, case when p_unlocked then now() end
  from public.classrooms c
  where (p_classroom_id is null and c.course = 'design_m3') or c.id = p_classroom_id
  on conflict (classroom_id, session_no) do update
    set is_unlocked = excluded.is_unlocked,
        unlocked_at = case
          when excluded.is_unlocked and public.classroom_session_unlocks.is_unlocked
            then public.classroom_session_unlocks.unlocked_at
          when excluded.is_unlocked then now()
          else public.classroom_session_unlocks.unlocked_at
        end;
end;
$$;

-- ---------- ตั้งค่า DB Quest (key/value) ----------
create table public.dbq_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.dbq_settings (key, value) values
  -- คะแนนรายวิชา 100 (เก็บ 70 : สอบ 30)
  ('score_weights', '{"worksheet":25,"unit_quiz":15,"game":10,"project":15,"attendance":5,"midterm":10,"final":20}'),
  ('leaderboard_enabled', 'true'),
  ('pin_enabled', 'false'),
  -- คาบถัดไปเปิดเมื่อทำคาบก่อนหน้าครบกี่ %
  ('unlock_threshold_pct', '80')
on conflict (key) do nothing;

-- ---------- คาบเรียน (metadata อ้างอิงไฟล์เนื้อหาใน src/content/units) ----------
create table public.dbq_lessons (
  session_no          int primary key check (session_no between 1 and 20),
  unit_no             int check (unit_no between 1 and 7),
  kind                text not null default 'lesson' check (kind in ('lesson', 'midterm', 'project', 'final')),
  title               text not null,
  is_unlocked_default boolean not null default false
);

create table public.dbq_classroom_unlocks (
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  session_no   int  not null references public.dbq_lessons(session_no) on delete cascade,
  unlocked_at  timestamptz not null default now(),
  primary key (classroom_id, session_no)
);

-- step: warmup | lesson | practice | game | worksheet | wrapup (หรือ "lesson:card-3" สำหรับขั้นย่อย)
create table public.dbq_progress (
  student_id   uuid not null references public.students(id) on delete cascade,
  session_no   int  not null references public.dbq_lessons(session_no) on delete cascade,
  step         text not null check (length(step) between 1 and 64),
  data         jsonb not null default '{}'::jsonb,
  completed_at timestamptz not null default now(),
  primary key (student_id, session_no, step)
);

-- ---------- งาน / ใบงาน ----------
create table public.dbq_assignments (
  id         uuid primary key default gen_random_uuid(),
  item_id    text not null unique,                 -- รหัสอ้างอิงใน src/content และ answer_keys เช่น "ws-u1"
  session_no int references public.dbq_lessons(session_no) on delete set null,
  title      text not null,
  max_score  numeric(6,2) not null default 10 check (max_score > 0),
  due_at     timestamptz,
  type       text not null check (type in ('text', 'file', 'er', 'sql')),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.dbq_submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.dbq_assignments(id) on delete cascade,
  student_id    uuid not null references public.students(id) on delete cascade,
  content       jsonb not null default '{}'::jsonb,
  file_url      text,
  score         numeric(6,2),
  feedback      text,
  submitted_at  timestamptz not null default now(),
  graded_at     timestamptz,
  unique (assignment_id, student_id)
);
create index dbq_submissions_student_idx on public.dbq_submissions(student_id);

-- ---------- ข้อสอบ ----------
create table public.dbq_quizzes (
  id               uuid primary key default gen_random_uuid(),
  unit_no          int check (unit_no between 1 and 7),
  kind             text not null check (kind in ('unit', 'midterm', 'final')),
  title            text not null,
  max_score        numeric(6,2) not null default 10 check (max_score > 0),
  question_count   int not null default 10 check (question_count > 0),
  time_limit_min   int check (time_limit_min > 0),
  opens_at         timestamptz,
  closes_at        timestamptz,
  attempts_allowed int not null default 1 check (attempts_allowed between 1 and 10),
  created_at       timestamptz not null default now(),
  check ((kind = 'unit') = (unit_no is not null))
);

-- โจทย์ข้อสอบ (ไม่มีเฉลย — เฉลยอยู่ใน dbq_answer_keys) ส่งให้นักเรียนผ่าน RPC ตอนเริ่มสอบเท่านั้น
create table public.dbq_quiz_questions (
  id           text primary key,                   -- เช่น "q-u1-01"
  unit_no      int not null check (unit_no between 1 and 7),
  objective_no int not null check (objective_no between 1 and 8),
  type         text not null check (type in ('mcq', 'match', 'order', 'sql')),
  prompt       jsonb not null,                     -- { text, choices?, pairs?, items?, schema? }
  points       numeric(5,2) not null default 1 check (points > 0),
  is_active    boolean not null default true
);
create index dbq_quiz_questions_unit_idx on public.dbq_quiz_questions(unit_no);

create table public.dbq_quiz_attempts (
  id               uuid primary key default gen_random_uuid(),
  quiz_id          uuid not null references public.dbq_quizzes(id) on delete cascade,
  student_id       uuid not null references public.students(id) on delete cascade,
  attempt_no       int not null default 1,
  question_ids     text[] not null default '{}',   -- ลำดับข้อที่สุ่มให้คนนี้
  answers          jsonb not null default '{}'::jsonb,
  score            numeric(6,2),
  objective_scores jsonb,
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  unique (quiz_id, student_id, attempt_no)
);

-- ---------- เกม / XP / เหรียญ ----------
create table public.dbq_game_scores (
  id         uuid primary key default gen_random_uuid(),
  game_key   text not null,
  unit_no    int check (unit_no between 1 and 7),
  student_id uuid not null references public.students(id) on delete cascade,
  score      int not null check (score between 0 and 100),
  stars      int not null default 0 check (stars between 0 and 3),
  xp         int not null default 0 check (xp >= 0),
  played_at  timestamptz not null default now()
);
create index dbq_game_scores_student_idx on public.dbq_game_scores(student_id, game_key);

create table public.dbq_xp_events (
  id         bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  source     text not null,                        -- เช่น "step:3:lesson", "game:memory-match", "badge:..."
  amount     int not null,
  created_at timestamptz not null default now()
);
create index dbq_xp_events_student_idx on public.dbq_xp_events(student_id);

create table public.dbq_badges (
  key         text primary key,
  name        text not null,
  description text not null,
  icon        text not null default '🏅',
  sort_order  int not null default 0
);

create table public.dbq_student_badges (
  student_id uuid not null references public.students(id) on delete cascade,
  badge_key  text not null references public.dbq_badges(key) on delete cascade,
  earned_at  timestamptz not null default now(),
  primary key (student_id, badge_key)
);

-- ---------- RLS: เปิดทุกตาราง ไม่มี policy + ถอนสิทธิ์ตรง ----------
do $$
declare t text;
begin
  foreach t in array array[
    'dbq_settings', 'dbq_lessons', 'dbq_classroom_unlocks', 'dbq_progress',
    'dbq_assignments', 'dbq_submissions', 'dbq_quizzes', 'dbq_quiz_questions', 'dbq_quiz_attempts',
    'dbq_game_scores', 'dbq_xp_events', 'dbq_badges', 'dbq_student_badges'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- ฟังก์ชันช่วย ----------
-- นักเรียน DB Quest ที่ล็อกอินอยู่ (null ถ้าไม่ใช่นักเรียนห้อง dbquest_m5)
create or replace function public.dbq_student_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select st.id
  from public.students st
  join public.classrooms c on c.id = st.classroom_id
  where st.id = public.current_student_id() and c.course = 'dbquest_m5'
$$;

-- ใช้ต้น RPC: ต้องเป็นนักเรียน DB Quest หรือครู
create or replace function public.dbq_require_member()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() and public.dbq_student_id() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.dbq_require_admin()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- ---------- RPC ----------
-- ข้อมูลตัวเองใน DB Quest: โปรไฟล์ + XP รวม + เหรียญ + ตั้งค่าที่นักเรียนเห็นได้
create or replace function public.dbq_me()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.dbq_student_id();
begin
  perform public.dbq_require_member();
  return jsonb_build_object(
    'role', public.current_app_role(),
    'student', case when v_sid is null then null else public.student_profile_json(v_sid) end,
    'xp', coalesce((select sum(amount) from public.dbq_xp_events where student_id = v_sid), 0),
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object('key', b.key, 'name', b.name, 'icon', b.icon, 'earned_at', sb.earned_at) order by sb.earned_at)
      from public.dbq_student_badges sb join public.dbq_badges b on b.key = sb.badge_key
      where sb.student_id = v_sid
    ), '[]'::jsonb),
    'settings', jsonb_build_object(
      'leaderboard_enabled', coalesce((select value from public.dbq_settings where key = 'leaderboard_enabled'), 'true'::jsonb),
      'unlock_threshold_pct', coalesce((select value from public.dbq_settings where key = 'unlock_threshold_pct'), '80'::jsonb)
    )
  );
end;
$$;

-- ครู: อ่าน/แก้ตั้งค่า DB Quest ทั้งหมด
create or replace function public.dbq_admin_get_settings()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  return coalesce((select jsonb_object_agg(key, value) from public.dbq_settings), '{}'::jsonb);
end;
$$;

create or replace function public.dbq_admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  if p_key not in ('score_weights', 'leaderboard_enabled', 'pin_enabled', 'unlock_threshold_pct') then
    raise exception 'unknown setting %', p_key using errcode = '22023';
  end if;
  insert into public.dbq_settings (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

-- ฟังก์ชันช่วย (dbq_student_id, dbq_require_*) ใช้ภายใน RPC เท่านั้น ไม่ grant ให้ client
revoke execute on function
  public.dbq_student_id(),
  public.dbq_require_member(),
  public.dbq_require_admin(),
  public.dbq_me(),
  public.dbq_admin_get_settings(),
  public.dbq_admin_set_setting(text, jsonb)
from public, anon;

revoke execute on function
  public.dbq_student_id(),
  public.dbq_require_member(),
  public.dbq_require_admin()
from authenticated;

grant execute on function
  public.dbq_me(),
  public.dbq_admin_get_settings(),
  public.dbq_admin_set_setting(text, jsonb)
to authenticated;

-- >>>>>>>>>> migrations/20261028000010_dbquest_lessons.sql
-- =============================================================
-- 010 DB Quest: คาบเรียน 6 ขั้น, ปลดล็อก, progress, XP, เฉลย (answer_keys)
--   * เฉลยอยู่ใน dbq_answer_keys เท่านั้น — ไม่มี policy, ไม่มี grant
--   * นักเรียนตรวจคำตอบผ่าน dbq_check_answer ได้แค่ {correct, score, hint}
--   * dbq_get_answer_key คืนเฉลยเฉพาะครู; คนอื่นเรียก = บันทึก log + คืน error
-- =============================================================

alter table public.dbq_lessons add column game_key text;

-- XP แต่ละแหล่งได้ครั้งเดียว (กันกดซ้ำ/เรียกซ้ำ)
create unique index dbq_xp_events_source_uniq on public.dbq_xp_events(student_id, source);

create table public.dbq_answer_keys (
  item_id       text primary key check (item_id ~ '^[a-z0-9-]{1,64}$'),
  item_type     text not null check (item_type in ('check', 'practice', 'game', 'worksheet', 'quiz', 'project')),
  grade_type    text not null check (grade_type in ('mcq', 'multi', 'fill', 'order', 'match', 'classify', 'sql', 'rubric')),
  unit_no       int check (unit_no between 1 and 7),
  session_no    int references public.dbq_lessons(session_no) on delete set null,
  answer        jsonb not null default '{}'::jsonb,
  explanation   text not null default '',
  hint          text not null default '',           -- คำใบ้ชี้แนวคิด (ห้ามบอกคำตอบ) แสดงให้นักเรียนเมื่อตอบผิด
  rubric        jsonb,
  teacher_notes text not null default '',
  updated_at    timestamptz not null default now()
);
create index dbq_answer_keys_session_idx on public.dbq_answer_keys(session_no, item_type);

create table public.dbq_item_attempts (
  student_id       uuid not null references public.students(id) on delete cascade,
  item_id          text not null references public.dbq_answer_keys(item_id) on delete cascade,
  attempts         int not null default 0,
  correct          boolean not null default false,
  first_correct_at timestamptz,
  last_response    jsonb,
  last_at          timestamptz not null default now(),
  primary key (student_id, item_id)
);

create table public.dbq_security_log (
  id         bigint generated always as identity primary key,
  auth_uid   uuid,
  student_id uuid,
  action     text not null,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['dbq_answer_keys', 'dbq_item_attempts', 'dbq_security_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- ตรวจคำตอบ ----------
-- mcq {choice} | multi {choices[]} | fill {accept[]} vs {text} | order {order[]} | match/classify {pairs{}}
create or replace function public.dbq_grade(p_type text, p_answer jsonb, p_resp jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $$
begin
  case p_type
    when 'mcq' then
      return (p_resp ->> 'choice')::int = (p_answer ->> 'choice')::int;
    when 'multi' then
      return (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(p_resp -> 'choices') x)
           = (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(p_answer -> 'choices') x);
    when 'fill' then
      return length(public.normalize_answer(p_resp ->> 'text')) > 0 and exists (
        select 1 from jsonb_array_elements_text(p_answer -> 'accept') a
        where public.normalize_answer(a) = public.normalize_answer(p_resp ->> 'text')
      );
    when 'order' then
      return jsonb_typeof(p_resp -> 'order') = 'array' and p_resp -> 'order' = p_answer -> 'order';
    when 'match', 'classify' then
      return jsonb_typeof(p_resp -> 'pairs') = 'object' and p_resp -> 'pairs' = p_answer -> 'pairs';
    else
      return false;
  end case;
exception when others then
  return false;
end;
$$;

-- ---------- ความก้าวหน้า ----------
-- ขั้นที่ต้องทำในคาบนี้ (ไม่มีแบบฝึก/เกม/ใบงาน ก็ไม่นับขั้นนั้น)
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
    'wrapup'
  ], null) end
  from public.dbq_lessons l
  where l.session_no = p_session
$$;

create or replace function public.dbq_session_pct(p_student uuid, p_session int)
returns int
language sql stable security definer
set search_path = ''
as $$
  with s as (select public.dbq_applicable_steps(p_session) as steps)
  select case when cardinality(s.steps) = 0 then null else
    (100 * (select count(*) from public.dbq_progress p
            where p.student_id = p_student and p.session_no = p_session and p.step = any (s.steps))
     / cardinality(s.steps))::int
  end
  from s
$$;

-- คาบนี้เปิดให้นักเรียนคนนี้หรือยัง: เปิดตั้งต้น / ครูปลดล็อกให้ห้อง / คาบเนื้อหาก่อนหน้าทำครบตามเกณฑ์
create or replace function public.dbq_is_session_open(p_student uuid, p_session int)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_prev int;
  v_thr  numeric;
begin
  if exists (select 1 from public.dbq_lessons where session_no = p_session and is_unlocked_default) then
    return true;
  end if;
  if exists (
    select 1 from public.dbq_classroom_unlocks u
    join public.students st on st.classroom_id = u.classroom_id
    where st.id = p_student and u.session_no = p_session
  ) then
    return true;
  end if;
  select max(session_no) into v_prev from public.dbq_lessons where session_no < p_session and kind = 'lesson';
  if v_prev is null then
    return false;
  end if;
  v_thr := coalesce((select (value #>> '{}')::numeric from public.dbq_settings where key = 'unlock_threshold_pct'), 80);
  return coalesce(public.dbq_session_pct(p_student, v_prev), 0) >= v_thr;
end;
$$;

-- ให้ XP ครั้งเดียวต่อ source คืนจำนวนที่ได้จริง (0 = เคยได้แล้ว)
create or replace function public.dbq_award_xp(p_student uuid, p_source text, p_amount int)
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  insert into public.dbq_xp_events (student_id, source, amount)
  values (p_student, p_source, p_amount)
  on conflict (student_id, source) do nothing;
  get diagnostics v_n = row_count;
  return case when v_n > 0 then p_amount else 0 end;
end;
$$;

create or replace function public.dbq_award_badge(p_student uuid, p_badge text)
returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  insert into public.dbq_student_badges (student_id, badge_key) values (p_student, p_badge)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

-- ---------- RPC นักเรียน ----------
-- แผนที่ 20 คาบ: เปิดหรือยัง ทำไปกี่ %
create or replace function public.dbq_my_map()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.dbq_student_id();
  v_admin boolean := public.is_admin();
begin
  perform public.dbq_require_member();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'session_no', l.session_no,
      'unit_no', l.unit_no,
      'kind', l.kind,
      'title', l.title,
      'open', v_admin or public.dbq_is_session_open(v_sid, l.session_no),
      'pct', case when v_sid is null then null else public.dbq_session_pct(v_sid, l.session_no) end
    ) order by l.session_no)
    from public.dbq_lessons l
  ), '[]'::jsonb);
end;
$$;

-- สถานะในคาบ: ขั้นที่ต้องทำ / ทำแล้ว / ข้อที่ตอบถูกแล้ว (ไม่มีเฉลย)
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
    'pct', case when v_sid is null then null else public.dbq_session_pct(v_sid, p_session) end,
    'preview', v_sid is null
  );
end;
$$;

-- ตรวจคำตอบ 1 ข้อ: คืนแค่ ถูก/ผิด คะแนน และคำใบ้ (ไม่คืนคำตอบที่ถูกเด็ดขาด)
create or replace function public.dbq_check_answer(p_item_id text, p_response jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid     uuid := public.dbq_student_id();
  v_key     public.dbq_answer_keys%rowtype;
  v_correct boolean;
  v_prev    public.dbq_item_attempts%rowtype;
  v_xp      int := 0;
begin
  perform public.dbq_require_member();
  if octet_length(coalesce(p_response::text, '')) > 20000 then
    raise exception 'response_too_large' using errcode = '22023';
  end if;
  select * into v_key from public.dbq_answer_keys where item_id = p_item_id;
  if not found or v_key.item_type not in ('check', 'practice', 'game') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_sid is not null and v_key.session_no is not null and not public.dbq_is_session_open(v_sid, v_key.session_no) then
    raise exception 'locked' using errcode = '42501';
  end if;

  v_correct := public.dbq_grade(v_key.grade_type, v_key.answer, p_response);

  if v_sid is not null then
    select * into v_prev from public.dbq_item_attempts where student_id = v_sid and item_id = p_item_id;
    insert into public.dbq_item_attempts (student_id, item_id, attempts, correct, first_correct_at, last_response, last_at)
    values (v_sid, p_item_id, 1, v_correct, case when v_correct then now() end, p_response, now())
    on conflict (student_id, item_id) do update
      set attempts = public.dbq_item_attempts.attempts + 1,
          correct = public.dbq_item_attempts.correct or excluded.correct,
          first_correct_at = coalesce(public.dbq_item_attempts.first_correct_at, excluded.first_correct_at),
          last_response = excluded.last_response,
          last_at = now();
    if v_correct and not coalesce(v_prev.correct, false) then
      -- ถูกตั้งแต่ครั้งแรกได้มากกว่า
      v_xp := public.dbq_award_xp(v_sid, 'item:' || p_item_id, case when v_prev.attempts is null then 5 else 2 end);
    end if;
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'score', case when v_correct then 1 else 0 end,
    'hint', case when v_correct then null else nullif(v_key.hint, '') end,
    'xp', v_xp
  );
end;
$$;

-- บันทึกว่าทำขั้นนี้เสร็จ (ตรวจเงื่อนไขที่เซิร์ฟเวอร์)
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
    -- ครูดูตัวอย่าง: ไม่บันทึก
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
      -- ตอบคำถามชวนคิดอย่างน้อยหนึ่งข้อ (ไม่คิดคะแนน)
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
    when 'wrapup' then
      v_text := btrim(coalesce(p_data ->> 'reflection', ''));
      if length(v_text) = 0 then
        raise exception 'incomplete' using errcode = '22023';
      end if;
  end case;

  insert into public.dbq_progress (student_id, session_no, step, data)
  values (v_sid, p_session, p_step, coalesce(p_data, '{}'::jsonb))
  on conflict (student_id, session_no, step) do update set data = excluded.data;

  v_xp := public.dbq_award_xp(v_sid, format('step:%s:%s', p_session, p_step),
    case p_step when 'warmup' then 5 when 'lesson' then 20 when 'practice' then 15
                when 'game' then 10 when 'worksheet' then 10 else 10 end);

  v_pct := public.dbq_session_pct(v_sid, p_session);
  if v_pct = 100 then
    v_xp := v_xp + public.dbq_award_xp(v_sid, format('session:%s', p_session), 20);
    -- จบทุกคาบเนื้อหาของหน่วย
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

-- ส่งใบงานแบบข้อความ (แบบไฟล์ / ER / SQL มาในเฟสถัดไป)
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
  on conflict (assignment_id, student_id) do update set content = excluded.content, submitted_at = now();
  v_xp := public.dbq_award_xp(v_sid, 'worksheet:' || p_item_id, 15);
  return jsonb_build_object('ok', true, 'xp', v_xp);
end;
$$;

-- ---------- RPC ครู ----------
-- เฉลย: เฉพาะครูเท่านั้น คนอื่นเรียก = บันทึก log แล้วคืน error (ไม่ raise เพื่อให้ log ไม่ถูก rollback)
-- p_scope: { session_no?, unit_no?, item_type?, item_ids? }
create or replace function public.dbq_get_answer_key(p_scope jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    insert into public.dbq_security_log (auth_uid, student_id, action, detail)
    values (auth.uid(), public.current_student_id(), 'get_answer_key_denied', coalesce(p_scope, '{}'::jsonb));
    return jsonb_build_object('error', 'forbidden');
  end if;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'item_id', k.item_id, 'item_type', k.item_type, 'grade_type', k.grade_type,
      'unit_no', k.unit_no, 'session_no', k.session_no, 'answer', k.answer,
      'explanation', k.explanation, 'hint', k.hint, 'rubric', k.rubric, 'teacher_notes', k.teacher_notes
    ) order by k.session_no nulls last, k.item_id)
    from public.dbq_answer_keys k
    where (p_scope ->> 'session_no' is null or k.session_no = (p_scope ->> 'session_no')::int)
      and (p_scope ->> 'unit_no' is null or k.unit_no = (p_scope ->> 'unit_no')::int)
      and (p_scope ->> 'item_type' is null or k.item_type = p_scope ->> 'item_type')
      and (p_scope -> 'item_ids' is null or k.item_id in (select jsonb_array_elements_text(p_scope -> 'item_ids')))
  ), '[]'::jsonb));
end;
$$;

-- ห้อง DB Quest + คาบที่ครูปลดล็อกให้
create or replace function public.dbq_admin_unlock_overview()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'classroom_id', c.id,
      'name', c.name,
      'students', (select count(*) from public.students st where st.classroom_id = c.id and st.is_active),
      'unlocked', coalesce((select jsonb_agg(u.session_no order by u.session_no) from public.dbq_classroom_unlocks u where u.classroom_id = c.id), '[]'::jsonb)
    ) order by c.sort_order, c.name)
    from public.classrooms c
    where c.course = 'dbquest_m5'
  ), '[]'::jsonb);
end;
$$;

-- p_classroom_id = null => ทุกห้อง DB Quest
create or replace function public.dbq_admin_set_unlock(p_session int, p_unlocked boolean, p_classroom_id uuid default null)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  if p_unlocked then
    insert into public.dbq_classroom_unlocks (classroom_id, session_no)
    select c.id, p_session from public.classrooms c
    where c.course = 'dbquest_m5' and (p_classroom_id is null or c.id = p_classroom_id)
    on conflict do nothing;
  else
    delete from public.dbq_classroom_unlocks u
    where u.session_no = p_session and (p_classroom_id is null or u.classroom_id = p_classroom_id);
  end if;
end;
$$;

-- ---------- สิทธิ์ ----------
revoke execute on function
  public.dbq_grade(text, jsonb, jsonb),
  public.dbq_applicable_steps(int),
  public.dbq_session_pct(uuid, int),
  public.dbq_is_session_open(uuid, int),
  public.dbq_award_xp(uuid, text, int),
  public.dbq_award_badge(uuid, text),
  public.dbq_my_map(),
  public.dbq_session_state(int),
  public.dbq_check_answer(text, jsonb),
  public.dbq_complete_step(int, text, jsonb),
  public.dbq_submit_worksheet(text, jsonb),
  public.dbq_get_answer_key(jsonb),
  public.dbq_admin_unlock_overview(),
  public.dbq_admin_set_unlock(int, boolean, uuid)
from public, anon;

revoke execute on function
  public.dbq_grade(text, jsonb, jsonb),
  public.dbq_applicable_steps(int),
  public.dbq_session_pct(uuid, int),
  public.dbq_is_session_open(uuid, int),
  public.dbq_award_xp(uuid, text, int),
  public.dbq_award_badge(uuid, text)
from authenticated;

grant execute on function
  public.dbq_my_map(),
  public.dbq_session_state(int),
  public.dbq_check_answer(text, jsonb),
  public.dbq_complete_step(int, text, jsonb),
  public.dbq_submit_worksheet(text, jsonb),
  public.dbq_get_answer_key(jsonb),
  public.dbq_admin_unlock_overview(),
  public.dbq_admin_set_unlock(int, boolean, uuid)
to authenticated;

-- >>>>>>>>>> migrations/20261028000011_dbquest_games.sql
-- =============================================================
-- 011 DB Quest: ส่งผลเกม (เกมผูกกับคาบผ่าน dbq_lessons.game_key)
--   * ดาว: >= 90 = 3, >= 70 = 2, >= 40 = 1
--   * XP ได้ครั้งเดียวต่อดาว (ดาวละ 5) เล่นซ้ำคะแนนเดิมไม่ได้ XP เพิ่ม
--   * กันส่งรัว: เวลาเล่นขั้นต่ำ 10 วินาที และห่างกันอย่างน้อย 5 วินาที
-- =============================================================

create or replace function public.dbq_game_stars(p_score int)
returns int
language sql immutable
set search_path = ''
as $$
  select case when p_score >= 90 then 3 when p_score >= 70 then 2 when p_score >= 40 then 1 else 0 end
$$;

create or replace function public.dbq_submit_game_result(p_game_key text, p_score int, p_duration_sec int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid    uuid := public.dbq_student_id();
  v_unit   int;
  v_stars  int;
  v_xp     int := 0;
  v_badges text[] := '{}';
  v_best   record;
begin
  perform public.dbq_require_member();
  select min(l.unit_no) into v_unit from public.dbq_lessons l where l.game_key = p_game_key;
  if not exists (select 1 from public.dbq_lessons l where l.game_key = p_game_key) then
    raise exception 'game_not_found' using errcode = 'P0002';
  end if;
  if p_score is null or p_score < 0 or p_score > 100 then
    raise exception 'invalid_score' using errcode = '22023';
  end if;
  if p_duration_sec is null or p_duration_sec < 10 or p_duration_sec > 7200 then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  v_stars := public.dbq_game_stars(p_score);

  if v_sid is null then
    -- ครูดูตัวอย่าง: ไม่บันทึก
    return jsonb_build_object('ok', true, 'preview', true, 'score', p_score, 'stars', v_stars, 'xp', 0,
      'best_score', p_score, 'best_stars', v_stars, 'badges', '[]'::jsonb);
  end if;
  if not exists (
    select 1 from public.dbq_lessons l
    where l.game_key = p_game_key and public.dbq_is_session_open(v_sid, l.session_no)
  ) then
    raise exception 'locked' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.dbq_game_scores
    where student_id = v_sid and game_key = p_game_key and played_at > now() - interval '5 seconds'
  ) then
    raise exception 'too_fast' using errcode = '42501';
  end if;

  for i in 1..v_stars loop
    v_xp := v_xp + public.dbq_award_xp(v_sid, format('game:%s:star%s', p_game_key, i), 5);
  end loop;
  if v_stars = 3 and public.dbq_award_badge(v_sid, 'three-stars') then
    v_badges := array_append(v_badges, 'three-stars');
  end if;

  insert into public.dbq_game_scores (game_key, unit_no, student_id, score, stars, xp)
  values (p_game_key, v_unit, v_sid, p_score, v_stars, v_xp);

  select max(score) as score, max(stars) as stars into v_best
  from public.dbq_game_scores where student_id = v_sid and game_key = p_game_key;

  return jsonb_build_object('ok', true, 'score', p_score, 'stars', v_stars, 'xp', v_xp,
    'best_score', v_best.score, 'best_stars', v_best.stars, 'badges', to_jsonb(v_badges));
end;
$$;

revoke execute on function
  public.dbq_game_stars(int),
  public.dbq_submit_game_result(text, int, int)
from public, anon;
revoke execute on function public.dbq_game_stars(int) from authenticated;
grant execute on function public.dbq_submit_game_result(text, int, int) to authenticated;

-- >>>>>>>>>> migrations/20261028000012_dbquest_game_decks.sql
-- =============================================================
-- 012 DB Quest: สำรับเกม (คู่คำ-ความหมาย) เก็บที่เซิร์ฟเวอร์
--   * คู่ในเกมซ้ำกับเฉลยแบบฝึก จึงไม่ใส่ไว้ใน src/ (ไม่หลุดไปกับเว็บ)
--   * นักเรียนได้สำรับเมื่อคาบเปิดแล้ว และทำทุกขั้นก่อนขั้นเกมครบ
-- =============================================================

create table public.dbq_game_decks (
  game_key   text primary key check (game_key ~ '^[a-z0-9-]{1,64}$'),
  config     jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.dbq_game_decks enable row level security;
revoke all on public.dbq_game_decks from anon, authenticated;

create or replace function public.dbq_game_deck(p_game_key text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid     uuid := public.dbq_student_id();
  v_config  jsonb;
  v_session int;
begin
  perform public.dbq_require_member();
  select config into v_config from public.dbq_game_decks where game_key = p_game_key;
  select min(session_no) into v_session from public.dbq_lessons where game_key = p_game_key;
  if v_config is null or v_session is null then
    raise exception 'game_not_found' using errcode = 'P0002';
  end if;
  if v_sid is not null and not exists (
    select 1 from public.dbq_lessons l
    where l.game_key = p_game_key
      and public.dbq_is_session_open(v_sid, l.session_no)
      -- ทุกขั้นที่อยู่ก่อน 'game' ต้องทำแล้ว
      and not exists (
        select 1
        from unnest(public.dbq_applicable_steps(l.session_no)) with ordinality as s(step, pos)
        where s.pos < array_position(public.dbq_applicable_steps(l.session_no), 'game')
          and not exists (select 1 from public.dbq_progress p where p.student_id = v_sid and p.session_no = l.session_no and p.step = s.step)
      )
  ) then
    raise exception 'locked' using errcode = '42501';
  end if;
  return v_config || jsonb_build_object('game_key', p_game_key, 'session_no', v_session);
end;
$$;

revoke execute on function public.dbq_game_deck(text) from public, anon;
grant execute on function public.dbq_game_deck(text) to authenticated;

-- >>>>>>>>>> migrations/20261028000013_dbquest_scoring.sql
-- =============================================================
-- 013 DB Quest: ระบบคะแนนและหลังบ้านครู
--   * คะแนนรายวิชา 100 ตามน้ำหนักใน dbq_settings.score_weights
--       worksheet  = คะแนนใบงานที่ตรวจแล้ว / คะแนนเต็มใบงานทั้งหมด (ยังไม่ส่ง = 0)
--       game       = คะแนนดีที่สุดของแต่ละเกม เฉลี่ยทุกเกมที่ผูกกับคาบ
--       unit_quiz, project, attendance, midterm, final = ครูกรอกเอง (dbq_manual_scores)
--   * คำนวณที่เซิร์ฟเวอร์ที่เดียว (dbq_student_scores) หน้าครูและนักเรียนเห็นเลขเดียวกัน
-- =============================================================

create table public.dbq_manual_scores (
  student_id uuid not null references public.students(id) on delete cascade,
  category   text not null check (category in ('unit_quiz', 'project', 'attendance', 'midterm', 'final')),
  score      numeric(6,2) not null check (score >= 0),
  max_score  numeric(6,2) not null check (max_score > 0),
  updated_at timestamptz not null default now(),
  primary key (student_id, category),
  check (score <= max_score)
);
alter table public.dbq_manual_scores enable row level security;
revoke all on public.dbq_manual_scores from anon, authenticated;

-- ---------- คำนวณคะแนน (ภายใน) ----------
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
begin
  foreach v_cat in array array['worksheet', 'unit_quiz', 'game', 'project', 'attendance', 'midterm', 'final'] loop
    v_weight := coalesce((v_w ->> v_cat)::numeric, 0);
    if v_cat = 'worksheet' then
      select coalesce(sum(s.score) filter (where s.graded_at is not null), 0), coalesce(sum(a.max_score), 0)
        into v_earned, v_max
      from public.dbq_assignments a
      left join public.dbq_submissions s on s.assignment_id = a.id and s.student_id = p_sid;
    elsif v_cat = 'game' then
      select coalesce(sum(b.best), 0), 100 * count(*)
        into v_earned, v_max
      from (select distinct game_key from public.dbq_lessons where game_key is not null) g
      left join lateral (
        select max(gs.score) as best from public.dbq_game_scores gs where gs.student_id = p_sid and gs.game_key = g.game_key
      ) b on true;
    else
      select m.score, m.max_score into v_earned, v_max
      from public.dbq_manual_scores m where m.student_id = p_sid and m.category = v_cat;
      if not found then
        v_earned := null;
        v_max := null;
      end if;
    end if;

    v_pct := case when coalesce(v_max, 0) > 0 then round(100 * v_earned / v_max, 2) end;
    v_cats := v_cats || jsonb_build_object(v_cat, jsonb_build_object(
      'weight', v_weight,
      'earned', v_earned,
      'max', v_max,
      'pct', v_pct,
      'points', case when v_pct is null then null else round(v_pct * v_weight / 100, 2) end
    ));
    if v_pct is not null then
      v_total := v_total + v_pct * v_weight / 100;
      v_avail := v_avail + v_weight;
    end if;
  end loop;

  return jsonb_build_object(
    'categories', v_cats,
    'total', round(v_total, 2),           -- คะแนนสะสมเต็ม 100 (หมวดที่ยังไม่มีคะแนน = 0)
    'available', v_avail,                 -- น้ำหนักรวมของหมวดที่มีคะแนนแล้ว
    'current_pct', case when v_avail > 0 then round(100 * v_total / v_avail, 2) end
  );
end;
$$;

-- สรุปนักเรียน 1 คน (ใช้ในรายการนักเรียน/สมุดคะแนน)
create or replace function public.dbq_student_brief(p_sid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', st.id,
    'student_code', st.student_code,
    'number', st.number,
    'name', btrim(st.prefix || st.first_name || ' ' || st.last_name),
    'nickname', st.nickname,
    'classroom_id', st.classroom_id,
    'classroom_name', c.name,
    'is_active', st.is_active
  )
  from public.students st
  left join public.classrooms c on c.id = st.classroom_id
  where st.id = p_sid
$$;

-- ---------- RPC ครู ----------
-- ภาพรวม: รายห้อง + ความคืบหน้ารายคาบ + งานรอตรวจ
create or replace function public.dbq_admin_overview()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  return jsonb_build_object(
    'pending_grading', (
      select count(*) from public.dbq_submissions s
      join public.students st on st.id = s.student_id
      join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
      where s.graded_at is null
    ),
    'classrooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'students', (select count(*) from public.students st where st.classroom_id = c.id and st.is_active),
        'active_7d', (
          select count(distinct p.student_id) from public.dbq_progress p
          join public.students st on st.id = p.student_id
          where st.classroom_id = c.id and p.completed_at > now() - interval '7 days'
        ),
        'avg_xp', coalesce((
          select round(avg(x.total)) from (
            select coalesce(sum(e.amount), 0) as total
            from public.students st
            left join public.dbq_xp_events e on e.student_id = st.id
            where st.classroom_id = c.id and st.is_active
            group by st.id
          ) x
        ), 0),
        'pending_grading', (
          select count(*) from public.dbq_submissions s
          join public.students st on st.id = s.student_id
          where st.classroom_id = c.id and s.graded_at is null
        )
      ) order by c.sort_order, c.name)
      from public.classrooms c where c.course = 'dbquest_m5'
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'session_no', l.session_no,
        'title', l.title,
        'kind', l.kind,
        'started', (select count(distinct p.student_id) from public.dbq_progress p where p.session_no = l.session_no),
        'completed', (
          select count(*) from public.students st
          join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
          where st.is_active and public.dbq_session_pct(st.id, l.session_no) = 100
        )
      ) order by l.session_no)
      from public.dbq_lessons l
    ), '[]'::jsonb)
  );
end;
$$;

-- รายชื่อนักเรียน DB Quest (p_classroom_id = null => ทุกห้อง)
create or replace function public.dbq_admin_students(p_classroom_id uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  return coalesce((
    select jsonb_agg(public.dbq_student_brief(st.id) || jsonb_build_object(
      'xp', coalesce((select sum(e.amount) from public.dbq_xp_events e where e.student_id = st.id), 0),
      'sessions_done', (
        select count(*) from public.dbq_lessons l
        where l.kind = 'lesson' and public.dbq_session_pct(st.id, l.session_no) = 100
      ),
      'current_session', (select max(p.session_no) from public.dbq_progress p where p.student_id = st.id),
      'badges', (select count(*) from public.dbq_student_badges b where b.student_id = st.id),
      'last_active', greatest(
        (select max(p.completed_at) from public.dbq_progress p where p.student_id = st.id),
        (select max(e.created_at) from public.dbq_xp_events e where e.student_id = st.id)
      )
    ) order by c.sort_order, c.name, st.number nulls last, st.student_code)
    from public.students st
    join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
    where p_classroom_id is null or st.classroom_id = p_classroom_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.dbq_admin_student_detail(p_student_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  if not exists (
    select 1 from public.students st join public.classrooms c on c.id = st.classroom_id
    where st.id = p_student_id and c.course = 'dbquest_m5'
  ) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'student', public.dbq_student_brief(p_student_id),
    'xp', coalesce((select sum(amount) from public.dbq_xp_events where student_id = p_student_id), 0),
    'scores', public.dbq_student_scores(p_student_id),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'session_no', l.session_no,
        'title', l.title,
        'kind', l.kind,
        'open', public.dbq_is_session_open(p_student_id, l.session_no),
        'pct', public.dbq_session_pct(p_student_id, l.session_no),
        'steps_done', coalesce((
          select jsonb_agg(p.step order by p.completed_at) from public.dbq_progress p
          where p.student_id = p_student_id and p.session_no = l.session_no
        ), '[]'::jsonb)
      ) order by l.session_no)
      from public.dbq_lessons l
    ), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.game_key) from (
        select game_key, max(score) as best_score, max(stars) as best_stars, count(*) as plays, max(played_at) as last_played
        from public.dbq_game_scores where student_id = p_student_id group by game_key
      ) g
    ), '[]'::jsonb),
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object('key', b.key, 'name', b.name, 'icon', b.icon, 'earned_at', sb.earned_at) order by sb.earned_at)
      from public.dbq_student_badges sb join public.dbq_badges b on b.key = sb.badge_key
      where sb.student_id = p_student_id
    ), '[]'::jsonb),
    'recent_xp', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select source, amount, created_at from public.dbq_xp_events
        where student_id = p_student_id order by created_at desc limit 20
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

-- งานที่ส่งมา: p_filter { status: pending|graded|all, session_no?, classroom_id?, item_id? }
-- แนบเกณฑ์ (rubric) และคำตอบตัวอย่างจากเฉลยมาด้วย (เฉพาะครู)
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
      'rubric', k.rubric,
      'sample', k.answer -> 'sample'
    ) order by s.submitted_at)
    from public.dbq_submissions s
    join public.dbq_assignments a on a.id = s.assignment_id
    join public.students st on st.id = s.student_id
    join public.classrooms c on c.id = st.classroom_id and c.course = 'dbquest_m5'
    left join public.dbq_answer_keys k on k.item_id = a.item_id
    where (v_status = 'all' or (v_status = 'pending') = (s.graded_at is null))
      and (p_filter ->> 'session_no' is null or a.session_no = (p_filter ->> 'session_no')::int)
      and (p_filter ->> 'classroom_id' is null or st.classroom_id = (p_filter ->> 'classroom_id')::uuid)
      and (p_filter ->> 'item_id' is null or a.item_id = p_filter ->> 'item_id')
  ), '[]'::jsonb);
end;
$$;

-- ตรวจงาน: p_score = null => ยกเลิกการตรวจ (นักเรียนแก้แล้วส่งใหม่ได้)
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
      graded_at = case when p_score is null then null else now() end
  where id = p_submission_id;
  return jsonb_build_object('ok', true, 'score', p_score, 'graded', p_score is not null);
end;
$$;

-- คะแนนที่ครูกรอกเอง: p_score = null => ลบ
create or replace function public.dbq_admin_set_manual_score(p_student_id uuid, p_category text, p_score numeric, p_max_score numeric default 100)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_admin();
  if p_category not in ('unit_quiz', 'project', 'attendance', 'midterm', 'final') then
    raise exception 'invalid_category' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.students st join public.classrooms c on c.id = st.classroom_id
    where st.id = p_student_id and c.course = 'dbquest_m5'
  ) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_score is null then
    delete from public.dbq_manual_scores where student_id = p_student_id and category = p_category;
    return;
  end if;
  if p_max_score is null or p_max_score <= 0 or p_score < 0 or p_score > p_max_score then
    raise exception 'invalid_score' using errcode = '22023';
  end if;
  insert into public.dbq_manual_scores (student_id, category, score, max_score, updated_at)
  values (p_student_id, p_category, p_score, p_max_score, now())
  on conflict (student_id, category) do update
    set score = excluded.score, max_score = excluded.max_score, updated_at = now();
end;
$$;

-- สมุดคะแนนทั้งห้อง: งานแต่ละชิ้น + คะแนนทุกหมวด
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

-- ตั้งค่า: ตรวจรูปแบบค่าก่อนบันทึก
create or replace function public.dbq_admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_keys text[] := array['worksheet', 'unit_quiz', 'game', 'project', 'attendance', 'midterm', 'final'];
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
    if jsonb_typeof(p_value) <> 'object' or (select count(*) from jsonb_object_keys(p_value)) <> cardinality(v_keys) then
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

-- ---------- RPC นักเรียน ----------
-- คะแนนของฉัน: ทุกหมวด + ใบงานทุกชิ้น + เกม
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
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', a.item_id,
        'title', a.title,
        'session_no', a.session_no,
        'max_score', a.max_score,
        'open', a.session_no is null or public.dbq_is_session_open(v_sid, a.session_no),
        'status', case when s.id is null then 'missing' when s.graded_at is null then 'submitted' else 'graded' end,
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

-- อันดับ XP ในห้องของฉัน (ครูปิดได้ใน leaderboard_enabled) — แสดงแค่ชื่อเล่น
create or replace function public.dbq_leaderboard()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid  uuid := public.dbq_student_id();
  v_room uuid;
begin
  perform public.dbq_require_member();
  if not coalesce((select (value #>> '{}')::boolean from public.dbq_settings where key = 'leaderboard_enabled'), true) then
    return jsonb_build_object('enabled', false, 'rows', '[]'::jsonb);
  end if;
  select classroom_id into v_room from public.students where id = v_sid;
  return jsonb_build_object('enabled', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('rank', r.rank, 'nickname', r.nickname, 'avatar', r.avatar, 'xp', r.xp, 'is_me', r.id = v_sid) order by r.rank, r.nickname)
    from (
      select st.id, coalesce(nullif(st.nickname, ''), st.first_name) as nickname, st.avatar,
             coalesce(sum(e.amount), 0) as xp,
             rank() over (order by coalesce(sum(e.amount), 0) desc) as rank
      from public.students st
      left join public.dbq_xp_events e on e.student_id = st.id
      where st.is_active and st.classroom_id = v_room
      group by st.id
    ) r
    where r.rank <= 10 or r.id = v_sid
  ), '[]'::jsonb));
end;
$$;

-- ---------- สิทธิ์ ----------
revoke execute on function
  public.dbq_student_scores(uuid),
  public.dbq_student_brief(uuid),
  public.dbq_admin_overview(),
  public.dbq_admin_students(uuid),
  public.dbq_admin_student_detail(uuid),
  public.dbq_admin_submissions(jsonb),
  public.dbq_admin_grade_submission(uuid, numeric, text),
  public.dbq_admin_set_manual_score(uuid, text, numeric, numeric),
  public.dbq_admin_gradebook(uuid),
  public.dbq_admin_set_setting(text, jsonb),
  public.dbq_my_scores(),
  public.dbq_leaderboard()
from public, anon;

revoke execute on function
  public.dbq_student_scores(uuid),
  public.dbq_student_brief(uuid)
from authenticated;

grant execute on function
  public.dbq_admin_overview(),
  public.dbq_admin_students(uuid),
  public.dbq_admin_student_detail(uuid),
  public.dbq_admin_submissions(jsonb),
  public.dbq_admin_grade_submission(uuid, numeric, text),
  public.dbq_admin_set_manual_score(uuid, text, numeric, numeric),
  public.dbq_admin_gradebook(uuid),
  public.dbq_admin_set_setting(text, jsonb),
  public.dbq_my_scores(),
  public.dbq_leaderboard()
to authenticated;

-- >>>>>>>>>> migrations/20261028000014_dbquest_game_titles.sql
-- =============================================================
-- 014 DB Quest: ชื่อเกม (จากสำรับ) ให้หน้าเว็บแสดงชื่อจริงแทนรหัสเกม
--   * คืนเฉพาะ game_key -> title (ไม่มีคู่คำในสำรับ)
-- =============================================================

create or replace function public.dbq_game_titles()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.dbq_require_member();
  return coalesce((
    select jsonb_object_agg(game_key, coalesce(config ->> 'title', game_key)) from public.dbq_game_decks
  ), '{}'::jsonb);
end;
$$;

revoke execute on function public.dbq_game_titles() from public, anon;
grant execute on function public.dbq_game_titles() to authenticated;

-- >>>>>>>>>> migrations/20261028000015_dbquest_open_session_work.sql
-- =============================================================
-- 015 DB Quest: ปลดล็อกคาบ = ปลดล็อกงานทุกอย่างในคาบ
--   * เดิม: สำรับเกมแจกเมื่อทำขั้นก่อนเกม (เปิดคาบ/บทเรียน/ฝึกปฏิบัติ) ครบแล้ว
--   * ใหม่: แจกทันทีที่คาบเปิด (ตามเกณฑ์ หรือครูปลดล็อก) — นักเรียนเลือกทำขั้นไหนก่อนก็ได้
-- =============================================================

create or replace function public.dbq_game_deck(p_game_key text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid     uuid := public.dbq_student_id();
  v_config  jsonb;
  v_session int;
begin
  perform public.dbq_require_member();
  select config into v_config from public.dbq_game_decks where game_key = p_game_key;
  select min(session_no) into v_session from public.dbq_lessons where game_key = p_game_key;
  if v_config is null or v_session is null then
    raise exception 'game_not_found' using errcode = 'P0002';
  end if;
  if v_sid is not null and not exists (
    select 1 from public.dbq_lessons l
    where l.game_key = p_game_key and public.dbq_is_session_open(v_sid, l.session_no)
  ) then
    raise exception 'locked' using errcode = '42501';
  end if;
  return v_config || jsonb_build_object('game_key', p_game_key, 'session_no', v_session);
end;
$$;

revoke execute on function public.dbq_game_deck(text) from public, anon;
grant execute on function public.dbq_game_deck(text) to authenticated;

-- >>>>>>>>>> migrations/20261028000016_dbquest_reset_session.sql
-- =============================================================
-- 016 DB Quest: ครูรีเซ็ตบทเรียนของนักเรียนรายคน รายคาบ
--   ลบ: ความคืบหน้าทุกขั้นของคาบ · ประวัติตอบคำถาม (เช็ก/ฝึก) ของคาบ · XP ที่ได้จากคาบนั้น
--   เก็บไว้: ใบงานที่ส่ง/คะแนนที่ครูตรวจ · คะแนนเกม · เหรียญ (เป็นคะแนนจริงของนักเรียน)
--   นักเรียนเรียนคาบนั้นใหม่ได้ตั้งแต่ขั้นแรก และได้ XP ของคาบนั้นใหม่
-- =============================================================

create or replace function public.dbq_admin_reset_session(p_student_id uuid, p_session int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_steps int;
  v_items int;
  v_xp    int;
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

  delete from public.dbq_progress where student_id = p_student_id and session_no = p_session;
  get diagnostics v_steps = row_count;

  delete from public.dbq_xp_events e
  where e.student_id = p_student_id
    and (
      e.source like format('step:%s:%%', p_session)
      or e.source = format('session:%s', p_session)
      or (e.source like 'item:%' and substr(e.source, 6) in (
        select k.item_id from public.dbq_answer_keys k where k.session_no = p_session and k.item_type in ('check', 'practice')
      ))
    );
  get diagnostics v_xp = row_count;

  delete from public.dbq_item_attempts a
  using public.dbq_answer_keys k
  where a.student_id = p_student_id and a.item_id = k.item_id
    and k.session_no = p_session and k.item_type in ('check', 'practice');
  get diagnostics v_items = row_count;

  return jsonb_build_object('ok', true, 'steps', v_steps, 'items', v_items, 'xp_events', v_xp);
end;
$$;

revoke execute on function public.dbq_admin_reset_session(uuid, int) from public, anon;
grant execute on function public.dbq_admin_reset_session(uuid, int) to authenticated;

-- >>>>>>>>>> migrations/20261028000017_dbquest_closing_mission.sql
-- =============================================================
-- 017 DB Quest: ภารกิจปิดคาบ (คำถามคิดรวบยอด ตรวจที่เซิร์ฟเวอร์)
--   * answer_keys.item_type เพิ่ม 'wrapup'
--   * dbq_check_answer ตรวจข้อ wrapup ได้ (ได้ถูก/ผิด/คำใบ้/XP เหมือนข้อฝึก)
--   * dbq_complete_step('wrapup'): คาบที่มีภารกิจปิดคาบ ต้องลองตอบครบทุกข้อ · คาบที่ไม่มี ใช้ข้อความสรุปเหมือนเดิม
--   * dbq_admin_reset_session ลบคำตอบ/XP ของข้อปิดคาบด้วย
-- =============================================================

alter table public.dbq_answer_keys drop constraint if exists dbq_answer_keys_item_type_check;
alter table public.dbq_answer_keys add constraint dbq_answer_keys_item_type_check
  check (item_type in ('check', 'practice', 'game', 'worksheet', 'quiz', 'project', 'wrapup'));

create or replace function public.dbq_check_answer(p_item_id text, p_response jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid     uuid := public.dbq_student_id();
  v_key     public.dbq_answer_keys%rowtype;
  v_correct boolean;
  v_prev    public.dbq_item_attempts%rowtype;
  v_xp      int := 0;
begin
  perform public.dbq_require_member();
  if octet_length(coalesce(p_response::text, '')) > 20000 then
    raise exception 'response_too_large' using errcode = '22023';
  end if;
  select * into v_key from public.dbq_answer_keys where item_id = p_item_id;
  if not found or v_key.item_type not in ('check', 'practice', 'game', 'wrapup') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_sid is not null and v_key.session_no is not null and not public.dbq_is_session_open(v_sid, v_key.session_no) then
    raise exception 'locked' using errcode = '42501';
  end if;

  v_correct := public.dbq_grade(v_key.grade_type, v_key.answer, p_response);

  if v_sid is not null then
    select * into v_prev from public.dbq_item_attempts where student_id = v_sid and item_id = p_item_id;
    insert into public.dbq_item_attempts (student_id, item_id, attempts, correct, first_correct_at, last_response, last_at)
    values (v_sid, p_item_id, 1, v_correct, case when v_correct then now() end, p_response, now())
    on conflict (student_id, item_id) do update
      set attempts = public.dbq_item_attempts.attempts + 1,
          correct = public.dbq_item_attempts.correct or excluded.correct,
          first_correct_at = coalesce(public.dbq_item_attempts.first_correct_at, excluded.first_correct_at),
          last_response = excluded.last_response,
          last_at = now();
    if v_correct and not coalesce(v_prev.correct, false) then
      -- ถูกตั้งแต่ครั้งแรกได้มากกว่า
      v_xp := public.dbq_award_xp(v_sid, 'item:' || p_item_id, case when v_prev.attempts is null then 5 else 2 end);
    end if;
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'score', case when v_correct then 1 else 0 end,
    'hint', case when v_correct then null else nullif(v_key.hint, '') end,
    'xp', v_xp
  );
end;
$$;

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
    -- ครูดูตัวอย่าง: ไม่บันทึก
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
      -- ตอบคำถามชวนคิดอย่างน้อยหนึ่งข้อ (ไม่คิดคะแนน)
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
    when 'wrapup' then
      if exists (select 1 from public.dbq_answer_keys k where k.session_no = p_session and k.item_type = 'wrapup') then
        -- ภารกิจปิดคาบ: ต้องลองตอบทุกข้อ (ผิดได้ ตอบใหม่ได้)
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
                when 'game' then 10 when 'worksheet' then 10 else 10 end);

  v_pct := public.dbq_session_pct(v_sid, p_session);
  if v_pct = 100 then
    v_xp := v_xp + public.dbq_award_xp(v_sid, format('session:%s', p_session), 20);
    -- จบทุกคาบเนื้อหาของหน่วย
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

create or replace function public.dbq_admin_reset_session(p_student_id uuid, p_session int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_steps int;
  v_items int;
  v_xp    int;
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

  delete from public.dbq_progress where student_id = p_student_id and session_no = p_session;
  get diagnostics v_steps = row_count;

  delete from public.dbq_xp_events e
  where e.student_id = p_student_id
    and (
      e.source like format('step:%s:%%', p_session)
      or e.source = format('session:%s', p_session)
      or (e.source like 'item:%' and substr(e.source, 6) in (
        select k.item_id from public.dbq_answer_keys k where k.session_no = p_session and k.item_type in ('check', 'practice', 'wrapup')
      ))
    );
  get diagnostics v_xp = row_count;

  delete from public.dbq_item_attempts a
  using public.dbq_answer_keys k
  where a.student_id = p_student_id and a.item_id = k.item_id
    and k.session_no = p_session and k.item_type in ('check', 'practice', 'wrapup');
  get diagnostics v_items = row_count;

  return jsonb_build_object('ok', true, 'steps', v_steps, 'items', v_items, 'xp_events', v_xp);
end;
$$;

-- >>>>>>>>>> migrations/20261028000018_exam_instant_check.sql
-- =============================================================
-- 018 ตรวจข้อสอบทีละข้อ (ม.3): ตอบแล้วรู้ทันทีว่าถูกหรือผิด
--   * ใช้ได้เฉพาะชุดที่ครูเปิดให้ดูเฉลย (exams.show_answers) เช่น Exit ticket
--     ชุดสอบอื่น (กลางภาค/ปลายภาค ฯลฯ) ยังทำทีละข้อ แต่ไม่บอกผลจนกว่าจะส่ง
--   * ข้อที่ตรวจแล้วล็อกคำตอบ (exam_attempts.checked) แก้ไม่ได้ ส่งซ้ำได้ผลเดิม
--   * ข้อเขียน (short) ไม่ตรวจทันที — บันทึกคำตอบแล้วครูตรวจทีหลัง
-- =============================================================

alter table public.exam_attempts
  add column if not exists checked uuid[] not null default '{}';

-- บันทึกคำตอบระหว่างสอบ (เดิม) + ห้ามแก้ข้อที่ตรวจทันทีไปแล้ว
create or replace function public.save_exam_answer(p_attempt_id uuid, p_question_id uuid, p_answer jsonb)
returns timestamptz
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_att public.exam_attempts%rowtype;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id for update;
  if not found or v_att.student_id is distinct from public.current_student_id() then
    raise exception 'attempt_not_found' using errcode = '42501';
  end if;
  if v_att.submitted_at is not null then
    raise exception 'already_submitted' using errcode = '42501';
  end if;
  if v_att.deadline_at is not null and now() > v_att.deadline_at + interval '30 seconds' then
    raise exception 'time_up' using errcode = '42501';
  end if;
  if not (p_question_id = any(v_att.question_order)) then
    raise exception 'question_not_in_exam' using errcode = '22023';
  end if;
  if p_question_id = any(v_att.checked) then
    raise exception 'answer_locked' using errcode = '42501';
  end if;
  if length(coalesce(p_answer, 'null'::jsonb)::text) > 5000 then
    raise exception 'answer_too_long' using errcode = '22023';
  end if;
  update public.exam_attempts
  set answers = answers || jsonb_build_object(p_question_id::text, p_answer), saved_at = now()
  where id = p_attempt_id;
  return now();
end;
$$;

-- ผลตรวจของข้อที่ล็อกแล้ว { points, correct, explanation, answer }
create or replace function public._checked_feedback(p_att public.exam_attempts, p_question_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'question_id', q.id,
    'points', public.grade_answer(q.type, q.correct_answer, p_att.answers -> q.id::text),
    'correct', q.correct_answer,
    'explanation', q.explanation,
    'answer', p_att.answers -> q.id::text
  )
  from public.questions q
  where q.id = p_question_id
$$;

-- ตอบข้อนี้แล้วตรวจทันที: บันทึกคำตอบ ล็อกข้อ แล้วคืนผล (ข้อที่ล็อกแล้วคืนผลเดิม ไม่รับคำตอบใหม่)
create or replace function public.check_exam_answer(p_attempt_id uuid, p_question_id uuid, p_answer jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_att  public.exam_attempts%rowtype;
  v_show boolean;
  v_type text;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id for update;
  if not found or v_att.student_id is distinct from public.current_student_id() then
    raise exception 'attempt_not_found' using errcode = '42501';
  end if;
  select show_answers into v_show from public.exams where id = v_att.exam_id;
  if not coalesce(v_show, false) then
    raise exception 'instant_check_off' using errcode = '42501';
  end if;
  if not (p_question_id = any(v_att.question_order)) then
    raise exception 'question_not_in_exam' using errcode = '22023';
  end if;
  select type into v_type from public.questions where id = p_question_id;
  if v_type = 'short' then
    raise exception 'needs_teacher' using errcode = '22023';
  end if;

  if not (p_question_id = any(v_att.checked)) then
    if v_att.submitted_at is not null then
      raise exception 'already_submitted' using errcode = '42501';
    end if;
    if v_att.deadline_at is not null and now() > v_att.deadline_at + interval '30 seconds' then
      raise exception 'time_up' using errcode = '42501';
    end if;
    if p_answer is null or length(p_answer::text) > 5000 then
      raise exception 'answer_too_long' using errcode = '22023';
    end if;
    update public.exam_attempts
    set answers = answers || jsonb_build_object(p_question_id::text, p_answer),
        checked = checked || p_question_id,
        saved_at = now()
    where id = p_attempt_id
    returning * into v_att;
  end if;

  return public._checked_feedback(v_att, p_question_id);
end;
$$;

-- ผลตรวจของทุกข้อที่ล็อกแล้ว (กลับมาทำต่อหลังเน็ตหลุด/รีเฟรช)
create or replace function public.exam_checked_feedback(p_attempt_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_att public.exam_attempts%rowtype;
begin
  select * into v_att from public.exam_attempts where id = p_attempt_id;
  if not found or v_att.student_id is distinct from public.current_student_id() then
    raise exception 'attempt_not_found' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_object_agg(c.id::text, public._checked_feedback(v_att, c.id))
    from unnest(v_att.checked) as c(id)
  ), '{}'::jsonb);
end;
$$;

revoke execute on function
  public._checked_feedback(public.exam_attempts, uuid),
  public.check_exam_answer(uuid, uuid, jsonb),
  public.exam_checked_feedback(uuid)
from public, anon, authenticated;

grant execute on function
  public.check_exam_answer(uuid, uuid, jsonb),
  public.exam_checked_feedback(uuid)
to authenticated;

-- >>>>>>>>>> migrations/20261028000019_reset_session_scores.sql
-- =============================================================
-- 019 รีเซ็ตคาบของนักเรียน 1 คนแบบล้างคะแนนด้วย (ให้ทำคาบนั้นใหม่ได้จริง)
--   เดิมรีเซ็ตแค่ขั้นที่ทำเสร็จ — งาน/ข้อสอบ/เกมที่ส่งแล้วยังอยู่ ทำให้ระบบล็อกขั้น
--   นับว่าผ่านเองทันที และข้อสอบที่ทำได้ครั้งเดียวทำใหม่ไม่ได้
--   * ม.3  admin_reset_session_scores: ลบขั้นที่ทำเสร็จ งานที่ส่ง (รวมคะแนนที่ครูตรวจ)
--          ผลสอบ/Exit ticket ผลเกมประจำคาบ และ XP ที่ได้จากสิ่งเหล่านั้น
--   * ม.5  dbq_admin_reset_session: ลบใบงานที่ส่ง และคะแนนเกมประจำคาบเพิ่มด้วย
--   เหรียญที่ได้ไปแล้วยังอยู่ · ไฟล์ที่อัปโหลดไว้ใน storage ไม่ถูกลบ
-- =============================================================

create or replace function public.admin_reset_session_scores(p_student_id uuid, p_session_no int)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_steps int;
  v_subs  int;
  v_exams int;
  v_games int;
  v_xp    int := 0;
  v_n     int;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.students where id = p_student_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  delete from public.session_progress where student_id = p_student_id and session_no = p_session_no;
  get diagnostics v_steps = row_count;

  -- XP จากการส่งงาน และ Exit ticket ของคาบนี้
  delete from public.xp_events x
  where x.student_id = p_student_id
    and ((x.source = 'assignment' and x.ref_id in (select id from public.assignments where session_no = p_session_no))
      or (x.source = 'exit_ticket' and x.ref_id in (select id from public.exams where session_no = p_session_no)));
  get diagnostics v_n = row_count;
  v_xp := v_xp + v_n;

  -- งานที่ส่ง + คะแนนสมุดคะแนนที่มาจากชุดสอบของคาบนี้
  delete from public.submissions s
  where s.student_id = p_student_id
    and s.assignment_id in (
      select id from public.assignments where session_no = p_session_no
      union
      select assignment_id from public.exams where session_no = p_session_no and assignment_id is not null
    );
  get diagnostics v_subs = row_count;

  delete from public.exam_attempts a
  where a.student_id = p_student_id
    and a.exam_id in (select id from public.exams where session_no = p_session_no);
  get diagnostics v_exams = row_count;

  -- เกมประจำคาบ: XP ของแต่ละรอบ แล้วจึงลบรอบที่เล่น
  delete from public.xp_events x
  where x.student_id = p_student_id and x.source = 'game'
    and x.ref_id in (
      select gp.id from public.game_plays gp
      join public.games g on g.id = gp.game_id
      join public.class_sessions cs on cs.game_slug = g.slug
      where gp.student_id = p_student_id and cs.session_no = p_session_no
    );
  get diagnostics v_n = row_count;
  v_xp := v_xp + v_n;

  delete from public.game_plays gp
  using public.games g, public.class_sessions cs
  where gp.student_id = p_student_id and gp.game_id = g.id
    and cs.game_slug = g.slug and cs.session_no = p_session_no;
  get diagnostics v_games = row_count;

  return jsonb_build_object('ok', true, 'steps', v_steps, 'submissions', v_subs, 'exam_attempts', v_exams, 'game_plays', v_games, 'xp_events', v_xp);
end;
$$;

revoke execute on function public.admin_reset_session_scores(uuid, int) from public, anon;
grant execute on function public.admin_reset_session_scores(uuid, int) to authenticated;

-- ม.5: รีเซ็ตคาบล้างใบงานที่ส่งและคะแนนเกมประจำคาบด้วย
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

  -- เกมที่ใช้หลายคาบ: ล้างเฉพาะเมื่อคาบนี้เป็นคาบแรกของเกม (คาบที่ผลเกมนับเข้า)
  delete from public.dbq_game_scores g
  where g.student_id = p_student_id and v_game is not null and g.game_key = v_game
    and p_session = (select min(session_no) from public.dbq_lessons where game_key = v_game);
  get diagnostics v_games = row_count;

  return jsonb_build_object('ok', true, 'steps', v_steps, 'items', v_items, 'xp_events', v_xp, 'worksheets', v_ws, 'game_scores', v_games);
end;
$$;

-- >>>>>>>>>> migrations/20261028000020_dbquest_teacher_lock_only.sql
-- =============================================================
-- 020 DB Quest (ม.5): คาบเปิดเฉพาะเมื่อครูปลดล็อกให้ห้องเท่านั้น
--   เดิม: คาบ 1 เปิดเสมอ (is_unlocked_default) และคาบถัดไปเปิดเองเมื่อทำคาบก่อนหน้าครบ 80%
--         ครูล็อกคาบไว้แล้ว นักเรียนที่ทำคาบก่อนหน้าครบก็ยังเปิดจากหน้าบทเรียนได้
--   ใหม่: เปิดได้ก็ต่อเมื่อมีแถวใน dbq_classroom_unlocks ของห้องนักเรียน (ครูกดเปิด/ปิดในหน้าปลดล็อกคาบ)
--   ห้องที่มีอยู่แล้ว: เปิดคาบที่เคย "เปิดเสมอ" (คาบ 1) ให้ต่อ ครูล็อกทีหลังได้
--   เกณฑ์ unlock_threshold_pct ไม่ใช้เปิดคาบอีกต่อไป (คงค่าไว้ในตาราง)
-- =============================================================

create or replace function public.dbq_is_session_open(p_student uuid, p_session int)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dbq_classroom_unlocks u
    join public.students st on st.classroom_id = u.classroom_id
    where st.id = p_student and u.session_no = p_session
  )
$$;

insert into public.dbq_classroom_unlocks (classroom_id, session_no)
select c.id, l.session_no
from public.classrooms c
cross join public.dbq_lessons l
where c.course = 'dbquest_m5' and l.is_unlocked_default
on conflict do nothing;

-- ห้อง ม.5 ที่สร้างใหม่ / คาบที่ตั้งเป็น "เปิดตั้งแต่ต้น": ใส่แถวปลดล็อกให้ห้องไว้ก่อน (ครูกดล็อกทีหลังได้)
create or replace function public.dbq_default_unlocks_for_room()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.course = 'dbquest_m5' then
    insert into public.dbq_classroom_unlocks (classroom_id, session_no)
    select new.id, l.session_no from public.dbq_lessons l where l.is_unlocked_default
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.dbq_default_unlocks_for_lesson()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.is_unlocked_default and (tg_op = 'INSERT' or not old.is_unlocked_default) then
    insert into public.dbq_classroom_unlocks (classroom_id, session_no)
    select c.id, new.session_no from public.classrooms c where c.course = 'dbquest_m5'
    on conflict do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists dbq_default_unlocks_room on public.classrooms;
create trigger dbq_default_unlocks_room
  after insert or update of course on public.classrooms
  for each row execute function public.dbq_default_unlocks_for_room();

drop trigger if exists dbq_default_unlocks_lesson on public.dbq_lessons;
create trigger dbq_default_unlocks_lesson
  after insert or update of is_unlocked_default on public.dbq_lessons
  for each row execute function public.dbq_default_unlocks_for_lesson();

revoke execute on function public.dbq_default_unlocks_for_room(), public.dbq_default_unlocks_for_lesson() from public, anon, authenticated;

-- >>>>>>>>>> migrations/20261028000021_dbquest_map_unlocked_at.sql
-- =============================================================
-- 021 DB Quest (ม.5): แผนที่คาบส่งเวลาที่ครูปลดล็อกให้ห้องของนักเรียน (unlocked_at)
--   หน้าแรกใช้เลือก "คาบปัจจุบัน" = คาบที่ครูเปิดล่าสุด (เหมือนหน้าแรก ม.3)
--   ครู/ดูตัวอย่าง: unlocked_at = null (เห็นทุกคาบเปิด)
-- =============================================================

create or replace function public.dbq_my_map()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.dbq_student_id();
  v_admin boolean := public.is_admin();
begin
  perform public.dbq_require_member();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'session_no', l.session_no,
      'unit_no', l.unit_no,
      'kind', l.kind,
      'title', l.title,
      'open', v_admin or public.dbq_is_session_open(v_sid, l.session_no),
      'pct', case when v_sid is null then null else public.dbq_session_pct(v_sid, l.session_no) end,
      'unlocked_at', u.unlocked_at
    ) order by l.session_no)
    from public.dbq_lessons l
    left join public.students st on st.id = v_sid
    left join public.dbq_classroom_unlocks u on u.classroom_id = st.classroom_id and u.session_no = l.session_no
  ), '[]'::jsonb);
end;
$$;

-- >>>>>>>>>> migrations/20261028000022_dbquest_per_session_scores.sql
-- =============================================================
-- 022 DB Quest (ม.5): คะแนนใบงานและเกมแบ่งเป็นรายคาบ
--   เดิม: ใบงาน = คะแนนที่ได้ / คะแนนเต็มของใบงานที่ "มีอยู่ตอนนี้" (2 ใบ)
--         เกม   = คะแนนดีที่สุด / เกมที่ "มีอยู่ตอนนี้" (2 เกม)
--         => เรียนคาบเดียวได้ ~17 จาก 100
--   ใหม่: แบ่งเป็นช่องตามคาบเนื้อหาทั้งหมด (kind = 'lesson', 17 คาบ) คาบละส่วนเท่ากัน
--         ใบงาน: คาบละ (คะแนนที่ตรวจแล้ว / คะแนนเต็มใบงานของคาบนั้น) — คาบที่ยังไม่มีใบงาน = 0
--         เกม:   คาบละ (คะแนนดีที่สุดของเกมคาบนั้น / 100)          — คาบที่ยังไม่มีเกม = 0
--         หมวด % = ผลรวมทุกคาบ / จำนวนคาบ  => ทำครบ 1 คาบ ≈ (25 + 10) / 17 ≈ 2 คะแนน
--   earned / max ของสองหมวดนี้ = จำนวนคาบ (เช่น 1.5 / 17 คาบ)
--   หมวดที่ครูกรอกเอง (unit_quiz, project, attendance, midterm, final) เหมือนเดิม
-- =============================================================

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
begin
  foreach v_cat in array array['worksheet', 'unit_quiz', 'game', 'project', 'attendance', 'midterm', 'final'] loop
    v_weight := coalesce((v_w ->> v_cat)::numeric, 0);
    if v_cat = 'worksheet' then
      -- ช่อง = คาบเนื้อหาทุกคาบ + คาบอื่นที่มีใบงาน (ใบงานไม่ผูกคาบ = ช่องของตัวเอง)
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
      -- least() ข้าม null จึงต้อง coalesce ก่อน (ยังไม่เล่น = 0)
      select coalesce(sum(least(coalesce(b.best, 0), 100)), 0) / 100.0, count(*)
        into v_earned, v_max
      from slots sl
      left join best b on b.game_key = sl.game_key;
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
      'unit', case when v_cat in ('worksheet', 'game') then 'session' end,
      'pct', v_pct,
      'points', case when v_pct is null then null else round(v_pct * v_weight / 100, 2) end
    ));
    if v_pct is not null then
      v_total := v_total + v_pct * v_weight / 100;
      v_avail := v_avail + v_weight;
    end if;
  end loop;

  return jsonb_build_object(
    'categories', v_cats,
    'total', round(v_total, 2),           -- คะแนนสะสมเต็ม 100 (หมวดที่ยังไม่มีคะแนน = 0)
    'available', v_avail,                 -- น้ำหนักรวมของหมวดที่มีคะแนนแล้ว
    'current_pct', case when v_avail > 0 then round(100 * v_total / v_avail, 2) end
  );
end;
$$;

-- >>>>>>>>>> migrations/20261028000023_session_medals.sql
-- =============================================================
-- 023 เหรียญรายคาบ (ทั้ง ม.3 และ DB Quest ม.5) + อันดับตามเหรียญ + นับการเข้าสู่ระบบ
--   * เหรียญ: ทุกคาบที่มีงานคิดคะแนน นักเรียนได้เหรียญตามคะแนนของตัวเองในคาบนั้น
--       ทอง ≥ 90% · เงิน ≥ 75% · ทองแดง ≥ 50% (ยังไม่ตรวจ/ยังไม่เล่น = 0 เหรียญจะขึ้นเมื่อครูตรวจ)
--       ม.3:      คะแนนงานที่ตรวจแล้วในคาบ / คะแนนเต็มของงานในคาบ (หักส่งช้าตามตั้งค่า)
--       DB Quest: เฉลี่ย (ใบงานที่ตรวจแล้ว / เต็ม) กับ (คะแนนเกมดีที่สุด / 100) ของคาบนั้น
--     คำนวณสดทุกครั้ง ไม่เก็บลงตาราง (ครูแก้คะแนนแล้วเหรียญเปลี่ยนตามทันที)
--   * อันดับในห้อง: เรียงตามเหรียญ ทอง → เงิน → ทองแดง (เลิกใช้ XP — ข้อมูล XP เดิมยังเก็บไว้)
--   * students.login_count + register_login(): หน้าเว็บใช้แสดงความยินดีกับวิวัฒนาการทุกครั้งที่เข้าสู่ระบบ ยกเว้นครั้งแรก
-- =============================================================

create or replace function public.medal_tier(p_pct numeric)
returns text
language sql immutable
set search_path = ''
as $$
  select case when p_pct >= 90 then 'gold' when p_pct >= 75 then 'silver' when p_pct >= 50 then 'bronze' end
$$;

-- ---------- ม.3 ----------
create or replace function public.m3_session_medals(p_sid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with st as (
    select coalesce(late_penalty_enabled, false) as pen, coalesce(late_penalty_pct, 0) as pct from public.app_settings where id = 1
  ),
  items as (
    select a.session_no, a.max_score,
           case
             when s.status = 'graded' and s.score is not null then
               least(greatest(s.score, 0), a.max_score)
               * case when (select pen from st) and a.due_at is not null and s.submitted_at > a.due_at
                      then 1 - (select pct from st) / 100 else 1 end
             else 0
           end as earned
    from public.assignments a
    left join public.submissions s on s.assignment_id = a.id and s.student_id = p_sid
    where a.session_no is not null and a.max_score > 0
  ),
  per as (
    select session_no, round(100 * sum(earned) / sum(max_score), 2) as pct from items group by session_no
  )
  select coalesce(jsonb_agg(jsonb_build_object('session_no', session_no, 'pct', pct, 'tier', public.medal_tier(pct)) order by session_no), '[]'::jsonb)
  from per
$$;

-- เหรียญของฉัน (ม.3) — ครูดูตัวอย่าง = รายการว่าง
create or replace function public.my_medals()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
begin
  if public.current_app_role() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_sid is null then
    return '[]'::jsonb;
  end if;
  return public.m3_session_medals(v_sid);
end;
$$;

-- ---------- DB Quest ----------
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
  parts as (select * from ws union all select * from gm),
  per as (select session_no, round(100 * avg(ratio), 2) as pct from parts group by session_no)
  select coalesce(jsonb_agg(jsonb_build_object('session_no', session_no, 'pct', pct, 'tier', public.medal_tier(pct)) order by session_no), '[]'::jsonb)
  from per
$$;

-- นับเหรียญจากรายการ (ใช้จัดอันดับ)
create or replace function public.medal_counts(p_medals jsonb)
returns table (gold int, silver int, bronze int)
language sql immutable
set search_path = ''
as $$
  select count(*) filter (where m ->> 'tier' = 'gold')::int,
         count(*) filter (where m ->> 'tier' = 'silver')::int,
         count(*) filter (where m ->> 'tier' = 'bronze')::int
  from jsonb_array_elements(coalesce(p_medals, '[]'::jsonb)) m
$$;

-- คะแนนของฉัน: เพิ่ม medals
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
        'status', case when s.id is null then 'missing' when s.graded_at is null then 'submitted' else 'graded' end,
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

-- อันดับในห้อง DB Quest: เรียงตามเหรียญ (แสดงแค่ชื่อเล่น)
create or replace function public.dbq_leaderboard()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid  uuid := public.dbq_student_id();
  v_room uuid;
begin
  perform public.dbq_require_member();
  if not coalesce((select (value #>> '{}')::boolean from public.dbq_settings where key = 'leaderboard_enabled'), true) then
    return jsonb_build_object('enabled', false, 'rows', '[]'::jsonb);
  end if;
  select classroom_id into v_room from public.students where id = v_sid;
  return jsonb_build_object('enabled', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
      'rank', r.rank, 'nickname', r.nickname, 'avatar', r.avatar,
      'gold', r.gold, 'silver', r.silver, 'bronze', r.bronze, 'is_me', r.id = v_sid
    ) order by r.rank, r.nickname)
    from (
      select t.*, rank() over (order by t.gold desc, t.silver desc, t.bronze desc) as rank
      from (
        select st.id, coalesce(nullif(st.nickname, ''), st.first_name) as nickname, st.avatar, mc.gold, mc.silver, mc.bronze
        from public.students st
        cross join lateral public.medal_counts(public.dbq_session_medals(st.id)) mc
        where st.is_active and st.classroom_id = v_room
      ) t
    ) r
    where r.rank <= 10 or r.id = v_sid
  ), '[]'::jsonb));
end;
$$;

-- ลีดเดอร์บอร์ด ม.3: เรียงตามเหรียญ (เฉพาะห้อง ม.3) — เปลี่ยนคอลัมน์ผลลัพธ์จึงต้อง drop ก่อน
drop function if exists public.leaderboard(text, uuid);
create function public.leaderboard(p_scope text default 'class', p_classroom_id uuid default null)
returns table (rank int, nickname text, avatar text, classroom_name text, gold int, silver int, bronze int, is_me boolean)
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
    select s.id, coalesce(nullif(s.nickname, ''), s.first_name) as nick, s.avatar, c.name as room, mc.gold, mc.silver, mc.bronze
    from public.students s
    left join public.classrooms c on c.id = s.classroom_id
    cross join lateral public.medal_counts(public.m3_session_medals(s.id)) mc
    where s.is_active and coalesce(c.course, 'design_m3') = 'design_m3' and (v_room is null or s.classroom_id = v_room)
  ), ranked as (
    select (rank() over (order by t.gold desc, t.silver desc, t.bronze desc))::int as r, t.* from totals t
  )
  select r.r, r.nick, r.avatar, r.room, r.gold, r.silver, r.bronze, r.id = v_me
  from ranked r
  where v_admin or v_mode <> 'top10' or r.r <= 10 or r.id = v_me
  order by r.r, r.nick;
end;
$$;

-- ตรวจงานแล้วเหรียญเปลี่ยน: ให้หน้าลีดเดอร์บอร์ดโหลดใหม่
drop trigger if exists submissions_tick on public.submissions;
create trigger submissions_tick after insert or update of score, status or delete on public.submissions
  for each statement execute function public._tick_leaderboard();

-- ---------- นับการเข้าสู่ระบบ ----------
alter table public.students add column if not exists login_count int not null default 0;

-- เรียกหลังเข้าสู่ระบบสำเร็จ: +1 แล้วคืนจำนวนครั้ง "ก่อนหน้า" (0 = ครั้งแรก)
create or replace function public.register_login()
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid  uuid := public.current_student_id();
  v_prev int;
begin
  if v_sid is null then
    return 0;
  end if;
  update public.students set login_count = login_count + 1 where id = v_sid
  returning login_count - 1 into v_prev;
  return coalesce(v_prev, 0);
end;
$$;

revoke execute on function
  public.m3_session_medals(uuid),
  public.dbq_session_medals(uuid)
from public, anon, authenticated;

revoke execute on function
  public.my_medals(),
  public.leaderboard(text, uuid),
  public.register_login(),
  public.dbq_my_scores(),
  public.dbq_leaderboard()
from public, anon;

grant execute on function
  public.my_medals(),
  public.leaderboard(text, uuid),
  public.register_login(),
  public.dbq_my_scores(),
  public.dbq_leaderboard()
to authenticated;

-- >>>>>>>>>> migrations/20261028000024_backfill_login_count.sql
-- =============================================================
-- 024 แก้: ตอนเพิ่ม students.login_count (023) ทุกคนเริ่มที่ 0
--   => นักเรียนที่ใช้งานมานานแล้ว เข้าสู่ระบบครั้งแรกหลังอัปเดตถูกนับเป็น "ครั้งแรก" จึงไม่ได้หน้าต่างทักทาย
--   นักเรียนที่เคยเข้าสู่ระบบแล้ว (bound_auth_uid ไม่ว่าง — ออกจากระบบไม่ล้างค่านี้) ตั้งเป็น 1
--   คนที่ยังไม่เคยเข้าเลยคงเป็น 0 (ครั้งแรกจริงยังไม่ทักทาย) · รันซ้ำได้ ไม่กระทบคนที่นับไปแล้ว
-- =============================================================

update public.students
set login_count = 1
where login_count = 0 and bound_auth_uid is not null;

-- >>>>>>>>>> migrations/20261028000025_dbquest_so_far_score.sql
-- =============================================================
-- 025 DB Quest (ม.5): คะแนนที่ทำได้ตอนนี้ (so_far) สำหรับวิวัฒนาการ
--   คะแนนรวม (total) ยังแบ่ง 17 คาบเหมือนเดิม — แต่วิวัฒนาการใช้ so_far
--   = ผลงานเฉพาะคาบที่ครูเปิดให้ห้องแล้ว (เฉลี่ยตามน้ำหนักของหมวดที่มีให้นับ)
--   ใบงานที่ส่งแล้วแต่ครูยังไม่ตรวจไม่นับ (ไม่ดึงคะแนนลง) · ยังไม่ส่ง = 0
-- =============================================================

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
begin
  foreach v_cat in array array['worksheet', 'unit_quiz', 'game', 'project', 'attendance', 'midterm', 'final'] loop
    v_weight := coalesce((v_w ->> v_cat)::numeric, 0);
    if v_cat = 'worksheet' then
      -- ช่อง = คาบเนื้อหาทุกคาบ + คาบอื่นที่มีใบงาน (ใบงานไม่ผูกคาบ = ช่องของตัวเอง)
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
      -- least() ข้าม null จึงต้อง coalesce ก่อน (ยังไม่เล่น = 0)
      select coalesce(sum(least(coalesce(b.best, 0), 100)), 0) / 100.0, count(*)
        into v_earned, v_max
      from slots sl
      left join best b on b.game_key = sl.game_key;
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
      'unit', case when v_cat in ('worksheet', 'game') then 'session' end,
      'pct', v_pct,
      'points', case when v_pct is null then null else round(v_pct * v_weight / 100, 2) end
    ));
    if v_pct is not null then
      v_total := v_total + v_pct * v_weight / 100;
      v_avail := v_avail + v_weight;
    end if;

    -- คะแนนที่ทำได้ตอนนี้ (วิวัฒนาการ): เฉพาะคาบที่เปิดให้ห้องแล้ว
    --   ใบงาน: ตรวจแล้ว = คะแนนจริง · ยังไม่ส่ง = 0 · ส่งแล้วรอตรวจ = ยังไม่นับ
    --   เกม: คาบที่เปิดและมีเกม คะแนนดีที่สุด / 100 (ยังไม่เล่น = 0)
    --   หมวดที่ครูกรอก: นับเมื่อกรอกแล้ว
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
    'total', round(v_total, 2),           -- คะแนนสะสมเต็ม 100 (หมวดที่ยังไม่มีคะแนน = 0)
    'available', v_avail,                 -- น้ำหนักรวมของหมวดที่มีคะแนนแล้ว
    'current_pct', case when v_avail > 0 then round(100 * v_total / v_avail, 2) end,
    'so_far', case when v_sf_w > 0 then round(100 * v_sf_sum / v_sf_w, 2) else 0 end  -- ใช้กับวิวัฒนาการ
  );
end;
$$;

-- >>>>>>>>>> migrations/20261028000026_m3_game_score.sql
-- =============================================================
-- 026 ม.3: เกมประจำคาบนับเป็นหมวด "เกม" ในคะแนนรวม (เหมือน DB Quest ม.5)
--   * คาบที่มีเกม (class_sessions.game_slug → games ที่เปิดใช้) = 1 ช่อง คาบละส่วนเท่ากัน
--     คะแนนช่อง = คะแนนเกมดีที่สุด / คะแนนเต็มของเกม · ยังไม่เล่น = 0
--   * m3_game_best(): คะแนนเกมดีที่สุดรายคาบ — นักเรียนได้ของตัวเอง · ครูได้ทุกคน
--   * น้ำหนัก: ตั้งค่าที่ยังไม่มี "game" → แบ่งจากงาน 10 (งาน 30 → งาน 20 + เกม 10) ครูปรับได้ในตั้งค่า
--   * เหรียญรายคาบ ม.3: เฉลี่ย (งานที่ตรวจแล้ว / เต็ม) กับ (เกมดีที่สุด / เต็ม) ของคาบนั้น
-- =============================================================

create or replace function public.m3_game_best()
returns table (student_id uuid, session_no int, best numeric)
language sql stable security definer
set search_path = ''
as $$
  select gp.student_id, cs.session_no, least(greatest(max(gp.score), 0), max(g.max_score))::numeric as best
  from public.class_sessions cs
  join public.games g on g.slug = cs.game_slug and g.is_active
  join public.game_plays gp on gp.game_id = g.id
  where public.is_admin() or gp.student_id = public.current_student_id()
  group by gp.student_id, cs.session_no
$$;

revoke execute on function public.m3_game_best() from public, anon;
grant execute on function public.m3_game_best() to authenticated;

-- น้ำหนักเกม (ครั้งเดียว: เฉพาะตั้งค่าที่ยังไม่มี game)
update public.app_settings
set score_weights = score_weights || jsonb_build_object(
      'game', case when coalesce((score_weights ->> 'work')::numeric, 0) >= 10 then 10 else 0 end,
      'work', case when coalesce((score_weights ->> 'work')::numeric, 0) >= 10
                   then (score_weights ->> 'work')::numeric - 10
                   else coalesce((score_weights ->> 'work')::numeric, 0) end),
    updated_at = now()
where not (score_weights ? 'game');

alter table public.app_settings alter column score_weights set default
  '{"work":20,"game":10,"project":15,"unit_test":15,"midterm":20,"final":20,"affective":0}'::jsonb;

-- เหรียญรายคาบ ม.3 (รวมเกม)
create or replace function public.m3_session_medals(p_sid uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with st as (
    select coalesce(late_penalty_enabled, false) as pen, coalesce(late_penalty_pct, 0) as pct from public.app_settings where id = 1
  ),
  items as (
    select a.session_no, a.max_score,
           case
             when s.status = 'graded' and s.score is not null then
               least(greatest(s.score, 0), a.max_score)
               * case when (select pen from st) and a.due_at is not null and s.submitted_at > a.due_at
                      then 1 - (select pct from st) / 100 else 1 end
             else 0
           end as earned
    from public.assignments a
    left join public.submissions s on s.assignment_id = a.id and s.student_id = p_sid
    where a.session_no is not null and a.max_score > 0
  ),
  ws as (
    select session_no, sum(earned) / sum(max_score) as ratio from items group by session_no
  ),
  gm as (
    select cs.session_no,
           least(greatest(coalesce((select max(gp.score) from public.game_plays gp where gp.student_id = p_sid and gp.game_id = g.id), 0), 0), g.max_score)::numeric
             / g.max_score as ratio
    from public.class_sessions cs
    join public.games g on g.slug = cs.game_slug and g.is_active
  ),
  parts as (select * from ws union all select * from gm),
  per as (select session_no, round(100 * avg(ratio), 2) as pct from parts group by session_no)
  select coalesce(jsonb_agg(jsonb_build_object('session_no', session_no, 'pct', pct, 'tier', public.medal_tier(pct)) order by session_no), '[]'::jsonb)
  from per
$$;

revoke execute on function public.m3_session_medals(uuid) from public, anon, authenticated;

-- >>>>>>>>>> migrations/20261028000027_dbquest_session_quiz.sql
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

-- >>>>>>>>>> migrations/20261028000028_dbquest_return_worksheet.sql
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

-- >>>>>>>>>> migrations/20261028000029_m3_return_rules.sql
-- =============================================================
-- 029 ม.3: ส่งงานคืนให้แก้ ใช้กติกาเดียวกับ ม.5 (028)
--   * grade_submission(..., 'returned'): ต้องมีคอมเมนต์ (feedback_required) และล้างคะแนน
--     นักเรียนแก้แล้วส่งใหม่ = status กลับเป็น submitted (นโยบาย RLS เดิม)
-- =============================================================

create or replace function public.grade_submission(
  p_submission_id uuid,
  p_score numeric,
  p_feedback text,
  p_status text default 'graded'
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_max numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('graded', 'returned') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select a.max_score into v_max
  from public.submissions s join public.assignments a on a.id = s.assignment_id
  where s.id = p_submission_id;
  if v_max is null then
    raise exception 'submission_not_found' using errcode = '22023';
  end if;
  if p_score is not null and (p_score < 0 or p_score > v_max) then
    raise exception 'score_out_of_range' using errcode = '22023';
  end if;
  if p_status = 'graded' and p_score is null then
    raise exception 'score_required' using errcode = '22023';
  end if;
  -- ส่งคืน: ต้องบอกว่าแก้ตรงไหน และล้างคะแนน (ตรวจใหม่เมื่อนักเรียนส่งฉบับแก้ไข)
  if p_status = 'returned' and length(btrim(coalesce(p_feedback, ''))) = 0 then
    raise exception 'feedback_required' using errcode = '22023';
  end if;
  if length(coalesce(p_feedback, '')) > 2000 then
    raise exception 'feedback_too_long' using errcode = '22023';
  end if;
  update public.submissions
  set score = case when p_status = 'returned' then null else p_score end, feedback = nullif(btrim(coalesce(p_feedback, '')), ''), status = p_status
  where id = p_submission_id;
end;
$$;

-- >>>>>>>>>> migrations/20261028000030_activity_score.sql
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

-- >>>>>>>>>> migrations/20261028000031_m3_answer_keys.sql
-- =============================================================
-- 031 เฉลยใบงาน ม.3 (เห็นเฉพาะครู ตอนตรวจงาน)
--   ตารางแยกจาก assignments เพราะนักเรียนอ่าน assignments ได้ · ตารางนี้อ่านได้เฉพาะครู
--   ผูกกับงานด้วยชื่องาน (title) · สร้างจาก supabase/m3_keys.json ด้วย scripts/build-m3-keys.mjs
-- =============================================================

create table if not exists public.assignment_keys (
  title text primary key,
  session_no int,
  sample text,           -- คำตอบตัวอย่าง (ข้อความ)
  sample_rows jsonb,     -- คำตอบตัวอย่างแบบตาราง (แถวละ array ตรงกับคอลัมน์ของใบงาน)
  look_for jsonb not null default '[]'::jsonb, -- จุดที่ต้องดูตอนตรวจ / ที่นักเรียนมักผิด
  updated_at timestamptz not null default now()
);

alter table public.assignment_keys enable row level security;
drop policy if exists assignment_keys_admin on public.assignment_keys;
create policy assignment_keys_admin on public.assignment_keys
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.assignment_keys from anon;
grant select, insert, update, delete on public.assignment_keys to authenticated;

insert into public.assignment_keys (session_no, title, sample, sample_rows, look_for) values
  (1, 'ใบงาน IPO ของอุปกรณ์รอบตัว', null, '[["ตู้ ATM","เสียบบัตร + กดรหัส PIN ผ่านแป้นกด/จอสัมผัส","ตรวจรหัสกับธนาคาร เช็กยอดเงิน หักยอดที่ถอน","จ่ายธนบัตรออกช่องจ่ายเงิน + พิมพ์สลิป + แสดงยอดบนจอ"],["สแกนจ่ายเงินที่โรงอาหาร","สแกน QR Code ร้านด้วยกล้องมือถือ + ใส่จำนวนเงิน","แอปธนาคารโอนเงินจากบัญชีเราไปบัญชีร้าน","หน้าจอแสดงสลิป/แจ้งเตือน “โอนสำเร็จ” ทั้งฝั่งเราและร้าน"],["ลำโพงอัจฉริยะ","รับเสียงพูดผ่านไมโครโฟน “เปิดเพลง…”","แปลงเสียงเป็นข้อความ เข้าใจคำสั่ง ค้นหาเพลงบนอินเทอร์เน็ต","เล่นเพลงออกลำโพง + ไฟสถานะกะพริบ"]]'::jsonb, '["แยก Input / Process / Output ถูกขั้น (มักเอาสิ่งที่แสดงผลไปใส่ช่อง Process)","ระบุอุปกรณ์ที่ใช้ในช่อง Input และ Output ด้วย ไม่ใช่บอกแค่ข้อมูล","Process ต้องเป็นการคิด/คำนวณ/ตรวจสอบ ไม่ใช่การกดปุ่ม"]'::jsonb),
  (2, 'กิจกรรม 1.1 ไทม์ไลน์เทคโนโลยี', null, null, '["แต่ละช่วงบอกลักษณะเทคโนโลยีได้ถูก (อดีต → ปัจจุบัน → อนาคต)","ปัจจัยการเปลี่ยนแปลงสมเหตุสมผล เช่น ความต้องการของคน ความรู้ใหม่ ปัญหาเดิม เศรษฐกิจ","การคาดการณ์อนาคตมีเหตุผลรองรับ ไม่ใช่จินตนาการลอย ๆ","ตัวอย่างในใบงานของนักเรียนเป็นคนละเรื่องกับตัวอย่างที่ให้ดู (ไม่ลอกตัวอย่าง)"]'::jsonb),
  (3, 'กิจกรรม 1.2 ยากแค่ไหนกว่าจะได้ใช้รถยนต์', null, null, '["เปรียบเทียบครบทุกหัวข้อในตาราง","ตัวเลขค่าใช้จ่ายคำนวณถูก (ตรวจการบวก/คูณ และหน่วยบาท)","สรุปได้ว่าเทคโนโลยีช่วยให้สะดวก/ประหยัดขึ้นอย่างไร"]'::jsonb),
  (4, 'ใบงานวิเคราะห์ระบบส่งของ', null, null, '["ครบ 5 ขั้น: รับคำสั่งซื้อ → คลัง/แพ็ก → คัดแยก → ขนส่ง → ส่งถึงผู้รับ","เทคโนโลยีเหมาะกับขั้น เช่น บาร์โค้ด/RFID ที่คลัง GPS ที่ขนส่ง","แถวสุดท้ายเสนอแนวทางปรับปรุงที่แก้ปัญหาได้จริง และบอกประโยชน์"]'::jsonb),
  (5, 'ใบงาน: นักสืบเทคโนโลยีในจานโปรด', null, '[["🌾 ต้นทางวัตถุดิบ","(ตัวอย่าง ก๋วยเตี๋ยว) หมู: ฟาร์มระบบปิด, ระบบให้อาหารอัตโนมัติ · ผัก: ระบบน้ำหยด · ข้าว (ทำเส้น): รถเกี่ยวข้าว","หมูโตดี ป่วยน้อย · ผักได้น้ำพอดี ประหยัดน้ำ · เก็บเกี่ยวเร็ว"],["🚚 เดินทางมาถึงร้าน","โรงงานทำเส้นก๋วยเตี๋ยว, ลูกชิ้นจากโรงงาน, รถห้องเย็น, เครื่องชั่งดิจิทัล","เส้นขนาดเท่ากัน ผลิตได้มาก · ลูกชิ้นไม่เสีย · คิดราคาแม่น"],["🍳 ในครัวของร้าน","หม้อต้มน้ำซุปไฟฟ้า/เตาแก๊ส, ตู้แช่, กระบอกลวกเส้น","น้ำซุปร้อนตลอด · ทำได้เร็ว ทีละหลายชาม"],["🙋 ถึงมือเรา","สแกน QR จ่ายเงิน, แอปเดลิเวอรี, ถ้วยฝาล็อก","ไม่ต้องทอน · สั่งถึงบ้าน น้ำซุปไม่หก"],["⏳ เครื่องย้อนเวลา","ชามใส่กลับบ้าน: ถุงพลาสติก → กล่องโฟม → ชามกระดาษย่อยสลายได้","ความต้องการ (สะดวก) · สิ่งแวดล้อม (ลดขยะโฟม) · เศรษฐกิจ (ราคาวัสดุ)"],["💡 ที่ปรึกษาร้านป้าศรี","ข้าวเย็นชืด → กระเป๋าเก็บความร้อนสำหรับไรเดอร์","ฉนวนกันความร้อนออก ราคาไม่แพง · ข้อเสีย: ต้องซื้อหลายใบ ต้องทำความสะอาด"]]'::jsonb, '["ภารกิจ 1–4 ทุกด่านมีเทคโนโลยีจริงของจานที่เลือก อย่างน้อยด่านละ 1 อย่าง และบอกว่าช่วยอะไร (rubric ข้อ 1)","ภารกิจ 5 มีครบ อดีต → ปัจจุบัน → อนาคต และปัจจัยอย่างน้อย 2 ด้าน (ตอบปัจจัยเดียวได้ 0.5)","ภารกิจ 6 ทางแก้ตรงกับปัญหาที่เลือก คุ้มค่ากับร้านเล็ก และบอกข้อเสีย (rubric ข้อ 2)","ระวังลอกตัวอย่างข้าวมันไก่ทั้งชุด: จานที่เลือกต้องเป็นเรื่องอื่น เทคโนโลยีต้องเข้ากับจานนั้น","ทำคนเดียว: คำตอบของเพื่อนที่เลือกจานเดียวกันไม่ควรเหมือนกันทุกคำ"]'::jsonb),
  (6, 'กิจกรรมท้ายบท: เทคโนโลยีเปลี่ยนโลก', null, '[["🗂️ ไทม์ไลน์เทคโนโลยี","(ตัวอย่าง การดูหนัง) โรงหนัง → วิดีโอเทป/ดีวีดี → สตรีมมิงบนมือถือ → อนาคต: หนังที่ AI ปรับเรื่องตามคนดู","อนาคตเป็นความคิดของนักเรียน ไม่มีถูกผิด ขอให้มีเหตุผล"],["🔄 ปัจจัยที่ทำให้เปลี่ยน","ความต้องการ (อยากดูที่บ้านและเลือกเวลาเอง) · เศรษฐกิจ (จ่ายรายเดือนคุ้มกว่าซื้อทีละแผ่น) · วิทย์-คณิต (เครือข่ายเร็ว บีบอัดวิดีโอ)","อย่างน้อย 2 ด้านและอธิบายว่าส่งผลอย่างไร"],["🔬 ความรู้วิทย์-คณิต","การบีบอัดข้อมูลวิดีโอ · คลื่นวิทยุและเครือข่าย 4G/5G · การเข้ารหัสข้อมูลเพื่อป้องกันการละเมิดลิขสิทธิ์","ต้องเกี่ยวกับเทคโนโลยีที่เลือกจริง ไม่ใช่เขียนกว้าง ๆ ว่า \"ใช้วิทยาศาสตร์\""],["⚖️ ผลกระทบบวก-ลบ","บวก: ดูได้ทุกที่ เลือกเรื่องได้เอง · ลบ: ติดหน้าจอ ข้อมูลการดูถูกเก็บ ค่าสมาชิกหลายแอปรวมกันแพง","ต้องมีทั้งสองด้านอย่างละ 2 ข้อ"]]'::jsonb, '["ภารกิจ 1 เรียงอดีต → ปัจจุบัน → อนาคตถูกลำดับเวลา","ภารกิจ 2 มีปัจจัยอย่างน้อย 2 ด้าน และอธิบายว่าส่งผลอย่างไร (ตอบปัจจัยเดียว ได้ 0.5)","ภารกิจ 3 เชื่อมวิทยาศาสตร์หรือคณิตศาสตร์ถูกเรื่อง (rubric ข้อ 1)","ภารกิจ 4 มีผลกระทบทั้งบวกและลบ (rubric ข้อ 2)","ระวังลอกตัวอย่างการถ่ายรูปในบทเรียน: เทคโนโลยีที่เลือกควรเป็นเรื่องอื่น"]'::jsonb),
  (8, 'ใบงานกรณีศึกษาอาชีพ', null, '[["1. ระบุปัญหา","ชาวสวนมะม่วง: รดน้ำไม่ทั่วถึง หน้าแล้งใช้น้ำมากและเหนื่อย"],["2. รวบรวมข้อมูลและแนวคิด","สอบถามเพื่อนบ้าน ค้นข้อมูลระบบน้ำหยด สปริงเกอร์ ตั้งเวลา"],["3. ออกแบบวิธีการแก้ปัญหา","เลือกระบบน้ำหยด + เครื่องตั้งเวลา วาดแผนผังวางท่อ"],["4. วางแผนและดำเนินการ","ซื้ออุปกรณ์ วางท่อตามแผน ติดตั้งปั๊มและเครื่องตั้งเวลา"],["5. ทดสอบ ประเมินผล ปรับปรุง","เปิดทดลอง 1 สัปดาห์ พบปลายท่อน้ำน้อย จึงเพิ่มแรงดันปั๊ม"],["6. นำเสนอผล","เล่าให้ชาวสวนข้างเคียงฟัง ใช้น้ำลดลงและผลผลิตดีขึ้น"]]'::jsonb, '["ปัญหาและเทคโนโลยีที่ใช้แก้สอดคล้องกัน (rubric 1)","ใส่สิ่งที่อาชีพนั้นทำได้ตรงกับแต่ละขั้นของการออกแบบเชิงวิศวกรรม (rubric 1)"]'::jsonb),
  (9, 'แบบบันทึกสัมภาษณ์ชุมชน', null, '[["Who (ใคร)","ป้าสมศรี แม่ค้าขายผลไม้หน้าโรงเรียน"],["What (ปัญหาอะไร)","ผลไม้สุกเร็วและเน่าก่อนขายหมด"],["When (เมื่อไร)","ช่วงหน้าร้อน มี.ค.–พ.ค. โดยเฉพาะช่วงบ่าย"],["Where (ที่ไหน)","แผงขายกลางแจ้ง ไม่มีที่บังแดด"],["Why (ทำไม)","แดดร้อนและอากาศร้อน ไม่มีที่เก็บเย็น"],["How (ตอนนี้แก้อย่างไร)","เอาผ้าเปียกคลุม ช่วยได้นิดหน่อย"],["กรอบของปัญหา","ต้องการที่เก็บผลไม้ให้เย็นที่แผงกลางแจ้ง ใช้ได้โดยไม่ต้องเสียบไฟ ราคาไม่เกิน 500 บาท ยกย้ายได้คนเดียว"]]'::jsonb, '["บันทึก 5W1H ครบทุกช่อง (rubric 1)","กรอบของปัญหาชัด มีเงื่อนไขที่วัดได้ เช่น งบ ขนาด เวลา (rubric 1)"]'::jsonb),
  (10, 'กิจกรรม 2.3 หาทางแก้ปัญหา', 'เลือก: กล่องโฟมบุผ้าเปียก เพราะต้นทุนต่ำ ทำเสร็จได้ใน 1 คาบ ยกได้คนเดียว
อ้างอิง: บทความการเก็บรักษาผักผลไม้ (กรมวิชาการเกษตร) / คลิปทดลองกล่องเย็นแบบไม่ใช้ไฟ', '[["กล่องโฟมบุผ้าเปียก + ฝาปิด","3","3","3","3","12"],["ตู้ทำความเย็นด้วยดินเผาซ้อนกัน (Zeer pot)","2","3","2","2","9"],["ร่มบังแดด + พัดลมโซลาร์เซลล์","1","2","2","2","7"]]'::jsonb, '["อย่างน้อย 3 แนวคิด ให้คะแนนครบทุกเกณฑ์ และช่องรวมบวกถูก (rubric 1)","เลือกแนวคิดที่คะแนนสูงสุด หรืออธิบายเหตุผลถ้าเลือกต่าง + มีแหล่งอ้างอิง (rubric 1)"]'::jsonb),
  (11, 'แบบร่างชิ้นงาน', 'ภาพร่างควรมี: ชื่อชิ้นส่วน (เช่น ฝา ตัวกล่อง ช่องระบายน้ำ) ขนาดเป็นเซนติเมตร (กว้าง × ยาว × สูง) วัสดุแต่ละส่วน (โฟม ผ้าขนหนู ฟอยล์)
แผนขั้นตอน (ตัวอย่าง): 1) ตัดโฟมตามขนาด 2) บุฟอยล์ด้านใน 3) ทำฝา 4) ติดผ้าเปียกรอบนอก 5) ทดสอบวัดอุณหภูมิ', null, '["ภาพร่างมีส่วนประกอบ ขนาด วัสดุ ครบ 3 อย่าง (rubric 2)","แผนขั้นตอนเรียงลำดับทำได้จริง (rubric 1)"]'::jsonb),
  (12, 'โครงงาน: บันทึกความก้าวหน้า', 'วันนี้ทำ: ตัดโฟมและประกอบตัวกล่องเสร็จ
ปัญหา: กาวร้อนละลายโฟม
แก้โดย: เปลี่ยนเป็นเทปกาวสองหน้าและไม้จิ้มฟันยึด
คาบหน้า: ทำฝาและเริ่มทดสอบวัดอุณหภูมิ', null, '["ครบ 4 หัวข้อ: ทำอะไร · ปัญหา · วิธีแก้ · แผนคาบหน้า (rubric 2)","ปัญหาและวิธีแก้สัมพันธ์กัน ไม่เขียนกว้าง ๆ ว่า \"ไม่มีปัญหา\""]'::jsonb),
  (13, 'โครงงาน: ภาพต้นแบบ', 'ภาพอย่างน้อย 2 มุม (ด้านหน้า + ด้านบน/เปิดฝา) ให้เห็นส่วนประกอบสำคัญ
คำอธิบายตัวอย่าง: วางผลไม้ในกล่อง ปิดฝา ผ้าเปียกรอบนอกระเหยน้ำทำให้ด้านในเย็นลง ช่องด้านล่างระบายน้ำที่หยดออก', null, '["ต้นแบบตรงกับแบบร่างคาบ 11 (เทียบขนาด วัสดุ) (rubric 2)","อธิบายการทำงานได้ว่าใช้อย่างไร ทำไมจึงแก้ปัญหาได้ (rubric 1)"]'::jsonb),
  (14, 'โครงงาน: ตารางบันทึกผลทดสอบ', null, '[["1","อุณหภูมิในกล่องหลัง 1 ชม. (เกณฑ์ ≤ 28°C)","31°C","ไม่ผ่าน","เพิ่มผ้าเปียกอีกชั้น และย้ายเข้าที่ร่ม"],["2","อุณหภูมิในกล่องหลัง 1 ชม.","27°C","ผ่าน","–"],["3","ยกได้คนเดียว/น้ำไม่รั่ว","น้ำซึมที่มุมล่าง","ไม่ผ่าน","ปิดรอยต่อด้วยเทปกันน้ำ ทดสอบซ้ำผ่าน"]]'::jsonb, '["ทดสอบอย่างน้อย 3 ครั้ง มีเกณฑ์และตัวเลข/ผลจริง (rubric 2)","ครั้งที่ไม่ผ่านมีการปรับปรุงที่สอดคล้องกับข้อบกพร่อง (rubric 1)"]'::jsonb),
  (15, 'โครงงาน: รายงาน', 'องค์ประกอบที่ควรมี: ปก · บทคัดย่อ · ที่มาและความสำคัญ · วัตถุประสงค์ · ขอบเขต · ข้อมูลที่เกี่ยวข้อง · วิธีดำเนินงาน (แบบร่าง + ขั้นตอน) · ผลการทดสอบ (ตาราง) · สรุปและข้อเสนอแนะ · บรรณานุกรม', null, '["องค์ประกอบครบ (rubric 2)","เนื้อหาชัดเจน มีตาราง/ผลทดสอบจริงจากคาบ 14 (rubric 1)","อ้างอิงเขียนถูกรูปแบบ และอ้างจริงในเนื้อหา (rubric 1)"]'::jsonb),
  (17, 'กิจกรรม 3.1 เพิ่มมูลค่าให้กับเทคโนโลยี', 'สินค้า: กล้วยตาก (เดิมขายถุงละ 40 บาท)
1) บรรจุภัณฑ์: ถุงซิปล็อกมีหน้าต่างใส + ฉลากสวย (+3 บาท)
2) แปรรูป: กล้วยตากเคลือบช็อกโกแลต (+8 บาท)
3) การตลาด: ขายออนไลน์ มีเรื่องราวชุมชนบนฉลาก (+1 บาท)
ต้นทุนเดิม 25 + เพิ่ม 12 = 37 บาท → ขายใหม่ 69 บาท
มูลค่าเพิ่ม: กำไรจาก 15 เป็น 32 บาท/ถุง', null, '["แนวทางอย่างน้อย 3 ด้าน และเหมาะกับสินค้า (rubric 2)","ประมาณต้นทุนและราคาขายใหม่ คำนวณมูลค่าที่เพิ่มได้ถูก (rubric 1)"]'::jsonb),
  (18, 'กิจกรรม 3.2 จัดประเภททรัพย์สินทางปัญญา', null, '[["เพลงประจำโรงเรียน","ลิขสิทธิ์","เป็นงานดนตรีกรรม ได้รับความคุ้มครองทันทีที่สร้าง"],["โลโก้รูปเต่าของแบรนด์น้ำดื่ม","เครื่องหมายการค้า","ใช้แยกสินค้าของบริษัทออกจากของคนอื่น"],["หม้อหุงข้าวระบบใหม่ที่หุงเร็วขึ้น","สิทธิบัตรการประดิษฐ์","เป็นสิ่งประดิษฐ์ใหม่ที่ใช้ทำงานได้"],["รูปทรงขวดน้ำหอมแบบใหม่","สิทธิบัตรการออกแบบผลิตภัณฑ์","คุ้มครองรูปร่างหน้าตาของผลิตภัณฑ์"],["ข้าวหอมมะลิทุ่งกุลาร้องไห้","สิ่งบ่งชี้ทางภูมิศาสตร์ (GI)","คุณภาพมาจากแหล่งผลิตเฉพาะพื้นที่"],["สูตรลับน้ำจิ้มของร้านดัง","ความลับทางการค้า","ข้อมูลที่มีมูลค่าและเจ้าของเก็บเป็นความลับ"],["แอปพลิเคชันที่นักเรียนเขียนเอง","ลิขสิทธิ์ (โปรแกรมคอมพิวเตอร์)","โปรแกรมเป็นงานวรรณกรรมตามกฎหมายลิขสิทธิ์"]]'::jsonb, '["จัดประเภทถูก (rubric 2) — มักสับสน ลิขสิทธิ์ ↔ สิทธิบัตร และ โลโก้ = เครื่องหมายการค้า","ให้เหตุผลตรงกับลักษณะของประเภทนั้น (rubric 1)"]'::jsonb),
  (19, 'กิจกรรมท้ายบท: เพิ่มมูลค่าผลงานตนเอง', 'ภาพ: ภาพร่างผลงานหลังปรับปรุง หรือโลโก้/ฉลากของผลงาน
หมายเหตุควรตอบครบ 5 ข้อในหน้าเนื้อหา เช่น ปรับปรุงอะไร เพิ่มมูลค่าด้านใด ราคาเดิม/ใหม่ ทรัพย์สินทางปัญญาในผลงานเป็นประเภทใด และอ้างอิงแหล่งที่ใช้', null, '["แนวทางเพิ่มมูลค่าเหมาะสมกับผลงาน มีเหตุผล (rubric 1)","ระบุประเภททรัพย์สินทางปัญญาในผลงานถูก และอ้างอิงครบ (rubric 1)"]'::jsonb)
on conflict (title) do update
  set session_no = excluded.session_no, sample = excluded.sample, sample_rows = excluded.sample_rows,
      look_for = excluded.look_for, updated_at = now();

-- >>>>>>>>>> migrations/20261028000032_evolution_race.sql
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

-- >>>>>>>>>> migrations/20261028000033_dbquest_leaderboard_teacher.sql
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

-- >>>>>>>>>> migrations/20261028000034_avatar_photos.sql
-- =============================================================
-- 034 รูปประจำตัวจริง (ม.3 + ม.5)
--   นักเรียนเลือกรูปในเครื่อง → เว็บตัดเป็นวงกลมรอบหน้า (256×256) → อัปโหลด → ครูอนุมัติ → ใช้แทนตัวการ์ตูนทุกที่
--   รูปที่อนุมัติแล้วเก็บใน students.avatar เป็น 'photo:<path>' ฟังก์ชันเดิมทุกตัวที่คืน avatar (อันดับ, whoami ฯลฯ) จึงได้รูปไปเลย
--   ตัวการ์ตูนเดิมจำไว้ที่ avatar_cartoon (ลบรูปแล้วกลับเป็นตัวเดิม)
--   ที่เก็บไฟล์ avatars เป็นแบบส่วนตัว: เห็นรูปที่อนุมัติแล้วได้เฉพาะคนที่เข้าสู่ระบบ · รูปที่รออนุมัติเห็นแค่เจ้าของกับครู
-- =============================================================

alter table public.students add column if not exists photo_path text;       -- รูปที่อนุมัติแล้ว
alter table public.students add column if not exists photo_pending text;    -- รูปที่รอครูอนุมัติ
alter table public.students add column if not exists photo_pending_at timestamptz;
alter table public.students add column if not exists avatar_cartoon text;   -- ตัวการ์ตูนก่อนใช้รูป

-- ---------- ที่เก็บไฟล์ ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 524288, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- รูปนี้เป็นรูปประจำตัวที่อนุมัติแล้วของใครสักคนไหม (ใช้ในสิทธิ์อ่านไฟล์)
create or replace function public.avatar_photo_public(p_name text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.students where photo_path = p_name and is_active)
$$;

drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (
    (storage.foldername(name))[1] = (select public.current_student_id())::text
    or (select public.is_admin())
    or ((select public.current_app_role()) is not null and public.avatar_photo_public(name))
  ));

drop policy if exists avatars_student_insert on storage.objects;
create policy avatars_student_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public.current_student_id())::text);

drop policy if exists avatars_student_delete on storage.objects;
create policy avatars_student_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public.current_student_id())::text);

drop policy if exists avatars_admin_all on storage.objects;
create policy avatars_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'avatars' and (select public.is_admin()))
  with check (bucket_id = 'avatars' and (select public.is_admin()));

-- ---------- นักเรียน ----------
-- สถานะรูปของฉัน
create or replace function public.my_photo()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
begin
  if v_sid is null then
    return jsonb_build_object('photo', null, 'pending', null, 'using_photo', false);
  end if;
  return (
    select jsonb_build_object('photo', photo_path, 'pending', photo_pending, 'using_photo', avatar like 'photo:%')
    from public.students where id = v_sid
  );
end;
$$;

-- ส่งรูปให้ครูอนุมัติ (อัปโหลดไฟล์เสร็จแล้ว) · คืนรูปเก่าที่รออยู่ให้เว็บลบไฟล์ทิ้ง
create or replace function public.submit_my_photo(p_path text)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
  v_old text;
begin
  if v_sid is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  if p_path is null or p_path !~ ('^' || v_sid::text || '/[A-Za-z0-9-]+\.(webp|jpg)$') then
    raise exception 'invalid_path' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'avatars' and name = p_path) then
    raise exception 'file_missing' using errcode = '22023';
  end if;
  select photo_pending into v_old from public.students where id = v_sid;
  update public.students set photo_pending = p_path, photo_pending_at = now() where id = v_sid;
  return jsonb_build_object('remove', case when v_old is null or v_old = p_path then '[]'::jsonb else jsonb_build_array(v_old) end);
end;
$$;

-- ลบรูปของฉัน (ทั้งที่ใช้อยู่และที่รออนุมัติ) กลับไปใช้ตัวการ์ตูนเดิม · คืนไฟล์ให้เว็บลบ
create or replace function public.remove_my_photo()
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid uuid := public.current_student_id();
  v_st  public.students;
begin
  if v_sid is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  select * into v_st from public.students where id = v_sid;
  update public.students
     set avatar = case when avatar like 'photo:%' then coalesce(avatar_cartoon, 'non') else avatar end,
         photo_path = null, photo_pending = null, photo_pending_at = null
   where id = v_sid;
  return jsonb_build_object('remove', (
    select coalesce(jsonb_agg(p), '[]'::jsonb) from unnest(array[v_st.photo_path, v_st.photo_pending]) p where p is not null
  ));
end;
$$;

-- เลือกอวาตาร์: ตัวการ์ตูน หรือ 'photo' = กลับไปใช้รูปที่อนุมัติแล้ว (รูปยังเก็บไว้ สลับไปมาได้)
create or replace function public.set_my_avatar(p_avatar text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_sid   uuid := public.current_student_id();
  v_photo text;
begin
  if v_sid is null then
    raise exception 'not_student' using errcode = '42501';
  end if;
  if p_avatar = 'photo' then
    select photo_path into v_photo from public.students where id = v_sid;
    if v_photo is null then
      raise exception 'no_photo' using errcode = '22023';
    end if;
    update public.students
       set avatar_cartoon = case when avatar like 'photo:%' then avatar_cartoon else avatar end,
           avatar = 'photo:' || v_photo
     where id = v_sid;
    return;
  end if;
  if p_avatar not in ('non', 'namwan', 'doctor', 'robot', 'cat', 'owl') then
    raise exception 'invalid_avatar' using errcode = '22023';
  end if;
  update public.students set avatar = p_avatar, avatar_cartoon = p_avatar where id = v_sid;
end;
$$;

-- ---------- ครู ----------
-- รูปที่รออนุมัติ (ทั้ง ม.3 และ ม.5) เก่าสุดก่อน
create or replace function public.admin_photo_queue()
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
      'student_id', s.id, 'student_code', s.student_code, 'number', s.number,
      'name', s.prefix || s.first_name || ' ' || s.last_name, 'nickname', s.nickname,
      'classroom_name', c.name, 'course', coalesce(c.course, 'design_m3'),
      'avatar', s.avatar, 'pending', s.photo_pending, 'submitted_at', s.photo_pending_at
    ) order by s.photo_pending_at, s.student_code)
    from public.students s
    left join public.classrooms c on c.id = s.classroom_id
    where s.photo_pending is not null
  ), '[]'::jsonb);
end;
$$;

-- อนุมัติ: รูปที่รอขึ้นเป็นรูปประจำตัวทันที · ไม่อนุมัติ: ทิ้งรูปที่รอ · คืนไฟล์ที่ต้องลบให้เว็บลบ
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
           photo_pending = null, photo_pending_at = null
     where id = p_student_id;
    return jsonb_build_object('remove', case when v_st.photo_path is null then '[]'::jsonb else jsonb_build_array(v_st.photo_path) end);
  end if;
  update public.students set photo_pending = null, photo_pending_at = null where id = p_student_id;
  return jsonb_build_object('remove', jsonb_build_array(v_st.photo_pending));
end;
$$;

revoke execute on function
  public.avatar_photo_public(text),
  public.my_photo(),
  public.submit_my_photo(text),
  public.remove_my_photo(),
  public.set_my_avatar(text),
  public.admin_photo_queue(),
  public.admin_review_photo(uuid, boolean)
from public, anon;

grant execute on function
  public.avatar_photo_public(text),
  public.my_photo(),
  public.submit_my_photo(text),
  public.remove_my_photo(),
  public.set_my_avatar(text),
  public.admin_photo_queue(),
  public.admin_review_photo(uuid, boolean)
to authenticated;

-- >>>>>>>>>> migrations/20261028000035_photo_bonus.sql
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

-- >>>>>>>>>> migrations/20261028000036_leaderboard_room_number.sql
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

-- >>>>>>>>>> migrations/20261028000037_midterm.sql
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

-- >>>>>>>>>> migrations/20261028000038_score_weights_70_30.sql
-- 038 สัดส่วนคะแนนตามที่โรงเรียนกำหนด: เก็บ 70 : สอบ 30 (กลางภาค 15 · ปลายภาค 15) ทั้ง ม.3 และ ม.5 · รันซ้ำได้
update public.app_settings
set score_weights = '{"work":20,"game":10,"activity":10,"project":15,"unit_test":15,"midterm":15,"final":15,"affective":0}'::jsonb,
    updated_at = now();

alter table public.app_settings alter column score_weights set default
  '{"work":20,"game":10,"activity":10,"project":15,"unit_test":15,"midterm":15,"final":15,"affective":0}'::jsonb;

update public.dbq_settings
set value = '{"worksheet":20,"unit_quiz":15,"game":10,"activity":10,"project":15,"attendance":0,"midterm":15,"final":15}'::jsonb,
    updated_at = now()
where key = 'score_weights';

-- ม.3: คะแนนเต็มของงานกลางภาค/ปลายภาคเป็น 15 (ที่ให้คะแนนไว้แล้วเทียบสัดส่วนตาม)
update public.submissions s
set score = round(s.score * 15.0 / a.max_score, 2)
from public.assignments a
where a.id = s.assignment_id and a.category in ('midterm', 'final') and a.max_score = 20 and s.score is not null;

update public.assignments set max_score = 15 where category in ('midterm', 'final') and max_score = 20;

update public.class_sessions set work_label = replace(work_label, '(20 คะแนน)', '(15 คะแนน)')
where work_label like '%สอบ%(20 คะแนน)%';

-- >>>>>>>>>> migrations/20261028000039_exam_guard.sql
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

-- >>>>>>>>>> migrations/20261028000040_leaderboard_evo.sql
-- =============================================================
-- 040 หน้าอันดับ: จัดตามคะแนนเก็บ 0–100 ส่งเฉพาะ 10 อันดับแรก + แถวของตัวเอง
--   ม.5: คะแนนคิดในฐานข้อมูล (dbq_student_scores)
--   ม.3: ใช้ students.evo_score ที่หน้าเว็บของนักเรียนรายงาน (report_evo) — ยังไม่มีสูตรคิดคะแนนในฐานข้อมูล
-- รันซ้ำได้
-- =============================================================

drop function if exists public.leaderboard(text, uuid);

create or replace function public.leaderboard(p_scope text default 'class', p_classroom_id uuid default null)
returns table (rank int, nickname text, avatar text, classroom_name text, number int, is_me boolean, score numeric)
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
           coalesce(s.evo_score, 0)::numeric as score
    from public.students s
    left join public.classrooms c on c.id = s.classroom_id
    where s.is_active and coalesce(c.course, 'design_m3') = 'design_m3' and (v_room is null or s.classroom_id = v_room)
  ), ranked as (
    select (rank() over (order by t.score desc))::int as r, t.* from totals t
  )
  select r.r, r.nick, r.avatar, r.room, r.number, coalesce(r.id = v_me, false), r.score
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
        'is_me', coalesce(r.id = v_sid, false), 'score', r.score
      ) order by r.rank, r.room, r.nickname)
      from (
        select t.*, rank() over (order by t.score desc) as rank
        from (
          select st.id, coalesce(nullif(st.nickname, ''), st.first_name) as nickname, st.avatar, c.name as room, st.number,
                 coalesce((public.dbq_student_scores(st.id) ->> 'total')::numeric, 0) as score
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

-- >>>>>>>>>> migrations/20261028000041_m3_leaderboard_score.sql
-- =============================================================
-- 041 อันดับ ม.3: คิดคะแนนเก็บในฐานข้อมูล (สูตรเดียวกับ src/lib/scoring.ts)
--   เดิมใช้ students.evo_score ที่รอให้นักเรียนเปิดเว็บก่อน ห้องที่ยังไม่มีใครเปิดจึงว่างทั้งห้อง
-- รันซ้ำได้
-- =============================================================

create or replace function public.m3_scores()
returns table (student_id uuid, total numeric)
language sql stable security definer
set search_path = ''
as $$
with cfg as (
  select score_weights as w, late_penalty_enabled as late_on, late_penalty_pct as late_pct, greatest(affective_full_xp, 1) as full_xp
  from public.app_settings where id = 1
), game_slot as (
  select cs.session_no, g.id as game_id, g.max_score::numeric as max
  from public.class_sessions cs join public.games g on g.slug = cs.game_slug and g.is_active
), act_slot as (
  -- ขั้นกิจกรรมของคาบ (steps ว่าง/เสีย = ค่าเริ่มต้น มีครบ 4 ขั้น เหมือนหน้าเว็บ)
  select cs.session_no, k.key
  from public.class_sessions cs
  cross join (values ('warmup'), ('content'), ('exit'), ('summary')) k(key)
  where case when jsonb_typeof(cs.steps) = 'array' and jsonb_array_length(cs.steps) > 0
             then cs.steps @> jsonb_build_array(jsonb_build_object('key', k.key))
             else true end
), m3 as (
  select s.id, s.photo_bonus_at
  from public.students s
  left join public.classrooms c on c.id = s.classroom_id
  where s.is_active and coalesce(c.course, 'design_m3') = 'design_m3'
), item as (
  -- งาน/สอบ: คะแนนนับเมื่อครูตรวจแล้ว · ส่งช้าหักตามตั้งค่า
  select m3.id as sid, a.category, coalesce('s' || a.session_no, 'i' || a.id) as slot, a.max_score::numeric as max,
         case when sub.status = 'graded' and sub.score is not null then
           case when cfg.late_on and sub.submitted_at > a.due_at
                then round(least(greatest(sub.score, 0), a.max_score) * (1 - cfg.late_pct / 100.0), 2)
                else least(greatest(sub.score, 0), a.max_score) end
         else 0 end::numeric as raw
  from m3
  cross join cfg
  join public.assignments a on a.max_score > 0
  left join public.submissions sub on sub.student_id = m3.id and sub.assignment_id = a.id
  union all
  select m3.id, 'game', 's' || g.session_no, g.max,
         least(greatest(coalesce((select max(p.score) from public.game_plays p where p.student_id = m3.id and p.game_id = g.game_id), 0), 0), g.max)
  from m3 cross join game_slot g
  where g.max > 0
  union all
  select m3.id, 'activity', 's' || a.session_no, 1,
         case when a.key = any (p.completed_steps) then 1 else 0 end
  from m3
  cross join act_slot a
  left join public.session_progress p on p.student_id = m3.id and p.session_no = a.session_no
), slot as (
  select sid, category, slot, sum(raw) / sum(max) as ratio from item group by sid, category, slot
), cat as (
  select sid, category, avg(ratio) as ratio from slot group by sid, category
)
select m3.id as student_id,
       round(least(100,
         coalesce((select sum(round(cat.ratio * coalesce((cfg.w ->> cat.category)::numeric, 0), 2)) from cat where cat.sid = m3.id), 0)
         + round(least(1, greatest(coalesce((select sum(x.xp) from public.xp_events x where x.student_id = m3.id), 0), 0)::numeric / cfg.full_xp)
                 * coalesce((cfg.w ->> 'affective')::numeric, 0), 2)
         + case when m3.photo_bonus_at is not null then 3 else 0 end
       ), 2) as total
from m3 cross join cfg
$$;
revoke execute on function public.m3_scores() from public, anon, authenticated;

create or replace function public.leaderboard(p_scope text default 'class', p_classroom_id uuid default null)
returns table (rank int, nickname text, avatar text, classroom_name text, number int, is_me boolean, score numeric)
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
           coalesce(m.total, 0) as score
    from public.students s
    left join public.m3_scores() m on m.student_id = s.id
    left join public.classrooms c on c.id = s.classroom_id
    where s.is_active and coalesce(c.course, 'design_m3') = 'design_m3' and (v_room is null or s.classroom_id = v_room)
  ), ranked as (
    select (rank() over (order by t.score desc))::int as r, t.* from totals t
  )
  select r.r, r.nick, r.avatar, r.room, r.number, coalesce(r.id = v_me, false), r.score
  from ranked r
  where (r.r <= 10 and r.score > 0) or r.id = v_me
  order by r.r, r.nick;
end;
$$;

revoke execute on function public.leaderboard(text, uuid) from public, anon;
grant execute on function public.leaderboard(text, uuid) to authenticated;

-- >>>>>>>>>> migrations/20261028000042_score_realtime.sql
-- =============================================================
-- 042 Realtime คะแนน/วิวัฒนาการ ทั้ง ม.3 และ ม.5
--   score_ticks: บอกแค่ว่า "ของใครเปลี่ยน เมื่อไร" (ไม่มีคะแนนหรือชื่อ) หน้าเว็บได้สัญญาณแล้วโหลดใหม่เอง
--   key = id นักเรียน · key ศูนย์ล้วน = เปลี่ยนของส่วนกลาง (งาน คาบ การตั้งค่า)
-- รันซ้ำได้
-- =============================================================

create table if not exists public.score_ticks (
  key uuid primary key,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.score_ticks enable row level security;
revoke all on public.score_ticks from anon, authenticated;
grant select on public.score_ticks to authenticated;
drop policy if exists score_ticks_read on public.score_ticks;
create policy score_ticks_read on public.score_ticks for select to authenticated using (true);

create or replace function public._tick_score(p_key uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.score_ticks (key) values (p_key)
  on conflict (key) do update set updated_at = clock_timestamp()
$$;
revoke execute on function public._tick_score(uuid) from public, anon, authenticated;

create or replace function public._tick_score_student()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_key uuid := (v_row ->> tg_argv[0])::uuid;
begin
  if v_key is not null then
    perform public._tick_score(v_key);
  end if;
  return null;
end;
$$;

create or replace function public._tick_score_everyone()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public._tick_score('00000000-0000-0000-0000-000000000000');
  return null;
end;
$$;

do $$
declare
  t text;
begin
  -- ทุกตารางที่เก็บข้อมูลรายนักเรียน (งาน เกม ความคืบหน้า XP สอบ เหรียญ ของทั้งสองวิชา)
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'student_id' and c.data_type = 'uuid'
  loop
    execute format('drop trigger if exists score_tick on public.%I', t);
    execute format('create trigger score_tick after insert or update or delete on public.%I for each row execute function public._tick_score_student(''student_id'')', t);
  end loop;

  -- ของส่วนกลางที่กระทบคะแนนของทุกคน
  foreach t in array array['assignments', 'class_sessions', 'classroom_session_unlocks', 'games', 'app_settings', 'dbq_settings',
                           'dbq_assignments', 'dbq_sessions', 'dbq_session_unlocks', 'dbq_games'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('drop trigger if exists score_tick_all on public.%I', t);
    execute format('create trigger score_tick_all after insert or update or delete on public.%I for each statement execute function public._tick_score_everyone()', t);
  end loop;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'score_ticks') then
    alter publication supabase_realtime add table public.score_ticks;
  end if;
end $$;

-- รูป ชื่อ ห้อง ของนักเรียน (ไม่รวมการอัปเดตเวลาเข้าระบบ ฯลฯ)
drop trigger if exists score_tick on public.students;
create trigger score_tick after update of avatar, nickname, classroom_id, number, is_active, photo_path, photo_bonus_at on public.students
  for each row execute function public._tick_score_student('id');

-- >>>>>>>>>> seed.sql
-- =============================================================
-- Seed ข้อมูลเริ่มต้น (รันซ้ำได้ ไม่สร้างข้อมูลซ้ำ)
--   (ไม่มีห้อง/นักเรียนตัวอย่าง: ครูนำเข้ารายชื่อจริงในหน้าแอดมิน · ข้อมูลทดสอบอยู่ใน supabase/tests/fixtures_students.sql)
--   ส่วน B  หน่วยการเรียนรู้ 3 หน่วย
--   ส่วน C  แผนการสอน 20 คาบ (ขั้นตอนในคาบ 120 นาที)
--   ส่วน D  เนื้อหาบทเรียนฉบับร่างทุกคาบ (ครูแก้ไขได้ในหน้าแอดมิน)
-- (app_settings และรหัสแอดมินเริ่มต้นอยู่ใน migration แล้ว)
-- เนื้อหาทั้งหมดเป็น "ฉบับร่าง" เรียบเรียงใหม่ตามหัวข้อหนังสือเรียน — ครูควรตรวจทานก่อนใช้จริง
-- =============================================================

-- ---------- B. หน่วยการเรียนรู้ ----------
insert into public.units (no, title, description, indicators, objectives, mindmap)
select * from (values
  (1, 'เทคโนโลยีเปลี่ยนโลก',
   'สำรวจเทคโนโลยีที่กำลังเปลี่ยนชีวิตเรา ทั้งเครือข่าย 5G รถยนต์ไฟฟ้า และระบบโลจิสติกส์ แล้ววิเคราะห์ว่าอะไรทำให้เทคโนโลยีเปลี่ยนแปลง และเกี่ยวข้องกับวิทยาศาสตร์และคณิตศาสตร์อย่างไร',
   array[1],
   array[
     'วิเคราะห์สาเหตุหรือปัจจัยที่ส่งผลต่อการเปลี่ยนแปลงของเทคโนโลยีได้',
     'อธิบายวิวัฒนาการของเครือข่ายไร้สาย 1G–5G และการนำไปใช้ได้',
     'จำแนกประเภทของรถยนต์ไฟฟ้า และบอกข้อดี-ข้อจำกัดได้',
     'อธิบายองค์ประกอบและเทคโนโลยีที่ใช้ในการจัดการโลจิสติกส์ได้',
     'อธิบายความสัมพันธ์ระหว่างเทคโนโลยีกับวิทยาศาสตร์และคณิตศาสตร์ได้'
   ],
   '[{"title":"เครือข่าย 5G","children":["วิวัฒนาการ 1G → 5G","อินเทอร์เน็ตของสรรพสิ่ง (IoT)","เมืองอัจฉริยะ (Smart City)"]},
     {"title":"รถยนต์ไฟฟ้า","children":["HEV / PHEV / BEV / FCEV","แบตเตอรี่และสถานีชาร์จ","ข้อดี-ข้อจำกัด"]},
     {"title":"การจัดการโลจิสติกส์","children":["การขนส่ง","คลังสินค้า","บรรจุภัณฑ์","Barcode / QR / RFID / GPS"]},
     {"title":"ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยน","children":["ปัญหาและความต้องการ","ความรู้วิทยาศาสตร์-คณิตศาสตร์","เศรษฐกิจ","สังคมและวัฒนธรรม","สิ่งแวดล้อม"]}]'::jsonb),
  (2, 'เทคโนโลยีแก้ปัญหา',
   'ใช้กระบวนการออกแบบเชิงวิศวกรรม 6 ขั้น แก้ปัญหาหรือตอบความต้องการของชุมชน ตั้งแต่ระบุปัญหา ออกแบบ สร้างต้นแบบ ทดสอบ ปรับปรุง จนถึงเขียนรายงานและนำเสนอ',
   array[2, 3, 4],
   array[
     'อธิบายการนำเทคโนโลยีมาแก้ปัญหาในอาชีพต่าง ๆ ได้',
     'ระบุปัญหาหรือความต้องการของชุมชน และสรุปกรอบของปัญหาได้',
     'รวบรวม วิเคราะห์ข้อมูล และคัดเลือกแนวคิดโดยคำนึงถึงทรัพย์สินทางปัญญาได้',
     'ออกแบบ วางแผน และสร้างชิ้นงานอย่างเป็นขั้นตอนและปลอดภัยได้',
     'ทดสอบ ประเมินผล ปรับปรุงแก้ไข เขียนรายงาน และนำเสนอผลงานได้'
   ],
   '[{"title":"ระบุปัญหา","children":["สัมภาษณ์ชุมชน","5W1H","กรอบของปัญหา"]},
     {"title":"รวบรวมข้อมูลและแนวคิด","children":["แหล่งข้อมูล","ระดมสมอง","ตารางเปรียบเทียบ","อ้างอิงแหล่งที่มา"]},
     {"title":"ออกแบบและลงมือทำ","children":["ร่างภาพ / แผนภาพ","วางแผนขั้นตอน","เลือกวัสดุ-เครื่องมือ","ความปลอดภัย"]},
     {"title":"ทดสอบและนำเสนอ","children":["บันทึกผลทดสอบ","ปรับปรุงแก้ไข","เขียนรายงาน","นำเสนองาน"]}]'::jsonb),
  (3, 'เทคโนโลยีเพิ่มมูลค่า',
   'เรียนรู้วิธีเพิ่มมูลค่าให้ผลิตภัณฑ์และเทคโนโลยี ทั้งการออกแบบ ฟังก์ชัน วัสดุ บรรจุภัณฑ์ และการตลาด พร้อมรู้จักและเคารพทรัพย์สินทางปัญญาประเภทต่าง ๆ',
   array[2, 3],
   array[
     'อธิบายแนวทางการเพิ่มมูลค่าให้กับเทคโนโลยีหรือผลิตภัณฑ์ได้',
     'จำแนกประเภทของทรัพย์สินทางปัญญาและยกตัวอย่างได้',
     'เสนอแนวทางเพิ่มมูลค่าผลงานของตนเอง โดยเคารพทรัพย์สินทางปัญญาได้'
   ],
   '[{"title":"การเพิ่มมูลค่า","children":["ออกแบบรูปลักษณ์","เพิ่มฟังก์ชัน","เลือกวัสดุ","บรรจุภัณฑ์","การตลาดและเล่าเรื่องแบรนด์"]},
     {"title":"ทรัพย์สินทางปัญญา","children":["ลิขสิทธิ์","สิทธิบัตร / อนุสิทธิบัตร","เครื่องหมายการค้า","ความลับทางการค้า","สิ่งบ่งชี้ทางภูมิศาสตร์"]},
     {"title":"นำไปใช้","children":["เพิ่มมูลค่าผลงานตนเอง","อ้างอิงและขออนุญาต"]}]'::jsonb)
) as v(no, title, description, indicators, objectives, mindmap)
where not exists (select 1 from public.units u where u.no = v.no);

-- ---------- C. แผนการสอน 20 คาบ ----------
-- ตัวช่วยสร้างขั้นตอนในคาบ 120 นาที (ใช้เฉพาะตอน seed)
create or replace function pg_temp.steps(p_warmup text[], p_summary text[], p_has_game boolean default true, p_has_exit boolean default true)
returns jsonb language sql immutable as $$
  select jsonb_agg(s order by ord) from (
    select 1 ord, jsonb_build_object('key','warmup','label','อุ่นเครื่อง / ทบทวน','minutes',10,'items',to_jsonb(p_warmup)) s
    union all select 2, jsonb_build_object('key','content','label','เนื้อหา','minutes',30)
    union all select 3, jsonb_build_object('key','game','label','เกม','minutes',20) where p_has_game
    union all select 4, jsonb_build_object('key','work','label','งาน / กิจกรรม','minutes',
                          45 + case when p_has_game then 0 else 20 end + case when p_has_exit then 0 else 10 end)
    union all select 5, jsonb_build_object('key','exit','label','Exit ticket','minutes',10) where p_has_exit
    union all select 6, jsonb_build_object('key','summary','label','สรุป','minutes',5,'items',to_jsonb(p_summary))
  ) t
$$;

insert into public.class_sessions (session_no, unit_id, title, summary, work_label, game_slug, steps)
select v.no, (select id from public.units u where u.no = v.unit_no), v.title, v.summary, v.work, v.game, v.steps
from (values
  -- คาบ 1 สอนแบบ DB Quest: เปิดคาบด้วยคำถามใหญ่ → บทเรียนการ์ดพร้อมเช็กความเข้าใจ → เกม → ใบงาน → Exit ticket → ปิดคาบ
  (1, null::int, 'หลักการทำงานพื้นฐานของคอมพิวเตอร์ (IPO Model)',
   'คอมพิวเตอร์ทำงาน 3 ขั้น: Input รับข้อมูลเข้า → Process ประมวลผลด้วย CPU → Output แสดงผลลัพธ์ (มีแบบทดสอบก่อนเรียน ไม่คิดคะแนน)',
   'ใบงาน IPO ของอุปกรณ์รอบตัว (ฝึกทำ ไม่คิดคะแนน)', 'ipo-sorter',
   '[{"key":"warmup","label":"เปิดคาบ","minutes":15,
      "question":"กด 7 × 8 = บนเครื่องคิดเลขในมือถือ ก่อนเลข 56 จะโผล่บนจอ เครื่องทำอะไรไปบ้าง?"},
     {"key":"content","label":"บทเรียน","minutes":35},
     {"key":"game","label":"เกม","minutes":20},
     {"key":"work","label":"ใบงาน","minutes":30},
     {"key":"exit","label":"Exit ticket","minutes":10},
     {"key":"summary","label":"ปิดคาบ","minutes":10,
      "items":["คอมพิวเตอร์ทำงาน 3 ขั้น: Input → Process → Output (IPO Model)","Input รับข้อมูลเข้าผ่านคีย์บอร์ด เมาส์ ไมโครโฟน สแกนเนอร์/กล้อง","Process ใช้ CPU คำนวณ ตรวจสอบ จัดเรียง เปลี่ยนข้อมูลเป็นสารสนเทศ โดยใช้ RAM/Storage","Output แสดงผลผ่านจอภาพ เครื่องพิมพ์ ลำโพง"]}]'::jsonb),
  (2, 1, '1.1 เครือข่ายไร้สายยุคที่ 5 (5G)',
   'วิวัฒนาการ 1G → 5G, IoT, Smart City และปัจจัยที่ทำให้เทคโนโลยีเปลี่ยนแปลง',
   'กิจกรรม 1.1 ไทม์ไลน์เทคโนโลยี (3 คะแนน)', '5g-time-machine',
   pg_temp.steps(array['โทรศัพท์ของพ่อแม่ตอนเด็ก ๆ ทำอะไรได้บ้าง?','ทำไมดูคลิปบนมือถือทุกวันนี้ถึงไม่ค่อยกระตุก?'],
                 array['แต่ละยุคของเครือข่ายเพิ่มความสามารถใหม่','5G เร็ว หน่วงต่ำ เชื่อมต่ออุปกรณ์ได้จำนวนมาก','ความต้องการและความรู้วิทยาศาสตร์ผลักดันให้เทคโนโลยีเปลี่ยน'])),
  (3, 1, '1.2 รถยนต์ไฟฟ้า',
   'ประเภท HEV / PHEV / BEV / FCEV, แบตเตอรี่, สถานีชาร์จ, ข้อดี-ข้อจำกัด และความเชื่อมโยงกับวิทยาศาสตร์-คณิตศาสตร์',
   'กิจกรรม 1.2 ยากแค่ไหนกว่าจะได้ใช้รถยนต์ (3 คะแนน)', 'ev-garage',
   pg_temp.steps(array['เคยเห็นรถที่มีป้ายทะเบียนสีฟ้าไหม? ต่างจากรถทั่วไปอย่างไร?','ทำไมหลายประเทศสนับสนุนรถยนต์ไฟฟ้า?'],
                 array['รถยนต์ไฟฟ้ามี 4 ประเภทหลักตามแหล่งพลังงาน','ใช้ความรู้เรื่องพลังงานไฟฟ้า-เคมีและการคำนวณ','มีทั้งข้อดีและข้อจำกัดที่ต้องพิจารณา'])),
  (4, 1, '1.3 การจัดการโลจิสติกส์',
   'การขนส่ง คลังสินค้า บรรจุภัณฑ์ และเทคโนโลยี Barcode / QR / RFID / GPS',
   'ใบงานวิเคราะห์ระบบส่งของ (3 คะแนน)', 'logistics-rush',
   pg_temp.steps(array['สั่งของออนไลน์แล้ว ของเดินทางมาถึงบ้านเราอย่างไร?','รู้ได้อย่างไรว่าพัสดุอยู่ที่ไหนแล้ว?'],
                 array['โลจิสติกส์ = การจัดการการไหลของสินค้าและข้อมูล','เทคโนโลยีช่วยให้ติดตาม ตรวจนับ และขนส่งได้แม่นยำขึ้น'])),
  -- คาบ 5 แบบใหม่: เปิดคาบด้วยกิจกรรมลงมือทำ (rice-trace) · เกมเส้นทางข้าวมันไก่ · ใบงานเดี่ยวแบบภารกิจ (layout quest)
  (5, 1, 'กิจกรรมท้าทายความคิด "ข้าวมันไก่แสนอร่อย"',
   'วิเคราะห์เทคโนโลยีที่อยู่เบื้องหลังอาหารหนึ่งจาน ตั้งแต่วัตถุดิบจนถึงมือลูกค้า แล้วเสนอเทคโนโลยีที่ช่วยร้านอาหารได้',
   'ใบงานนักสืบจานโปรด (2 คะแนน)', 'chicken-rice-rush',
   '[{"key":"warmup","label":"เปิดคาบ","minutes":15,"activity":"rice-trace","question":"ร้านป้าศรีคิวยาวช่วงเที่ยง ควรเลือกเทคโนโลยีแบบไหนมาช่วย?","why":"อาหารทุกจานที่เรากินผ่าน **เทคโนโลยีหลายสิบอย่าง** ก่อนถึงปาก การมองเห็นเทคโนโลยีเบื้องหลังและรู้ว่ามัน **เปลี่ยนไปเพราะอะไร** ช่วยให้เราเลือกเทคโนโลยีมาแก้ปัญหาจริงได้ เหมือนช่วยร้านป้าศรี","goals":["ระบุเทคโนโลยีที่อยู่เบื้องหลังอาหาร 1 จาน ตั้งแต่ฟาร์มจนถึงมือลูกค้าได้","วิเคราะห์การเปลี่ยนแปลงของเทคโนโลยี 1 อย่าง อดีต → ปัจจุบัน → อนาคต พร้อมปัจจัยหลายด้านได้","เสนอเทคโนโลยีที่ตรงปัญหาและคุ้มค่าให้ร้านป้าศรี พร้อมบอกข้อเสียได้","ตามหาเทคโนโลยีในอาหารจานโปรดของตัวเองได้"]},{"key":"content","label":"บทเรียน","minutes":35},{"key":"game","label":"เกม","minutes":20},{"key":"work","label":"ใบงาน","minutes":35},{"key":"exit","label":"Exit ticket","minutes":10},{"key":"summary","label":"ปิดคาบ","minutes":5,"items":["ข้าวมันไก่ 1 จาน อาศัยเทคโนโลยีหลายอย่างที่ทำงานต่อกันเป็นระบบ ตั้งแต่ฟาร์มจนถึงมือลูกค้า","เทคโนโลยีเปลี่ยนเพราะหลายปัจจัยพร้อมกัน: ความต้องการ ความรู้วิทย์-คณิต เศรษฐกิจ สังคม และสิ่งแวดล้อม","เลือกเทคโนโลยีให้ตรงปัญหา คุ้มค่า และคนใช้เป็น ไม่จำเป็นต้องล้ำที่สุด"],"recap":"**เทคโนโลยีง่าย ๆ ที่ตรงปัญหา** เช่น รับสั่งล่วงหน้าทางแชท + สแกน QR จ่ายเงิน ลดเวลาต่อคนจาก ≈ 2 นาทีเหลือ ≈ 1 นาที ทันกับลูกค้าที่มาทุก 1 นาที (ในภาพเคลื่อนไหวคิวเที่ยง: ลูกค้าเดินกลับ 6 คน → 0 คน) ส่วนหุ่นยนต์หรือโดรน **ล้ำแต่แพงและไม่ตรงปัญหา** การจ้างคนเพิ่มก็ช่วยได้แต่มีค่าจ้างทุกเดือน ทุกทางแก้มีข้อเสีย จึงต้องชั่งน้ำหนักให้เหมาะกับร้านและลูกค้า"}]'::jsonb),
  -- คาบ 6 แบบใหม่: เปิดคาบด้วยกิจกรรมลงมือทำ (factor-link) · เกมนักล่าปัจจัย · ใบงานเดี่ยวแบบภารกิจ (layout quest)
  (6, 1, 'กิจกรรมท้ายบท + ทดสอบท้ายหน่วยที่ 1',
   'สรุปความรู้หน่วยที่ 1 ผ่านกิจกรรม "เทคโนโลยีเปลี่ยนโลก" วิเคราะห์ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยน แล้วทำแบบทดสอบท้ายหน่วย',
   'ใบงานท้ายบท (2 คะแนน) / ทดสอบท้ายหน่วยที่ 1 (5 คะแนน)', 'factor-hunter',
   '[{"key":"warmup","label":"เปิดคาบ","minutes":15,"activity":"factor-link","question":"เทคโนโลยีของหน่วยนี้ (5G รถยนต์ไฟฟ้า โลจิสติกส์) ปัจจัยไหนผลักดันให้เกิดขึ้นมากที่สุด?","why":"หน่วยที่ 1 ไม่ได้มีแค่ชื่อเทคโนโลยีให้จำ แต่มีคำถามสำคัญว่า **ทำไมมันถึงเปลี่ยน** เมื่อเราเห็นปัจจัยที่อยู่เบื้องหลัง เราจะ **วิเคราะห์เทคโนโลยีใหม่ ๆ ได้เอง** แม้ยังไม่เคยเรียน และทำกิจกรรมท้ายบทได้ดี","goals":["โยงเทคโนโลยีกับปัจจัยที่ผลักดัน (ความต้องการ วิทย์-คณิต เศรษฐกิจ สิ่งแวดล้อม นโยบาย สังคม) ได้ถูกต้อง","อธิบายว่าเทคโนโลยี 1 อย่างเกิดจากหลายปัจจัยพร้อมกันได้","เรียงไทม์ไลน์เทคโนโลยี อดีต → ปัจจุบัน → อนาคต พร้อมเหตุผลของการเปลี่ยนได้","วิเคราะห์เทคโนโลยีที่เลือกเองพร้อมผลกระทบบวก-ลบได้"]},{"key":"content","label":"บทเรียน","minutes":35},{"key":"game","label":"เกม","minutes":20},{"key":"work","label":"ใบงาน","minutes":35},{"key":"exit","label":"Exit ticket","minutes":10},{"key":"summary","label":"ปิดคาบ","minutes":5,"items":["เทคโนโลยี 1 อย่างเกิดจากหลายปัจจัยพร้อมกัน: ความต้องการ วิทย์-คณิต เศรษฐกิจ สังคม สิ่งแวดล้อม และนโยบาย","ปัจจัยเดียวผลักดันได้หลายเทคโนโลยี เช่น ความต้องการผลักดันทั้ง 5G และตู้รับพัสดุ","วิเคราะห์เทคโนโลยีต้องดูทั้งการเปลี่ยนแปลงตามเวลา ความรู้วิทย์-คณิตที่เกี่ยวข้อง และผลกระทบทั้งบวกและลบ"],"recap":"**ไม่มีปัจจัยเดียวที่ชนะ** ในกิจกรรมเปิดคาบ ความต้องการและเศรษฐกิจผลักดันได้ **2 เทคโนโลยีเท่ากัน** ส่วนในภาพเคลื่อนไหวโซลาร์เซลล์ เมื่อค่าไฟเพิ่มจาก 3 เป็น 5 บาทต่อหน่วย การคืนทุนเร็วขึ้นจาก ≈ 6.9 ปี เหลือ ≈ 4.2 ปี คนจึงแห่ติดตั้ง นี่คือปัจจัยเศรษฐกิจที่ทำให้เทคโนโลยีแพร่หลาย ปัจจัยที่เราเลือกตอนเปิดคาบอาจเปลี่ยนไปเมื่อเทคโนโลยีต่างกัน ซึ่งไม่ผิด สิ่งสำคัญคือบอกเหตุผลได้"}]'::jsonb),
  (7, null, 'สอบกลางภาค',
   'สอบกลางภาค ความรู้คาบ 1–6 จำนวน 30 ข้อ 4 ตัวเลือก',
   'สอบกลางภาค (15 คะแนน)', null,
   '[{"key":"work","label":"สอบกลางภาค","minutes":120}]'::jsonb),
  (8, 2, '2.1 เทคโนโลยีแก้ปัญหาในอาชีพ + กระบวนการออกแบบเชิงวิศวกรรม',
   'ตัวอย่างการใช้เทคโนโลยีแก้ปัญหาในอาชีพ และกระบวนการออกแบบเชิงวิศวกรรม 6 ขั้น',
   'ใบงานกรณีศึกษาอาชีพ (2 คะแนน)', 'process-puzzle',
   pg_temp.steps(array['คนในครอบครัวเราทำอาชีพอะไร มีปัญหาอะไรในการทำงานบ้าง?'],
                 array['ทุกอาชีพใช้เทคโนโลยีแก้ปัญหาได้','กระบวนการออกแบบเชิงวิศวกรรมมี 6 ขั้น และวนกลับไปปรับปรุงได้'])),
  (9, 2, '2.2 การระบุปัญหา',
   'การสัมภาษณ์ การใช้ 5W1H และการสรุปกรอบของปัญหา (กิจกรรม 2.1–2.2)',
   'แบบบันทึกสัมภาษณ์ชุมชน (2 คะแนน)', 'problem-detective',
   pg_temp.steps(array['ในชุมชนหรือโรงเรียนของเรามีปัญหาอะไรที่อยากแก้?','ถ้าจะถามคนอื่นเรื่องปัญหา ควรถามอย่างไร?'],
                 array['ปัญหาที่ดีต้องระบุได้ชัดว่าใคร อะไร ที่ไหน เมื่อไร ทำไม อย่างไร','กรอบของปัญหาช่วยกำหนดขอบเขตและเงื่อนไขของงาน'])),
  (10, 2, '2.3 การรวบรวมข้อมูลและคัดเลือกแนวคิด',
   'แหล่งข้อมูล การระดมสมอง ตารางเปรียบเทียบแนวคิด และทรัพย์สินทางปัญญาของข้อมูล (กิจกรรม 2.3)',
   'กิจกรรม 2.3 หาทางแก้ปัญหา (2 คะแนน)', 'idea-picker',
   pg_temp.steps(array['ถ้าต้องหาข้อมูลเรื่องที่ไม่รู้ จะหาจากที่ไหนบ้าง?','รู้ได้อย่างไรว่าข้อมูลบนอินเทอร์เน็ตน่าเชื่อถือ?'],
                 array['ใช้ข้อมูลจากหลายแหล่งและตรวจความน่าเชื่อถือ','เลือกแนวคิดด้วยเกณฑ์ ไม่ใช่ความชอบอย่างเดียว','อ้างอิงแหล่งที่มาทุกครั้ง'])),
  (11, 2, '2.4 การออกแบบแนวคิด',
   'ร่างภาพ แผนภาพ วางแผนขั้นตอน และเลือกวัสดุ-อุปกรณ์ (กิจกรรม 2.4 มาออกแบบกันเถอะ)',
   'แบบร่างชิ้นงาน (3 คะแนน)', 'blueprint-builder',
   pg_temp.steps(array['ก่อนสร้างบ้าน ช่างต้องมีอะไรก่อน?','ภาพร่างที่ดีควรมีข้อมูลอะไรบ้าง?'],
                 array['ภาพร่างและแผนภาพช่วยสื่อสารแนวคิดให้คนอื่นเข้าใจ','วางแผนขั้นตอนและเลือกวัสดุให้เหมาะกับงาน'])),
  (12, 2, 'ลงมือทำ (กิจกรรม 2.5) และความปลอดภัยในการใช้เครื่องมือ',
   'เริ่มสร้างชิ้นงานตามแผน และฝึกใช้เครื่องมือ-อุปกรณ์อย่างถูกต้องและปลอดภัย',
   'บันทึกความก้าวหน้าโครงงาน (ส่วนหนึ่งของคะแนนโครงงาน)', 'safety-check',
   pg_temp.steps(array['เครื่องมือชิ้นไหนในห้องปฏิบัติการที่อันตรายที่สุด เพราะอะไร?'],
                 array['ใช้เครื่องมือให้ถูกประเภทงานและสวมอุปกรณ์ป้องกัน','บันทึกความก้าวหน้าทุกคาบ'])),
  (13, 2, 'ลงมือทำต่อ / สร้างต้นแบบ',
   'สร้างชิ้นงานต้นแบบต่อจากคาบที่แล้ว ถ่ายภาพความก้าวหน้า',
   'อัปโหลดภาพต้นแบบ (ส่วนหนึ่งของคะแนนโครงงาน)', null,
   pg_temp.steps(array['คาบที่แล้วทำถึงขั้นไหน มีปัญหาอะไรบ้าง?'],
                 array['ต้นแบบไม่จำเป็นต้องสมบูรณ์ แต่ต้องทดสอบได้','ถ่ายภาพเก็บหลักฐานทุกขั้น'], false)),
  (14, 2, '2.5 การทดสอบ ประเมินผล และปรับปรุงแก้ไข',
   'วางแผนการทดสอบ บันทึกผล วิเคราะห์ข้อบกพร่อง และปรับปรุงชิ้นงาน (กิจกรรม 2.6)',
   'ตารางบันทึกผลทดสอบ (ส่วนหนึ่งของคะแนนโครงงาน)', 'fix-the-bug',
   pg_temp.steps(array['ถ้าชิ้นงานใช้ไม่ได้ในครั้งแรก แปลว่าล้มเหลวหรือไม่?'],
                 array['ทดสอบตามเกณฑ์ที่ตั้งไว้และบันทึกผลจริง','หาสาเหตุของข้อบกพร่องแล้วปรับปรุง'])),
  (15, 2, '2.6 การเขียนรายงาน',
   'องค์ประกอบของรายงานโครงงานและการเขียนให้ชัดเจน (กิจกรรม 2.7)',
   'รายงานโครงงาน (ส่วนหนึ่งของคะแนนโครงงาน)', 'report-order',
   pg_temp.steps(array['รายงานที่อ่านแล้วเข้าใจง่ายมีลักษณะอย่างไร?'],
                 array['รายงานมีโครงสร้างชัดเจน','อ้างอิงแหล่งข้อมูลในบรรณานุกรม'])),
  (16, 2, '2.7 การนำเสนองาน + ทดสอบท้ายหน่วยที่ 2',
   'นำเสนอผลงานโครงงาน และทำแบบทดสอบท้ายหน่วยที่ 2',
   'โครงงานรวม (15 คะแนน) / ทดสอบท้ายหน่วยที่ 2 (5 คะแนน)', 'boss-unit-2',
   pg_temp.steps(array['การนำเสนอที่ประทับใจที่สุดที่เคยดูเป็นอย่างไร?'],
                 array['นำเสนอให้ครบ: ปัญหา วิธีแก้ ผลทดสอบ การปรับปรุง','รับฟังข้อเสนอแนะเพื่อพัฒนาต่อ'])),
  (17, 3, '3.1 การเพิ่มมูลค่าเทคโนโลยี',
   'เพิ่มมูลค่าด้วยการออกแบบ ฟังก์ชัน วัสดุ บรรจุภัณฑ์ และการตลาด (กิจกรรม 3.1)',
   'กิจกรรม 3.1 เพิ่มมูลค่าให้กับเทคโนโลยี (3 คะแนน)', 'value-up-shop',
   pg_temp.steps(array['ทำไมสินค้าชนิดเดียวกันถึงขายราคาต่างกันมาก?'],
                 array['มูลค่าเพิ่มได้จากหลายด้าน ไม่ใช่แค่ลดต้นทุน','ต้องคำนึงถึงผู้ใช้และสิ่งแวดล้อม'])),
  (18, 3, '3.2 เปิดโลกทรัพย์สินทางปัญญา',
   'ลิขสิทธิ์ สิทธิบัตร อนุสิทธิบัตร เครื่องหมายการค้า ความลับทางการค้า สิ่งบ่งชี้ทางภูมิศาสตร์ (กิจกรรม 3.2)',
   'กิจกรรม 3.2 ช่วยนนท์และน้ำหวานจัดประเภททรัพย์สินทางปัญญา (3 คะแนน)', 'ip-hunter',
   pg_temp.steps(array['เอาเพลงคนอื่นมาใส่คลิปของเราได้ไหม?','โลโก้ร้านค้าคุ้มครองอย่างไร?'],
                 array['ทรัพย์สินทางปัญญามีหลายประเภท คุ้มครองต่างกัน','เคารพสิทธิ์: อ้างอิง ขออนุญาต หรือใช้งานที่เปิดให้ใช้'])),
  (19, 3, 'กิจกรรมท้ายบท "เพิ่มมูลค่าผลงานตนเอง" + ทดสอบท้ายหน่วยที่ 3',
   'นำโครงงานของตนเองมาวางแผนเพิ่มมูลค่า และทำแบบทดสอบท้ายหน่วยที่ 3',
   'กิจกรรมท้ายบท (2 คะแนน) / ทดสอบท้ายหน่วยที่ 3 (5 คะแนน)', 'boss-unit-3',
   pg_temp.steps(array['ชิ้นงานของเราจะขายได้ไหม ถ้าจะขายต้องปรับอะไร?'],
                 array['วางแผนเพิ่มมูลค่าผลงานตัวเองได้','รู้ว่าผลงานของเราคุ้มครองด้วยทรัพย์สินทางปัญญาประเภทใด'])),
  (20, null, 'ทบทวน + สอบปลายภาค + สอบหลังเรียน',
   'ทบทวนทุกหน่วยด้วย Final Quest สอบปลายภาค และทำแบบทดสอบหลังเรียนเพื่อเทียบพัฒนาการ',
   'สอบปลายภาค (15 คะแนน) / สอบหลังเรียน', 'final-quest',
   pg_temp.steps(array['ตลอดเทอมนี้ เรื่องไหนที่ชอบที่สุด?'],
                 array['เปรียบเทียบผลสอบก่อนเรียนและหลังเรียน','ภูมิใจกับพัฒนาการของตัวเอง'], true, false))
) as v(no, unit_no, title, summary, work, game, steps)
on conflict (session_no) do nothing;

-- ช่องไกด์คำตอบขั้นเปิดคาบ คาบ 2 (5G): เพิ่ม "guide" ให้ขั้น warmup โดยไม่แตะค่าอื่นในขั้นตอน
update public.class_sessions cs set steps = (
  select jsonb_agg(case when s->>'key' = 'warmup' then s || jsonb_build_object('guide', $g$[
    [{"label":"📞 สิ่งที่โทรศัพท์รุ่นนั้นทำได้","hint":"เช่น โทรหากันได้ / ส่ง…ได้"},
     {"label":"🚫 สิ่งที่ยังทำไม่ได้ (เทียบกับมือถือเรา)","hint":"เช่น ยังดู…ไม่ได้ / ยังไม่มี…"},
     {"label":"🙋 รู้คำตอบนี้มาจาก","hint":"เช่น ถามพ่อแม่ / เคยเห็นในหนัง / เดาเอา"}],
    [{"label":"📶 เพราะเครือข่าย (สัญญาณเน็ต)…","hint":"เช่น เครือข่ายยุคใหม่ส่งข้อมูลได้…"},
     {"label":"📱 เพราะตัวมือถือ…","hint":"เช่น มือถือรุ่นใหม่…"},
     {"label":"🤔 ถ้าเน็ตช้าลง คลิปจะเป็นอย่างไร","hint":"เช่น ภาพจะ… / ต้องรอ…"}]
  ]$g$::jsonb) else s end order by ord)
  from jsonb_array_elements(cs.steps) with ordinality as t(s, ord)
)
where cs.session_no = 2 and jsonb_typeof(cs.steps) = 'array';

-- ช่องไกด์คำตอบขั้นเปิดคาบ คาบ 3 (รถยนต์ไฟฟ้า)
update public.class_sessions cs set steps = (
  select jsonb_agg(case when s->>'key' = 'warmup' then s || jsonb_build_object('guide', $g$[
    [{"label":"👀 เคยเห็นที่ไหน / รถแบบไหน","hint":"เช่น เห็นแท็กซี่… / เห็นที่ห้าง… / ยังไม่เคยเห็น แต่…"},
     {"label":"🔍 สิ่งที่ต่างจากรถทั่วไป","hint":"เช่น เสียงตอนขับ… / ไม่มี… / ต้องจอด…"},
     {"label":"🤔 คิดว่าป้ายสีฟ้าบอกอะไร","hint":"เช่น น่าจะบอกว่ารถคันนี้…"}],
    [{"label":"🌏 เหตุผลด้านสิ่งแวดล้อม","hint":"เช่น ช่วยลด… ในเมือง"},
     {"label":"💰 เหตุผลด้านเงิน / เศรษฐกิจ","hint":"เช่น คนใช้รถจ่าย… / ประเทศได้…"},
     {"label":"❓ สิ่งที่ยังสงสัยเรื่องรถไฟฟ้า","hint":"เช่น อยากรู้ว่าชาร์จนาน… / แบตหมดแล้ว…"}]
  ]$g$::jsonb) else s end order by ord)
  from jsonb_array_elements(cs.steps) with ordinality as t(s, ord)
)
where cs.session_no = 3 and jsonb_typeof(cs.steps) = 'array';

-- ช่องไกด์คำตอบขั้นเปิดคาบ คาบ 4 (โลจิสติกส์)
update public.class_sessions cs set steps = (
  select jsonb_agg(case when s->>'key' = 'warmup' then s || jsonb_build_object('guide', $g$[
    [{"label":"📍 ของเริ่มเดินทางจากที่ไหน","hint":"เช่น ร้านค้า… / โกดังของ…"},
     {"label":"🚚 ระหว่างทางผ่านใคร / ที่ไหนบ้าง","hint":"เช่น น่าจะผ่าน… แล้วไป…"},
     {"label":"🏠 ใครนำมาส่งถึงมือเรา","hint":"เช่น พนักงาน… / ไรเดอร์…"}],
    [{"label":"📱 ดูได้จากที่ไหน","hint":"เช่น ในแอป… / ข้อความ…"},
     {"label":"🔍 ระบบน่าจะรู้ตำแหน่งด้วยอะไร","hint":"เช่น น่าจะใช้… สแกน / ดาวเทียม…"},
     {"label":"❓ สิ่งที่ยังสงสัยเรื่องการส่งของ","hint":"เช่น อยากรู้ว่าทำไมบางครั้ง… / ส่งข้ามคืนได้อย่างไร…"}]
  ]$g$::jsonb) else s end order by ord)
  from jsonb_array_elements(cs.steps) with ordinality as t(s, ord)
)
where cs.session_no = 4 and jsonb_typeof(cs.steps) = 'array';

-- ---------- D. เนื้อหาบทเรียนฉบับร่าง ----------
-- รูปแบบเนื้อหา (Markdown):
--   "## หัวข้อ"            = การ์ด/สไลด์ 1 ใบ
--   ":::tip ... :::"       = กล่อง "เกร็ดน่ารู้"
--   ":::doctor ... :::"    = กล่อง "ด็อกเตอร์อธิบาย"
--   ":::embed URL"         = ฝังวิดีโอ YouTube หรือ Canva

insert into public.lessons (unit_id, session_no, title, content_md, sort_order, est_minutes)
select cs.unit_id, v.no, v.title, v.md, 1, 30
from (values
(1, 'หลักการทำงานพื้นฐานของคอมพิวเตอร์ (IPO Model)', $md$
## คอมพิวเตอร์ทำงานอย่างไร?
ไม่ว่าจะเป็นมือถือ โน้ตบุ๊ก เครื่องคิดเงินในร้านสะดวกซื้อ หรือตู้ ATM ทุกเครื่องทำงานด้วยหลักการเดียวกัน 3 ขั้นตอน เรียกว่า **IPO Model**

| ขั้นตอน | ชื่อไทย | ทำหน้าที่ |
| --- | --- | --- |
| **I**nput | การรับเข้า | รับข้อมูลหรือคำสั่งเข้าสู่ระบบ |
| **P**rocess | การประมวลผล | คิด คำนวณ จัดการข้อมูลให้เป็นสารสนเทศ |
| **O**utput | การแสดงผล | แสดงผลลัพธ์ให้คนหรือระบบอื่นเข้าใจ |

:::example
กด **7 × 8 =** บนเครื่องคิดเลขในมือถือ
- **Input** — นิ้วแตะปุ่ม 7, ×, 8, = บนหน้าจอสัมผัส
- **Process** — CPU คำนวณ 7 × 8
- **Output** — เลข **56** ขึ้นบนจอ
:::

:::check
IPO Model ย่อมาจากอะไร
- [ ] Internet, Phone, Online
- [x] Input, Process, Output
- [ ] Information, Program, Operation
- [ ] Insert, Print, Open
---
**I**nput (การรับเข้า) → **P**rocess (การประมวลผล) → **O**utput (การแสดงผล) เรียงตามลำดับการทำงานของคอมพิวเตอร์
:::

## 1. Input — หน่วยรับเข้า
**ความหมาย:** ขั้นตอนการนำข้อมูลหรือคำสั่งเข้าสู่ระบบคอมพิวเตอร์ ผ่าน **อุปกรณ์รับเข้า (Input Device)**

| อุปกรณ์ | รับอะไรเข้าไป |
| --- | --- |
| ⌨️ คีย์บอร์ด (Keyboard) | พิมพ์ข้อความหรือตัวเลข |
| 🖱️ เมาส์ (Mouse) | คลิกหรือเลื่อนเพื่อสั่งงาน |
| 🎤 ไมโครโฟน (Microphone) | รับเสียงเข้าสู่ระบบ |
| 📷 สแกนเนอร์ / กล้อง (Scanner / Camera) | รับภาพหรือเอกสาร |

:::tip
หน้าจอสัมผัสของมือถือเป็นได้ทั้ง **Input** (รับการแตะของนิ้ว) และ **Output** (แสดงภาพ) ในชิ้นเดียว
:::

:::check
ตอนสแกน QR Code เพื่อจ่ายเงินที่โรงอาหาร อุปกรณ์ใดทำหน้าที่ **Input**
- [ ] ลำโพงที่ส่งเสียง "ชำระเงินสำเร็จ"
- [x] กล้องของมือถือที่อ่าน QR Code
- [ ] จอที่แสดงยอดเงินคงเหลือ
- [ ] เครื่องพิมพ์ใบเสร็จ
---
กล้อง **รับภาพ QR Code เข้าสู่ระบบ** จึงเป็นหน่วยรับเข้า ส่วนลำโพง จอ และเครื่องพิมพ์ เป็นหน่วยแสดงผล
:::

## 2. Process — หน่วยประมวลผล
**ความหมาย:** ขั้นตอนที่ **ซีพียู (CPU – Central Processing Unit)** นำข้อมูลที่รับเข้ามามา **คิดคำนวณ จัดเรียง ตรวจสอบ** หรือประมวลผล ให้กลายเป็น **สารสนเทศ (Information)**

การทำงานหลัก ๆ ของหน่วยประมวลผล
- **คำนวณทางคณิตศาสตร์และตรรกะ** — บวก ลบ คูณ หาร เปรียบเทียบมากกว่า/น้อยกว่า
- **จัดเก็บหรือดึงข้อมูลในหน่วยความจำ** — RAM (เก็บชั่วคราวระหว่างทำงาน) และ Storage (เก็บถาวร เช่น SSD)
- **จัดหมวดหมู่และประมวลผลตามคำสั่งของโปรแกรม**

:::doctor
CPU เปรียบเหมือน **สมอง** ของคอมพิวเตอร์ ส่วน RAM เหมือน **โต๊ะทำงาน** ที่วางของที่กำลังใช้อยู่ และ Storage เหมือน **ตู้เก็บเอกสาร** ที่เก็บของไว้ได้นาน ๆ แม้ปิดเครื่อง
:::

:::check
ข้อใดเป็นงานของขั้น **Process**
- [ ] ครูพิมพ์คะแนนสอบของนักเรียนลงในโปรแกรม
- [x] โปรแกรมหาค่าเฉลี่ยคะแนนและเรียงลำดับจากมากไปน้อย
- [ ] เครื่องพิมพ์พิมพ์ใบรายงานผลการเรียน
- [ ] ลำโพงอ่านชื่อนักเรียนที่ได้คะแนนสูงสุด
---
การ **คำนวณค่าเฉลี่ยและเรียงลำดับ** คือการประมวลผล เปลี่ยนข้อมูล (คะแนนดิบ) ให้เป็นสารสนเทศที่นำไปใช้ได้
:::

## 3. Output — หน่วยแสดงผล
**ความหมาย:** ขั้นตอนการแสดงผลลัพธ์ที่ได้จากการประมวลผล ออกมาในรูปแบบที่ **มนุษย์หรือระบบอื่นเข้าใจได้** ผ่าน **อุปกรณ์แสดงผล (Output Device)**

| อุปกรณ์ | แสดงผลแบบไหน |
| --- | --- |
| 🖥️ จอภาพ (Monitor) | ภาพหรือข้อความ |
| 🖨️ เครื่องพิมพ์ (Printer) | พิมพ์ข้อมูลออกมาเป็นกระดาษ |
| 🔊 ลำโพง (Speaker) | เสียง |

:::check
ข้อใดเป็น **อุปกรณ์แสดงผล (Output) ทั้งหมด**
- [ ] คีย์บอร์ด เมาส์ ไมโครโฟน
- [ ] กล้อง สแกนเนอร์ จอภาพ
- [x] จอภาพ เครื่องพิมพ์ ลำโพง
- [ ] CPU RAM ลำโพง
---
จอภาพแสดงภาพ เครื่องพิมพ์แสดงผลบนกระดาษ ลำโพงแสดงผลเป็นเสียง — ทั้งหมดส่งผลลัพธ์ **ออก** จากเครื่อง
:::

## ต่อให้ครบวงจร IPO
ทุกระบบรอบตัวเราทำงานครบ 3 ขั้นเสมอ ลองดูตัวอย่าง **ถอนเงินจากตู้ ATM**

| ขั้น | เกิดอะไรขึ้น |
| --- | --- |
| Input | เสียบบัตร กดรหัส PIN และจำนวนเงินบนแป้นกด |
| Process | ตรวจรหัส ตรวจยอดเงินในบัญชี หักยอดเงิน |
| Output | จอแสดงยอดคงเหลือ เครื่องจ่ายธนบัตร พิมพ์สลิป |

:::think
ลองแยก IPO ของ **การสั่งงานลำโพงอัจฉริยะด้วยเสียง** ("เปิดเพลงหน่อย")
---
- **Input** — ไมโครโฟนรับเสียงพูด
- **Process** — แปลงเสียงเป็นคำสั่ง ค้นหาเพลง
- **Output** — ลำโพงเล่นเพลง (บางรุ่นมีไฟกะพริบด้วย)
:::

:::check
เรียงลำดับการทำงานของ "ถ่ายรูปแล้วแต่งรูปด้วยฟิลเตอร์" ให้ถูกต้อง
- [ ] เห็นรูปที่แต่งแล้วบนจอ → กล้องรับภาพ → แอปปรับสีด้วยฟิลเตอร์
- [x] กล้องรับภาพ → แอปปรับสีด้วยฟิลเตอร์ → เห็นรูปที่แต่งแล้วบนจอ
- [ ] แอปปรับสีด้วยฟิลเตอร์ → กล้องรับภาพ → เห็นรูปที่แต่งแล้วบนจอ
- [ ] กล้องรับภาพ → เห็นรูปที่แต่งแล้วบนจอ → แอปปรับสีด้วยฟิลเตอร์
---
Input (กล้องรับภาพ) → Process (ปรับสีด้วยฟิลเตอร์) → Output (แสดงบนจอ) ต้องเรียงตามนี้เสมอ
:::
$md$),

(2, 'เครือข่ายไร้สายยุคที่ 5 (5G)', $md$
## เริ่มจากมือถือในมือเรา
วันนี้เราใช้มือถือทำอะไรไปแล้วบ้าง? ดูคลิปสั้น เล่นเกมออนไลน์ วิดีโอคอลกับเพื่อน สแกนจ่ายเงิน ดูตำแหน่งรถเมล์…
ทุกอย่างนี้ต้องพึ่ง **เครือข่ายไร้สาย** ที่ส่งข้อมูลผ่านคลื่นวิทยุ

:::order
เรียงกิจกรรมจาก **ใช้อินเทอร์เน็ตน้อย** ไป **ใช้มาก**
- 💬 ส่งข้อความแชท
- 🎵 ฟังเพลงสตรีมมิง
- 📺 ดูไลฟ์สดคอนเสิร์ต
- 🎮 โหลดเกมใหม่ 5 GB
:::

:::think
เรียงเสร็จแล้ว ลองอธิบายว่าทำไมกิจกรรมท้าย ๆ ถึงใช้อินเทอร์เน็ตมากกว่า
---
แชท < ฟังเพลง < ดูไลฟ์สด < โหลดเกม 5 GB
ข้อความใช้ข้อมูลน้อยมาก แต่วิดีโอความละเอียดสูงและไฟล์ใหญ่ต้องใช้ความเร็วสูง ความต้องการแบบนี้คือแรงผลักดันให้เครือข่ายพัฒนาจาก 1G มาถึง 5G
:::

## จาก 1G สู่ 5G
| ยุค | ช่วงเวลาโดยประมาณ | ทำอะไรได้ | เปรียบเทียบให้เห็นภาพ |
| --- | --- | --- | --- |
| 1G | ทศวรรษ 1980 | โทรคุยด้วยเสียงแบบแอนะล็อก | เหมือนวิทยุสื่อสาร เสียงซ่า ดักฟังง่าย |
| 2G | ทศวรรษ 1990 | สัญญาณดิจิทัล ส่ง SMS | ส่งได้แค่ตัวหนังสือสั้น ๆ |
| 3G | ทศวรรษ 2000 | อินเทอร์เน็ตบนมือถือ วิดีโอคอลยุคแรก | เปิดเว็บได้แต่ช้า ภาพกระตุก |
| 4G | ทศวรรษ 2010 | อินเทอร์เน็ตเร็ว ดูวิดีโอ HD เรียกรถผ่านแอป | ยุคแอปส่งอาหาร ไลฟ์ขายของ |
| 5G | ทศวรรษ 2020 | เร็วมาก หน่วงต่ำ เชื่อมอุปกรณ์มหาศาล | เครื่องจักร รถ และเมืองคุยกันเองได้ |

:::timeline
ย้อนเวลาดูมือถือแต่ละยุค — เลื่อนแถบหรือกดเล่น
- 📞 | 1G | ทศวรรษ 1980 | โทรคุยด้วยเสียงแบบ **แอนะล็อก** เหมือนวิทยุสื่อสาร เสียงซ่า ดักฟังง่าย ส่งข้อมูลไม่ได้
- ✉️ | 2G | ทศวรรษ 1990 | สัญญาณเปลี่ยนเป็น **ดิจิทัล** ส่ง **SMS** ได้ แต่ส่งได้แค่ตัวหนังสือสั้น ๆ
- 🌐 | 3G | ทศวรรษ 2000 | เริ่มมี **อินเทอร์เน็ตบนมือถือ** และวิดีโอคอลยุคแรก เปิดเว็บได้แต่ช้า ภาพกระตุก
- 🛵 | 4G | ทศวรรษ 2010 | อินเทอร์เน็ตเร็ว ดู **วิดีโอ HD** เรียกรถ สั่งอาหาร ไลฟ์ขายของผ่านแอป
- 🤖 | 5G | ทศวรรษ 2020 | **เร็วมาก หน่วงต่ำ เชื่อมอุปกรณ์มหาศาล** เครื่องจักร รถ และเมืองคุยกันเองได้
:::

:::bars Mbps log
ทายก่อน: ยุคไหน **ตั้งเป้าความเร็วสูงสุด** ไว้มากที่สุด แล้วมากกว่ายุคก่อนกี่เท่า?
- 2G | 0.1 | ≈ 0.1 Mbps
- 3G | 2 | ≈ 2 Mbps
- 4G | 1000 | ≈ 1,000 Mbps (1 Gbps)
- 5G | 20000 | ≈ 20,000 Mbps (20 Gbps)
:::

:::tip
ตัวเลขในกราฟคือ **เป้าหมายความเร็วสูงสุดตามมาตรฐาน** โดยประมาณ ความเร็วที่ใช้จริงจะต่ำกว่านี้ ขึ้นกับจำนวนคนใช้ ระยะห่างจากเสา และรุ่นของมือถือ — แต่ 5G ก็ยังเร็วกว่า 4G หลายเท่า
:::

:::example
ตอนพ่อแม่เป็นวัยรุ่น การส่ง SMS หนึ่งข้อความต้องจ่ายเงินทีละข้อความ และพิมพ์ได้จำกัดตัวอักษร ทุกวันนี้เราส่งรูป วิดีโอ และสติกเกอร์ได้ไม่จำกัดผ่านแอปแชท นี่คือผลของเครือข่ายที่เร็วขึ้นหลายยุค
:::

## 5G เก่ง 3 ด้าน
| ความสามารถ | ชื่อทางเทคนิค | เปรียบเทียบ | ตัวอย่างการใช้ |
| --- | --- | --- | --- |
| **เร็วมาก** | eMBB | ถนนที่ขยายจาก 2 เลนเป็น 20 เลน | ดูวิดีโอ 4K ไลฟ์กีฬา เกมบนคลาวด์ |
| **หน่วงต่ำมาก** | URLLC | รถพยาบาลได้ไฟเขียวทุกแยก | รถไร้คนขับ แขนกลในโรงงาน ผ่าตัดทางไกล |
| **เชื่อมได้จำนวนมาก** | mMTC | ลานจอดรถที่จอดได้เป็นล้านคัน | เซนเซอร์ IoT ในฟาร์ม เมือง และโรงงาน |

:::flip
ชื่อทางเทคนิคพวกนี้หมายถึงอะไร? คิดในใจก่อน แล้วแตะพลิก
- 🚀 eMBB | **เร็วมาก** — เหมือนขยายถนนจาก 2 เลนเป็น 20 เลน ใช้ดูวิดีโอ 4K ไลฟ์กีฬา เล่นเกมบนคลาวด์
- ⚡ URLLC | **หน่วงต่ำมาก** — เหมือนรถพยาบาลได้ไฟเขียวทุกแยก ใช้กับรถไร้คนขับ แขนกลในโรงงาน ผ่าตัดทางไกล
- 🛰️ mMTC | **เชื่อมได้จำนวนมาก** — เหมือนลานจอดรถที่จอดได้เป็นล้านคัน ใช้กับเซนเซอร์ IoT ในฟาร์ม เมือง และโรงงาน
:::

:::sort
งานแต่ละอย่างต้องใช้ความสามารถด้านไหนของ 5G มากที่สุด?
กลุ่ม: 🚀 เร็วมาก | ⚡ หน่วงต่ำมาก | 🛰️ เชื่อมได้จำนวนมาก
- ดูหนัง 4K บนรถตู้ระหว่างเดินทาง => 🚀 เร็วมาก
- โหลดเกมใหม่ขนาด 5 GB => 🚀 เร็วมาก
- ไลฟ์สดฟุตบอลหลายมุมกล้องพร้อมกัน => 🚀 เร็วมาก
- รถไร้คนขับต้องเบรกทันทีเมื่อเจอคน => ⚡ หน่วงต่ำมาก
- หมอบังคับแขนกลผ่าตัดผู้ป่วยจากต่างจังหวัด => ⚡ หน่วงต่ำมาก
- แขนกลในโรงงานหยุดทันทีเมื่อคนเดินเข้าใกล้ => ⚡ หน่วงต่ำมาก
- เซนเซอร์วัดความชื้นดินหลายพันจุดในฟาร์ม => 🛰️ เชื่อมได้จำนวนมาก
- มิเตอร์ไฟฟ้าอัจฉริยะทุกบ้านทั้งเมือง => 🛰️ เชื่อมได้จำนวนมาก
- ถังขยะอัจฉริยะทั่วเมืองแจ้งว่าเต็มหรือยัง => 🛰️ เชื่อมได้จำนวนมาก
:::

:::doctor
5G ไม่ได้แค่ทำให้ "ดูคลิปเร็วขึ้น" ความสามารถที่สำคัญที่สุดสำหรับอนาคตคือ **ความหน่วงต่ำ** และ **เชื่อมอุปกรณ์จำนวนมาก** เพราะทำให้เครื่องจักรสื่อสารกันเองได้ทันที
:::

## ความหน่วง (Latency) สำคัญแค่ไหน — ใช้คณิตศาสตร์หาคำตอบ
**ความหน่วง** คือเวลาที่ข้อมูลใช้เดินทางไป-กลับ หน่วยเป็นมิลลิวินาที (ms) โดย 1,000 ms = 1 วินาที

รถยนต์ที่วิ่ง 60 กิโลเมตรต่อชั่วโมง เคลื่อนที่ได้ประมาณ 60,000 ÷ 3,600 ≈ **16.7 เมตรต่อวินาที**

:::widget latency-brake

:::think
ถ้ารถไร้คนขับรอคำสั่ง "เบรก" ผ่านเครือข่าย
- เครือข่ายหน่วง 100 ms (0.1 วินาที) รถจะวิ่งไปอีกกี่เมตรก่อนได้รับคำสั่ง?
- ถ้าหน่วงแค่ 5 ms (0.005 วินาที) ล่ะ?
---
- 16.7 × 0.1 ≈ **1.67 เมตร** ซึ่งพอจะชนคนข้างหน้าได้
- 16.7 × 0.005 ≈ **0.08 เมตร (8 เซนติเมตร)** ซึ่งปลอดภัยกว่ามาก

นี่คือเหตุผลที่งานที่ต้องตอบสนองทันทีต้องการเครือข่ายหน่วงต่ำ และเป็นตัวอย่างที่ **คณิตศาสตร์** ช่วยตัดสินใจเรื่องเทคโนโลยี
:::

## 5G ในชีวิตจริงทุกวันนี้
- **เน็ตบ้านผ่าน 5G** บ้านที่ลากสายไฟเบอร์ไปไม่ถึงใช้กล่องรับสัญญาณ 5G แทนได้
- **ไลฟ์สดและกีฬา** ถ่ายทอดสดหลายมุมกล้องพร้อมกันจากสนาม
- **โรงพยาบาล** รถพยาบาลส่งข้อมูลผู้ป่วยและภาพวิดีโอให้แพทย์ดูก่อนถึงโรงพยาบาล หลายแห่งในไทยทดลองใช้แล้ว
- **โรงงานและท่าเรือ** หุ่นยนต์ รถยก และเครนควบคุมผ่านเครือข่ายไร้สาย
- **เกษตร** เซนเซอร์วัดความชื้นดิน โดรนสำรวจแปลง

:::example
ในงานคอนเสิร์ตหรือฟุตบอลที่มีคนหลายหมื่นคน ทุกคนถ่ายรูปและไลฟ์พร้อมกัน เครือข่ายรุ่นเก่ามักเน็ตหลุด แต่ 5G รองรับผู้ใช้จำนวนมากในพื้นที่เดียวได้ดีกว่า
:::

## IoT และเมืองอัจฉริยะ
**IoT (Internet of Things)** คือการเชื่อมสิ่งของเข้ากับอินเทอร์เน็ต ให้ส่งข้อมูลและรับคำสั่งได้

| สิ่งของ | ส่งข้อมูลอะไร | ช่วยอะไร |
| --- | --- | --- |
| เซนเซอร์คุณภาพอากาศ | ค่าฝุ่น PM2.5 | เตือนประชาชนผ่านแอป |
| ไฟถนนอัจฉริยะ | มีคนหรือรถผ่านไหม | หรี่ไฟเมื่อไม่มีคน ประหยัดไฟ |
| ถังขยะอัจฉริยะ | ขยะเต็มหรือยัง | รถเก็บขยะวิ่งเฉพาะจุดที่เต็ม |
| มิเตอร์น้ำ-ไฟอัจฉริยะ | ปริมาณที่ใช้ | ตรวจจับน้ำรั่ว ไม่ต้องจดมือ |

**Smart City** คือการนำข้อมูลจาก IoT มาบริหารเมือง หลายจังหวัดในไทยกำลังพัฒนาเป็นเมืองอัจฉริยะ

:::flow
ดูข้อมูลเดินทาง: **ถังขยะอัจฉริยะ** ทำงานอย่างไร
- 🗑️ | เซนเซอร์ในถัง | วัดระดับขยะในถัง รู้ว่าเต็มกี่เปอร์เซ็นต์แล้ว
- 📡 | ส่งผ่าน 5G | ส่งข้อมูลจากถังหลายพันใบทั่วเมืองพร้อมกัน (ความสามารถ **เชื่อมได้จำนวนมาก**)
- ☁️ | ระบบของเทศบาล | รวบรวมข้อมูล หาว่าถังไหนใกล้เต็ม แล้ววางเส้นทางเก็บขยะใหม่
- 🚛 | รถเก็บขยะ | วิ่งไปเฉพาะจุดที่เต็ม ประหยัดน้ำมันและเวลา ขยะไม่ล้นถัง
:::

:::think
ถ้าจะทำ "โรงเรียนอัจฉริยะ" นักเรียนจะติดเซนเซอร์อะไร ไว้ที่ไหน เพื่อแก้ปัญหาอะไร (คิดมา 2 อย่าง)
---
ตัวอย่างแนวคิด
- เซนเซอร์ฝุ่นที่สนาม แจ้งให้งดกิจกรรมกลางแจ้งเมื่อค่าฝุ่นสูง
- เซนเซอร์วัดระดับน้ำในถังน้ำดื่ม แจ้งแม่บ้านเมื่อใกล้หมด
- เซนเซอร์ตรวจจับคนในห้องเรียน ปิดแอร์/ไฟอัตโนมัติเมื่อไม่มีคน

คำตอบที่ดีต้องบอกได้ว่า **ปัญหาคืออะไร** และ **ข้อมูลที่ได้นำไปใช้ทำอะไร**
:::

## ก้าวต่อไป: 5G-Advanced และ 6G
- **5G-Advanced** คือการพัฒนา 5G ให้ฉลาดขึ้น ใช้ AI ช่วยจัดการเครือข่าย และประหยัดพลังงานขึ้น
- **6G** อยู่ระหว่างวิจัย คาดว่าจะเริ่มใช้ราวปี 2030 เป้าหมายคือเร็วและหน่วงต่ำยิ่งขึ้น เชื่อมกับ AI และดาวเทียม
- **ดาวเทียมวงโคจรต่ำ** เริ่มให้บริการอินเทอร์เน็ตในพื้นที่ห่างไกล บางรุ่นส่งข้อความถึงมือถือได้โดยตรงเมื่อไม่มีเสาสัญญาณ

:::tip
ข้อมูลเทคโนโลยีเปลี่ยนเร็วมาก ตัวเลขและปีในหัวข้อนี้เป็นการคาดการณ์ ควรตรวจสอบข่าวล่าสุดจากหน่วยงานที่เชื่อถือได้
:::

## อะไรทำให้เทคโนโลยีเปลี่ยนแปลง? (ดูจาก 5G)
| ปัจจัย | ตัวอย่างที่ทำให้เกิด 5G |
| --- | --- |
| **ความต้องการของมนุษย์** | อยากดูวิดีโอคมชัด ทำงานและเรียนออนไลน์ |
| **ความรู้วิทยาศาสตร์** | ความรู้เรื่องคลื่นแม่เหล็กไฟฟ้า เสาอากาศหลายต้น (Massive MIMO) |
| **คณิตศาสตร์** | วิธีเข้ารหัสและบีบอัดข้อมูลให้ส่งได้มากขึ้น |
| **เศรษฐกิจ** | ธุรกิจแข่งกันให้บริการที่ดีกว่า โรงงานอยากลดต้นทุน |
| **สังคม** | วิถีชีวิตออนไลน์ การซื้อของและจ่ายเงินผ่านมือถือ |
| **นโยบายรัฐ** | การจัดสรรคลื่นความถี่ การส่งเสริมเมืองอัจฉริยะ |

:::sort
เหตุการณ์แต่ละข้อเป็นปัจจัยด้านไหนที่ผลักดันให้เกิด 5G?
กลุ่ม: ความต้องการของมนุษย์ | ความรู้วิทยาศาสตร์ | คณิตศาสตร์ | เศรษฐกิจ | สังคม | นโยบายรัฐ
- คนอยากดูวิดีโอคมชัดบนมือถือโดยไม่กระตุก => ความต้องการของมนุษย์
- นักวิจัยเข้าใจคลื่นแม่เหล็กไฟฟ้าจนสร้างเสาอากาศหลายต้นได้ => ความรู้วิทยาศาสตร์
- คิดวิธีบีบอัดข้อมูลให้ส่งได้มากขึ้นในเวลาเท่าเดิม => คณิตศาสตร์
- ค่ายมือถือแข่งกันให้บริการที่เร็วกว่าคู่แข่ง => เศรษฐกิจ
- คนซื้อของและจ่ายเงินผ่านมือถือกันจนเป็นเรื่องปกติ => สังคม
- รัฐเปิดประมูลคลื่นความถี่ให้ผู้ให้บริการ => นโยบายรัฐ
:::

:::think
ช่วงที่โรงเรียนต้องเรียนออนไลน์เพราะโรคระบาด เป็นปัจจัยด้านใด และส่งผลต่อเทคโนโลยีการสื่อสารอย่างไร
---
เป็นปัจจัยด้าน **สังคม** และ **ความต้องการของมนุษย์** คนใช้วิดีโอคอลและแพลตฟอร์มเรียนออนไลน์มากขึ้นทันที ผู้ให้บริการต้องเร่งขยายเครือข่าย และบริษัทต่าง ๆ พัฒนาแอปประชุมออนไลน์อย่างรวดเร็ว
:::

## ผลกระทบที่ต้องคิดให้รอบ
- **ความเป็นส่วนตัว** อุปกรณ์ IoT เก็บข้อมูลชีวิตเรา ต้องตั้งรหัสผ่านและอัปเดตซอฟต์แวร์
- **ช่องว่างดิจิทัล** พื้นที่ห่างไกลยังเข้าไม่ถึงเครือข่ายเร็ว
- **ข่าวลือ** เช่น "5G ทำให้ป่วย" คลื่น 5G เป็นคลื่นวิทยุชนิดที่ไม่ทำลายเซลล์ และต้องผ่านมาตรฐานความปลอดภัย

:::sort
แยกให้ได้: ข้อไหนเป็น **ผลกระทบจริง** ที่ต้องระวัง ข้อไหนเป็น **ข่าวลือ** ที่ไม่มีหลักฐาน
กลุ่ม: ⚠️ ผลกระทบจริง ต้องระวัง | 🚫 ข่าวลือ ไม่มีหลักฐาน
- กล้อง IoT ที่ไม่เปลี่ยนรหัสผ่านอาจถูกแอบดู => ⚠️ ผลกระทบจริง ต้องระวัง
- หมู่บ้านบนดอยยังใช้เน็ตเร็วไม่ได้ เรียนออนไลน์ลำบาก => ⚠️ ผลกระทบจริง ต้องระวัง
- แอปในอุปกรณ์อัจฉริยะเก็บข้อมูลการใช้ชีวิตของเรา => ⚠️ ผลกระทบจริง ต้องระวัง
- เสา 5G แพร่เชื้อโรคได้ => 🚫 ข่าวลือ ไม่มีหลักฐาน
- คลื่น 5G ทำลายเซลล์ในร่างกายจนป่วย => 🚫 ข่าวลือ ไม่มีหลักฐาน
:::

:::think
เพื่อนส่งข่าวมาว่า "เสา 5G แพร่เชื้อโรค" นักเรียนจะตรวจสอบอย่างไร
---
ดูว่าใครเป็นผู้เผยแพร่ มีหลักฐานทางวิทยาศาสตร์หรือไม่ เทียบกับหน่วยงานด้านสาธารณสุขหรือกำกับดูแลการสื่อสาร และใช้ความรู้วิทยาศาสตร์: **คลื่นวิทยุไม่สามารถพาเชื้อโรคไปได้** เชื้อโรคแพร่ผ่านละอองหรือการสัมผัส
:::
$md$),

(3, 'รถยนต์ไฟฟ้า', $md$
## รถไฟฟ้าบนถนนไทยวันนี้
ไม่กี่ปีมานี้เราเห็นรถยนต์ไฟฟ้าบนถนนมากขึ้น ทั้งรถยนต์ส่วนตัว แท็กซี่ รถเมล์ มอเตอร์ไซค์ส่งอาหาร และเรือโดยสารไฟฟ้า หลายบริษัทเข้ามาตั้งโรงงานผลิตในประเทศไทย และรัฐมีนโยบายส่งเสริมให้ไทยเป็นฐานผลิตยานยนต์ไฟฟ้า

:::widget ev-vs-gas

:::think
ข้อแตกต่างในภาพข้อไหนที่นักเรียนเคยสังเกตเห็นเอง แล้วลองอธิบายด้วยคำของตัวเองว่าทำไมรถไฟฟ้าถึงเงียบและไม่มีควัน
---
รถไฟฟ้าไม่มีเครื่องยนต์ที่ต้อง **เผาไหม้น้ำมัน** จึงไม่มีเสียงระเบิดในกระบอกสูบและไม่มีไอเสีย มอเตอร์หมุนด้วยแรงแม่เหล็กไฟฟ้าซึ่งเงียบกว่ามาก บางคันจึงไม่มีกระจังหน้า เพราะไม่ต้องระบายความร้อนเครื่องยนต์
:::

## รถยนต์ไฟฟ้า 4 ประเภท
| ประเภท | แหล่งพลังงาน | เสียบชาร์จได้? | เหมาะกับใคร |
| --- | --- | --- | --- |
| **HEV** ไฮบริด | เครื่องยนต์ + มอเตอร์ แบตเล็ก ชาร์จจากเครื่องยนต์และการเบรก | ไม่ได้ | อยากประหยัดน้ำมัน แต่ไม่มีที่ชาร์จ |
| **PHEV** ปลั๊กอินไฮบริด | เครื่องยนต์ + มอเตอร์ แบตใหญ่ขึ้น | ได้ | ใช้ไฟในเมือง ใช้น้ำมันเมื่อเดินทางไกล |
| **BEV** ไฟฟ้าล้วน | แบตเตอรี่ + มอเตอร์เท่านั้น | ได้ | มีที่ชาร์จที่บ้านหรือที่ทำงาน |
| **FCEV** เซลล์เชื้อเพลิง | ไฮโดรเจนผลิตไฟฟ้าในรถ ปล่อยไอน้ำ | เติมไฮโดรเจน | ยังมีน้อย สถานีเติมหายาก |

:::widget ev-types

:::flip
ชื่อย่อพวกนี้หมายถึงรถแบบไหน? คิดในใจก่อน แล้วแตะพลิก
- ⛽🔋 HEV | **ไฮบริด** — เครื่องยนต์ + มอเตอร์ แบตเล็ก ชาร์จเองจากเครื่องยนต์และตอนเบรก **เสียบปลั๊กไม่ได้**
- 🔌⛽ PHEV | **ปลั๊กอินไฮบริด** — แบตใหญ่ขึ้น **เสียบชาร์จได้** ใช้ไฟในเมือง ใช้น้ำมันเมื่อไปไกล
- 🔋 BEV | **ไฟฟ้าล้วน** — มีแค่แบตเตอรี่ + มอเตอร์ ไม่มีถังน้ำมันเลย ต้องชาร์จอย่างเดียว
- 💧 FCEV | **เซลล์เชื้อเพลิง** — เติมไฮโดรเจน ผลิตไฟฟ้าในรถ ปล่อยออกมาแค่ **ไอน้ำ**
:::

:::example
**4 ครอบครัว 4 ทางเลือก**
- ครอบครัว A อยู่คอนโด ไม่มีที่ชาร์จ → **HEV**
- ครอบครัว B ขับในเมืองวันละ 30 กม. แต่กลับต่างจังหวัดบ่อย → **PHEV**
- ครอบครัว C มีบ้าน ติดตั้งเครื่องชาร์จได้ ขับในเมือง → **BEV**
- บริษัทรถบรรทุกที่ทดลองพลังงานสะอาดระยะไกล → อาจสนใจ **FCEV** ในอนาคต
:::

:::sort
คนแต่ละคนเหมาะกับรถประเภทไหนที่สุด?
กลุ่ม: ⛽🔋 HEV | 🔌⛽ PHEV | 🔋 BEV
- พนักงานเช่าหอพัก ที่จอดรถไม่มีปลั๊กไฟ => ⛽🔋 HEV
- เซลส์ขับรถต่างจังหวัดทุกวัน ไม่อยากรอชาร์จ แต่อยากประหยัดน้ำมัน => ⛽🔋 HEV
- ขับไปทำงานในเมืองวันละ 20 กม. แต่เสาร์-อาทิตย์ขับขึ้นดอยที่ไม่มีสถานีชาร์จ => 🔌⛽ PHEV
- อยากใช้ไฟเป็นหลัก แต่ยังกังวลว่าจะหาที่ชาร์จไม่เจอเวลาไปไกล => 🔌⛽ PHEV
- บ้านมีเครื่องชาร์จ ขับแค่รับส่งลูกและไปทำงานในเมือง => 🔋 BEV
- บริษัทแท็กซี่มีลานชาร์จของตัวเอง อยากลดค่าน้ำมันให้มากที่สุด => 🔋 BEV
:::

:::think
ครูขับรถวันละ 60 กม. บ้านติดแผงโซลาร์เซลล์และติดตั้งเครื่องชาร์จได้ ควรเลือกประเภทใด เพราะอะไร
---
**BEV** เหมาะที่สุด ระยะทางต่อวันไม่มาก ชาร์จที่บ้านได้ทุกคืน และใช้ไฟจากโซลาร์เซลล์ช่วยลดค่าใช้จ่าย ถ้าต้องขับทางไกลบ่อยและกังวลเรื่องสถานีชาร์จ PHEV ก็เป็นทางเลือกได้
:::

## รถไฟฟ้าทำงานอย่างไร (วิทยาศาสตร์เบื้องหลัง)
**แบตเตอรี่** (พลังงานเคมี) → **อินเวอร์เตอร์** แปลงไฟกระแสตรงเป็นกระแสสลับ → **มอเตอร์** (พลังงานไฟฟ้า → พลังงานกล) → **ล้อหมุน**

:::widget ev-powertrain

- มอเตอร์ทำงานด้วย **แม่เหล็กไฟฟ้า** กระแสไฟสร้างสนามแม่เหล็กที่ผลักและดูดให้แกนหมุน
- **เบรกแบบคืนพลังงาน (Regenerative braking)** ตอนชะลอ มอเตอร์กลับทำหน้าที่เป็นเครื่องกำเนิดไฟฟ้า เก็บพลังงานกลับเข้าแบต

:::flow cycle
สรุปวงจรเบรกคืนพลังงาน
- 🚗 | ขับไปข้างหน้า | แบตจ่ายไฟให้มอเตอร์หมุนล้อ
- 🦶 | ยกเท้า/เบรก | รถชะลอ ล้อยังหมุนด้วยแรงที่เหลืออยู่
- ⚡ | มอเตอร์ปั่นไฟ | ล้อหมุนมอเตอร์ มอเตอร์กลายเป็น **เครื่องกำเนิดไฟฟ้า**
- 🔋 | เก็บเข้าแบต | ไฟที่ได้ชาร์จกลับเข้าแบต ใช้ขับต่อได้
:::

:::bars %
ทายก่อน: รถแบบไหนเปลี่ยนพลังงานเป็นแรงหมุนล้อได้ **มากกว่า**?
- ⛽ รถน้ำมัน | 30 | ≈ 30% (ที่เหลือกลายเป็นความร้อน)
- 🔌 รถไฟฟ้า | 85 | ≈ 85% (ไปหมุนล้อได้จริง)
:::

:::tip
ตัวเลขประสิทธิภาพในกราฟเป็น **ค่าประมาณ** ใช้เทียบให้เห็นภาพ ค่าจริงต่างกันตามรุ่นรถและสภาพการขับ
:::

:::doctor
รถน้ำมันเปลี่ยนพลังงานเป็นงานที่ล้อได้ราว 1 ใน 3 ที่เหลือกลายเป็นความร้อน ส่วนมอเตอร์ไฟฟ้ามีประสิทธิภาพสูงกว่ามาก พลังงานส่วนใหญ่จึงไปหมุนล้อได้จริง นี่คือเหตุผลหนึ่งที่ค่าพลังงานต่อกิโลเมตรของรถไฟฟ้าถูกกว่า
:::

## แบตเตอรี่: หัวใจของรถไฟฟ้า
- ความจุวัดเป็น **kWh (กิโลวัตต์-ชั่วโมง)** ยิ่งมากยิ่งวิ่งได้ไกล
- ชนิดที่ใช้มากคือ **ลิเทียมไอออน** มีหลายสูตร เช่น สูตรที่ทนความร้อนและอายุยาว ราคาถูกลง ซึ่งรถรุ่นใหม่ใช้กันมากขึ้น
- งานวิจัยใหม่ ๆ เช่น **แบตโซเดียมไอออน** (ใช้วัตถุดิบหาง่ายกว่า) และ **แบตโซลิดสเตต** (คาดว่าจะชาร์จเร็วและปลอดภัยขึ้น)
- **ชีวิตที่สองของแบต** แบตรถที่เสื่อมแล้วนำไปเก็บพลังงานโซลาร์ในบ้านหรืออาคารได้ ก่อนเข้าสู่การรีไซเคิล

:::flow cycle
เส้นทางชีวิตของแบตเตอรี่รถไฟฟ้า
- 🏭 | ผลิตแบต | นำลิเทียม นิกเกิล และโลหะอื่นมาประกอบเป็นแบต
- 🚗 | ใช้ในรถ | วิ่งได้หลายปี ความจุค่อย ๆ ลดลง
- 🏠 | ชีวิตที่สอง | แบตที่เสื่อมนำไปเก็บไฟโซลาร์ในบ้านหรืออาคาร
- ♻️ | รีไซเคิล | แยกโลหะมีค่าออกมา ใช้ผลิตแบตก้อนใหม่
:::

:::think
ทำไมการรีไซเคิลแบตเตอรี่รถไฟฟ้าจึงสำคัญ ทั้งด้านสิ่งแวดล้อมและเศรษฐกิจ
---
- **สิ่งแวดล้อม** แบตมีสารเคมีที่เป็นอันตรายถ้าทิ้งไม่ถูกวิธี
- **เศรษฐกิจ** แบตมีโลหะมีค่า (เช่น ลิเทียม นิกเกิล โคบอลต์) นำกลับมาใช้ใหม่ลดการทำเหมืองและลดต้นทุน
:::

## ชาร์จนานแค่ไหน — คำนวณได้
**เวลาชาร์จ (ชั่วโมง) ≈ พลังงานที่ต้องเติม (kWh) ÷ กำลังเครื่องชาร์จ (kW)**

:::diagram compare
เครื่องชาร์จ 2 แบบที่พบบ่อย
หัว: 🏠 AC ที่บ้าน | ⚡ DC ชาร์จเร็ว
- กำลังโดยประมาณ | 7 kW | 50–150 kW ขึ้นไป
- พบที่ไหน | บ้าน คอนโด ที่ทำงาน | ปั๊มน้ำมัน ห้าง จุดพักรถ
- ใช้ตอนไหน | ชาร์จข้ามคืน | เติมระหว่างเดินทาง
:::

:::widget ev-charge

:::think
แบตเตอรี่ 60 kWh เหลือ 10% ต้องการชาร์จถึง 80%
1. ต้องเติมพลังงานกี่ kWh
2. ใช้เครื่องชาร์จบ้าน 7 kW นานกี่ชั่วโมง
3. ใช้เครื่องชาร์จเร็ว 100 kW นานประมาณกี่นาที
---
1. ต้องเติม 70% ของ 60 = **42 kWh**
2. 42 ÷ 7 = **6 ชั่วโมง**
3. 42 ÷ 100 = 0.42 ชั่วโมง ≈ **25 นาที**

(ของจริงจะช้ากว่านี้เล็กน้อย เพราะเมื่อใกล้เต็ม ระบบจะชาร์จช้าลงเพื่อถนอมแบต จึงนิยมชาร์จเร็วถึงแค่ราว 80%)
:::

## เปรียบเทียบค่าใช้จ่าย (ตัวเลขสมมุติ)
สมมุติขับ **100 กิโลเมตร**
- **รถไฟฟ้า** ใช้ไฟ 15 kWh × ค่าไฟ 5 บาท = **75 บาท**
- **รถน้ำมัน** วิ่งได้ 15 กม./ลิตร ใช้ 100 ÷ 15 ≈ 6.7 ลิตร × น้ำมัน 38 บาท ≈ **253 บาท**

:::bars บาท
ทายก่อน: ขับ 100 กม. รถแบบไหน **จ่ายค่าพลังงานมากที่สุด** และมากกว่ารถไฟฟ้ากี่เท่า?
- 🔌 รถไฟฟ้า BEV | 75 | ≈ 75 บาท
- ⛽🔋 ไฮบริด HEV (25 กม./ลิตร) | 152 | ≈ 152 บาท
- ⛽ รถน้ำมัน (15 กม./ลิตร) | 253 | ≈ 253 บาท
:::

:::widget ev-cost-race

:::tip
ตัวเลขทั้งหมดในการ์ดนี้เป็น **ตัวเลขสมมุติโดยประมาณ** (ค่าไฟ 5 บาท/kWh น้ำมัน 38 บาท/ลิตร) ใช้ฝึกคิด ค่าจริงขึ้นกับรุ่นรถ วิธีขับ และราคาพลังงานในวันนั้น
:::

:::think
ถ้าขับปีละ 15,000 กม. รถไฟฟ้าประหยัดกว่ารถน้ำมันปีละประมาณเท่าไร (ใช้ตัวเลขข้างบน) และควรนำปัจจัยใดมาคิดเพิ่มก่อนตัดสินใจซื้อจริง
---
ส่วนต่างต่อ 100 กม. ≈ 253 − 75 = 178 บาท → 15,000 กม. = 150 × 178 ≈ **26,700 บาทต่อปี**

ปัจจัยที่ควรคิดเพิ่ม: ราคารถ ค่าติดตั้งเครื่องชาร์จ ค่าประกัน อายุแบต ราคาขายต่อ และสถานีชาร์จใกล้บ้าน
:::

## ข้อดี ข้อจำกัด และผลต่อสิ่งแวดล้อม
| ข้อดี | ข้อจำกัด |
| --- | --- |
| ไม่มีไอเสียจากท่อ ช่วยลดฝุ่นในเมือง | ราคาเริ่มต้นยังสูงกว่าในหลายรุ่น |
| ค่าพลังงานต่อกิโลเมตรต่ำ | สถานีชาร์จยังไม่ทั่วถึงทุกพื้นที่ |
| เงียบ ออกตัวดี บำรุงรักษาน้อย | ชาร์จนานกว่าเติมน้ำมัน |
| ใช้ไฟจากพลังงานสะอาดได้ | ต้องจัดการแบตเตอรี่เก่าอย่างถูกวิธี |

:::sort
เรื่องเล่าแต่ละข้อเป็น **ข้อดี** หรือ **ข้อจำกัด** ของรถไฟฟ้า?
กลุ่ม: 👍 ข้อดี | ⚠️ ข้อจำกัด
- ถนนหน้าโรงเรียนฝุ่นน้อยลงเมื่อรถเมล์เปลี่ยนเป็นรถไฟฟ้า => 👍 ข้อดี
- ไม่ต้องเปลี่ยนน้ำมันเครื่องทุกไม่กี่เดือน => 👍 ข้อดี
- บ้านติดโซลาร์เซลล์ ชาร์จรถด้วยไฟจากแดดได้ => 👍 ข้อดี
- ขับไปเที่ยวอำเภอไกล ๆ แล้วหาที่ชาร์จไม่เจอ => ⚠️ ข้อจำกัด
- แวะชาร์จที่จุดพักรถต้องรอนานกว่าเติมน้ำมัน => ⚠️ ข้อจำกัด
- แบตเก่าต้องส่งไปจัดการให้ถูกวิธี ทิ้งรวมขยะไม่ได้ => ⚠️ ข้อจำกัด
:::

:::think
มีคนบอกว่า "รถไฟฟ้าไม่ได้สะอาดจริง เพราะไฟฟ้ายังผลิตจากโรงไฟฟ้า" นักเรียนเห็นด้วยแค่ไหน
---
ถูกบางส่วน ความสะอาดขึ้นกับ **แหล่งผลิตไฟฟ้า** ถ้าใช้ไฟจากพลังงานแสงอาทิตย์หรือลม จะสะอาดขึ้นมาก แต่แม้ใช้ไฟจากก๊าซธรรมชาติ รถไฟฟ้าก็ช่วย **ย้ายมลพิษออกจากถนนในเมือง** ซึ่งคนอยู่หนาแน่น และมอเตอร์ไฟฟ้ามีประสิทธิภาพสูงกว่าเครื่องยนต์
:::

## ไม่ใช่แค่รถยนต์
:::diagram hub
ยานพาหนะไฟฟ้ารอบตัวเรา
กลาง: 🔌 | ยานพาหนะไฟฟ้า
- 🛵 | มอเตอร์ไซค์ไฟฟ้า | ไรเดอร์ส่งอาหาร สลับแบตที่ตู้ได้
- 🚌 | รถเมล์ไฟฟ้า | วิ่งในกรุงเทพฯ และหลายเมือง
- ⛴️ | เรือโดยสารไฟฟ้า | แม่น้ำและคลอง ลดเสียงและควัน
- 🛺 | ตุ๊กตุ๊กไฟฟ้า | พานักท่องเที่ยวชมเมือง
:::

:::flow cycle
ตู้สลับแบตเตอรี่ทำงานอย่างไร
- 🪫 | แบตใกล้หมด | ไรเดอร์ดูในแอปว่าตู้ที่ใกล้ที่สุดอยู่ไหน
- 🏧 | ถึงตู้สลับแบต | สแกนแอป ตู้เปิดช่องรับแบตเก่า
- 🔋 | หยิบแบตเต็ม | ใช้เวลาไม่กี่นาที ขับต่อได้ทันที
- 🔌 | ตู้ชาร์จแบตเก่า | ชาร์จจนเต็ม รอไรเดอร์คนต่อไป
:::

:::example
ตู้สลับแบตเตอรี่เป็นตัวอย่างการ **แก้ปัญหาข้อจำกัด** ของรถไฟฟ้า ปัญหาคือ "ชาร์จนาน ไรเดอร์เสียเวลาทำงาน" ทางแก้คือ "ไม่ต้องรอชาร์จ แค่สลับแบต" นี่คือการคิดแบบนักออกแบบเทคโนโลยี
:::

## เชื่อมโยงวิทย์-คณิต และอาชีพใหม่
:::diagram hub
รถไฟฟ้า 1 คัน ใช้ความรู้หลายศาสตร์
กลาง: 🚗 | รถยนต์ไฟฟ้า
- 🧪 | เคมี | ปฏิกิริยาในแบต วัสดุแบตใหม่
- 🧲 | ฟิสิกส์ | แม่เหล็กไฟฟ้าในมอเตอร์
- ➗ | คณิตศาสตร์ | ระยะทาง เวลาชาร์จ ค่าใช้จ่าย
- 💻 | วิทยาการคอมพิวเตอร์ | ซอฟต์แวร์คุมแบต ระบบช่วยขับ
:::

:::sort
งานแต่ละอย่างใช้ความรู้ศาสตร์ไหนเป็นหลัก?
กลุ่ม: 🧪 เคมี | 🧲 ฟิสิกส์ | ➗ คณิตศาสตร์ | 💻 วิทยาการคอมพิวเตอร์
- ทดลองหาวัสดุใหม่ให้แบตเก็บไฟได้มากขึ้น => 🧪 เคมี
- ออกแบบขดลวดและแม่เหล็กให้มอเตอร์แรงขึ้น => 🧲 ฟิสิกส์
- หาว่าต้องขับกี่ปีค่าน้ำมันที่ประหยัดได้จึงคุ้มราคารถ => ➗ คณิตศาสตร์
- เขียนโปรแกรมเตือนคนขับเมื่อแบตเหลือน้อย => 💻 วิทยาการคอมพิวเตอร์
- คำนวณว่าแบต 60 kWh วิ่งได้กี่กิโลเมตร => ➗ คณิตศาสตร์
- อัปเดตระบบช่วยจอดรถผ่านอินเทอร์เน็ต => 💻 วิทยาการคอมพิวเตอร์
:::

อาชีพที่เกิดใหม่: ช่างซ่อมรถไฟฟ้า วิศวกรแบตเตอรี่ ผู้ติดตั้งสถานีชาร์จ นักพัฒนาซอฟต์แวร์ยานยนต์

:::tip
ราคาไฟ ราคาน้ำมัน และจำนวนสถานีชาร์จเปลี่ยนตลอดเวลา เวลาคำนวณจริงให้ใช้ตัวเลขล่าสุด
:::
$md$),

(4, 'การจัดการโลจิสติกส์', $md$
## กดสั่งเมื่อคืน ของมาถึงเช้านี้ได้อย่างไร?
ลองตามพัสดุ 1 ชิ้น ตั้งแต่เรากดสั่งเสื้อในแอปจนถึงมือเรา

:::order
ทายก่อน: เรียงเส้นทางของพัสดุ จากกดสั่งจนถึงมือเรา
- 🛒 กดสั่งซื้อและจ่ายเงิน
- 🏬 คลังสินค้าหยิบของ แพ็กกล่อง
- 🔀 ศูนย์คัดแยกแยกตามปลายทาง
- 🚚 รถบรรทุกวิ่งข้ามคืนไปศูนย์ใกล้บ้าน
- 🛵 ไรเดอร์นำไปส่งหน้าบ้าน
- 📸 ผู้รับสแกนยืนยัน ถ่ายรูปเป็นหลักฐาน
:::

:::widget parcel-journey

1. **กดสั่งซื้อและจ่ายเงิน** ระบบส่งคำสั่งซื้อไปยังคลังสินค้าทันที
2. **คลังสินค้า** พนักงานหรือหุ่นยนต์หยิบเสื้อจากชั้นวาง แพ็กใส่กล่อง พิมพ์ใบปะหน้า
3. **ศูนย์คัดแยก** สายพานและเครื่องสแกนแยกพัสดุตามปลายทาง
4. **ขนส่งระหว่างเมือง** รถบรรทุกวิ่งข้ามคืนไปศูนย์กระจายสินค้าใกล้บ้านเรา
5. **ไมล์สุดท้าย (Last mile)** พนักงานส่งของหรือไรเดอร์นำไปส่งหน้าบ้าน
6. **ผู้รับ** สแกนยืนยัน ถ่ายรูปเป็นหลักฐาน

**โลจิสติกส์** คือการจัดการให้ **สินค้า ข้อมูล และเงิน** เคลื่อนที่อย่างถูกต้องตลอดเส้นทางนี้

:::think
ในภาพเคลื่อนไหว ป้าย "ข้อมูล" เปลี่ยนไปทุกขั้น ถ้าข้อมูลชิ้นใดชิ้นหนึ่งผิด เช่น **ที่อยู่ผู้รับพิมพ์ผิด** จะเกิดอะไรขึ้นกับพัสดุ และมีข้อมูลอะไรอีกบ้างที่ต้องถูกต้อง
---
พัสดุจะถูกคัดแยกไปผิดศูนย์ ส่งผิดบ้าน หรือต้องตีกลับ เสียทั้งเวลาและค่าขนส่งซ้ำ ข้อมูลอื่นที่ต้องถูกต้อง เช่น เบอร์โทรผู้รับ เลขพัสดุ ตำแหน่งปัจจุบัน สถานะ (กำลังแพ็ก/ออกจากคลัง/กำลังนำส่ง) เวลาที่คาดว่าจะถึง และหลักฐานการส่ง
:::

## หัวใจของโลจิสติกส์: ถูกต้อง 6 อย่าง
| ถูก… | ความหมาย | ถ้าพลาดจะเกิดอะไร |
| --- | --- | --- |
| ถูกสินค้า | ส่งของตรงกับที่สั่ง | ได้เสื้อผิดไซซ์ ต้องส่งคืน |
| ถูกจำนวน | ครบตามสั่ง | ของขาด ลูกค้าไม่พอใจ |
| ถูกสภาพ | ไม่เสียหาย ไม่เน่า | ผลไม้ช้ำ ยาเสื่อม |
| ถูกสถานที่ | ส่งถึงผู้รับที่ถูกต้อง | ของหาย ต้องส่งใหม่ |
| ถูกเวลา | ทันเวลาที่สัญญาไว้ | อาหารสดเสีย ของขวัญไม่ทันวันเกิด |
| ถูกต้นทุน | ไม่แพงเกินจำเป็น | ร้านขาดทุน ค่าส่งแพง |

:::diagram hub
ถูกต้อง 6 อย่าง
กลาง: 📦 | โลจิสติกส์ที่ดี
- 👕 | ถูกสินค้า | ตรงกับที่สั่ง
- 🔢 | ถูกจำนวน | ครบตามสั่ง
- 🧊 | ถูกสภาพ | ไม่แตก ไม่เน่า
- 📍 | ถูกสถานที่ | ถึงผู้รับที่ถูกคน
- ⏰ | ถูกเวลา | ทันตามที่สัญญา
- 💰 | ถูกต้นทุน | ไม่แพงเกินจำเป็น
:::

:::sort
เรื่องร้องเรียนแต่ละข้อ พลาด "ถูก…" ข้อไหน?
กลุ่ม: 🧊 ถูกสภาพ | 📍 ถูกสถานที่ | ⏰ ถูกเวลา | 💰 ถูกต้นทุน
- ทุเรียนที่สั่งมาถึงแล้วเละ เพราะกล่องโดนทับ => 🧊 ถูกสภาพ
- ไอศกรีมละลายเพราะรถไม่มีห้องเย็น => 🧊 ถูกสภาพ
- พัสดุไปส่งบ้านเลขที่ข้าง ๆ => 📍 ถูกสถานที่
- เค้กวันเกิดมาถึงหลังงานเลี้ยงเลิกแล้ว => ⏰ ถูกเวลา
- ค่าส่งเสื้อตัวเดียวแพงกว่าราคาเสื้อ => 💰 ถูกต้นทุน
- ร้านส่งของด่วนทางเครื่องบินทุกชิ้นจนขาดทุน => 💰 ถูกต้นทุน
:::

## เลือกการขนส่งให้เหมาะ
| รูปแบบ | ข้อดี | ข้อจำกัด | ตัวอย่าง |
| --- | --- | --- | --- |
| ถนน | ไปถึงหน้าบ้านได้ ยืดหยุ่น | รถติด ต้นทุนต่อตันสูงในระยะไกล | ส่งพัสดุ ส่งอาหาร |
| ราง | ขนได้มาก ประหยัดพลังงาน | ต้องมีราง ต้องต่อรถไปปลายทาง | ขนสินค้าเกษตรข้ามประเทศ |
| น้ำ | ถูกที่สุดต่อตัน ขนของหนักได้มาก | ช้า | ตู้คอนเทนเนอร์ส่งออก |
| อากาศ | เร็วที่สุด | แพงที่สุด | ผลไม้สดพรีเมียม ยา อะไหล่ด่วน |
| ท่อ | ส่งต่อเนื่อง | ใช้ได้กับของเหลว/ก๊าซเท่านั้น | น้ำมัน ก๊าซธรรมชาติ |

:::bars เท่า
ทายก่อน: ขนของ 1 ตัน ระยะทางเท่ากัน แบบไหน **ค่าขนส่งแพงที่สุด**? (เทียบกับทางเรือ = 1)
- 🚢 ทางเรือ | 1 | ≈ 1 เท่า (ถูกที่สุด)
- 🚆 ทางราง | 2 | ≈ 2 เท่า
- 🚚 ทางถนน | 4 | ≈ 4 เท่า
- ✈️ ทางอากาศ | 30 | ≈ 30 เท่าขึ้นไป
:::

:::widget transport-modes

:::tip
ตัวเลข "กี่เท่า" ในกราฟและภาพเคลื่อนไหวเป็น **ค่าประมาณเพื่อเทียบให้เห็นภาพ** ค่าจริงต่างกันตามระยะทาง ชนิดสินค้า และราคาน้ำมัน
:::

:::sort
สินค้าแต่ละอย่างควรส่งแบบไหน?
กลุ่ม: 🚚 ถนน | 🚆 ราง | 🚢 น้ำ | ✈️ อากาศ
- อาหารร้อนจากร้านไปบ้านลูกค้าในซอยเดียวกัน => 🚚 ถนน
- พัสดุเสื้อผ้าส่งข้ามจังหวัด ถึงหน้าบ้าน => 🚚 ถนน
- ข้าวสาร 500 ตันส่งไปจังหวัดชายแดนที่มีรางรถไฟ => 🚆 ราง
- ตู้คอนเทนเนอร์รถยนต์ 200 คันส่งออกไปต่างทวีป => 🚢 น้ำ
- วัคซีนที่ต้องถึงอีกประเทศภายในวันเดียว => ✈️ อากาศ
- อะไหล่เครื่องบินที่ต้องใช้ด่วนพรุ่งนี้เช้า => ✈️ อากาศ
:::

:::think
เกษตรกรต้องการส่งทุเรียน 20 ตันไปขายต่างประเทศใกล้เคียง ให้ถึงภายใน 2–3 วัน และราคาไม่แพงมาก ควรเลือกการขนส่งแบบใด เพราะอะไร
---
ทางรถไฟหรือทางถนนด้วยรถห้องเย็น เหมาะกว่าทางอากาศ (แพงเกินไปสำหรับ 20 ตัน) และทางเรือ (อาจช้าเกินไปสำหรับผลไม้สด) ปัจจุบันมีเส้นทางรถไฟข้ามประเทศที่ช่วยให้ส่งผลไม้ไทยไปขายต่างประเทศได้เร็วขึ้น คำตอบที่ดีต้องชั่งน้ำหนักทั้ง **เวลา ต้นทุน ปริมาณ และชนิดสินค้า**
:::

## Barcode / QR / RFID / GPS ทำงานอย่างไร
| เทคโนโลยี | หลักการ | จุดเด่น | ตัวอย่างใกล้ตัว |
| --- | --- | --- | --- |
| Barcode | แถบดำ-ขาวแทนตัวเลข อ่านด้วยแสง | ถูก พิมพ์ง่าย | สแกนสินค้าที่ร้านสะดวกซื้อ |
| QR Code | สี่เหลี่ยม 2 มิติ เก็บข้อมูลได้มาก | สแกนด้วยมือถือได้ | สแกนจ่ายเงิน ติดตามพัสดุ |
| RFID | ป้ายส่งคลื่นวิทยุ | อ่านได้ไม่ต้องมองเห็น อ่านหลายชิ้นพร้อมกัน | บัตรผ่านทางด่วน ป้ายสินค้าในร้านเสื้อผ้า |
| GPS | ใช้ดาวเทียมหาตำแหน่ง | รู้ตำแหน่งเรียลไทม์ | ดูรถส่งอาหารบนแผนที่ |

:::widget tracking-tech

:::flip
เทคโนโลยีนี้ "อ่าน" ข้อมูลด้วยอะไร? คิดในใจก่อน แล้วแตะพลิก
- ▮▯▮ Barcode | อ่านด้วย **แสง** — เครื่องสแกนส่องแถบดำ-ขาว ต้องหันแถบเข้าหาเครื่อง
- 🔳 QR Code | อ่านด้วย **กล้อง** — ภาพสี่เหลี่ยม 2 มิติ มือถือทุกเครื่องสแกนได้
- 📡 RFID | อ่านด้วย **คลื่นวิทยุ** — ไม่ต้องมองเห็นป้าย อ่านหลายชิ้นพร้อมกันได้
- 🛰️ GPS | ใช้ **สัญญาณดาวเทียม** — บอกตำแหน่งของรถหรือมือถือบนแผนที่
:::

:::sort
งานแต่ละอย่างควรใช้เทคโนโลยีไหน?
กลุ่ม: ▮▯▮ Barcode | 🔳 QR Code | 📡 RFID | 🛰️ GPS
- แคชเชียร์สแกนขนมทีละชิ้นที่ร้านสะดวกซื้อ => ▮▯▮ Barcode
- ลูกค้าสแกนจากมือถือเพื่อจ่ายเงินที่ร้านข้าวมันไก่ => 🔳 QR Code
- รถขับผ่านช่องทางด่วนโดยไม่ต้องหยุด => 📡 RFID
- นับเสื้อทั้งกล่องในคลังพร้อมกันโดยไม่ต้องเปิดกล่อง => 📡 RFID
- แม่ดูว่ารถส่งอาหารอยู่ห่างบ้านอีกกี่ซอย => 🛰️ GPS
- บริษัทดูว่ารถบรรทุกห้องเย็นวิ่งถึงจังหวัดไหนแล้ว => 🛰️ GPS
:::

:::example
บัตรผ่านทางด่วนแบบอัตโนมัติก็คือ **RFID** รถขับผ่านช่องได้โดยไม่ต้องหยุด เพราะเครื่องอ่านรับคลื่นจากป้ายในรถ แล้วตัดเงินจากบัญชีอัตโนมัติ
:::

## คณิตศาสตร์ในบาร์โค้ด: เลขตรวจสอบ
บาร์โค้ดสินค้า 13 หลัก (EAN-13) ใช้ **หลักสุดท้ายเป็นเลขตรวจสอบ** กันการสแกนหรือพิมพ์ผิด สินค้าที่ผลิตในไทยมักขึ้นต้นด้วย **885**

:::flow
วิธีคิดเลขตรวจสอบจาก 12 หลักแรก
- ➕ | บวกหลักคี่ | หลักที่ 1, 3, 5, 7, 9, 11
- ✖️ | หลักคู่ × 3 | บวกหลักที่ 2, 4, … 12 แล้วคูณ 3
- 🧮 | รวมสองผล | ผลข้อ 1 + ผลข้อ 2
- 🔟 | เติมให้ลงตัว | บวกอีกเท่าไรจึงหาร 10 ลงตัว = เลขตรวจสอบ
:::

:::think
หาเลขตรวจสอบของบาร์โค้ดที่ 12 หลักแรกคือ **8 8 5 1 2 3 4 5 6 7 8 9** (คิดเองก่อน แล้วค่อยใช้เครื่องมือด้านล่างตรวจ)
---
1. หลักคี่: 8 + 5 + 2 + 4 + 6 + 8 = **33**
2. หลักคู่: 8 + 1 + 3 + 5 + 7 + 9 = 33 × 3 = **99**
3. รวม 33 + 99 = **132**
4. บวกอีก **8** จะได้ 140 ซึ่งหารด้วย 10 ลงตัว

บาร์โค้ดเต็มคือ **885123456789 8** ถ้าเครื่องสแกนอ่านผิดไปหนึ่งหลัก ผลคำนวณจะไม่ตรง เครื่องจึงรู้ทันทีว่าอ่านผิด
:::

:::widget barcode-check

## คลังสินค้าอัจฉริยะ
- **WMS (ระบบจัดการคลังสินค้า)** รู้ว่าสินค้าแต่ละชิ้นอยู่ชั้นไหน เหลือเท่าไร ควรหยิบชิ้นไหนก่อน
- **หุ่นยนต์ขนชั้นวาง** วิ่งยกชั้นวางมาหาพนักงาน แทนให้พนักงานเดินไปหา
- **สายพานคัดแยกอัตโนมัติ** สแกนพัสดุแล้วผลักลงช่องตามปลายทาง แยกได้หลายพันชิ้นต่อชั่วโมง
- **ห้องเย็นติดเซนเซอร์ IoT** เตือนทันทีถ้าอุณหภูมิผิดปกติ ใช้กับอาหารทะเลและวัคซีน

:::widget smart-warehouse

:::think
ช่วงลดราคากลางปีและปลายปี คำสั่งซื้อพุ่งขึ้นหลายเท่าในวันเดียว คลังสินค้าควรเตรียมตัวอย่างไร และข้อมูลอะไรช่วยได้
---
ใช้ **ข้อมูลยอดขายปีก่อน ๆ** และ AI คาดการณ์ว่าสินค้าไหนจะขายดี แล้วย้ายสินค้าไปไว้คลังใกล้ลูกค้าล่วงหน้า เพิ่มพนักงานชั่วคราว เปิดสายพานเพิ่ม และวางสินค้าขายดีไว้ใกล้จุดแพ็ก
:::

## ไมล์สุดท้าย: ช่วงที่ยากที่สุด
ระยะจากศูนย์กระจายสินค้าถึงหน้าบ้านสั้นที่สุด แต่มักมี **ต้นทุนต่อชิ้นสูงที่สุด** เพราะต้องแวะทีละบ้าน เจอรถติด หาบ้านไม่เจอ หรือผู้รับไม่อยู่

:::diagram hub
ทางแก้ไมล์สุดท้ายที่ใช้กันอยู่
กลาง: 🏠 | ส่งถึงมือผู้รับ
- 🗄️ | ตู้รับพัสดุ | คอนโด สถานีรถไฟฟ้า ใช้รหัสเปิด
- 🏪 | จุดรับของ | ร้านใกล้บ้านรับฝากไว้
- 🚁 | โดรนส่งของ | พื้นที่ห่างไกล ส่งยาเร่งด่วน
- 🤖 | หุ่นยนต์ส่งของ | ในอาคาร โรงพยาบาล มหาวิทยาลัย
:::

:::sort
ปัญหาแต่ละข้อ แก้ด้วยวิธีไหนดีที่สุด?
กลุ่ม: 🗄️ ตู้รับพัสดุ | 🚁 โดรนส่งของ | 🤖 หุ่นยนต์ส่งของ
- คนในคอนโดไปทำงานทั้งวัน ไม่มีใครรับพัสดุ => 🗄️ ตู้รับพัสดุ
- อยากรับของตอนกลับบ้านดึก ระหว่างลงรถไฟฟ้า => 🗄️ ตู้รับพัสดุ
- หมู่บ้านบนเกาะต้องการยาด่วน แต่เรือออกวันละรอบ => 🚁 โดรนส่งของ
- โรงพยาบาลต้องส่งยาจากห้องยาไปทุกตึกทั้งวัน => 🤖 หุ่นยนต์ส่งของ
:::

:::think
ถ้านักเรียนเป็นผู้จัดการบริษัทขนส่ง ในหมู่บ้านที่ผู้รับมักไม่อยู่บ้านตอนกลางวัน จะแก้ปัญหาส่งของไม่สำเร็จอย่างไร
---
ตัวอย่าง: ให้ลูกค้าเลือกช่วงเวลาส่ง ส่งข้อความแจ้งก่อนถึง วางตู้รับพัสดุกลางหมู่บ้าน ฝากร้านค้าในชุมชนเป็นจุดรับ ทุกวิธีช่วยลดการวิ่งซ้ำ ซึ่งลดทั้งต้นทุนและมลพิษ
:::

## หาเส้นทางที่สั้นที่สุด (คณิตศาสตร์ช่วยได้)
รถออกจากโกดัง **W** ต้องส่งของ 3 บ้าน **A, B, C** แล้วกลับโกดัง ระยะทาง (กม.)

| | A | B | C |
| --- | --- | --- | --- |
| **W** | 2 | 5 | 4 |
| **A** | – | 3 | 6 |
| **B** | 3 | – | 2 |

:::think
ลองคิดระยะทางรวมของเส้นทาง W→A→B→C→W และ W→B→A→C→W ด้วยตัวเองก่อน เส้นทางไหนสั้นกว่า (แล้วค่อยใช้เครื่องมือด้านล่างตรวจ และหาว่ามีเส้นทางที่สั้นกว่านี้อีกไหม)
---
- W→A→B→C→W = 2 + 3 + 2 + 4 = **11 กม.**
- W→B→A→C→W = 5 + 3 + 6 + 4 = **18 กม.**

เส้นทาง 11 กม. คือสั้นที่สุด (หรือวิ่งย้อนทิศ W→C→B→A→W ก็ได้ 11 กม. เท่ากัน) ถ้ามีบ้าน 3 หลัง ยังลองครบทุกเส้นทางได้ (6 แบบ) แต่ถ้ามี 50 หลัง จำนวนเส้นทางจะมากจนคนคิดไม่ไหว บริษัทขนส่งจึงใช้ **คอมพิวเตอร์และ AI** คำนวณให้
:::

:::widget route-planner

:::bars เส้นทาง log
ทายก่อน: บ้านเพิ่มขึ้นทีละนิด จำนวนเส้นทางที่ต้องลองเพิ่มขึ้นเท่าไร?
- 🏠 บ้าน 3 หลัง | 6 | 6 เส้นทาง
- 🏠 บ้าน 5 หลัง | 120 | 120 เส้นทาง
- 🏠 บ้าน 8 หลัง | 40320 | 40,320 เส้นทาง
- 🏠 บ้าน 10 หลัง | 3628800 | 3,628,800 เส้นทาง
:::

## โลจิสติกส์กับโลก
:::diagram hub
ผลกระทบของโลจิสติกส์ และทางแก้
กลาง: 🌏 | โลจิสติกส์กับโลก
- 📦 | ขยะบรรจุภัณฑ์ | กล่องพอดี กระดาษแทนพลาสติก
- 💨 | มลพิษจากการขนส่ง | รถไฟฟ้า เส้นทางสั้น ส่งรวมรอบ
- 🧑‍🔧 | แรงงาน | ปลอดภัย รายได้เป็นธรรม
:::

- **ขยะบรรจุภัณฑ์** กล่อง พลาสติกกันกระแทก เทปกาว → ใช้กล่องขนาดพอดี กระดาษแทนพลาสติก กล่องใช้ซ้ำ
- **มลพิษจากการขนส่ง** → รถขนส่งไฟฟ้า จัดเส้นทางให้สั้น ส่งรวมรอบ
- **แรงงาน** ไรเดอร์และพนักงานส่งของต้องการความปลอดภัยและรายได้ที่เป็นธรรม

:::sort
การกระทำแต่ละข้อช่วยลดปัญหาไหนเป็นหลัก?
กลุ่ม: 📦 ลดขยะบรรจุภัณฑ์ | 💨 ลดมลพิษจากการขนส่ง
- ร้านใช้กระดาษฝอยแทนพลาสติกกันกระแทก => 📦 ลดขยะบรรจุภัณฑ์
- ร้านเลือกกล่องขนาดพอดีกับสินค้า => 📦 ลดขยะบรรจุภัณฑ์
- บริษัทเปลี่ยนรถส่งของเป็นรถไฟฟ้า => 💨 ลดมลพิษจากการขนส่ง
- ระบบจัดเส้นทางให้รถวิ่งสั้นที่สุดในแต่ละรอบ => 💨 ลดมลพิษจากการขนส่ง
:::

:::think
การสั่งของชิ้นเล็กหลายรอบ กับการรวมสั่งครั้งเดียว ต่างกันอย่างไรต่อสิ่งแวดล้อม
---
การรวมสั่งครั้งเดียวใช้กล่องและการวิ่งรถน้อยกว่า จึงลดทั้งขยะและการปล่อยก๊าซ ผู้บริโภคเองก็ช่วยให้ระบบโลจิสติกส์เป็นมิตรต่อโลกได้
:::
$md$),

(5, 'กิจกรรมท้าทายความคิด: ข้าวมันไก่แสนอร่อย', $md$
## ภารกิจวันนี้: ช่วยร้านป้าศรี
**ร้านข้าวมันไก่ป้าศรี** ขายมา 20 ปี อร่อยจนคนต่อคิวยาว ร้านเล็กในซอยใกล้โรงเรียน งบไม่มาก แต่เจอปัญหา 3 ข้อ

:::diagram hub
ปัญหาของร้านป้าศรี
กลาง: 🍛 | ร้านป้าศรี
- ⏰ | คิวยาวช่วงเที่ยง | ลูกค้ารอไม่ไหว เดินกลับ
- 🥶 | ส่งไกลแล้วเย็นชืด | ข้าวแข็ง ไก่แห้ง
- 📝 | จดออเดอร์ด้วยกระดาษ | ทำผิด ลืมบางจาน
:::

วันนี้เรามี **2 ภารกิจ**
1. วิเคราะห์ว่า **เทคโนโลยีอะไรบ้างอยู่เบื้องหลังข้าวมันไก่ 1 จาน** ตั้งแต่ฟาร์มจนถึงมือลูกค้า
2. **เสนอเทคโนโลยีที่ช่วยร้านป้าศรีได้จริง** พร้อมบอกข้อดีและข้อเสีย

:::check
ปัญหาข้อใดของร้านป้าศรี เกี่ยวกับ **การรักษาอุณหภูมิ** ของอาหาร
- [ ] คิวยาวช่วงเที่ยง
- [x] ส่งเดลิเวอรีไกลแล้วข้าวเย็นชืด
- [ ] จดออเดอร์ด้วยกระดาษแล้วลืม
---
ข้าวเย็นชืดเพราะความร้อนไหลออกระหว่างทาง ต้องใช้เทคโนโลยีที่ **เก็บความร้อน** ส่วนอีก 2 ข้อเป็นปัญหาเรื่องขั้นตอนการรับออเดอร์
:::

## ข้าวมันไก่ 1 จาน มาจากไหน
:::widget rice-journey

| ขั้นตอน | ตัวอย่างเทคโนโลยี |
| --- | --- |
| ฟาร์มไก่ | ระบบให้อาหารและน้ำอัตโนมัติ พัดลมกับม่านน้ำควบคุมอุณหภูมิ |
| นาข้าว | รถเกี่ยวข้าว โดรนพ่นปุ๋ย พันธุ์ข้าวที่พัฒนาแล้ว |
| โรงงาน/ตลาด | ห้องเย็น เครื่องชั่งดิจิทัล รถขนส่งห้องเย็น |
| ร้านค้า | หม้อหุงข้าวไฟฟ้า ตู้แช่ เครื่องสับไก่ หม้อต้มก๊าซ |
| การขาย | QR Code จ่ายเงิน แอปเดลิเวอรี ระบบคิวออนไลน์ |
| ถึงมือลูกค้า | บรรจุภัณฑ์เก็บความร้อน กล่องกระดาษย่อยสลายได้ |

:::sort
เทคโนโลยีเหล่านี้ใช้ที่จุดไหนของเส้นทาง?
กลุ่ม: 🌾 ผลิตวัตถุดิบ | 🏭 แปรรูป/ขนส่ง | 🍳 ร้านอาหาร | 🙋 ขายให้ลูกค้า
- เครื่องสีข้าวที่ทำให้ข้าวเปลือกเป็นข้าวสาร => 🏭 แปรรูป/ขนส่ง
- ระบบน้ำหยดในแปลงขิง => 🌾 ผลิตวัตถุดิบ
- ตู้ฟักไข่ควบคุมอุณหภูมิ => 🌾 ผลิตวัตถุดิบ
- เครื่องบรรจุซีอิ๊วลงขวด => 🏭 แปรรูป/ขนส่ง
- เครื่องสับไก่ไฟฟ้า => 🍳 ร้านอาหาร
- ป้ายเมนูดิจิทัลหน้าร้าน => 🙋 ขายให้ลูกค้า
- แอปบัญชีรายรับรายจ่ายของร้าน => 🍳 ร้านอาหาร
- ระบบคิวออนไลน์ => 🙋 ขายให้ลูกค้า
:::

:::think
ลองเพิ่มเทคโนโลยีอีก 2 อย่างที่ไม่อยู่ในตาราง (คิดจากประสบการณ์ที่เคยซื้อข้าวมันไก่)
---
ตัวอย่าง: เครื่องทำน้ำแข็งสำหรับน้ำดื่ม ตู้กดน้ำ เครื่องปั่นน้ำจิ้ม กล้องวงจรปิด หลอดไฟ LED ประหยัดไฟ เครื่องล้างจาน ถุงมือพลาสติกสำหรับจับอาหาร
:::

## วิทยาศาสตร์ในหม้อหุงข้าว
หม้อหุงข้าวไฟฟ้าของป้าศรีหุงได้วันละหลายหม้อ **โดยไม่ต้องมีคนเฝ้า** มันรู้ได้อย่างไรว่าข้าวสุกแล้ว?

:::widget rice-cooker

:::flow
หลักการตัดไฟของหม้อหุงข้าว
- 🧲 | แม่เหล็กดูดสวิตช์ | กดหุงแล้ว ไฟเข้าแผ่นความร้อน
- ♨️ | น้ำเดือดค้าง 100 °C | ยังมีน้ำ อุณหภูมิไม่ขึ้นอีก
- 🌡️ | น้ำหมด ร้อนเกิน 100 °C | สัญญาณว่าข้าวสุก
- 🔆 | สวิตช์ดีด เหลือไฟอุ่น | แม่เหล็กหมดแรงดูด
:::

:::check
ทำไมระหว่างหุง อุณหภูมิก้นหม้อจึง **ค้างอยู่ที่ประมาณ 100 °C** นานหลายนาที
- [ ] เพราะหม้อตั้งเวลาไว้ให้ค้าง
- [x] เพราะยังมีน้ำ ความร้อนถูกใช้ทำให้น้ำเดือดกลายเป็นไอ
- [ ] เพราะแผ่นความร้อนเสีย
- [ ] เพราะข้าวดูดความร้อนไว้หมด
---
ตราบใดที่ยังมีน้ำ ความร้อนที่ได้รับจะถูกใช้ **เปลี่ยนน้ำเป็นไอ** อุณหภูมิจึงไม่เกินจุดเดือด เมื่อน้ำหมดอุณหภูมิจึงพุ่งขึ้น หม้อใช้จุดนี้เป็นสัญญาณตัดไฟ
:::

:::tip
ตัวเลข 103 °C และ 65–70 °C ใน **ภาพเคลื่อนไหวเป็นค่าประมาณ** หม้อแต่ละรุ่นต่างกันเล็กน้อย หม้อรุ่นใหม่บางรุ่นใช้เซนเซอร์อุณหภูมิกับวงจรคอมพิวเตอร์แทนแม่เหล็ก
:::

:::think
ถ้าป้าศรีใส่น้ำ **มากเกินไป** ข้าวจะออกมาเป็นอย่างไร และทำไมหม้อถึงยังไม่ตัดไฟเร็ว ๆ
---
ข้าวจะแฉะ เพราะน้ำเหลือมาก หม้อจะยังไม่ตัดไฟจนกว่าน้ำจะระเหยหมด อุณหภูมิจึงค้างที่ 100 °C นานกว่าเดิม เทคโนโลยีทำงานตาม **หลักวิทยาศาสตร์** แต่ผู้ใช้ก็ต้องใช้ให้ถูก (ตวงน้ำตามขีด)
:::

## ร้อนให้ร้อน เย็นให้เย็น
อาหารจะอร่อยและปลอดภัย ต้อง **คุมอุณหภูมิ** ตลอดทาง: ไก่สดต้อง **เย็น** ส่วนข้าวมันไก่ที่ส่งให้ลูกค้าต้อง **ร้อน**

:::diagram compare
หัว: ❄️ ฝั่งเย็น (ไก่สด) | 🔥 ฝั่งร้อน (อาหารพร้อมกิน)
- เป้าหมาย | ชะลอเชื้อโรค ไม่ให้เน่า | อาหารอุ่น อร่อย ถึงมือลูกค้า
- เทคโนโลยี | ห้องเย็น รถห้องเย็น ตู้แช่ | หม้ออุ่นข้าว กล่องเก็บความร้อน
- หลักวิทยาศาสตร์ | ความเย็นทำให้เชื้อโรคเพิ่มช้า | ฉนวนกันความร้อนไหลออก
:::

:::bars °C
ทายก่อน: ส่งข้าวมันไก่ร้อน ๆ ไปบ้านลูกค้า 30 นาที แบบไหน **ยังอุ่นที่สุด** เมื่อถึงมือ?
- 🛍️ ถุงพลาสติกบาง | 40 | ≈ 40 °C (เย็นชืด)
- 📦 กล่องกระดาษ | 48 | ≈ 48 °C
- 🧳 กระเป๋าเก็บความร้อน | 62 | ≈ 62 °C (ยังอุ่น)
:::

:::tip
อุณหภูมิในกราฟเป็น **ค่าประมาณเพื่อเทียบให้เห็นภาพ** ของจริงขึ้นกับอากาศ ระยะทาง และปริมาณอาหาร
:::

:::flip
เทคโนโลยีนี้ช่วยเรื่องอุณหภูมิอย่างไร? คิดในใจก่อน แล้วแตะพลิก
- 🧊 รถห้องเย็น | เครื่องทำความเย็นในตัวรถ คุมให้เย็นตลอดทาง ไก่ถึงตลาดยังสด
- 🧳 กระเป๋าไรเดอร์ | ผนังมี **ฉนวน** กันความร้อนไหลออก อาหารจึงอุ่นนานขึ้น
- 🔆 หม้ออุ่นข้าว | ไฟอุ่นเล็กน้อยรักษาข้าวไว้ราว 65–70 °C ไม่บูด ไม่เย็น
:::

## ตัวอย่างการวิเคราะห์: การจ่ายเงินที่ร้าน
ในใบงาน เราจะเลือก **1 เทคโนโลยี** มาวิเคราะห์การเปลี่ยนแปลง (ภารกิจเครื่องย้อนเวลา) ดูตัวอย่างนี้ก่อน

:::widget pay-evolution

| ช่วงเวลา | วิธีจ่ายเงิน | ปัจจัยที่ทำให้เปลี่ยน |
| --- | --- | --- |
| อดีต | เงินสด ทอนเงินด้วยมือ | – |
| ไม่กี่ปีก่อน | โอนผ่านแอปธนาคาร ต้องพิมพ์เลขบัญชี | สมาร์ตโฟนแพร่หลาย (สังคม) |
| ปัจจุบัน | สแกน QR จ่ายทันที | ระบบชำระเงินของประเทศ (นโยบายรัฐ), สะดวก ไม่ต้องทอน (ความต้องการ), ช่วงโรคระบาดคนอยากลดการจับเงิน (สังคม/สุขภาพ) |
| อนาคต | จ่ายด้วยใบหน้าหรือนาฬิกา | ความรู้ด้าน AI และความปลอดภัยข้อมูล (วิทยาศาสตร์) |

:::doctor
สังเกตว่าเทคโนโลยีหนึ่งอย่างเปลี่ยนเพราะ **หลายปัจจัยพร้อมกัน** คำตอบที่ดีจึงไม่ควรตอบแค่ปัจจัยเดียว
:::

:::timeline
ลองดูอีกตัวอย่าง: การหุงข้าวของร้านอาหาร
- 🔥 | หุงด้วยเตาถ่าน | อดีต | ต้องคอยเฝ้าไฟ คุมความร้อนยาก ข้าวไหม้ง่าย
- 🛢️ | หุงด้วยเตาแก๊ส | ต่อมา | ปรับไฟได้ แต่ยังต้องเฝ้า
- 🍚 | หม้อหุงข้าวไฟฟ้า | ปัจจุบัน | ตัดไฟเองเมื่อข้าวสุก ไม่ต้องเฝ้า
- 📱 | หม้อหุงข้าวอัจฉริยะ | อนาคต | สั่งหุงผ่านแอป ตั้งเวลา ปรับโหมดตามชนิดข้าว
:::

## ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยน
:::diagram hub
5 ปัจจัย
กลาง: 🔄 | เทคโนโลยีเปลี่ยนเพราะ…
- 🙋 | ปัญหาและความต้องการ | อยากสะดวก เร็ว ปลอดภัยขึ้น
- 🔬 | ความรู้วิทย์-คณิต | ค้นพบหลักการใหม่
- 💰 | เศรษฐกิจ | ต้นทุน ราคา รายได้
- 👥 | สังคมและวัฒนธรรม | วิถีชีวิตคนเปลี่ยน
- 🌏 | สิ่งแวดล้อม | ลดขยะ ลดพลังงาน
:::

:::sort
การเปลี่ยนแปลงแต่ละข้อ มาจากปัจจัยหลักข้อไหน?
กลุ่ม: 🙋 ความต้องการ | 🔬 ความรู้วิทย์-คณิต | 💰 เศรษฐกิจ | 👥 สังคม | 🌏 สิ่งแวดล้อม
- ร้านเปลี่ยนจากกล่องโฟมเป็นกล่องกระดาษย่อยสลายได้ => 🌏 สิ่งแวดล้อม
- ค่าแก๊สแพงขึ้น ร้านจึงซื้อหม้อต้มที่ประหยัดพลังงาน => 💰 เศรษฐกิจ
- คนทำงานรีบ อยากสั่งอาหารให้มาส่งถึงที่ทำงาน => 🙋 ความต้องการ
- ค้นพบว่าความเย็นชะลอเชื้อโรค จึงเกิดตู้เย็นและห้องเย็น => 🔬 ความรู้วิทย์-คณิต
- คนรุ่นใหม่นิยมถ่ายรูปอาหารลงโซเชียล ร้านจึงจัดจานให้สวย => 👥 สังคม
:::

:::think
การที่ร้านอาหารหลายร้านเริ่มใช้ **แอปเดลิเวอรี** เกิดจากปัจจัยใดบ้าง (ตอบอย่างน้อย 2 ปัจจัย)
---
- **ความต้องการ**: ลูกค้าอยากกินที่บ้าน/ที่ทำงาน ไม่อยากออกไปเอง
- **สังคม**: คนใช้สมาร์ตโฟนเกือบทุกคน ช่วงโรคระบาดคนอยู่บ้านมากขึ้น
- **เศรษฐกิจ**: ร้านขายได้มากขึ้นโดยไม่ต้องขยายร้าน
- **วิทยาศาสตร์/เทคโนโลยี**: GPS และอินเทอร์เน็ตมือถือทำให้ติดตามไรเดอร์ได้
:::

## ปัญหาของป้าศรี: คิวยาวช่วงเที่ยง
ดูว่าเกิดอะไรขึ้นถ้าร้าน **ทำช้ากว่าที่ลูกค้ามา** แล้วเทียบกับร้านที่ใช้เทคโนโลยีช่วย

:::widget queue-rush

:::think
คิดเลขดู: ลูกค้ามา **ทุก 1 นาที** แต่ร้านทำได้ **คนละ 2 นาที** ใน 10 นาทีแรก มีลูกค้ามากี่คน และร้านทำเสร็จกี่คน
---
ลูกค้ามา 10 คน (นาทีที่ 0–9) แต่ร้านทำเสร็จแค่ **5 คน** (เสร็จนาทีที่ 2, 4, 6, 8, 10) อีก 5 คนยังยืนรอ ทุกนาทีคิวจึง **ยาวขึ้นครึ่งคน** ถ้าไม่แก้ที่ความเร็วในการรับออเดอร์และจ่ายเงิน คิวจะไม่มีวันสั้นลง
:::

:::diagram compare
หัว: 📝 แบบเดิม | 📱 สั่งล่วงหน้า + สแกน QR
- รับออเดอร์ | ลูกค้ามาถึงแล้วค่อยสั่ง จดกระดาษ | สั่งทางแชทก่อนมาถึง
- ทำอาหาร | เริ่มทำเมื่อลูกค้ามา | จัดจานรอไว้ก่อน
- จ่ายเงิน | เงินสด ต้องทอน | สแกนจ่าย ไม่ต้องทอน
- เวลาต่อคน | ≈ 2 นาที | ≈ 1 นาที
:::

:::think
ปัญหา "คิวยาวช่วงเที่ยง" ของป้าศรี แก้ด้วยเทคโนโลยีอะไรได้บ้าง และแต่ละวิธีมีข้อเสียอะไร
---
- **สั่งล่วงหน้าผ่านแชทหรือแอป** มารับเลย → ข้อเสีย: คนสูงอายุบางคนใช้ไม่คล่อง
- **บัตรคิว/คิวออนไลน์** ลูกค้าไปทำธุระก่อนได้ → ข้อเสีย: มีค่าใช้จ่าย ต้องสอนพนักงาน
- **จัดชุดสำเร็จ** (ข้าว+ไก่+ซุปเป็นชุด) → ข้อเสีย: ลูกค้าเลือกปรับเปลี่ยนได้น้อย

ไม่มีทางแก้ที่สมบูรณ์แบบ ต้องเลือกให้เหมาะกับร้านและลูกค้า
:::

## เลือกให้เหมาะ ไม่ใช่เลือกที่ล้ำที่สุด
เทคโนโลยีที่ดีสำหรับร้านป้าศรี ต้องผ่านเกณฑ์เหล่านี้

:::diagram layers
4 คำถามก่อนเลือกเทคโนโลยี
- 🎯 | ตรงปัญหาไหม | แก้ที่ต้นเหตุจริง
- 💰 | คุ้มค่าไหม | ราคาเหมาะกับรายได้ร้าน
- 🙋 | คนใช้เป็นไหม | ทั้งป้าศรีและลูกค้า
- 🌏 | ปลอดภัย ไม่ทำร้ายโลก | ไม่สร้างขยะ/อันตราย
:::

:::sort
ข้อเสนอเหล่านี้ เหมาะกับร้านป้าศรี (ร้านเล็ก งบน้อย) หรือยัง?
กลุ่ม: ✅ เหมาะ | ❌ ยังไม่เหมาะ
- ทำเมนูเป็นภาพ ให้ลูกค้าสั่งผ่านแชทแล้วมารับ => ✅ เหมาะ
- ซื้อหุ่นยนต์ทำอาหารอัตโนมัติราคาหลายแสนบาท => ❌ ยังไม่เหมาะ
- ติดป้าย QR จ่ายเงินที่หน้าร้าน => ✅ เหมาะ
- ใช้โดรนส่งข้าวให้ลูกค้าในซอยเดียวกัน => ❌ ยังไม่เหมาะ
- ใช้กระเป๋าเก็บความร้อนตอนส่งเดลิเวอรี => ✅ เหมาะ
- สร้างแอปของร้านเองตั้งแต่ศูนย์ => ❌ ยังไม่เหมาะ
:::

:::check
ป้าศรีมีปัญหา "จดออเดอร์ด้วยกระดาษ บางครั้งลืม" วิธีใด **ตรงปัญหาและคุ้มค่าที่สุด**
- [ ] ซื้อหุ่นยนต์เสิร์ฟอาหาร
- [x] รับออเดอร์ผ่านแชทหรือแท็บเล็ตที่แสดงรายการค้างทำ
- [ ] ติดทีวีจอใหญ่ในร้าน
- [ ] เปลี่ยนจานเป็นจานกระดาษ
---
ออเดอร์ที่พิมพ์ไว้ในแชทหรือแท็บเล็ต **ไม่หาย อ่านง่าย และเห็นลำดับ** ราคาไม่แพงและใช้มือถือที่มีอยู่แล้วได้ ส่วนข้ออื่นไม่ได้แก้เรื่องลืมออเดอร์
:::

## ภารกิจนักสืบจานโปรด (ใบงานเดี่ยว)
ถึงตาเราเป็น **นักสืบเทคโนโลยี** แล้ว! เลือกอาหารจานโปรดของตัวเอง 1 จาน (ไม่ใช่ข้าวมันไก่) แล้วตามหาเทคโนโลยีที่ซ่อนอยู่ ใบงานมี **6 ภารกิจ** ทำทีละด่าน ครบแล้วได้ตราประทับ

:::order
ภารกิจนักสืบเรียงตามเส้นทางของอาหาร เรียงให้ถูก
- 🌾 ต้นทางวัตถุดิบ: ปลูก/เลี้ยงด้วยอะไร
- 🚚 เดินทางมาถึงร้าน: แปรรูป ขนส่ง เก็บรักษา
- 🍳 ในครัวของร้าน: ทำด้วยเครื่องมืออะไร
- 🙋 ถึงมือเรา: สั่ง จ่าย ส่ง
- ⏳ เครื่องย้อนเวลา: เทคโนโลยี 1 อย่าง อดีต → ปัจจุบัน → อนาคต
- 💡 ที่ปรึกษาร้านป้าศรี: เสนอทางแก้พร้อมข้อเสีย
:::

:::flip
เคล็ดลับนักสืบ: หาเทคโนโลยีจากที่ไหนได้บ้าง แตะพลิกดู
- 🏷️ อ่านฉลาก | ฉลากบอกว่าผลิตที่โรงงานไหน เก็บรักษาอย่างไร (แช่เย็น/สุญญากาศ) มีบาร์โค้ดไหม
- 👀 สังเกตในร้าน | ดูเครื่องมือในครัว ตู้แช่ เตา วิธีจ่ายเงิน วิธีเรียกคิว
- 🗣️ ถามคนขาย | ถามสั้น ๆ ว่าซื้อวัตถุดิบจากไหน ส่งมาอย่างไร ใช้เครื่องอะไรช่วย
- 🔍 ค้นข้อมูล | ค้นจากแหล่งที่เชื่อถือได้ เช่น เว็บหน่วยงานรัฐ มหาวิทยาลัย แล้วเขียนด้วยคำของตัวเอง
:::

:::check
เพื่อนเลือก "ชานมไข่มุก" ข้อใดเป็นคำตอบที่ดีของภารกิจ **ต้นทางวัตถุดิบ**
- [ ] สแกน QR จ่ายเงินที่ร้าน
- [x] ไร่ชาใช้ระบบให้น้ำอัตโนมัติ ฟาร์มโคนมใช้เครื่องรีดนม
- [ ] แก้วพลาสติกมีฝาปิด
- [ ] ร้านอยู่ใกล้โรงเรียน
---
ภารกิจนี้ถามถึง **ตอนปลูกหรือเลี้ยงวัตถุดิบ** ชาและนมมาจากไร่และฟาร์ม ส่วนการจ่ายเงินและแก้วเป็นภารกิจ "ถึงมือเรา" ข้อสุดท้ายไม่ใช่เทคโนโลยี
:::

| เกณฑ์ (2 คะแนน) | ดีมาก (1) | พอใช้ (0.5) |
| --- | --- | --- |
| ระบุเทคโนโลยีครบเส้นทาง (ภารกิจ 1–4) | ครบทุกด่าน พร้อมบอกว่าช่วยอะไร | ระบุได้บางด่าน |
| วิเคราะห์การเปลี่ยนแปลงและเสนอทางแก้ (ภารกิจ 5–6) | มีปัจจัยหลายด้าน มีเหตุผล บอกข้อเสียด้วย | มีปัจจัยเดียว หรือไม่มีเหตุผล |

:::tip
ยิ่งพบเทคโนโลยีมาก **ระดับนักสืบ** บนบัตรยิ่งสูง: 🔎 นักสืบฝึกหัด → 🕵️ นักสืบตัวจริง (4 อย่างขึ้นไป) → 🏅 ยอดนักสืบเทคโนโลยี (8 อย่างขึ้นไป) เขียนแต่ละอย่างคั่นด้วยจุลภาค (,)
:::
$md$),

(6, 'สรุปหน่วยที่ 1: เทคโนโลยีเปลี่ยนโลก', $md$
## ภารกิจวันนี้: เป็นนักวิเคราะห์เทคโนโลยี
หน่วยที่ 1 เรียนมา 3 เรื่อง คือ **5G รถยนต์ไฟฟ้า และโลจิสติกส์** วันนี้เรามองให้ลึกกว่าเดิมว่า **ทำไมเทคโนโลยีถึงเปลี่ยน** แล้วเอาไปวิเคราะห์เทคโนโลยีที่เราเลือกเอง

| เรื่อง | สาระสำคัญ | ตัวอย่างใกล้ตัว |
| --- | --- | --- |
| 5G | เร็วมาก หน่วงต่ำ เชื่อมอุปกรณ์จำนวนมาก | เน็ตบ้านผ่าน 5G, IoT, เมืองอัจฉริยะ |
| รถยนต์ไฟฟ้า | HEV / PHEV / BEV / FCEV ต่างกันที่แหล่งพลังงาน | รถเมล์ไฟฟ้า มอเตอร์ไซค์สลับแบต |
| โลจิสติกส์ | จัดการการไหลของสินค้าและข้อมูล | ติดตามพัสดุ ตู้รับพัสดุ คลังอัจฉริยะ |

:::diagram hub
หน่วยที่ 1: เทคโนโลยีเปลี่ยนโลก
กลาง: 🌍 | เทคโนโลยีเปลี่ยนโลก
- 📡 | 5G | เครือข่ายเร็ว หน่วงต่ำ
- 🔋 | รถยนต์ไฟฟ้า | HEV PHEV BEV FCEV
- 📦 | โลจิสติกส์ | ส่งของและข้อมูล
:::

:::think
ทั้ง 3 เรื่องมีอะไรเหมือนกัน (มองหา "เส้นด้าย" ที่ร้อยทุกเรื่องเข้าด้วยกัน)
---
ทั้งหมดเกิดจาก **ความต้องการของมนุษย์** + **ความรู้วิทยาศาสตร์-คณิตศาสตร์** และทั้งหมดใช้ **ข้อมูล** ในการทำงาน ซึ่งนำไปสู่คำถามของวันนี้ว่า เทคโนโลยีเปลี่ยนเพราะอะไรบ้าง
:::

## เทคโนโลยีหนึ่งอย่าง เกิดจากหลายปัจจัย
ดูว่าเทคโนโลยีแต่ละอย่างถูกผลักดันด้วยปัจจัยกี่ด้าน สังเกตว่า **ไม่มีอย่างไหนเกิดจากเหตุเดียว**

:::widget factor-web

:::diagram hub
6 ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยน
กลาง: 🔄 | เทคโนโลยีเปลี่ยนเพราะ…
- 🙋 | ปัญหาและความต้องการ | อยากสะดวก เร็ว ปลอดภัยขึ้น
- 🔬 | ความรู้วิทย์-คณิต | ค้นพบหลักการใหม่
- 💰 | เศรษฐกิจและการแข่งขัน | ต้นทุน ราคา รายได้
- 👥 | สังคมและวัฒนธรรม | วิถีชีวิตและค่านิยมเปลี่ยน
- 🌏 | สิ่งแวดล้อมและทรัพยากร | ลดขยะ ลดพลังงาน
- 📜 | นโยบายและกฎหมาย | รัฐส่งเสริม หรือควบคุม
:::

:::sort
การเปลี่ยนแปลงแต่ละข้อ มาจากปัจจัยหลักข้อไหน?
กลุ่ม: 🙋 ความต้องการ | 🔬 วิทย์-คณิต | 💰 เศรษฐกิจ | 🌏 สิ่งแวดล้อม
- คนอยากดูวิดีโอโดยไม่กระตุก จึงมีเครือข่ายที่เร็วขึ้น => 🙋 ความต้องการ
- ค้นพบวิธีบีบอัดข้อมูล ไฟล์เพลงจึงเล็กลงมาก => 🔬 วิทย์-คณิต
- น้ำมันแพง คนจึงหันมาซื้อรถยนต์ไฟฟ้า => 💰 เศรษฐกิจ
- อยากลดฝุ่นควันในเมือง จึงมีรถเมล์ไฟฟ้า => 🌏 สิ่งแวดล้อม
:::

:::check
ข้อใดอธิบายการเกิดของ **ตู้รับพัสดุ** ได้ดีที่สุด
- [ ] เกิดจากปัจจัยเดียว คือ รัฐบาลสั่งให้ทำ
- [x] เกิดจากหลายปัจจัย เช่น รับของไม่สะดวก (ความต้องการ) และลดต้นทุนส่งซ้ำ (เศรษฐกิจ)
- [ ] เกิดจากการค้นพบวัสดุใหม่เท่านั้น
- [ ] เกิดขึ้นเองโดยไม่มีปัจจัยใด
---
เทคโนโลยีหนึ่งอย่างมัก **ถูกผลักดันหลายปัจจัยพร้อมกัน** ตู้รับพัสดุเกิดเพราะคนรับของที่บ้านไม่สะดวก และผู้ให้บริการอยากลดต้นทุนการส่งซ้ำ
:::

## ตัวอย่างวิเคราะห์: การฟังเพลงเปลี่ยนไปอย่างไร
ดูไทม์ไลน์ของการฟังเพลง แล้วสังเกตว่าแต่ละยุคเปลี่ยนเพราะปัจจัยอะไร

:::widget music-eras

:::timeline
ลำดับเวลาของการฟังเพลง
- 💿 | แผ่นเสียง วิทยุ | อดีต | เครื่องเล่นใหญ่ ราคาแพง
- 💽 | เทปคาสเซ็ต ซีดี | ต่อมา | พกพาได้ (ความต้องการ) เลเซอร์และดิจิทัล (วิทยาศาสตร์)
- 🎧 | ไฟล์ MP3 | ไม่นานมานี้ | บีบอัดข้อมูล (คณิตศาสตร์) อินเทอร์เน็ตบ้าน
- 📱 | สตรีมมิง + AI แนะนำเพลง | ปัจจุบัน | 4G/5G จ่ายรายเดือนถูกกว่าซื้อทีละแผ่น (เศรษฐกิจ)
- 🤖 | AI แต่งเพลงเฉพาะตัว | อนาคต? | AI ก้าวหน้า และคำถามเรื่องลิขสิทธิ์ (กฎหมาย)
:::

:::order
เรียงการฟังเพลงจากอดีตไปปัจจุบัน
- 💿 แผ่นเสียง
- 💽 ซีดี
- 🎧 ไฟล์ MP3
- 📱 สตรีมมิง
:::

:::think
ผลกระทบด้านบวกและด้านลบของการฟังเพลงแบบสตรีมมิงมีอะไรบ้าง (คิดอย่างละ 2 ข้อ)
---
- **ด้านบวก** ฟังได้ทุกที่ เพลงหลายล้านเพลง ศิลปินหน้าใหม่ปล่อยเพลงเองได้ ไม่ต้องผลิตแผ่น ลดขยะ
- **ด้านลบ** ศิลปินบางกลุ่มได้รายได้ต่อการฟังน้อย ต้องใช้อินเทอร์เน็ตและสมัครสมาชิก ข้อมูลการฟังถูกเก็บ
:::

## สิ่งที่ผิดพลาด: โซลาร์เซลล์ไม่คุ้มเสมอไป
**ปัจจัยเศรษฐกิจ** ตัดสินว่าเทคโนโลยีแพร่หลายหรือไม่ ดูว่าถ้าค่าไฟถูก การติดโซลาร์เซลล์บนหลังคาจะเกิดอะไรขึ้น

:::widget solar-payback

:::tip
ตัวเลขในภาพเคลื่อนไหวเป็น **ค่าสมมุติเพื่อให้เห็นภาพ** (ลงทุน 90,000 บาท ผลิตไฟใช้แทนได้ 360 หน่วยต่อเดือน) ของจริงขึ้นกับขนาดระบบ แสงแดด และค่าไฟของแต่ละบ้าน
:::

:::check
ถ้าค่าไฟหน่วยละ **6 บาท** ระบบเดียวกัน (ผลิตแทนไฟได้ 360 หน่วยต่อเดือน) ประหยัดค่าไฟเดือนละเท่าไร
- [ ] 1,080 บาท
- [ ] 1,800 บาท
- [x] 2,160 บาท
- [ ] 2,400 บาท
---
ประหยัด = 360 หน่วย × 6 บาท = **2,160 บาท** ต่อเดือน ค่าไฟยิ่งแพง ประหยัดได้มาก คืนทุนเร็วขึ้น คนจึงติดตั้งมากขึ้น
:::

## เทคโนโลยีที่กำลังเปลี่ยนโลกตอนนี้
:::flip
แตะการ์ดเพื่อดูว่าเทคโนโลยีนี้ถูกผลักดันด้วยปัจจัยอะไร
- 🤖 AI สร้างเนื้อหา | **ความต้องการ** ช่วยงานเร็วขึ้น · **วิทย์-คณิต** โมเดลภาษาและข้อมูลมหาศาล · ต้องตรวจความถูกต้องเสมอ
- 💳 กระเป๋าเงินบนมือถือ | **สังคม** คนใช้สมาร์ตโฟนเกือบทุกคน · **นโยบาย** ระบบชำระเงินของประเทศ · แทบไม่ต้องใช้เงินสด
- ☀️ โซลาร์เซลล์บนหลังคา | **เศรษฐกิจ** แผงถูกลง ค่าไฟสูงขึ้น · **สิ่งแวดล้อม** ลดก๊าซเรือนกระจก
- 🩺 การแพทย์ทางไกล | **ความต้องการ** อยู่ไกลโรงพยาบาล · **วิทย์-คณิต** เครือข่ายเร็วและวิดีโอคอลชัด
:::

:::think
เลือก 1 เทคโนโลยีจากการ์ดข้างบน ระบุปัจจัยที่ทำให้มันแพร่หลายอย่างน้อย 2 ปัจจัย
---
ตัวอย่าง **โซลาร์เซลล์บนหลังคา**
- **เศรษฐกิจ** ค่าไฟสูงขึ้น แต่แผงโซลาร์ราคาถูกลงมาก
- **สิ่งแวดล้อม** ต้องการลดการปล่อยก๊าซเรือนกระจก
- **วิทยาศาสตร์** แผงรุ่นใหม่แปลงแสงเป็นไฟฟ้าได้มีประสิทธิภาพขึ้น
- **นโยบาย** มีการส่งเสริมและขายไฟคืนได้ในบางโครงการ
:::

## กิจกรรมท้ายบท "เทคโนโลยีเปลี่ยนโลก"
ในใบงาน เราจะเลือกเทคโนโลยี 1 อย่างที่ใช้ในชีวิตประจำวัน (เช่น การดูหนัง การเรียน การเดินทาง การซื้อของ การถ่ายรูป) แล้วสรุปเป็น **ภารกิจ 4 ด่าน**

:::order
ภารกิจวิเคราะห์เรียงตามลำดับ เรียงให้ถูก
- 🗂️ เลือกเทคโนโลยี และเรียงไทม์ไลน์ อดีต → ปัจจุบัน → อนาคต
- 🔄 ระบุปัจจัยที่ทำให้เปลี่ยน (อย่างน้อย 2 ด้าน)
- 🔬 เชื่อมกับความรู้วิทยาศาสตร์หรือคณิตศาสตร์
- ⚖️ สรุปผลกระทบด้านบวกและด้านลบ
:::

:::example
**การถ่ายรูป**: กล้องฟิล์ม (ต้องล้างฟิล์ม) → กล้องดิจิทัล → กล้องมือถือหลายเลนส์ + AI แต่งภาพ → อนาคต: ภาพ 3 มิติ
ปัจจัย: อยากแชร์ทันที (ความต้องการ) · เซนเซอร์ภาพราคาถูกลง (เศรษฐกิจ)
ความรู้ที่เกี่ยวข้อง: แสงและเลนส์ (วิทยาศาสตร์), การบีบอัดภาพ (คณิตศาสตร์)
ผลกระทบ: ทุกคนถ่ายภาพได้ง่าย (+) แต่ภาพตัดต่อและภาพปลอมแยกยากขึ้น (−)
:::

| เกณฑ์ (2 คะแนน) | ดีมาก (1) | พอใช้ (0.5) |
| --- | --- | --- |
| เชื่อมกับวิทยาศาสตร์หรือคณิตศาสตร์ได้ | ระบุความรู้ที่ถูกเรื่องและอธิบายว่าเกี่ยวอย่างไร | ระบุได้แต่ยังไม่อธิบาย |
| วิเคราะห์ผลกระทบ | มีทั้งด้านบวกและด้านลบอย่างละ 2 ข้อ | มีด้านเดียว หรือน้อยกว่า 2 ข้อ |

:::tip
หลังทำกิจกรรม จะมีแบบทดสอบท้ายหน่วย 20 ข้อ (5 คะแนน) และ Boss Battle ให้ลองท้าทาย!
:::
$md$),

(7, 'สอบกลางภาค', $md$
## ขอบเขตการสอบกลางภาค
ความรู้จากคาบ 1–6: IPO · 5G · รถยนต์ไฟฟ้า · โลจิสติกส์ · ข้าวมันไก่กับเทคโนโลยี · ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยนแปลง
$md$),

(8, 'เทคโนโลยีแก้ปัญหาในอาชีพ', $md$
## ทุกอาชีพมีปัญหา และเทคโนโลยีช่วยได้
| อาชีพ | ปัญหาที่เจอ | เทคโนโลยีที่ช่วย |
| --- | --- | --- |
| ชาวนา/ชาวสวน | พ่นยาเปลืองแรง เสี่ยงสารเคมี | โดรนพ่นปุ๋ยและยา ระบบรดน้ำด้วยเซนเซอร์ความชื้น |
| แม่ค้าออนไลน์ | ตอบแชทลูกค้าไม่ทัน จัดส่งช้า | ระบบตอบแชทอัตโนมัติ ไลฟ์ขายของ พิมพ์ใบปะหน้าอัตโนมัติ |
| ชาวประมง | ไม่รู้สภาพอากาศ ทางกลับฝั่ง | แอปพยากรณ์อากาศ GPS เครื่องหาฝูงปลา |
| ช่างซ่อม | หาอะไหล่เก่าไม่ได้ | พิมพ์ชิ้นส่วนด้วยเครื่องพิมพ์ 3 มิติ |
| แพทย์/พยาบาล | ผู้ป่วยในพื้นที่ห่างไกลมาโรงพยาบาลยาก | การแพทย์ทางไกล อุปกรณ์วัดความดันส่งข้อมูลอัตโนมัติ |
| ครู | นักเรียนเรียนรู้ไม่เท่ากัน | ห้องเรียนออนไลน์ เกมทบทวน แบบทดสอบตรวจอัตโนมัติ |

:::think
เลือกอาชีพของคนในครอบครัวหรือคนรู้จัก 1 อาชีพ ปัญหาที่เขาบ่นบ่อยที่สุดคืออะไร และมีเทคโนโลยีอะไร (ที่มีอยู่แล้วหรือที่นักเรียนคิดเอง) ช่วยได้บ้าง
---
ตัวอย่าง: **แม่ขายส้มตำ** บ่น "จำออเดอร์ไม่ไหวตอนลูกค้าเยอะ" → เทคโนโลยีที่ช่วย: แท็บเล็ตรับออเดอร์ บัตรคิว กระดานออเดอร์สีต่างกันตามระดับเผ็ด
สิ่งสำคัญคือเริ่มจาก **ปัญหาจริงของคนจริง** ไม่ใช่เริ่มจากเทคโนโลยีที่อยากใช้
:::

:::example
**โดรนเกษตร** เป็นตัวอย่างที่เห็นชัดในชนบทไทย เกษตรกรจ้างโดรนพ่นยาแทนการสะพายถังเดินพ่น ทำได้เร็วขึ้นมาก และลดการสัมผัสสารเคมี ทั้งยังเกิด **อาชีพใหม่** คือนักบินโดรนรับจ้าง
:::

## กระบวนการออกแบบเชิงวิศวกรรม 6 ขั้น
1. **ระบุปัญหา** ใครเจอปัญหาอะไร ที่ไหน มีเงื่อนไขอะไร
2. **รวบรวมข้อมูลและแนวคิด** ค้นว่ามีคนแก้ไว้อย่างไร ระดมความคิด
3. **ออกแบบวิธีแก้ปัญหา** เลือกแนวคิดที่ดีที่สุด ร่างภาพ
4. **วางแผนและดำเนินการ** กำหนดขั้นตอน วัสดุ เวลา แล้วลงมือสร้าง
5. **ทดสอบ ประเมินผล และปรับปรุง** ทดลองใช้จริง หาข้อบกพร่อง แก้ไข
6. **นำเสนอ** เล่าวิธีแก้ ผลลัพธ์ และสิ่งที่เรียนรู้

:::doctor
ขั้นที่ 5 มักพาเรา **วนกลับ** ไปขั้น 2, 3 หรือ 4 ใหม่ วิศวกรเรียกสิ่งนี้ว่า "การทำซ้ำ (Iteration)" สินค้าที่เราใช้ทุกวัน เช่น มือถือหรือแอปต่าง ๆ ผ่านการทดสอบและปรับปรุงหลายร้อยรอบก่อนออกขาย
:::

## เดินตาม 6 ขั้น: "ถังขยะในโรงเรียนล้น"
| ขั้น | สิ่งที่นักเรียนกลุ่มหนึ่งทำ |
| --- | --- |
| 1. ระบุปัญหา | สังเกตว่าหลังพักเที่ยงถังขยะโรงอาหารล้น ขวดพลาสติกปนเศษอาหาร สัมภาษณ์แม่บ้านพบว่าแยกขยะไม่ทัน |
| 2. รวบรวมข้อมูล | ค้นวิธีแยกขยะของโรงเรียนอื่น ดูคลิปถังขยะแยกประเภท ระดมความคิดได้ 5 แนวคิด |
| 3. ออกแบบ | เลือก "ถังแยก 3 ช่อง + ป้ายรูปภาพใหญ่ + ช่องเทน้ำ" ร่างภาพพร้อมขนาด |
| 4. ลงมือ | ใช้ถังเก่า 3 ใบ ไม้อัด สติกเกอร์ ใช้เวลา 2 คาบ |
| 5. ทดสอบ | ใช้จริง 1 สัปดาห์ นับขยะที่ทิ้งถูกช่อง ได้ 60% → ปรับป้ายให้ใหญ่ขึ้น ย้ายถังไปทางออกโรงอาหาร → ได้ 85% |
| 6. นำเสนอ | ทำโปสเตอร์ก่อน-หลัง นำเสนอหน้าเสาธง |

:::think
ในตัวอย่างนี้ ขั้นที่ 5 ทำให้กลุ่มต้องย้อนกลับไปปรับอะไร และสะท้อนว่าการ "ล้มเหลวครั้งแรก" มีประโยชน์อย่างไร
---
ผลทดสอบครั้งแรก (60%) ทำให้รู้ว่า **ป้ายเห็นไม่ชัด** และ **ตำแหน่งถังไม่เหมาะ** จึงย้อนไปปรับการออกแบบ (ขั้น 3) และการติดตั้ง (ขั้น 4) ความล้มเหลวครั้งแรกให้ **ข้อมูลจริง** ที่ทำให้วิธีแก้ดีขึ้น ถ้าไม่ทดสอบ เราจะไม่รู้เลยว่าต้องปรับตรงไหน
:::

## จับคู่สถานการณ์กับขั้นตอน
:::think
แต่ละสถานการณ์อยู่ในขั้นใดของกระบวนการ
1. ถามแม่ค้าว่า "ช่วงไหนที่ขายแล้วเหนื่อยที่สุด"
2. วาดภาพชั้นวางของ 3 มุม พร้อมใส่ขนาด
3. ทดลองวางของหนัก 2 กิโลกรัมบนชั้นวางแล้วจับเวลา
4. ทำคลิป 1 นาทีเล่าผลงานให้เพื่อนดู
5. ค้นว่าชั้นวางแบบพับได้มีขายแบบไหนบ้าง
---
1 = ระบุปัญหา · 2 = ออกแบบ · 3 = ทดสอบ · 4 = นำเสนอ · 5 = รวบรวมข้อมูล
:::

## งานกรณีศึกษา
เลือกอาชีพ 1 อาชีพในชุมชน แล้วกรอกตาราง
- ปัญหาของอาชีพนั้นคืออะไร (อย่างน้อย 1 ปัญหา)
- เทคโนโลยีที่ใช้แก้ หรือที่นักเรียนเสนอ
- ถ้าจะสร้างเทคโนโลยีนั้นเอง แต่ละขั้นของกระบวนการ 6 ขั้นจะทำอะไร

:::tip
ในหน่วยนี้ทุกคนจะได้ทำ **โครงงาน** ของตัวเองตามกระบวนการ 6 ขั้น เริ่มสังเกตปัญหารอบตัวตั้งแต่วันนี้ จดลงสมุดหรือมือถือไว้ ปัญหาที่ดีมักมาจากสิ่งที่ "ทุกคนบ่น แต่ไม่มีใครแก้"
:::
$md$),

(9, 'การระบุปัญหา', $md$
## ปัญหาอยู่รอบตัว แต่ต้องมองให้เห็น
ปัญหาที่ดีสำหรับโครงงานมักซ่อนอยู่ในสิ่งที่เราชินจนไม่ทันสังเกต วิธีค้นหาปัญหา
- **สังเกต** ไปดูสถานที่จริง จดสิ่งที่ทำให้คนลำบาก เสียเวลา หรือเสียเงิน
- **สัมภาษณ์** ถามคนที่เจอปัญหาโดยตรง
- **สำรวจ** ใช้แบบสอบถามออนไลน์ถามคนจำนวนมาก
- **ลองทำเอง** ใช้ชีวิตแบบผู้ใช้ เช่น ลองยกของแบบที่แม่ค้ายกทุกวัน

:::think
ลองนึกถึงทางเดินจากประตูโรงเรียนถึงห้องเรียน มีอะไรที่ทำให้นักเรียนหรือครูลำบากบ้าง (คิดมาอย่างน้อย 3 อย่าง)
---
ตัวอย่าง: วันฝนตกทางเดินลื่นและมีน้ำขัง, จักรยานจอดเกะกะ, ที่ล้างมือไม่พอช่วงพักเที่ยง, ป้ายบอกห้องเรียนไม่ชัดสำหรับผู้มาติดต่อ, ร่มกางวางไว้หน้าห้องจนทางเดินแคบ ทั้งหมดนี้กลายเป็นโจทย์โครงงานได้
:::

## สัมภาษณ์อย่างไรให้ได้ข้อมูล (กิจกรรม 2.1)
**ก่อนสัมภาษณ์**
- ตั้งเป้าหมายว่าอยากรู้อะไร เตรียมคำถาม 5–8 ข้อ
- ขออนุญาตก่อนบันทึกเสียงหรือถ่ายภาพ

**ระหว่างสัมภาษณ์**
- ใช้ **คำถามปลายเปิด** ให้ผู้ตอบเล่า
- ถามต่อด้วย "ทำไม" หรือ "ช่วยเล่าตัวอย่างหน่อย"
- ฟังมากกว่าพูด อย่าชี้นำคำตอบ

| คำถามปลายปิด ❌ | คำถามปลายเปิด ✅ |
| --- | --- |
| ขายของเหนื่อยไหมคะ | ช่วงไหนของวันที่ขายแล้วเหนื่อยที่สุด เพราะอะไร |
| อยากได้ที่บังแดดไหม | ถ้าแก้ได้ 1 อย่าง อยากให้อะไรดีขึ้นที่สุด |
| ใช้แอปนี้ง่ายไหม | ครั้งล่าสุดที่ใช้แล้วติดขัด เกิดอะไรขึ้น |

:::think
คำถาม "อยากได้ที่บังแดดแบบพับได้ใช่ไหมคะ" มีปัญหาอะไร ควรเปลี่ยนเป็นอย่างไร
---
เป็นคำถาม **ชี้นำ** เพราะเราใส่คำตอบที่เราอยากได้ไว้แล้ว ผู้ตอบมักตอบ "ใช่" ตามเรา ควรเปลี่ยนเป็น "ช่วงที่แดดร้อน ป้าทำอย่างไรให้ผักไม่เหี่ยว และวิธีนั้นมีปัญหาอะไรบ้าง"
:::

## วิเคราะห์ปัญหาด้วย 5W1H
| คำถาม | ความหมาย | ตัวอย่าง: แผงผักป้าแดง |
| --- | --- | --- |
| **Who** | ใครเจอปัญหา | ป้าแดง แม่ค้าขายผัก อายุ 58 ปี |
| **What** | ปัญหาคืออะไร | ผักเหี่ยวเร็ว ขายไม่ได้ราคา |
| **Where** | เกิดที่ไหน | ตลาดนัดหน้าโรงเรียน แผงกลางแดด |
| **When** | เกิดเมื่อไร บ่อยแค่ไหน | ทุกวันเสาร์ ช่วง 9–11 โมง |
| **Why** | ทำไมจึงเกิด | ไม่มีที่บัง แดดร้อน ลมร้อน |
| **How** | ส่งผลอย่างไร / อยากแก้อย่างไร | ต้องลดราคาผัก รายได้ลด อยากได้อะไรที่ยกเก็บคนเดียวได้ |

:::think
ทำไมต้องรู้ทั้ง **Who** และ **When** ไม่ใช่แค่ What
---
- **Who** บอกว่าผู้ใช้เป็นใคร เช่น ป้าแดงอายุ 58 ปี ยกของหนักไม่ไหว ทางแก้ต้องเบา
- **When** บอกว่าปัญหาเกิดช่วงไหน เช่น เกิดเฉพาะ 9–11 โมง ทางแก้อาจไม่ต้องใช้ทั้งวัน

ข้อมูลเหล่านี้กลายเป็น **เงื่อนไข** ของการออกแบบ
:::

## สรุปกรอบของปัญหา (กิจกรรม 2.2)
**กรอบของปัญหา** = ปัญหาที่สรุปชัดเจน + เงื่อนไขและข้อจำกัด

| ❌ กรอบปัญหาที่กว้างเกินไป | ✅ กรอบปัญหาที่ชัดเจน |
| --- | --- |
| ทำให้ผักไม่เหี่ยว | ออกแบบที่บังแดดแผงผักขนาด 1×2 เมตร |
| | น้ำหนักไม่เกิน 5 กก. ยกเก็บคนเดียวได้ |
| | ใช้งบไม่เกิน 300 บาท ไม่ใช้ไฟฟ้า |
| | กางเสร็จภายใน 5 นาที ทนลมปานกลาง |

เงื่อนไขที่พบบ่อย: **งบประมาณ เวลา ขนาด น้ำหนัก วัสดุที่หาได้ ความปลอดภัย ผู้ใช้**

:::think
ปรับกรอบปัญหานี้ให้ชัดขึ้น: "ทำให้นักเรียนไม่ลืมส่งการบ้าน"
---
ตัวอย่าง: "ออกแบบระบบเตือนการส่งงานสำหรับนักเรียน ม.3 ห้องหนึ่ง ใช้กับมือถือที่นักเรียนมีอยู่แล้ว ไม่มีค่าใช้จ่าย เตือนก่อนกำหนดส่ง 1 วัน และครูตรวจได้ว่าใครส่งแล้ว"
สังเกตว่าเรากำหนด **ผู้ใช้ อุปกรณ์ งบ เวลา และสิ่งที่ต้องทำได้** ไว้ชัดเจน
:::

## แบบสอบถามออนไลน์: ได้ข้อมูลจากคนจำนวนมาก
- ใช้ฟอร์มออนไลน์ฟรี ส่งลิงก์ในกลุ่มแชท
- ผสม **คำถามให้เลือก** (นับง่าย ทำกราฟได้) กับ **คำถามให้เขียน** (ได้เหตุผล)
- ถามไม่เกิน 10 ข้อ ใช้เวลาตอบไม่เกิน 3 นาที

:::example
นักเรียนกลุ่มหนึ่งถามเพื่อน 120 คนว่า "เคยลืมร่มไว้ที่โรงเรียนไหม" มี 84 คนตอบว่าเคย คิดเป็น 84 ÷ 120 × 100 = **70%** ตัวเลขนี้ทำให้ครูเห็นว่าปัญหามีจริงและควรแก้ ข้อมูลเชิงตัวเลขทำให้ปัญหาน่าเชื่อถือขึ้น
:::

:::tip
ข้อมูลส่วนตัวของผู้ให้สัมภาษณ์ เช่น ชื่อ เบอร์โทร รูปภาพ ต้องขออนุญาตก่อนใช้ และไม่เผยแพร่โดยไม่จำเป็น
:::
$md$),

(10, 'การรวบรวมข้อมูลและคัดเลือกแนวคิด', $md$
## ข้อมูลมีหลายแหล่ง
| ประเภท | ความหมาย | ตัวอย่าง |
| --- | --- | --- |
| **ปฐมภูมิ** | เราเก็บเอง | สัมภาษณ์ สังเกต ทดลอง แบบสอบถาม |
| **ทุติยภูมิ** | มีคนรวบรวมไว้แล้ว | หนังสือ เว็บไซต์หน่วยงาน งานวิจัย คลิปผู้เชี่ยวชาญ |

:::think
โครงงาน "ที่บังแดดแผงผัก" ควรหาข้อมูลอะไรบ้าง และข้อมูลแต่ละอย่างได้มาจากแหล่งใด
---
- ขนาดแผงและน้ำหนักที่ป้ายกไหว → **ปฐมภูมิ** (วัดเอง ถามป้า)
- วัสดุที่กันแดดได้ดีและราคา → **ทุติยภูมิ** (เว็บร้านวัสดุ บทความ)
- อุณหภูมิใต้ร่มแต่ละแบบ → **ปฐมภูมิ** (ทดลองวัดเอง)
- ที่บังแดดแบบที่มีขายแล้ว → **ทุติยภูมิ** (ร้านออนไลน์ คลิปรีวิว)
:::

## ข้อมูลนี้เชื่อได้ไหม? ตรวจ 5 ข้อ
1. **ใครเขียน** หน่วยงาน ผู้เชี่ยวชาญ หรือบัญชีนิรนาม
2. **เผยแพร่เมื่อไร** ยังทันสมัยไหม
3. **มีหลักฐาน** อ้างอิงงานวิจัยหรือข้อมูลจริงไหม
4. **ตรงกับแหล่งอื่น** เทียบอย่างน้อย 2–3 แหล่ง
5. **มีเจตนาแอบแฝง** เป็นโฆษณาขายของหรือเปล่า

:::doctor
**AI แชตบอต** ช่วยสรุปและอธิบายได้เร็วมาก แต่บางครั้งตอบผิดอย่างมั่นใจ หรือแต่งแหล่งอ้างอิงที่ไม่มีอยู่จริงขึ้นมา ใช้ AI เป็น **จุดเริ่มต้น** แล้วตรวจกับแหล่งที่เชื่อถือได้เสมอ และบอกครูทุกครั้งว่าใช้ AI ช่วยในส่วนไหน
:::

:::think
เจอคลิปสั้นบอกว่า "ผ้าสีดำกันร้อนดีที่สุด เพราะดูดแสงหมด" นักเรียนจะตรวจสอบอย่างไร
---
- เทียบกับความรู้วิทยาศาสตร์: สีดำ **ดูดกลืนความร้อน** จึงร้อนเอง และอาจแผ่ความร้อนลงมา ผ้าสีอ่อนหรือผ้าที่มีชั้นสะท้อนแสงมักทำให้ใต้ร่มเย็นกว่า
- หาแหล่งข้อมูลอื่นมาเทียบ
- **ทดลองเอง**: ทำร่ม 2 ผืนสีต่างกัน วัดอุณหภูมิใต้ร่มด้วยเทอร์โมมิเตอร์ช่วงเวลาเดียวกัน ข้อมูลจากการทดลองเองเชื่อถือได้มากที่สุด
:::

## ระดมสมองให้ได้แนวคิดเยอะ
**กติกา**: ยังไม่ตัดสิน เน้นจำนวน ต่อยอดไอเดียเพื่อน ไอเดียแปลก ๆ ยินดีต้อนรับ

เทคนิคช่วยคิด: ลองถามตัวเองว่า
- **แทนที่** วัสดุนี้ด้วยอย่างอื่นได้ไหม (ผ้า → ใบไม้สาน)
- **รวม** สองอย่างเข้าด้วยกันได้ไหม (ร่ม + โต๊ะ)
- **ดัดแปลง** ของที่มีอยู่แล้ว (ร่มชายหาดเก่า)
- **ใช้ในทางอื่น** (ป้ายโฆษณาไวนิลเก่าเป็นผ้าบังแดด)

:::think
ระดมสมองแก้ปัญหา "ร่มเปียกวางเกะกะหน้าห้องเรียน" ให้ได้อย่างน้อย 4 แนวคิด
---
ตัวอย่าง: ราวแขวนร่มติดผนัง · ถังเสียบร่มทำจากท่อ PVC · ถุงใส่ร่มแบบใช้ซ้ำ · ชั้นวางร่มมีถาดรองน้ำ · ตะขอแขวนใต้โต๊ะ · ห้องเก็บร่มรวมที่ชั้นล่าง
ยิ่งมีแนวคิดมาก โอกาสเจอแนวคิดที่ดีจริงก็ยิ่งมาก
:::

## ตารางเปรียบเทียบแนวคิด (กิจกรรม 2.3)
ให้คะแนนแต่ละเกณฑ์ 1–3 (3 = ดีที่สุด) และให้ **น้ำหนัก** ตามความสำคัญจากกรอบของปัญหา

| เกณฑ์ (น้ำหนัก) | ร่มชายหาดดัดแปลง | โครงท่อ PVC + ผ้าใบ | หลังคาเหล็ก |
| --- | --- | --- | --- |
| ต้นทุน (×2) | 3 | 2 | 1 |
| ความปลอดภัย (×3) | 1 | 3 | 3 |
| ยกเก็บคนเดียวได้ (×3) | 3 | 3 | 1 |
| เวลาที่ใช้สร้าง (×1) | 3 | 2 | 1 |

:::think
คำนวณคะแนนรวมแบบถ่วงน้ำหนักของทั้ง 3 แนวคิด แล้วเลือกแนวคิดที่ดีที่สุดพร้อมเหตุผล
---
- ร่มชายหาด: 3×2 + 1×3 + 3×3 + 3×1 = 6 + 3 + 9 + 3 = **21**
- โครง PVC: 2×2 + 3×3 + 3×3 + 2×1 = 4 + 9 + 9 + 2 = **24**
- หลังคาเหล็ก: 1×2 + 3×3 + 1×3 + 1×1 = 2 + 9 + 3 + 1 = **15**

เลือก **โครงท่อ PVC + ผ้าใบ** เพราะคะแนนสูงสุด ปลอดภัย และยกเก็บได้ ซึ่งเป็นเงื่อนไขสำคัญที่สุดของป้าแดง สังเกตว่าถ้าไม่ถ่วงน้ำหนัก ร่มชายหาดจะได้คะแนนเกือบเท่ากัน **น้ำหนักทำให้การตัดสินใจตรงกับสิ่งที่ผู้ใช้ต้องการจริง**
:::

## ข้อมูลก็มีเจ้าของ
- ข้อความ รูปภาพ คลิป เพลง และภาพที่ AI สร้าง ล้วนเกี่ยวข้องกับ **ทรัพย์สินทางปัญญา**
- นำมาใช้ต้อง **อ้างอิงแหล่งที่มา** ห้ามคัดลอกมาเป็นของตัวเอง
- เลือกใช้สื่อที่เปิดให้ใช้ เช่น สัญญาอนุญาต **Creative Commons** ตามเงื่อนไขที่เจ้าของกำหนด

:::example
**วิธีอ้างอิงแบบง่าย**: ชื่อผู้เขียนหรือหน่วยงาน. (ปีที่เผยแพร่). ชื่อเรื่อง. ชื่อเว็บไซต์. ลิงก์ (วันที่เข้าถึง)
ถ้าใช้ภาพจากอินเทอร์เน็ตในโปสเตอร์ ให้เขียนเล็ก ๆ ใต้ภาพว่า "ที่มา: ..."
:::
$md$),

(11, 'การออกแบบแนวคิด', $md$
## ทำไมต้องร่างก่อนสร้าง?
ก่อนสร้างบ้าน ช่างต้องมีแบบแปลน ก่อนตัดเสื้อ ช่างต้องมีแพตเทิร์น การร่างแบบช่วยให้
- **เห็นปัญหาก่อน** เสียวัสดุ เช่น ขนาดไม่พอดี ชิ้นส่วนชนกัน
- **สื่อสารกับคนอื่น** ให้เพื่อนในกลุ่มและครูเข้าใจตรงกัน
- **คำนวณวัสดุและงบ** ได้ล่วงหน้า

:::think
ถ้ากลุ่มของนักเรียนลงมือตัดไม้ทันทีโดยไม่ร่างแบบ อาจเกิดปัญหาอะไรได้บ้าง
---
ตัดไม้สั้นหรือยาวเกิน เปลืองวัสดุ งบหมดก่อนเสร็จ สมาชิกแต่ละคนเข้าใจรูปร่างไม่ตรงกัน ประกอบแล้วชิ้นส่วนไม่พอดีกัน และต้องรื้อทำใหม่ซึ่งเสียเวลามาก
:::

## สื่อสารแนวคิดด้วยภาพ
| ชนิดภาพ | ลักษณะ | ใช้เมื่อ |
| --- | --- | --- |
| **ภาพร่าง (Sketch)** | วาดด้วยมือเร็ว ๆ | ช่วงคิดไอเดีย เทียบหลายแบบ |
| **ภาพฉาย (หน้า-ข้าง-บน)** | มองตรงทีละด้าน ใส่ขนาด | ใช้ตัดวัสดุจริง |
| **ภาพ 3 มิติ / ภาพไอโซเมตริก** | เห็นรูปทรงรวม | นำเสนอให้คนอื่นเข้าใจ |
| **แผนภาพ / ผังงาน** | ลูกศรและกล่องแสดงขั้นตอน | อธิบายการทำงานของระบบ |

:::example
เครื่องมือออกแบบบนเว็บแบบฟรีหลายตัวให้นักเรียนสร้างโมเดล 3 มิติด้วยการลากรูปทรงมาต่อกัน หรือทำโปสเตอร์และแผนภาพได้ แต่ **ภาพร่างด้วยดินสอบนกระดาษก็ยังเป็นเครื่องมือที่เร็วที่สุด** สำหรับคิดไอเดีย
:::

## ภาพร่างที่ดีต้องมีอะไร
- ชื่อชิ้นงาน และชื่อส่วนประกอบแต่ละชิ้น
- **ขนาด** (กว้าง × ยาว × สูง) เป็นเซนติเมตร
- **วัสดุ** ของแต่ละส่วน
- ลูกศรหรือคำอธิบายว่า **ทำงานอย่างไร** เช่น "พับได้ตรงนี้"
- มุมมองอย่างน้อย 2 ด้าน

:::think
ภาพร่าง "ชั้นวางร่ม" ที่มีแค่รูปกล่องสี่เหลี่ยมพร้อมคำว่า "ชั้นวางร่ม" ขาดอะไรบ้าง
---
ขาดขนาด วัสดุ จำนวนช่องใส่ร่ม การระบายน้ำ (ถาดรอง) วิธียึดกับผนังหรือพื้น และมุมมองอื่น คนอื่นจะสร้างตามภาพนี้ไม่ได้เลย
:::

## ผังงาน: อธิบายการทำงานเป็นขั้นตอน
ใช้กับชิ้นงานที่มีการทำงานอัตโนมัติ เช่น ระบบรดน้ำต้นไม้

**เริ่ม** → อ่านค่าความชื้นดิน → **ดินแห้งไหม?**
- ใช่ → เปิดปั๊มน้ำ 10 วินาที → กลับไปอ่านค่าใหม่
- ไม่ใช่ → รอ 30 นาที → กลับไปอ่านค่าใหม่

:::think
ระบบรดน้ำนี้มีจุดอ่อนอะไร ถ้าเซนเซอร์เสียและส่งค่า "แห้ง" ตลอดเวลา จะแก้ผังงานอย่างไร
---
ปั๊มจะรดน้ำไม่หยุดจนน้ำท่วมกระถาง ควรเพิ่มเงื่อนไข "รดน้ำได้ไม่เกินวันละ 3 ครั้ง" หรือ "ถ้ารดแล้ว 3 รอบค่ายังแห้งอยู่ ให้หยุดและแจ้งเตือน" การคิดถึงกรณีผิดปกติแบบนี้คือการออกแบบที่ปลอดภัย
:::

## วางแผนและคิดงบประมาณ
ทำ **รายการวัสดุ** พร้อมราคา ก่อนซื้อจริง

| วัสดุ | จำนวน | ราคาต่อหน่วย (บาท) | รวม (บาท) |
| --- | --- | --- | --- |
| ท่อ PVC ½ นิ้ว ยาว 4 ม. | 3 เส้น | 45 | 135 |
| ข้อต่อสามทาง | 6 ตัว | 8 | 48 |
| ผ้าใบกันแดด 1×2 ม. | 1 ผืน | 90 | 90 |
| เข็มขัดรัดสายไฟ | 1 ถุง | 25 | 25 |

:::think
คำนวณราคารวมทั้งหมด ถ้างบคือ 300 บาท จะเหลือหรือเกินเท่าไร ถ้าเกิน ควรปรับตรงไหน
---
135 + 48 + 90 + 25 = **298 บาท** เหลือ **2 บาท** ซึ่งเฉียดงบมาก ควรเผื่อเงินไว้ราว 10% สำหรับของเสียหายหรือซื้อเพิ่ม อาจปรับโดยใช้ผ้าไวนิลเก่าที่ขอได้ฟรีแทนผ้าใบ หรือใช้เชือกแทนเข็มขัดรัดสาย
:::

## เลือกวัสดุให้เหมาะ
| วัสดุ | จุดเด่น | จุดด้อย | เหมาะกับ |
| --- | --- | --- | --- |
| กระดาษลัง | เบา ถูก หาง่าย | ไม่ทนน้ำ | ต้นแบบ ทดลองรูปทรง |
| ไม้อัด | แข็งแรง ตัดง่าย | หนัก ขึ้นราถ้าเปียก | ชั้นวาง กล่อง |
| ท่อ PVC | เบา ทนน้ำ ต่อง่าย | งอเมื่อร้อนจัด | โครงสร้างกลางแจ้ง |
| พลาสติกรีไซเคิล | ลดขยะ ทนน้ำ | แข็งแรงไม่เท่ากัน | ชิ้นส่วนตกแต่ง |
| อะลูมิเนียม | เบา แข็งแรง ไม่เป็นสนิม | แพงกว่า | ชิ้นงานใช้จริงระยะยาว |

:::tip
ทำ **ต้นแบบย่อส่วน** ด้วยกระดาษหรือดินน้ำมันก่อน ใช้เวลา 15 นาทีแต่ช่วยประหยัดวัสดุจริงได้มาก
:::
$md$),

(12, 'ลงมือทำอย่างปลอดภัย', $md$
## ก่อนเริ่ม: เช็กลิสต์ 5 ข้อ
1. แบบร่างและรายการวัสดุพร้อม ทุกคนในกลุ่มรู้หน้าที่
2. พื้นที่ทำงานโล่ง แสงพอ ไม่มีน้ำหกบนพื้น
3. สวม **อุปกรณ์ป้องกัน** ให้เหมาะกับงาน
4. รวบผม พับแขนเสื้อ ถอดเครื่องประดับที่ห้อยได้
5. รู้ว่า **ชุดปฐมพยาบาล** และ **ปลั๊กหลัก** อยู่ที่ไหน

:::think
ทำไมการ "รวบผมและถอดสร้อย" จึงสำคัญเมื่อใช้สว่านหรือเครื่องมือที่หมุน
---
เครื่องมือที่หมุนเร็วสามารถดึงผม สร้อย หรือแขนเสื้อที่ห้อยเข้าไปพันได้ภายในเสี้ยววินาที ทำให้บาดเจ็บรุนแรง การป้องกันง่าย ๆ ก่อนเริ่มงานจึงช่วยได้มาก
:::

## อุปกรณ์ป้องกันส่วนบุคคล
| อุปกรณ์ | ป้องกันอะไร | ใช้เมื่อ |
| --- | --- | --- |
| แว่นตานิรภัย | เศษวัสดุกระเด็นเข้าตา | เลื่อย เจาะ ตัด ขัด |
| ถุงมือหนัง/ถุงมือกันบาด | บาด ร้อน | จับชิ้นงานคม ใช้ปืนกาว (ห้ามใช้กับสว่าน) |
| หน้ากากกันฝุ่น | ฝุ่นไม้ ควันบัดกรี | ขัดกระดาษทราย บัดกรี |
| ผ้ากันเปื้อน | สีและกาวเลอะ | ทาสี ติดกาว |
| รองเท้าหุ้มส้น | ของหล่นทับเท้า | ทุกครั้งในห้องปฏิบัติการ |

## ใช้เครื่องมือให้ถูกงาน
| งาน | เครื่องมือ | ข้อควรระวัง |
| --- | --- | --- |
| ตัดกระดาษ/ฟิวเจอร์บอร์ด | คัตเตอร์ + แผ่นรองตัด + ไม้บรรทัดเหล็ก | ตัดออกจากตัว เก็บใบมีดทุกครั้ง |
| ตัดไม้/ท่อ | เลื่อย | จับชิ้นงานด้วยปากกาจับ ไม่ใช้มือจับใกล้ใบเลื่อย |
| เจาะรู | สว่าน | ห้ามใส่ถุงมือผ้า เจาะบนไม้รอง |
| ติดกาว | ปืนกาวร้อน | วางบนขาตั้ง หัวปืนร้อนมาก |
| บัดกรีวงจร | หัวแร้ง | วางบนแท่น ระบายอากาศดี ถอดปลั๊กเมื่อเลิกใช้ |

:::think
เพื่อนกำลังเลื่อยท่อ PVC โดยใช้เข่ากดท่อไว้กับพื้นแทนปากกาจับ นักเรียนจะบอกเพื่อนอย่างไร
---
บอกให้หยุดก่อน แล้วอธิบายว่าท่ออาจลื่นหรือหมุน ทำให้ใบเลื่อยพลาดมาโดนขา ควรยึดท่อด้วยปากกาจับหรือแท่นจับ ให้มือทั้งสองข้างอยู่ห่างจากแนวเลื่อย **การเตือนเพื่อนอย่างสุภาพคือส่วนหนึ่งของความปลอดภัยในห้องปฏิบัติการ**
:::

## ความปลอดภัยทางไฟฟ้าและแบตเตอรี่
- ตรวจสายไฟไม่ให้ชำรุดหรือฉีก ห้ามใช้ปลั๊กพ่วงต่อกันหลายทอด
- มือต้องแห้งเมื่อจับปลั๊กหรืออุปกรณ์ไฟฟ้า
- ต่อวงจรเสร็จ **ตรวจขั้วบวก-ลบ** ก่อนจ่ายไฟ
- **แบตเตอรี่ลิเทียม** (แบตมือถือ พาวเวอร์แบงก์ แบตรีชาร์จ) ห้ามเจาะ บีบ หรือทำให้ร้อนจัด ถ้าแบต **บวม** ให้หยุดใช้ทันทีและแจ้งครู

:::example
โครงงานยุคนี้มักใช้ **บอร์ดไมโครคอนโทรลเลอร์** ต่อกับเซนเซอร์และมอเตอร์ บอร์ดพวกนี้ใช้ไฟน้อยและปลอดภัย แต่ถ้าต่อกับปั๊มน้ำหรือมอเตอร์ที่ใช้ไฟบ้าน 220 โวลต์ ต้องให้ครูหรือผู้เชี่ยวชาญตรวจทุกครั้ง
:::

:::think
ทำไมไม่ควรวางพาวเวอร์แบงก์ชาร์จไฟทิ้งไว้บนเบาะหรือในกระเป๋าที่ปิดสนิทระหว่างทำงาน
---
ระหว่างชาร์จแบตจะร้อนขึ้น ถ้าอยู่ในที่อับ ความร้อนระบายไม่ได้ แบตอาจเสื่อม บวม หรือในกรณีร้ายแรงอาจติดไฟ ควรวางบนพื้นแข็งที่อากาศถ่ายเท
:::

## ถ้าเกิดอุบัติเหตุ
1. **หยุด** งานทันที ปิดเครื่อง ถอดปลั๊ก
2. **แจ้งครู** ทันที แม้แผลจะเล็ก
3. แผลบาด: ล้างน้ำสะอาด กดห้ามเลือดด้วยผ้าสะอาด
4. ถูกของร้อน: เปิดน้ำสะอาดไหลผ่านบริเวณที่ถูกความร้อนนานราว 10–20 นาที **ห้ามทายาสีฟันหรือน้ำแข็งโดยตรง**
5. เศษเข้าตา: ห้ามขยี้ ล้างด้วยน้ำสะอาด

## บันทึกความก้าวหน้าทุกคาบ
| หัวข้อ | ตัวอย่างการบันทึก |
| --- | --- |
| วันนี้ทำอะไร | ตัดท่อ PVC ครบ 8 ท่อน ประกอบโครงด้านล่างเสร็จ |
| ปัญหาที่เจอ | ข้อต่อหลวม โครงโยก |
| แก้อย่างไร | พันเทปพันเกลียวก่อนสวมข้อต่อ |
| คาบหน้าจะทำ | ประกอบโครงด้านบน เย็บผ้าใบ |
| ภาพประกอบ | (แนบรูป 2 รูป) |

:::doctor
บันทึกความก้าวหน้าเป็น **หลักฐาน** ที่จะใช้เขียนรายงานและนำเสนอ อีกทั้งช่วยให้ครูเห็นว่ากลุ่มทำงานอย่างไร ไม่ใช่ดูแค่ผลงานสุดท้าย
:::
$md$),

(13, 'สร้างต้นแบบ', $md$
## ต้นแบบ (Prototype) คืออะไร
**ต้นแบบ** คือชิ้นงานที่สร้างขึ้นเพื่อ **ทดสอบแนวคิด** ก่อนทำชิ้นจริง อาจยังไม่สวย แต่ต้องทำงานได้ตามหลักที่ออกแบบไว้

| ระดับต้นแบบ | ลักษณะ | ตัวอย่าง |
| --- | --- | --- |
| **หยาบ** | กระดาษ ดินน้ำมัน เทปกาว ทำเสร็จในไม่กี่นาที | ทดลองรูปทรงและขนาด |
| **ใช้งานได้** | วัสดุใกล้ของจริง ทำงานได้จริง | ทดสอบความแข็งแรงและการใช้งาน |
| **ใกล้ของจริง** | หน้าตาและวัสดุเหมือนสินค้า | นำเสนอหรือทดลองกับผู้ใช้จริง |

:::example
บริษัทแอปมือถือมักวาดหน้าจอบนกระดาษ แล้วให้ผู้ใช้ลอง "จิ้ม" กระดาษ ผู้ทดสอบจะสลับแผ่นกระดาษเป็นหน้าจอถัดไป วิธีนี้ทำให้รู้ว่าผู้ใช้งงตรงไหนก่อนเขียนโปรแกรมจริงแม้แต่บรรทัดเดียว
:::

:::think
ทำไมไม่ควรทำต้นแบบให้สวยและสมบูรณ์ตั้งแต่ครั้งแรก
---
เพราะต้นแบบแรกมักต้องแก้ ถ้าลงเวลาและเงินไปกับความสวยงามมากแล้วพบว่าแนวคิดใช้ไม่ได้ จะเสียทั้งหมด ควรทำให้ **พอทดสอบได้** ก่อน แล้วค่อยเก็บรายละเอียดเมื่อแน่ใจว่าแนวคิดใช้ได้จริง
:::

## เช็กลิสต์ระหว่างสร้าง
- ทำตามแผนขั้นตอนที่วางไว้หรือไม่
- ถ้าต้องเปลี่ยนวัสดุหรือแบบ **จดเหตุผลไว้** (ใช้ในรายงาน)
- ตั้งชื่อรุ่นต้นแบบ เช่น **รุ่น 1, รุ่น 2** และบันทึกว่าแต่ละรุ่นต่างกันอย่างไร
- ถ่ายภาพทุกขั้นตอนสำคัญ

:::think
กลุ่มหนึ่งตั้งใจใช้ไม้อัด แต่ร้านหมด จึงเปลี่ยนเป็นฟิวเจอร์บอร์ด ควรบันทึกอะไรบ้าง และการเปลี่ยนนี้อาจส่งผลอะไรต่อการทดสอบ
---
บันทึก: วันที่เปลี่ยน สาเหตุ (ร้านหมด) วัสดุใหม่ และผลที่คาดว่าจะเกิด
ผลที่อาจเกิด: ฟิวเจอร์บอร์ดเบากว่าแต่รับน้ำหนักได้น้อยกว่าและไม่ทนน้ำ ผลทดสอบความแข็งแรงอาจต่ำลง ต้องระบุไว้เพื่อให้คนอ่านรายงานเข้าใจว่าทำไมผลเป็นแบบนั้น
:::

## เมื่อประกอบแล้วไม่เป็นไปตามแผน
| อาการ | สาเหตุที่พบบ่อย | วิธีแก้ |
| --- | --- | --- |
| ชิ้นส่วนไม่พอดีกัน | วัดหรือตัดคลาดเคลื่อน | วัด 2 ครั้ง ตัด 1 ครั้ง ใช้แม่แบบช่วยตัด |
| โครงโยก ไม่มั่นคง | ข้อต่อหลวม ไม่มีค้ำยัน | เพิ่มค้ำยันแนวทแยง (รูปสามเหลี่ยมแข็งแรง) |
| กาวไม่ติด | ผิววัสดุมัน ใช้กาวผิดชนิด | ขัดผิวเล็กน้อย เลือกกาวให้ตรงวัสดุ |
| วงจรไม่ทำงาน | สายหลวม ต่อขั้วผิด | ตรวจทีละจุดตามแผนภาพวงจร |

:::doctor
ทำไมสะพานและเสาไฟฟ้าแรงสูงมีโครงเป็นรูปสามเหลี่ยมเต็มไปหมด? เพราะ **สามเหลี่ยมเปลี่ยนรูปไม่ได้** ถ้าไม่เปลี่ยนความยาวด้าน ต่างจากสี่เหลี่ยมที่บิดเป็นสี่เหลี่ยมด้านขนานได้ นี่คือความรู้คณิตศาสตร์ที่ช่วยให้โครงสร้างแข็งแรง
:::

:::think
โครงชั้นวางทรงสี่เหลี่ยมของเพื่อนโยกไปมา ควรเพิ่มชิ้นส่วนตรงไหน
---
เพิ่ม **ค้ำยันแนวทแยง** ที่มุมด้านข้างหรือด้านหลัง ทำให้เกิดรูปสามเหลี่ยม โครงจะหยุดโยกทันทีโดยใช้วัสดุเพิ่มเพียงเล็กน้อย
:::

## ถ่ายภาพต้นแบบให้ดี
- พื้นหลังเรียบ แสงพอ ไม่ย้อนแสง
- ถ่ายอย่างน้อย **2–3 มุม** (หน้า ข้าง ขณะใช้งาน)
- วางไม้บรรทัดหรือวัตถุที่รู้ขนาด (เช่น ปากกา) ข้าง ๆ ให้เห็นขนาดจริง
- ถ่ายคลิปสั้นตอนชิ้นงานทำงาน

## อัปโหลดภาพต้นแบบ
ส่งภาพในหน้างานของคาบนี้ พร้อมคำอธิบายสั้น ๆ ว่า **ส่วนไหนทำหน้าที่อะไร** และ **ต่างจากแบบร่างตรงไหน เพราะอะไร**
$md$),

(14, 'การทดสอบ ประเมินผล และปรับปรุงแก้ไข', $md$
## ทดสอบไปทำไม?
ชิ้นงานที่ "ดูดี" อาจใช้งานจริงไม่ได้ การทดสอบช่วยตอบคำถามว่า **แก้ปัญหาได้จริงไหม** และ **ดีพอตามเงื่อนไขในกรอบของปัญหาหรือยัง**

:::example
ก่อนวางขายรถยนต์รุ่นใหม่ บริษัทจะทดสอบชนด้วยหุ่นจำลองคน ขับในที่ร้อนจัดและหนาวจัด ส่วนแอปมือถือก็ทดสอบกับผู้ใช้กลุ่มเล็กก่อนเปิดให้ทุกคนใช้ ทุกเทคโนโลยีที่เราใช้ผ่านการทดสอบมาแล้วหลายรอบ
:::

## วางแผนการทดสอบ
1. **สิ่งที่จะทดสอบ** มาจากเงื่อนไขในกรอบของปัญหา เช่น รับน้ำหนัก กันแดด กางเสร็จเร็ว
2. **วิธีวัด** ใช้เครื่องมืออะไร หน่วยอะไร
3. **เกณฑ์ผ่าน** ตัวเลขที่ชัดเจน
4. **ทดสอบซ้ำ** อย่างน้อย 3 ครั้ง แล้วหาค่าเฉลี่ย

| สิ่งที่ทดสอบ | วิธีวัด | เกณฑ์ผ่าน |
| --- | --- | --- |
| กางเสร็จเร็ว | จับเวลาด้วยมือถือ | ไม่เกิน 5 นาที |
| กันแดดได้ | เทอร์โมมิเตอร์ใต้ร่ม vs กลางแดด | เย็นกว่าอย่างน้อย 5 °C |
| ยกคนเดียวได้ | ชั่งน้ำหนัก | ไม่เกิน 5 กก. |

## การทดสอบที่ยุติธรรม (ความรู้วิทยาศาสตร์)
ถ้าจะเปรียบเทียบผ้า 2 ชนิด ต้องให้ **ทุกอย่างเหมือนกัน ยกเว้นสิ่งที่ต้องการเปรียบเทียบ**
- วัดเวลาเดียวกัน ที่เดียวกัน
- เทอร์โมมิเตอร์ตัวเดียวกัน ความสูงเดียวกัน
- ผ้าขนาดเท่ากัน

:::think
กลุ่มหนึ่งวัดอุณหภูมิใต้ผ้าสีขาวตอน 9 โมง และใต้ผ้าสีเทาตอนเที่ยง แล้วสรุปว่า "ผ้าสีขาวเย็นกว่า" ข้อสรุปนี้เชื่อได้ไหม
---
**เชื่อไม่ได้** เพราะวัดคนละเวลา ตอนเที่ยงแดดแรงกว่า 9 โมงอยู่แล้ว อุณหภูมิที่ต่างกันอาจมาจากเวลา ไม่ใช่สีผ้า ต้องวัดพร้อมกันในตำแหน่งเดียวกันจึงจะยุติธรรม
:::

## บันทึกผลและใช้คณิตศาสตร์วิเคราะห์
| ครั้งที่ | อุณหภูมิกลางแดด (°C) | ใต้ร่มรุ่น 1 (°C) | ใต้ร่มรุ่น 2 (°C) |
| --- | --- | --- | --- |
| 1 | 38 | 35 | 32 |
| 2 | 39 | 36 | 33 |
| 3 | 37 | 34 | 31 |

:::think
1. หาค่าเฉลี่ยอุณหภูมิกลางแดด ใต้ร่มรุ่น 1 และใต้ร่มรุ่น 2
2. รุ่นไหนผ่านเกณฑ์ "เย็นกว่ากลางแดดอย่างน้อย 5 °C"
---
1. กลางแดด (38 + 39 + 37) ÷ 3 = **38 °C** · รุ่น 1 (35 + 36 + 34) ÷ 3 = **35 °C** · รุ่น 2 (32 + 33 + 31) ÷ 3 = **32 °C**
2. รุ่น 1 เย็นกว่า 3 °C → **ไม่ผ่าน** · รุ่น 2 เย็นกว่า 6 °C → **ผ่าน**

การปรับปรุงจากรุ่น 1 เป็นรุ่น 2 ทำให้เย็นลงอีก 3 °C ข้อมูลตัวเลขแบบนี้ทำให้ผลงานน่าเชื่อถือกว่าการบอกว่า "เย็นขึ้น"
:::

## หาสาเหตุด้วย "ทำไม 5 ครั้ง"
เมื่อชิ้นงานล้มเหลว อย่าแก้ที่อาการ ให้ถาม **"ทำไม"** ไปเรื่อย ๆ จนเจอต้นเหตุ

:::example
**ปัญหา:** ร่มล้มเมื่อมีลม
1. ทำไมล้ม? → ฐานเบาเกินไป
2. ทำไมฐานเบา? → ใช้ฐานพลาสติกกลวง
3. ทำไมใช้ฐานกลวง? → อยากให้ยกง่าย
4. ทำไมต้องยกง่าย? → ป้าต้องยกเก็บคนเดียวทุกวัน
**ต้นเหตุ:** ต้องการทั้ง "เบา" และ "ไม่ล้ม" → **ทางแก้:** ฐานกลวงที่เติมน้ำได้หน้างาน แล้วเทน้ำออกตอนเก็บ ได้ทั้งหนักเวลาใช้และเบาเวลายก
:::

:::think
ถ้ากลุ่มแก้ปัญหาร่มล้มด้วยการ "เอาก้อนอิฐมาทับฐาน" จะขัดกับเงื่อนไขข้อไหน
---
ขัดกับเงื่อนไข "ยกเก็บคนเดียวได้ น้ำหนักไม่เกิน 5 กก." เพราะต้องขนอิฐไปด้วยทุกวัน ทางแก้ที่ดีต้องแก้ปัญหาโดย **ไม่สร้างปัญหาใหม่** ให้ผู้ใช้
:::

## ปรับปรุงแล้วทดสอบซ้ำ
**ระบุส่วนที่บกพร่อง → หาสาเหตุ → เสนอวิธีแก้ → แก้ไข → ทดสอบซ้ำ → เปรียบเทียบผลก่อน-หลัง**

:::doctor
บันทึกผลทุกครั้ง **แม้ผลจะไม่ผ่าน** ห้ามแก้ตัวเลขให้ดูดี ผลที่ไม่ผ่านคือข้อมูลสำคัญที่บอกเราว่าต้องปรับตรงไหน นักวิทยาศาสตร์และวิศวกรมืออาชีพต่างเรียนรู้จากผลที่ล้มเหลว
:::
$md$),

(15, 'การเขียนรายงานโครงงาน', $md$
## รายงานเขียนให้ใครอ่าน?
รายงานช่วยให้ **คนที่ไม่ได้อยู่ในกลุ่ม** เข้าใจว่าเราแก้ปัญหาอะไร อย่างไร และได้ผลแค่ไหน รวมถึงทำตามหรือพัฒนาต่อได้ ผู้อ่านอาจเป็นครู เพื่อนรุ่นน้อง กรรมการประกวด หรือคนในชุมชนที่จะนำไปใช้

## องค์ประกอบของรายงาน
1. **ปก** ชื่อโครงงาน ผู้จัดทำ ชั้น/ห้อง ครูที่ปรึกษา
2. **บทคัดย่อ** สรุปทั้งโครงงานใน 1 ย่อหน้า
3. **กิตติกรรมประกาศ** ขอบคุณผู้ช่วยเหลือ
4. **สารบัญ**
5. **บทนำ** ที่มาและความสำคัญ ปัญหา วัตถุประสงค์ ขอบเขต
6. **ข้อมูลและแนวคิดที่เกี่ยวข้อง** สิ่งที่ค้นคว้า แนวคิดที่เปรียบเทียบ
7. **วิธีดำเนินงาน** วัสดุอุปกรณ์ ขั้นตอน ภาพร่าง
8. **ผลการดำเนินงาน** ผลการทดสอบ ตาราง กราฟ
9. **สรุป อภิปรายผล และข้อเสนอแนะ**
10. **บรรณานุกรม**
11. **ภาคผนวก** ภาพเพิ่มเติม แบบสอบถาม บันทึกความก้าวหน้า

:::think
ถ้าคนอ่านมีเวลาอ่านแค่ 1 นาที เขาควรอ่านส่วนไหน และส่วนนั้นต้องมีอะไรบ้าง
---
**บทคัดย่อ** ต้องบอกให้ครบใน 1 ย่อหน้าว่า ปัญหาคืออะไร ทำอะไร ทดสอบอย่างไร ได้ผลเท่าไร (มีตัวเลข) และสรุปว่าแก้ปัญหาได้หรือไม่ จึงควรเขียนบทคัดย่อ **เป็นส่วนสุดท้าย** หลังรู้ผลครบแล้ว
:::

## เขียนให้ชัด: เปรียบเทียบ
| ❌ เขียนกว้าง ๆ | ✅ เขียนชัดเจน |
| --- | --- |
| ร่มของเราเย็นมาก | ใต้ร่มรุ่น 2 อุณหภูมิเฉลี่ย 32 °C ต่ำกว่ากลางแดด 6 °C |
| ทำไม่นานก็เสร็จ | ใช้เวลาสร้าง 3 คาบ (6 ชั่วโมง) |
| ป้าชอบมาก | ป้าแดงให้คะแนนความพึงพอใจ 5 จาก 5 และใช้ต่อเนื่อง 4 สัปดาห์ |
| มีปัญหานิดหน่อย | โครงโยกเมื่อลมแรง แก้โดยเพิ่มค้ำยันแนวทแยง 2 ชิ้น |

:::think
ปรับประโยคนี้ให้ชัดเจนขึ้น: "เราทดสอบหลายรอบ ผลออกมาดีขึ้นเรื่อย ๆ"
---
ตัวอย่าง: "ทดสอบรุ่นละ 3 ครั้ง รวม 2 รุ่น รุ่น 1 ลดอุณหภูมิได้เฉลี่ย 3 °C ส่วนรุ่น 2 ซึ่งเปลี่ยนเป็นผ้าสะท้อนแสง ลดได้เฉลี่ย 6 °C ผ่านเกณฑ์ที่ตั้งไว้ 5 °C"
บอก **จำนวนครั้ง ตัวเลข สิ่งที่เปลี่ยน และเกณฑ์** ครบ
:::

## ตาราง กราฟ และภาพ
- ทุกตาราง ภาพ และกราฟต้องมี **ชื่อและเลขลำดับ** เช่น "ตารางที่ 1 ผลการวัดอุณหภูมิ"
- กราฟแท่งเหมาะกับเปรียบเทียบหลายรุ่น กราฟเส้นเหมาะกับการเปลี่ยนแปลงตามเวลา
- อ้างถึงในเนื้อหาด้วย เช่น "จากตารางที่ 1 พบว่า…"

## อ้างอิงแหล่งข้อมูล
ทุกข้อมูลที่ไม่ได้คิดหรือวัดเอง ต้องอ้างอิงใน **บรรณานุกรม**

:::example
**รูปแบบอย่างง่าย**
- เว็บไซต์: ชื่อผู้เขียน/หน่วยงาน. (ปี). *ชื่อบทความ*. ชื่อเว็บไซต์. ลิงก์
- หนังสือ: ชื่อผู้แต่ง. (ปี). *ชื่อหนังสือ*. สำนักพิมพ์.
- สัมภาษณ์: ชื่อผู้ให้สัมภาษณ์. (วันที่). สัมภาษณ์โดย ชื่อผู้สัมภาษณ์.
:::

## ใช้ AI ช่วยเขียนอย่างซื่อสัตย์
AI ช่วยได้ เช่น ตรวจคำผิด แนะนำโครงเรื่อง อธิบายศัพท์ แต่
- **ห้ามให้ AI เขียนแทนทั้งหมด** แล้วส่งเป็นงานตัวเอง
- **ข้อมูลและตัวเลขต้องมาจากการทดสอบจริงของกลุ่ม** AI ไม่รู้ผลการทดลองของเรา
- **ตรวจทุกข้อเท็จจริง** ที่ AI ให้มา
- **ระบุไว้ในรายงาน** ว่าใช้ AI ช่วยส่วนไหน

:::think
เพื่อนให้ AI เขียน "ผลการทดสอบ" ทั้งบท ออกมาเป็นตัวเลขสวยงาม แต่กลุ่มยังไม่ได้ทดสอบจริง ผิดอย่างไร
---
เป็นการ **สร้างข้อมูลเท็จ** ซึ่งผิดจริยธรรมร้ายแรง ผู้อ่านอาจนำชิ้นงานไปใช้โดยเชื่อว่าได้ผลจริง และกลุ่มเองไม่ได้เรียนรู้อะไรจากการทดสอบเลย ผลจริงที่ไม่สวยงามมีค่ากว่าผลปลอมที่สวยงามเสมอ
:::

:::tip
เขียนรายงานจาก **บันทึกความก้าวหน้า** ที่ทำทุกคาบ จะง่ายกว่าเริ่มจากหน้ากระดาษว่างมาก
:::
$md$),

(16, 'การนำเสนองาน', $md$
## นำเสนอได้หลายรูปแบบ
| รูปแบบ | จุดเด่น | ข้อควรระวัง |
| --- | --- | --- |
| สไลด์ประกอบการพูด | จัดลำดับเรื่องได้ดี | อย่าอ่านสไลด์ทุกคำ |
| โปสเตอร์ | สรุปในแผ่นเดียว คนเดินดูได้ | ตัวหนังสือต้องใหญ่พอ |
| คลิปวิดีโอสั้น | ดูซ้ำได้ แชร์ง่าย | ต้องตัดต่อให้กระชับ |
| สาธิตจริง | เห็นผลงานทำงานจริง | ซ้อมก่อน เตรียมแผนสำรองถ้าเครื่องไม่ทำงาน |

:::example
**คลิปสั้น 60 วินาที** เป็นรูปแบบที่นิยมมากในยุคนี้ ผู้ประกอบการรุ่นใหม่ใช้เล่าสินค้าในโซเชียลมีเดีย โครงสร้างที่ได้ผล: 5 วินาทีแรกเปิดด้วยปัญหาที่คนดูรู้สึกได้ → แสดงชิ้นงานแก้ปัญหา → โชว์ผลก่อน-หลัง → ปิดด้วยข้อความชวนจำ
:::

## โครงเรื่องการนำเสนอ (5–7 นาที)
1. **เปิดเรื่องด้วยปัญหา** เล่าเรื่องคนจริงที่เจอปัญหา (30 วินาที)
2. **กรอบของปัญหา** เงื่อนไขที่ต้องทำให้ได้ (30 วินาที)
3. **แนวคิดที่พิจารณา** และเหตุผลที่เลือก (1 นาที)
4. **การออกแบบและสร้าง** ภาพร่าง ภาพขั้นตอน (1–2 นาที)
5. **ผลการทดสอบและการปรับปรุง** ตัวเลขก่อน-หลัง (1–2 นาที)
6. **สรุปและสิ่งที่จะพัฒนาต่อ** (30 วินาที)

:::think
ประโยคเปิดแบบไหนน่าฟังกว่ากัน
ก. "สวัสดีครับ วันนี้กลุ่มผมจะมานำเสนอโครงงานที่บังแดดครับ"
ข. "ทุกเช้าวันเสาร์ ป้าแดงต้องลดราคาผักเพราะผักเหี่ยวกลางแดด วันนี้เราจะเล่าว่าเราช่วยป้าอย่างไร"
---
**ข.** น่าฟังกว่า เพราะเริ่มจาก **คนจริงและปัญหาจริง** ผู้ฟังรู้สึกเห็นใจและอยากรู้ต่อ แบบ ก. ถูกต้องแต่ไม่ดึงดูด
:::

## สไลด์ที่ดี
- สไลด์ละ **1 ประเด็นหลัก**
- ข้อความน้อย ภาพเยอะ ตัวอักษรใหญ่พอให้คนหลังห้องอ่านได้
- ใช้ **ตัวเลขจากการทดสอบ** แสดงเป็นกราฟ
- สีอ่านง่าย ไม่ใช้พื้นหลังลายเยอะ

:::think
สไลด์หนึ่งมีข้อความ 12 บรรทัดเกี่ยวกับวิธีสร้างชิ้นงาน ควรปรับอย่างไร
---
แบ่งเป็น 2–3 สไลด์ หรือเปลี่ยนเป็น **ภาพขั้นตอน 4 ภาพ + คำบรรยายสั้น ๆ** แล้วให้ผู้นำเสนอเป็นคนเล่ารายละเอียดด้วยคำพูด ผู้ฟังจะฟังเราแทนที่จะก้มอ่านสไลด์
:::

## เทคนิคพูดให้น่าฟัง
- สบตาผู้ฟัง พูดดัง ชัด ไม่เร็วเกิน
- ซ้อมพร้อมจับเวลาอย่างน้อย 2 รอบ
- แบ่งหน้าที่พูดในกลุ่มให้ทุกคนมีส่วนร่วม
- เตรียม **คำถามที่น่าจะถูกถาม** และคำตอบไว้ล่วงหน้า

## ตอบคำถามอย่างมืออาชีพ
| สถานการณ์ | วิธีตอบ |
| --- | --- |
| รู้คำตอบ | ตอบตรงประเด็น อ้างข้อมูลหรือผลทดสอบ |
| ไม่รู้คำตอบ | "ประเด็นนี้เรายังไม่ได้ทดสอบ เป็นข้อเสนอแนะที่ดีสำหรับรุ่นถัดไป" |
| ถูกวิจารณ์ | ขอบคุณ จดไว้ ไม่โต้เถียง |

:::think
กรรมการถามว่า "ถ้าฝนตก ร่มนี้ใช้ได้ไหม" แต่กลุ่มไม่เคยทดสอบตอนฝนตก ควรตอบอย่างไร
---
ตอบตามจริงว่ายังไม่ได้ทดสอบกับฝน บอกสิ่งที่รู้ เช่น ผ้าใบที่ใช้กันน้ำได้แต่โครงอาจต้องเสริม แล้วเสนอว่าจะทดสอบเพิ่มในรุ่นถัดไป **ความซื่อสัตย์ดีกว่าการเดาคำตอบ**
:::

## ฟังเพื่อนนำเสนอก็เป็นการเรียนรู้
ใช้เกณฑ์นี้ให้ข้อเสนอแนะเพื่อน
- **ชอบ** 1 อย่าง (บอกเจาะจง)
- **สงสัย** 1 คำถาม
- **เสนอ** 1 แนวทางพัฒนา

:::doctor
การให้ข้อเสนอแนะที่ดีต้อง **เจาะจงและสร้างสรรค์** เช่น "ชอบที่มีกราฟก่อน-หลังชัดเจน" ดีกว่า "ดีมากครับ" และ "ลองเพิ่มค้ำยันด้านหลังไหม" ดีกว่า "ยังไม่แข็งแรง"
:::

:::tip
หลังนำเสนอ จะมีแบบทดสอบท้ายหน่วยที่ 2 และ Boss Battle หน่วย 2 ให้ทบทวน
:::
$md$),

(17, 'การเพิ่มมูลค่าเทคโนโลยี', $md$
## มูลค่าเพิ่มคืออะไร
**มูลค่าเพิ่ม** คือการทำให้ผลิตภัณฑ์หรือเทคโนโลยีมีคุณค่าในสายตาผู้ใช้มากขึ้น จนยอมจ่ายแพงขึ้นหรือเลือกใช้มากขึ้น

## 5 แนวทางเพิ่มมูลค่า
| แนวทาง | ตัวอย่าง |
| --- | --- |
| ออกแบบรูปลักษณ์ | เปลี่ยนสีและลวดลายผ้าทอให้ทันสมัย |
| เพิ่มฟังก์ชัน | กระติกน้ำที่บอกอุณหภูมิได้ |
| เปลี่ยนวัสดุ | ใช้วัสดุธรรมชาติย่อยสลายได้ |
| บรรจุภัณฑ์ | กล่องข้าวเกรียบที่ปิดซ้ำได้ เก็บความกรอบ |
| การตลาด / เล่าเรื่องแบรนด์ | เล่าเรื่องชุมชนและภูมิปัญญาที่อยู่เบื้องหลังสินค้า |

## สิ่งที่ต้องคำนึง
- ผู้ใช้ต้องการอะไรจริง ๆ
- ต้นทุนที่เพิ่มคุ้มกับราคาขายที่เพิ่มหรือไม่
- ผลต่อสิ่งแวดล้อม
- มาตรฐานผลิตภัณฑ์ เช่น มาตรฐานผลิตภัณฑ์ชุมชน (มผช.)

:::doctor
มูลค่าที่เพิ่มขึ้น = ราคาขายใหม่ − ราคาขายเดิม แต่กำไรจริงต้องหักต้นทุนที่เพิ่มขึ้นด้วย อย่าลืมคิดเลขก่อนตัดสินใจลงทุนนะ!
:::
$md$),

(18, 'เปิดโลกทรัพย์สินทางปัญญา', $md$
## ทรัพย์สินทางปัญญาคืออะไร
ผลงานที่เกิดจาก **ความคิดสร้างสรรค์** ของมนุษย์ กฎหมายคุ้มครองให้เจ้าของมีสิทธิ์ในผลงานนั้น ในประเทศไทยดูแลโดย **กรมทรัพย์สินทางปัญญา**

## ประเภทต่าง ๆ
| ประเภท | คุ้มครองอะไร | ตัวอย่าง |
| --- | --- | --- |
| ลิขสิทธิ์ | งานสร้างสรรค์ เช่น หนังสือ เพลง ภาพ โปรแกรมคอมพิวเตอร์ | นิยาย เพลง เกม |
| สิทธิบัตรการประดิษฐ์ | สิ่งประดิษฐ์ใหม่ที่มีขั้นการประดิษฐ์สูงขึ้น | กลไกใหม่ของเครื่องจักร |
| สิทธิบัตรการออกแบบผลิตภัณฑ์ | รูปร่าง ลวดลาย สีของผลิตภัณฑ์ | รูปทรงขวดน้ำแบบใหม่ |
| อนุสิทธิบัตร | การประดิษฐ์ที่ไม่ซับซ้อนมาก เป็นการปรับปรุงเล็กน้อย | ด้ามจับกระทะแบบพับได้ |
| เครื่องหมายการค้า | ชื่อ โลโก้ สัญลักษณ์ ที่ใช้แยกสินค้า/บริการ | โลโก้แบรนด์ |
| ความลับทางการค้า | ข้อมูลที่มีมูลค่าเพราะเป็นความลับ | สูตรน้ำจิ้มของร้าน |
| สิ่งบ่งชี้ทางภูมิศาสตร์ (GI) | ชื่อสินค้าที่คุณภาพมาจากแหล่งผลิตเฉพาะถิ่น | ข้าวหอมมะลิทุ่งกุลาร้องไห้ |

:::doctor
ลิขสิทธิ์เกิดขึ้น **ทันที** ที่สร้างผลงาน ไม่ต้องจดทะเบียน ส่วนสิทธิบัตร อนุสิทธิบัตร และเครื่องหมายการค้าต้อง **ยื่นจดทะเบียน** จึงจะได้รับความคุ้มครอง
:::

## เคารพทรัพย์สินทางปัญญา
- อ้างอิงแหล่งที่มาทุกครั้ง
- ขออนุญาตเจ้าของก่อนนำไปใช้ โดยเฉพาะเชิงพาณิชย์
- ใช้สื่อที่เปิดให้ใช้ เช่น Creative Commons หรือคลังภาพฟรีที่ระบุเงื่อนไข
- ไม่ดาวน์โหลดหรือเผยแพร่ของละเมิดลิขสิทธิ์

:::tip
ระยะเวลาคุ้มครองแตกต่างกันในแต่ละประเภท ครูจะสรุปตัวเลขที่เป็นปัจจุบันให้ในชั่วโมงเรียน (ตรวจสอบได้จากเว็บไซต์กรมทรัพย์สินทางปัญญา)
:::
$md$),

(19, 'เพิ่มมูลค่าผลงานตนเอง', $md$
## กิจกรรมท้ายบท
นำชิ้นงานจากโครงงานหน่วยที่ 2 มาวางแผน **เพิ่มมูลค่า** โดยตอบคำถาม

1. ผู้ใช้กลุ่มเป้าหมายคือใคร ต้องการอะไร
2. จะเพิ่มมูลค่าด้านใด (ออกแบบ ฟังก์ชัน วัสดุ บรรจุภัณฑ์ การตลาด) เพราะอะไร
3. ร่างภาพผลงานหลังปรับปรุง และออกแบบโลโก้หรือชื่อแบรนด์
4. ประมาณต้นทุนที่เพิ่ม และราคาที่ควรขาย
5. ผลงานของเราได้รับความคุ้มครองทรัพย์สินทางปัญญาประเภทใด และเราใช้ผลงานของใครบ้างที่ต้องอ้างอิง

## เกณฑ์การให้คะแนน (2 คะแนน)
- แนวทางเพิ่มมูลค่าเหมาะสมกับผู้ใช้ มีเหตุผล (1 คะแนน)
- ระบุทรัพย์สินทางปัญญาได้ถูกต้อง อ้างอิงครบ (1 คะแนน)

:::doctor
โลโก้หรือชื่อแบรนด์ที่เราคิดเอง หากนำไปใช้ขายจริงสามารถยื่นจดเครื่องหมายการค้าได้ แต่ต้องตรวจก่อนว่าไม่ซ้ำหรือคล้ายของคนอื่น
:::
$md$),

(20, 'ทบทวนทุกหน่วยและสอบปลายภาค', $md$
## Final Quest
ด่านต่อเนื่อง 3 ด่าน หน่วยละ 1 ด่าน ใช้ทบทวนก่อนสอบปลายภาค

## ขอบเขตการสอบปลายภาค
ทุกหน่วย: เทคโนโลยีเปลี่ยนโลก · เทคโนโลยีแก้ปัญหา · เทคโนโลยีเพิ่มมูลค่า

## สอบหลังเรียน
ใช้ข้อสอบชุดเดียวกับสอบก่อนเรียน (คาบที่ 1) เพื่อดูว่าเราพัฒนาขึ้นเท่าไร

:::doctor
ขอบคุณที่ตั้งใจเรียนตลอดเทอม! ทักษะการระบุปัญหา ออกแบบ ทดสอบ และปรับปรุง ใช้ได้กับทุกเรื่องในชีวิต ไม่ใช่แค่วิชานี้
:::
$md$)
) as v(no, title, md)
join public.class_sessions cs on cs.session_no = v.no
where not exists (select 1 from public.lessons l where l.session_no = v.no);

-- ---------- E. งาน / รายการคะแนน ----------
-- งานรายคาบรวม 30 · โครงงาน 15 · ทดสอบท้ายหน่วย 15 · กลางภาค 15 · ปลายภาค 15
-- กำหนดส่ง (due_at) ปล่อยว่างไว้ให้ครูตั้งเองในหน้าแอดมิน
insert into public.assignments (session_no, unit_id, title, instructions_md, type, max_score, category, rubric, config, sort_order)
select v.no, cs.unit_id, v.title, v.md, v.type, v.max, v.cat, v.rubric::jsonb, v.config::jsonb, v.ord
from (values
  (1, 'ใบงาน IPO ของอุปกรณ์รอบตัว',
   'เลือกอุปกรณ์หรือสถานการณ์รอบตัว 3 อย่าง (เช่น ตู้ ATM, สแกนจ่ายเงินที่โรงอาหาร, สั่งงานลำโพงอัจฉริยะด้วยเสียง) แล้ววิเคราะห์ว่าแต่ละขั้น Input → Process → Output เกิดอะไรขึ้น และใช้อุปกรณ์ใด',
   'table', 0, 'work', '[]',
   '{"columns":["อุปกรณ์ / สถานการณ์","Input (รับอะไร ผ่านอุปกรณ์ใด)","Process (ประมวลผลอะไร)","Output (แสดงผลอะไร ผ่านอุปกรณ์ใด)"],"rows":3}', 1),
  (2, 'กิจกรรม 1.1 ไทม์ไลน์เทคโนโลยี',
   'เลือกเทคโนโลยีการสื่อสาร 1 อย่าง แล้วเล่าการเปลี่ยนแปลง **อดีต → ปัจจุบัน → อนาคต** พร้อมบอกปัจจัยที่ทำให้เปลี่ยนในแต่ละช่วง (ทำตาม 3 ขั้นด้านล่าง ไม่แน่ใจกด "ดูตัวอย่าง" ได้ · กรอกครบทุกช่องจึงส่งได้)',
   'table', 3, 'work',
   '[{"criterion":"ระบุลักษณะเทคโนโลยีแต่ละช่วงได้ถูกต้อง","points":1},{"criterion":"วิเคราะห์ปัจจัยการเปลี่ยนแปลงได้สมเหตุสมผล","points":1},{"criterion":"คาดการณ์อนาคตได้มีเหตุผล","points":1}]',
   '{"columns": ["ช่วงเวลา", "ลักษณะเทคโนโลยี", "ปัจจัยที่ทำให้เปลี่ยน"], "rows": 3, "rowLabels": ["🕰️ อดีต", "📱 ปัจจุบัน", "🚀 อนาคต"], "hints": ["", "ช่วงนี้ใช้อะไร หน้าตาแบบไหน ทำอะไรได้ (ช่องอนาคต = คาดว่าจะเป็นอย่างไร)", "แตะคำปัจจัยด้านล่าง แล้วอธิบายสั้น ๆ ว่าทำไม เช่น คนอยาก… / มีความรู้เรื่อง…"], "chips": [[], [], ["ความต้องการของมนุษย์", "ความรู้วิทยาศาสตร์", "คณิตศาสตร์", "เศรษฐกิจ", "สังคม", "นโยบายรัฐ"]], "steps": ["เลือกเทคโนโลยีการสื่อสาร 1 อย่าง", "เขียนลักษณะของเทคโนโลยีแต่ละช่วง อดีต → ปัจจุบัน → อนาคต", "บอกปัจจัยที่ทำให้เปลี่ยน (แตะคำปัจจัยช่วยได้) แล้วอธิบายสั้น ๆ"], "topic": {"label": "เทคโนโลยีการสื่อสารที่เลือก", "hint": "พิมพ์เอง หรือแตะเลือกด้านล่าง", "choices": ["📞 โทรศัพท์", "✉️ การส่งข้อความ", "📺 การดูวิดีโอ/ทีวี", "📷 การถ่ายและแชร์รูป", "💸 การโอน/จ่ายเงิน", "🎮 การเล่นเกมกับเพื่อน"]}, "example": {"topic": "🗺️ การดูแผนที่และนำทาง", "rows": [["🕰️ อดีต", "แผนที่กระดาษ ต้องถามทางคนแถวนั้น ไม่รู้ว่ารถติดตรงไหน", "ยังไม่มีอินเทอร์เน็ตบนมือถือ"], ["📱 ปัจจุบัน", "แอปนำทางบนมือถือ บอกเส้นทางและรถติดแบบสด", "ความรู้วิทยาศาสตร์: GPS + เน็ต 4G/5G · ความต้องการของมนุษย์: อยากไปถึงเร็ว"], ["🚀 อนาคต", "รถไร้คนขับพาไปเอง คุยกับไฟจราจรและรถคันอื่นได้", "ความรู้วิทยาศาสตร์: 5G หน่วงต่ำ + AI · สังคม: ลดอุบัติเหตุ"]]}}', 1),
  (3, 'กิจกรรม 1.2 ยากแค่ไหนกว่าจะได้ใช้รถยนต์',
   'เลือกรถ 2 ประเภทมาเปรียบเทียบ ด้าน **แหล่งพลังงาน ข้อดี ข้อจำกัด** และ **คำนวณค่าพลังงานต่อ 100 กิโลเมตร** อย่างง่าย (ทำตาม 3 ขั้นด้านล่าง ไม่แน่ใจกด "ดูตัวอย่าง" ได้ · กรอกครบทุกช่องจึงส่งได้)',
   'table', 3, 'work',
   '[{"criterion":"เปรียบเทียบได้ถูกต้องครบทุกหัวข้อ","points":2},{"criterion":"คำนวณค่าใช้จ่ายได้ถูกต้อง","points":1}]',
   '{"columns": ["หัวข้อ", "ประเภทที่ 1", "ประเภทที่ 2"], "rows": 4, "rowLabels": ["⚡ แหล่งพลังงาน", "👍 ข้อดี", "⚠️ ข้อจำกัด", "💰 ค่าพลังงานต่อ 100 กม. (แสดงวิธีคิด)"], "hints": ["", "รถคันแรกในคู่ที่เลือก เช่น ใช้… / ข้อดีคือ… / ค่าพลังงาน = … × … = … บาท", "รถคันที่สองในคู่ที่เลือก เช่น ใช้… / ข้อจำกัดคือ… / ค่าพลังงาน = … × … = … บาท"], "chips": [[], ["เครื่องยนต์ + มอเตอร์", "แบตเตอรี่ + มอเตอร์", "ไฮโดรเจน", "ไม่มีไอเสีย", "ประหยัดน้ำมัน", "ชาร์จนาน", "สถานีชาร์จน้อย", "ราคารถสูง", "kWh × ค่าไฟ", "ลิตร × ราคาน้ำมัน"], ["เครื่องยนต์ + มอเตอร์", "แบตเตอรี่ + มอเตอร์", "ไฮโดรเจน", "ไม่มีไอเสีย", "ประหยัดน้ำมัน", "ชาร์จนาน", "สถานีชาร์จน้อย", "ราคารถสูง", "kWh × ค่าไฟ", "ลิตร × ราคาน้ำมัน"]], "steps": ["เลือกรถ 2 ประเภทที่จะเปรียบเทียบ (ประเภทที่ 1 กับ ประเภทที่ 2)", "เขียนแหล่งพลังงาน ข้อดี และข้อจำกัดของแต่ละประเภท (แตะคำช่วยได้)", "คำนวณค่าพลังงานต่อ 100 กม. ใช้ค่าไฟ 5 บาท/kWh น้ำมัน 38 บาท/ลิตร แสดงวิธีคิด"], "topic": {"label": "คู่รถที่เลือกเปรียบเทียบ (ประเภทที่ 1 กับ ประเภทที่ 2)", "hint": "พิมพ์เอง หรือแตะเลือกด้านล่าง", "choices": ["⛽🔋 HEV กับ 🔋 BEV", "🔌⛽ PHEV กับ 🔋 BEV", "⛽🔋 HEV กับ 🔌⛽ PHEV", "🔋 BEV กับ 💧 FCEV", "⛽ รถน้ำมัน กับ 🔋 BEV"]}, "example": {"topic": "🛵 มอเตอร์ไซค์น้ำมัน กับ มอเตอร์ไซค์ไฟฟ้า", "rows": [["⚡ แหล่งพลังงาน", "น้ำมันเบนซิน เครื่องยนต์หมุนล้อ", "แบตเตอรี่ + มอเตอร์ ชาร์จหรือสลับแบตที่ตู้"], ["👍 ข้อดี", "เติมน้ำมันไม่กี่นาที ปั๊มมีทุกที่", "เงียบ ไม่มีควัน ค่าพลังงานถูก"], ["⚠️ ข้อจำกัด", "มีควันและเสียงดัง ค่าน้ำมันแพงกว่า", "วิ่งได้ระยะสั้นกว่า ต้องหาที่ชาร์จหรือตู้สลับแบต"], ["💰 ค่าพลังงานต่อ 100 กม. (แสดงวิธีคิด)", "วิ่งได้ 40 กม./ลิตร → 100 ÷ 40 = 2.5 ลิตร × 38 = 95 บาท", "ใช้ไฟ 3 kWh × 5 บาท = 15 บาท"]]}}', 1),
  (4, 'ใบงานวิเคราะห์ระบบส่งของ',
   'เลือกบริการส่งของ 1 แบบ วิเคราะห์ **5 ขั้นตอน** ตั้งแต่รับคำสั่งซื้อจนถึงผู้รับ ระบุ **เทคโนโลยีที่ใช้และประโยชน์** ในแต่ละขั้น แล้ว **เสนอจุดที่ควรปรับปรุง** 1 อย่าง (ทำตาม 3 ขั้นด้านล่าง ไม่แน่ใจกด "ดูตัวอย่าง" ได้ · กรอกครบทุกช่องจึงส่งได้)',
   'table', 3, 'work',
   '[{"criterion":"ระบุขั้นตอนได้ครบ","points":1},{"criterion":"ระบุเทคโนโลยีได้ถูกต้องเหมาะสม","points":1},{"criterion":"เสนอแนวทางปรับปรุงได้","points":1}]',
   '{"columns":["ขั้นตอน","เทคโนโลยีที่ใช้","ประโยชน์"],"rows":6,"rowLabels":["🛒 1. รับคำสั่งซื้อ","🏬 2. คลังสินค้า / แพ็ก","🔀 3. คัดแยก","🚚 4. ขนส่ง","🛵 5. ส่งถึงผู้รับ","💡 จุดที่ควรปรับปรุง"],"hints":["","ขั้นนี้ใช้เทคโนโลยีอะไร เช่น ใช้… สแกน… (แถวสุดท้าย = เทคโนโลยี/วิธีใหม่ที่จะเพิ่ม)","ช่วยให้ถูกต้อง เร็วขึ้น หรือถูกลงอย่างไร (แถวสุดท้าย = แก้ปัญหาอะไร)"],"chips":[[],["แอปสั่งซื้อ","จ่ายเงินออนไลน์","WMS","หุ่นยนต์ขนชั้นวาง","Barcode","QR Code","RFID","GPS","สายพานคัดแยก","ห้องเย็น IoT","ตู้รับพัสดุ","โดรนส่งของ","AI จัดเส้นทาง"],["ถูกสินค้า","ถูกจำนวน","ถูกสภาพ","ถูกสถานที่","ถูกเวลา","ถูกต้นทุน","ติดตามได้เรียลไทม์","ลดงานคน","ลดขยะ / มลพิษ"]],"steps":["เลือกบริการส่งของ 1 แบบที่จะวิเคราะห์","เขียนเทคโนโลยีที่ใช้ในแต่ละขั้น และประโยชน์ที่ได้ (แตะคำช่วยได้)","แถวสุดท้าย: เสนอจุดที่ควรปรับปรุง 1 อย่าง ด้วยเทคโนโลยีหรือวิธีใหม่"],"topic":{"label":"บริการส่งของที่เลือกวิเคราะห์","hint":"พิมพ์เอง หรือแตะเลือกด้านล่าง","choices":["📦 ส่งพัสดุสั่งซื้อออนไลน์","🍔 ส่งอาหารเดลิเวอรี","🥬 ส่งของสดจากซูเปอร์มาร์เก็ต","💊 ส่งยาจากโรงพยาบาลถึงบ้าน","📮 ส่ง EMS ทางไปรษณีย์"]},"example":{"topic":"🌸 ส่งช่อดอกไม้วันเกิดให้เพื่อน","rows":[["🛒 1. รับคำสั่งซื้อ","สั่งผ่านแอปร้านดอกไม้ จ่ายด้วย QR Code","ร้านรู้ทันทีว่าต้องจัดช่อแบบไหน ส่งวันไหน (ถูกสินค้า ถูกเวลา)"],["🏬 2. คลังสินค้า / แพ็ก","ห้องเย็นเก็บดอกไม้ + พิมพ์ใบปะหน้ามีบาร์โค้ด","ดอกไม้สดไม่เหี่ยว (ถูกสภาพ)"],["🔀 3. คัดแยก","สแกนบาร์โค้ดแยกตามเขตที่จะส่ง","ไรเดอร์ได้ช่อที่อยู่เส้นทางเดียวกัน (ถูกสถานที่)"],["🚚 4. ขนส่ง","รถตู้เย็น + GPS","ร้านและผู้ส่งดูตำแหน่งรถได้ (ติดตามได้เรียลไทม์)"],["🛵 5. ส่งถึงผู้รับ","แอปแจ้งเตือนก่อนถึง + ถ่ายรูปยืนยัน","เพื่อนรู้ว่าของกำลังมา มีหลักฐานการส่ง"],["💡 จุดที่ควรปรับปรุง","AI จัดเส้นทางส่งหลายบ้านในรอบเดียว","ไม่ต้องวิ่งรถซ้ำ ลดค่าส่งและมลพิษ (ถูกต้นทุน)"]]}}', 1),
  (5, 'ใบงาน: นักสืบเทคโนโลยีในจานโปรด',
   'ทำคนเดียว: เลือก **อาหารจานโปรด** ของเรา 1 จาน แล้วออกภารกิจนักสืบ 6 ด่าน ตามหาเทคโนโลยีตั้งแต่ **ต้นทางวัตถุดิบจนถึงมือเรา** ย้อนเวลาดูว่าเทคโนโลยี 1 อย่าง **เปลี่ยนไปเพราะอะไร** แล้วเป็น **ที่ปรึกษาให้ร้านป้าศรี** (ทำทีละภารกิจ กรอกครบจึงได้ตราประทับ · ยิ่งพบเทคโนโลยีมาก ระดับนักสืบยิ่งสูง)',
   'table', 2, 'work',
   '[{"criterion":"ระบุเทคโนโลยีได้ครบทุกจุดบนเส้นทาง (ภารกิจ 1–4)","points":1},{"criterion":"วิเคราะห์การเปลี่ยนแปลงพร้อมปัจจัย และเสนอทางแก้ที่เหมาะสม (ภารกิจ 5–6)","points":1}]', '{"columns":["ภารกิจ","สิ่งที่ค้นพบ","ช่วยอะไร / ทำไม"],"rows":6,"rowLabels":["🌾 ต้นทางวัตถุดิบ","🚚 เดินทางมาถึงร้าน","🍳 ในครัวของร้าน","🙋 ถึงมือเรา","⏳ เครื่องย้อนเวลา","💡 ที่ปรึกษาร้านป้าศรี"],"layout":"quest","hints":["","เขียนเทคโนโลยีที่พบ คั่นด้วยจุลภาค (,)","ช่วยอะไร / ทำไม"],"steps":["เลือกอาหารจานโปรด 1 จาน (คนละเรื่องกับข้าวมันไก่ในบทเรียน)","ทำภารกิจทีละด่าน กรอกครบ 2 ช่องจึงได้ตราประทับ (แตะคำช่วยได้)","จบแล้วดูบัตรนักสืบ ตรวจว่าครบ แล้วกดส่งงาน"],"topic":{"label":"อาหารจานโปรดที่จะสืบ","hint":"เช่น ข้าวไข่เจียว, ชาเย็น, ขนมครก…","choices":["🍜 ก๋วยเตี๋ยว","🌶️ ข้าวกะเพรา","🥗 ส้มตำ","🧋 ชานมไข่มุก","🍦 ไอศกรีม","🍕 พิซซ่า"]},"missions":[{"icon":"🌾","story":"สืบย้อนไปที่ฟาร์ม ไร่ หรือสวน วัตถุดิบหลักของจานนี้ปลูก/เลี้ยงด้วยเทคโนโลยีอะไรบ้าง","fields":["🔍 วัตถุดิบ + เทคโนโลยีที่ใช้ตอนปลูก/เลี้ยง","✨ ช่วยอะไร"],"hints":["เช่น หมูสับ: ฟาร์มระบบปิด, ระบบให้น้ำอัตโนมัติ","เช่น หมูโตเร็ว ป่วยน้อย"],"chips":[["ระบบให้น้ำอัตโนมัติ","โรงเรือนคุมอุณหภูมิ","รถไถ/รถเกี่ยว","โดรนพ่นปุ๋ย","พันธุ์ที่พัฒนาแล้ว","เครื่องรีดนม","ตู้ฟักไข่"],["เร็วขึ้น","สด ไม่เสีย","สะอาด ปลอดภัย","รสชาติเหมือนเดิมทุกครั้ง","ยังร้อนอยู่","ไม่ต้องทอน","ติดตามได้","ใช้แรงคนน้อยลง","ผลผลิตมากขึ้น"]]},{"icon":"🚚","story":"วัตถุดิบเดินทางจากฟาร์มมาถึงร้านได้อย่างไร ผ่านโรงงาน ตลาด หรือรถแบบไหน","fields":["🔍 เทคโนโลยีระหว่างทาง (แปรรูป ขนส่ง เก็บรักษา)","✨ ช่วยอะไร"],"hints":["เช่น โรงงานทำเส้น, รถห้องเย็น","เช่น ของถึงร้านยังสด"],"chips":[["โรงงานแปรรูป","สายพาน","ห้องเย็น","รถห้องเย็น","GPS","บาร์โค้ด","เครื่องชั่งดิจิทัล","บรรจุภัณฑ์สุญญากาศ"],["เร็วขึ้น","สด ไม่เสีย","สะอาด ปลอดภัย","รสชาติเหมือนเดิมทุกครั้ง","ยังร้อนอยู่","ไม่ต้องทอน","ติดตามได้","ใช้แรงคนน้อยลง","ผลผลิตมากขึ้น"]]},{"icon":"🍳","story":"แอบดูในครัวของร้าน แม่ครัวใช้เครื่องมืออะไรทำจานนี้ให้อร่อยและเร็ว","fields":["🔍 เครื่องมือ/เครื่องใช้ในครัว","✨ ช่วยอะไร"],"hints":["เช่น เตาแก๊ส, ตู้แช่","เช่น ทำได้หลายจานพร้อมกัน"],"chips":[["หม้อหุงข้าวไฟฟ้า","เตาแก๊ส","ตู้เย็น/ตู้แช่","เครื่องปั่น","ไมโครเวฟ","หม้อทอดไร้น้ำมัน","เครื่องทำน้ำแข็ง"],["เร็วขึ้น","สด ไม่เสีย","สะอาด ปลอดภัย","รสชาติเหมือนเดิมทุกครั้ง","ยังร้อนอยู่","ไม่ต้องทอน","ติดตามได้","ใช้แรงคนน้อยลง","ผลผลิตมากขึ้น"]]},{"icon":"🙋","story":"จานนี้มาถึงมือเราได้อย่างไร สั่ง จ่ายเงิน หรือส่งถึงบ้านด้วยอะไร","fields":["🔍 เทคโนโลยีตอนสั่ง จ่าย และส่ง","✨ ช่วยอะไร"],"hints":["เช่น สั่งในแอป, สแกน QR","เช่น ไม่ต้องออกไปเอง ไม่ต้องทอน"],"chips":[["สแกน QR จ่ายเงิน","แอปเดลิเวอรี","สั่งทางแชท","คิวออนไลน์","กล่องเก็บความร้อน","ป้ายเมนูดิจิทัล","กล่องกระดาษย่อยสลายได้"],["เร็วขึ้น","สด ไม่เสีย","สะอาด ปลอดภัย","รสชาติเหมือนเดิมทุกครั้ง","ยังร้อนอยู่","ไม่ต้องทอน","ติดตามได้","ใช้แรงคนน้อยลง","ผลผลิตมากขึ้น"]]},{"icon":"⏳","story":"เลือก 1 เทคโนโลยีจากภารกิจ 1–4 ขึ้นเครื่องย้อนเวลา: เมื่อก่อนเป็นอย่างไร ตอนนี้เป็นอย่างไร อนาคตจะเป็นอย่างไร และเปลี่ยนเพราะอะไร","fields":["🕰️ อดีต → ปัจจุบัน → อนาคต","🔄 ปัจจัยที่ทำให้เปลี่ยน (อย่างน้อย 2 ด้าน)"],"hints":["เช่น หุงด้วยเตาถ่าน → หม้อหุงข้าวไฟฟ้า → หม้อสั่งผ่านแอป","เช่น ความต้องการ: อยากสะดวก · วิทยาศาสตร์: …"],"chips":[[],["ความต้องการ","ความรู้วิทย์-คณิต","เศรษฐกิจ","สังคม","สิ่งแวดล้อม","นโยบายรัฐ"]]},{"icon":"💡","story":"ป้าศรีโทรมาขอคำปรึกษา! เลือก 1 ปัญหาของร้าน: คิวยาวช่วงเที่ยง / ส่งไกลแล้วข้าวเย็นชืด / จดออเดอร์ผิด แล้วเสนอเทคโนโลยีที่เหมาะกับร้านเล็กงบน้อย","fields":["🛠️ ปัญหาที่เลือก + เทคโนโลยีที่เสนอ","⚖️ ทำไมเหมาะ + ข้อเสียที่ต้องระวัง"],"hints":["เช่น ปัญหาจดออเดอร์ผิด → รับออเดอร์ทางแชท","เช่น ไม่แพง ออเดอร์ไม่หาย · ข้อเสีย: ต้องมีคนคอยตอบแชท"],"chips":[["คิวยาวช่วงเที่ยง","ข้าวเย็นชืด","จดออเดอร์ผิด","สั่งล่วงหน้าทางแชท","คิวออนไลน์","สแกน QR","กระเป๋าเก็บความร้อน","แท็บเล็ตรับออเดอร์"],["ตรงปัญหา","ราคาไม่แพง","ลูกค้าใช้เป็น","ข้อเสีย: มีค่าใช้จ่าย","ข้อเสีย: ผู้สูงอายุใช้ไม่คล่อง","ข้อเสีย: ต้องสอนพนักงาน"]]}],"example":{"topic":"🍛 ตัวอย่าง: ข้าวมันไก่ (จากบทเรียน)","rows":[["🌾 ต้นทางวัตถุดิบ","ไก่: โรงเรือนพัดลม + ม่านน้ำ, ระบบให้น้ำอัตโนมัติ · ข้าว: รถเกี่ยวข้าว","ไก่ไม่เครียด ป่วยน้อย · เก็บเกี่ยวเร็ว"],["🚚 เดินทางมาถึงร้าน","โรงชำแหละ + ห้องเย็น, รถห้องเย็น, GPS","ไก่ถึงตลาดยังสด รู้ว่ารถอยู่ไหน"],["🍳 ในครัวของร้าน","หม้อหุงข้าวไฟฟ้า, หม้อต้มก๊าซ, ตู้แช่","ไม่ต้องเฝ้าหม้อ ข้าวสุกเท่ากันทุกหม้อ"],["🙋 ถึงมือเรา","สแกน QR จ่ายเงิน, แอปเดลิเวอรี, กล่องเก็บความร้อน","ไม่ต้องทอน ข้าวยังร้อนเมื่อถึงบ้าน"],["⏳ เครื่องย้อนเวลา","จ่ายเงิน: เงินสด → โอนพิมพ์เลขบัญชี → สแกน QR → จ่ายด้วยใบหน้า","สังคม (มือถือแพร่หลาย) · นโยบายรัฐ · วิทยาศาสตร์ (AI)"],["💡 ที่ปรึกษาร้านป้าศรี","คิวยาวช่วงเที่ยง → รับสั่งล่วงหน้าทางแชท","ใช้มือถือที่มีอยู่ ไม่แพง คิวสั้นลง · ข้อเสีย: ต้องมีคนคอยตอบแชท"]]}}', 1),
  (6, 'กิจกรรมท้ายบท: เทคโนโลยีเปลี่ยนโลก',
   'ทำคนเดียว: เลือก **เทคโนโลยี 1 อย่างที่ใช้ทุกวัน** แล้วทำ **ภารกิจ 4 ด่าน** เรียงไทม์ไลน์ ค้นหาปัจจัยที่ทำให้เปลี่ยน เชื่อมกับความรู้วิทย์-คณิต และสรุปผลกระทบบวก-ลบ (ทำทีละภารกิจ กรอกครบจึงได้ตราประทับ)',
   'table', 2, 'work',
   '[{"criterion":"เชื่อมโยงกับวิทยาศาสตร์หรือคณิตศาสตร์ได้","points":1},{"criterion":"วิเคราะห์ผลกระทบได้","points":1}]', '{"columns":["ภารกิจ","สิ่งที่ค้นพบ","ทำไม / ผลกระทบ"],"rows":4,"rowLabels":["🗂️ ไทม์ไลน์เทคโนโลยี","🔄 ปัจจัยที่ทำให้เปลี่ยน","🔬 ความรู้วิทย์-คณิต","⚖️ ผลกระทบบวก-ลบ"],"layout":"quest","hints":["","ช่องนี้เขียนสิ่งที่ค้นพบ","ช่องนี้เขียนเหตุผลหรือผลกระทบ"],"steps":["เลือกเทคโนโลยี 1 อย่างจากชีวิตประจำวัน (คนละเรื่องกับตัวอย่างในบทเรียน)","ทำภารกิจทีละด่าน กรอกครบ 2 ช่องจึงได้ตราประทับ (แตะคำช่วยได้)","จบแล้วดูบัตรสรุป ตรวจว่าครบ แล้วกดส่งงาน"],"topic":{"label":"เทคโนโลยีที่จะวิเคราะห์","hint":"เช่น การดูหนัง การเรียน การเดินทาง การซื้อของ…","choices":["🎬 การดูหนัง","🏫 การเรียน","🚌 การเดินทาง","🛒 การซื้อของ","🎮 การเล่นเกม","💬 การสื่อสารกับเพื่อน"]},"missions":[{"icon":"🗂️","story":"เล่าเรื่องของเทคโนโลยีที่เลือก ย้อนไปในอดีตเป็นอย่างไร ปัจจุบันเป็นอย่างไร และอนาคตจะเป็นอย่างไร","fields":["⏳ อดีต → ปัจจุบัน (เรียงตามเวลา)","🔮 อนาคตที่คิดว่าจะเกิด"],"hints":["เช่น โรงหนังเท่านั้น → วิดีโอเทป → สตรีมมิง","เช่น หนังที่ AI สร้างตามใจเรา"],"chips":[[],[]]},{"icon":"🔄","story":"อะไรทำให้เทคโนโลยีนี้เปลี่ยน ลองหาให้ได้อย่างน้อย 2 ปัจจัย แล้วอธิบายสั้น ๆ","fields":["🔍 ปัจจัยที่พบ (อย่างน้อย 2 ด้าน)","✨ อธิบายว่าส่งผลอย่างไร"],"hints":["เช่น ความต้องการ, เศรษฐกิจ","เช่น คนอยากดูได้ทุกที่ ราคาสมาชิกถูก"],"chips":[["ความต้องการ","ความรู้วิทย์-คณิต","เศรษฐกิจ","สังคมและวัฒนธรรม","สิ่งแวดล้อม","นโยบายและกฎหมาย"],[]]},{"icon":"🔬","story":"เทคโนโลยีนี้ทำงานได้เพราะความรู้ด้านใด ลองหาอย่างน้อย 1 อย่างจากวิทยาศาสตร์หรือคณิตศาสตร์","fields":["🔍 ความรู้ที่เกี่ยวข้อง","✨ เกี่ยวข้องอย่างไร"],"hints":["เช่น การบีบอัดข้อมูล, คลื่นวิทยุ","เช่น ทำให้ไฟล์เล็กลง ส่งผ่านเน็ตได้เร็ว"],"chips":[["แสงและเลนส์","คลื่นวิทยุ","ไฟฟ้า","การบีบอัดข้อมูล","เลขฐานสอง","การเข้ารหัสข้อมูล","สถิติและความน่าจะเป็น"],[]]},{"icon":"⚖️","story":"ทุกเทคโนโลยีมีทั้งข้อดีและข้อเสีย เขียนผลกระทบด้านบวกและด้านลบอย่างละ 2 ข้อ","fields":["➕ ผลกระทบด้านบวก (2 ข้อ)","➖ ผลกระทบด้านลบ (2 ข้อ)"],"hints":["เช่น ดูได้ทุกที่, เลือกเรื่องได้เอง","เช่น ติดหน้าจอ, ข้อมูลส่วนตัวถูกเก็บ"],"chips":[[],[]]}],"example":{"topic":"📷 ตัวอย่าง: การถ่ายรูป (จากบทเรียน)","rows":[["🗂️ ไทม์ไลน์เทคโนโลยี","กล้องฟิล์ม (ต้องล้างฟิล์ม) → กล้องดิจิทัล → กล้องมือถือหลายเลนส์ + AI แต่งภาพ","อนาคต: ภาพ 3 มิติ"],["🔄 ปัจจัยที่ทำให้เปลี่ยน","ความต้องการ (อยากแชร์ทันที) · เศรษฐกิจ (เซนเซอร์ภาพราคาถูกลง)","คนอยากเห็นภาพทันที ไม่ต้องรอล้างฟิล์ม"],["🔬 ความรู้วิทย์-คณิต","แสงและเลนส์ · การบีบอัดภาพ","เลนส์รวมแสงเข้าเซนเซอร์ · บีบอัดให้ไฟล์เล็กส่งต่อง่าย"],["⚖️ ผลกระทบบวก-ลบ","บวก: ทุกคนถ่ายภาพได้ง่าย · ลบ: ภาพตัดต่อแยกยาก","ภาพปลอมและการละเมิดความเป็นส่วนตัว"]]}}', 1),
  (6, 'ทดสอบท้ายหน่วยที่ 1', 'คะแนนจากแบบทดสอบท้ายหน่วย (20 ข้อ แปลงเป็น 5 คะแนน)', 'score_only', 5, 'unit_test', '[]', '{}', 2),
  (8, 'ใบงานกรณีศึกษาอาชีพ',
   'เลือกอาชีพ 1 อาชีพในชุมชน ระบุปัญหา เทคโนโลยีที่ช่วยแก้ และเทียบกับขั้นตอนการออกแบบเชิงวิศวกรรม',
   'table', 2, 'work',
   '[{"criterion":"ระบุปัญหาและเทคโนโลยีได้ถูกต้อง","points":1},{"criterion":"เทียบกับขั้นตอนได้เหมาะสม","points":1}]',
   '{"columns":["ขั้นตอนการออกแบบเชิงวิศวกรรม","สิ่งที่อาชีพนี้ทำ"],"rows":6}', 1),
  (9, 'แบบบันทึกสัมภาษณ์ชุมชน',
   'สัมภาษณ์คนในชุมชน 1 คน บันทึกคำตอบตาม 5W1H แล้วสรุปกรอบของปัญหาในช่องสุดท้าย',
   'table', 2, 'work',
   '[{"criterion":"บันทึกข้อมูล 5W1H ครบ","points":1},{"criterion":"สรุปกรอบของปัญหาได้ชัดเจน มีเงื่อนไข","points":1}]',
   '{"columns":["หัวข้อ","คำตอบจากการสัมภาษณ์"],"rows":7}', 1),
  (10, 'กิจกรรม 2.3 หาทางแก้ปัญหา',
   'เสนอแนวคิดอย่างน้อย 3 แนวคิด ให้คะแนนตามเกณฑ์ ต้นทุน ความปลอดภัย ความเป็นไปได้ เวลา แล้วเลือกแนวคิดที่ดีที่สุดพร้อมเหตุผลและแหล่งอ้างอิง',
   'table', 2, 'work',
   '[{"criterion":"เปรียบเทียบด้วยเกณฑ์ได้ครบ","points":1},{"criterion":"ให้เหตุผลและอ้างอิงแหล่งข้อมูล","points":1}]',
   '{"columns":["แนวคิด","ต้นทุน","ความปลอดภัย","ความเป็นไปได้","เวลา","รวม"],"rows":3}', 1),
  (7, 'สอบกลางภาค', 'คะแนนสอบกลางภาค', 'score_only', 15, 'midterm', '[]', '{}', 1),
  (11, 'แบบร่างชิ้นงาน',
   'อัปโหลดภาพร่างชิ้นงาน (ระบุชื่อส่วนประกอบ ขนาด วัสดุ) และพิมพ์แผนขั้นตอนการสร้าง',
   'file', 3, 'work',
   '[{"criterion":"ภาพร่างมีส่วนประกอบ ขนาด วัสดุ","points":2},{"criterion":"แผนขั้นตอนชัดเจน","points":1}]', '{}', 1),
  (12, 'โครงงาน: บันทึกความก้าวหน้า',
   'บันทึกว่าวันนี้ทำอะไร มีปัญหาอะไร แก้อย่างไร และคาบหน้าจะทำอะไร',
   'text', 2, 'project', '[{"criterion":"บันทึกครบ 4 หัวข้อ","points":2}]', '{}', 1),
  (13, 'โครงงาน: ภาพต้นแบบ',
   'อัปโหลดภาพต้นแบบอย่างน้อย 2 มุม พร้อมคำอธิบายการทำงาน',
   'file', 3, 'project',
   '[{"criterion":"ต้นแบบตรงกับแบบร่าง","points":2},{"criterion":"อธิบายการทำงานได้","points":1}]', '{}', 1),
  (14, 'โครงงาน: ตารางบันทึกผลทดสอบ',
   'บันทึกผลการทดสอบอย่างน้อย 3 ครั้ง ระบุข้อบกพร่องและการปรับปรุง',
   'table', 3, 'project',
   '[{"criterion":"ทดสอบตามเกณฑ์และบันทึกจริง","points":2},{"criterion":"วิเคราะห์และปรับปรุงได้","points":1}]',
   '{"columns":["ครั้งที่","สิ่งที่วัด","ผลที่ได้","ผ่าน/ไม่ผ่าน","การปรับปรุง"],"rows":3}', 1),
  (15, 'โครงงาน: รายงาน',
   'อัปโหลดรายงานโครงงานเป็นไฟล์ PDF ตามองค์ประกอบที่เรียน',
   'file', 4, 'project',
   '[{"criterion":"องค์ประกอบครบ","points":2},{"criterion":"เนื้อหาชัดเจน มีผลทดสอบ","points":1},{"criterion":"อ้างอิงถูกต้อง","points":1}]', '{}', 1),
  (16, 'โครงงาน: การนำเสนอ', 'ครูให้คะแนนจากการนำเสนอในห้องเรียน', 'score_only', 3, 'project', '[]', '{}', 1),
  (16, 'ทดสอบท้ายหน่วยที่ 2', 'คะแนนจากแบบทดสอบท้ายหน่วย', 'score_only', 5, 'unit_test', '[]', '{}', 2),
  (17, 'กิจกรรม 3.1 เพิ่มมูลค่าให้กับเทคโนโลยี',
   'เลือกสินค้าท้องถิ่น 1 ชิ้น เสนอแนวทางเพิ่มมูลค่าอย่างน้อย 3 ด้าน พร้อมประมาณต้นทุนและราคาขายใหม่',
   'text', 3, 'work',
   '[{"criterion":"เสนอแนวทางได้หลากหลาย เหมาะสม","points":2},{"criterion":"คำนวณมูลค่าที่เพิ่มขึ้นได้","points":1}]', '{}', 1),
  (18, 'กิจกรรม 3.2 จัดประเภททรัพย์สินทางปัญญา',
   'ช่วยนนท์และน้ำหวานหาตัวอย่างทรัพย์สินทางปัญญาในชีวิตประจำวัน แล้วจัดประเภทพร้อมเหตุผล',
   'table', 3, 'work',
   '[{"criterion":"จัดประเภทถูกต้อง","points":2},{"criterion":"ให้เหตุผลได้","points":1}]',
   '{"columns":["ตัวอย่าง","ประเภททรัพย์สินทางปัญญา","เหตุผล"],"rows":7}', 1),
  (19, 'กิจกรรมท้ายบท: เพิ่มมูลค่าผลงานตนเอง',
   'อัปโหลดภาพร่างผลงานหลังปรับปรุง/โลโก้ และตอบคำถาม 5 ข้อในหน้าเนื้อหาไว้ในช่องหมายเหตุ',
   'file', 2, 'work',
   '[{"criterion":"แนวทางเพิ่มมูลค่าเหมาะสม มีเหตุผล","points":1},{"criterion":"ระบุทรัพย์สินทางปัญญาและอ้างอิงครบ","points":1}]', '{}', 1),
  (19, 'ทดสอบท้ายหน่วยที่ 3', 'คะแนนจากแบบทดสอบท้ายหน่วย', 'score_only', 5, 'unit_test', '[]', '{}', 2),
  (20, 'สอบปลายภาค', 'คะแนนสอบปลายภาค', 'score_only', 15, 'final', '[]', '{}', 1)
) as v(no, title, md, type, max, cat, rubric, config, ord)
join public.class_sessions cs on cs.session_no = v.no
where not exists (select 1 from public.assignments a where a.session_no = v.no and a.title = v.title);

-- >>>>>>>>>> seed_questions.sql
-- =============================================================
-- Seed คลังข้อสอบฉบับร่าง (สร้างอัตโนมัติจาก supabase/questions/questions.txt)
-- ห้ามแก้ไฟล์นี้ตรง ๆ — แก้ questions.txt แล้วรัน: node scripts/build-question-seed.mjs
-- รันหลัง seed.sql · รันซ้ำได้ (ไม่สร้างซ้ำ และไม่ทับข้อที่ครูแก้แล้ว)
-- ทุกข้อติดป้าย reviewed = false ("ร่างจาก AI ยังไม่ตรวจ") จนกว่าครูกด "ตรวจแล้ว"
-- ข้อสอบ 150 ข้อ · ชุดสอบ 24 ชุด
-- =============================================================

insert into public.questions (id, unit_id, topic, indicator, type, prompt, choices, correct_answer, explanation, difficulty, reviewed)
values
  ('95084506-a968-45d0-aa14-69ae457d65f4', null, 'IPO', null, 'mcq', 'ขั้นตอนการทำงานพื้นฐานของคอมพิวเตอร์ (IPO Model) เรียงลำดับอย่างไร', '["Output → Process → Input","Input → Output → Process","Process → Input → Output","Input → Process → Output"]'::jsonb, '{"index":3}'::jsonb, 'รับข้อมูลเข้า → ประมวลผล → แสดงผล', 'easy', false),
  ('057a9dc2-255a-46d4-a28e-f36c73d47d75', null, 'IPO', null, 'mcq', 'ข้อใดเป็นอุปกรณ์รับเข้า (Input Device) ทั้งหมด', '["ลำโพง เมาส์ จอภาพ","คีย์บอร์ด เมาส์ ไมโครโฟน","CPU RAM SSD","จอภาพ ลำโพง เครื่องพิมพ์"]'::jsonb, '{"index":1}'::jsonb, 'คีย์บอร์ด เมาส์ ไมโครโฟน ใช้นำข้อมูลหรือคำสั่งเข้าสู่ระบบ', 'easy', false),
  ('185ab34b-636d-46cb-aa91-a0771bc5f5ec', null, 'IPO', null, 'true_false', 'CPU ทำหน้าที่แสดงผลลัพธ์ออกทางจอภาพ', '[]'::jsonb, '{"value":false}'::jsonb, 'CPU อยู่ในขั้น Process ทำหน้าที่คำนวณและประมวลผล ส่วนจอภาพเป็นหน่วยแสดงผล', 'easy', false),
  ('d49bb688-e097-4790-a0d4-b2b2a0bd8826', null, 'IPO', null, 'matching', 'จับคู่อุปกรณ์กับขั้นตอนใน IPO Model', '{"left":["สแกนเนอร์","CPU","เครื่องพิมพ์"],"right":["Output (พิมพ์ออกเป็นกระดาษ)","Input (รับภาพหรือเอกสาร)","Process (คำนวณและประมวลผล)"]}'::jsonb, '{"pairs":[1,2,0]}'::jsonb, 'แต่ละอุปกรณ์ทำหน้าที่ต่างกันในวงจร IPO', 'medium', false),
  ('7ba4c06b-ffbf-447b-a1d4-752169c18515', null, 'IPO', null, 'mcq', 'ร้านสะดวกซื้อยิงบาร์โค้ดสินค้า แล้วระบบรวมราคาและพิมพ์ใบเสร็จ ข้อใดเป็นขั้น Process', '["ระบบรวมราคาสินค้าทั้งหมด","จอแสดงยอดเงิน","ยิงบาร์โค้ดด้วยเครื่องอ่าน","พิมพ์ใบเสร็จ"]'::jsonb, '{"index":0}'::jsonb, 'การรวมราคาเป็นการคำนวณ จึงเป็นการประมวลผล', 'medium', false),
  ('d331c688-1837-4ae9-ac54-ab93565683ff', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'เครือข่ายยุคใดเริ่มส่งข้อความสั้น (SMS) ได้', '["4G","3G","2G","1G"]'::jsonb, '{"index":2}'::jsonb, '2G เป็นยุคดิจิทัลยุคแรกที่ส่ง SMS ได้', 'easy', false),
  ('b53f6419-139d-4c40-aff2-9cef0a102608', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'ข้อใดเป็นจุดเด่นของ 5G ที่ทำให้เหมาะกับรถยนต์ไร้คนขับมากที่สุด', '["เสาสัญญาณน้อย","ใช้คลื่นความถี่ต่ำ","ความหน่วงต่ำ","ราคาถูก"]'::jsonb, '{"index":2}'::jsonb, 'รถไร้คนขับต้องตอบสนองทันที จึงต้องการความหน่วงต่ำ', 'easy', false),
  ('b9acb494-55d5-46d5-a472-28eefda90180', (select id from public.units where no = 1), '1.1', 1, 'true_false', 'IoT คือการเชื่อมต่อสิ่งของต่าง ๆ เข้ากับอินเทอร์เน็ตเพื่อส่งข้อมูลและสั่งงานได้', '[]'::jsonb, '{"value":true}'::jsonb, 'Internet of Things = อินเทอร์เน็ตของสรรพสิ่ง', 'easy', false),
  ('89d22c67-b51f-47e7-a3db-e86dcb34ac67', (select id from public.units where no = 1), '1.1', 1, 'matching', 'จับคู่ยุคของเครือข่ายกับความสามารถเด่น', '{"left":["1G","3G","4G","5G"],"right":["อินเทอร์เน็ตบนมือถือ วิดีโอคอล","โทรด้วยเสียงแบบแอนะล็อก","เชื่อมต่ออุปกรณ์ IoT จำนวนมหาศาล","ดูวิดีโอสตรีมมิงความเร็วสูง"]}'::jsonb, '{"pairs":[1,0,3,2]}'::jsonb, 'แต่ละยุคเพิ่มความสามารถใหม่จากยุคก่อน', 'medium', false),
  ('18210625-1b6a-4710-a37f-68aa3352c3e0', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'ข้อใดเป็นปัจจัยด้าน "ความรู้วิทยาศาสตร์" ที่ทำให้เครือข่ายไร้สายพัฒนาขึ้น', '["รัฐบาลประกาศนโยบาย","บริษัทแข่งขันกันทางการตลาด","คนอยากดูคลิปมากขึ้น","ความเข้าใจเรื่องคลื่นแม่เหล็กไฟฟ้า"]'::jsonb, '{"index":3}'::jsonb, 'ความรู้เรื่องคลื่นแม่เหล็กไฟฟ้าเป็นพื้นฐานของการสื่อสารไร้สาย', 'medium', false),
  ('7eb316de-3e6d-4cf5-a1b3-ef3dddbe15f3', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'รถยนต์ไฟฟ้าประเภทใดใช้มอเตอร์ไฟฟ้าและแบตเตอรี่เพียงอย่างเดียว', '["FCEV","PHEV","BEV","HEV"]'::jsonb, '{"index":2}'::jsonb, 'BEV = Battery Electric Vehicle ไม่มีเครื่องยนต์', 'easy', false),
  ('625c4795-8890-4e1d-a2ec-ed3106bf3806', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'รถยนต์ประเภทใดผลิตไฟฟ้าจากไฮโดรเจนและปล่อยไอน้ำออกมา', '["BEV","HEV","PHEV","FCEV"]'::jsonb, '{"index":3}'::jsonb, 'FCEV ใช้เซลล์เชื้อเพลิงไฮโดรเจน', 'easy', false),
  ('23e8dc11-485b-4457-a02e-1a35bd0d4637', (select id from public.units where no = 1), '1.2', 1, 'true_false', 'รถ HEV ต้องเสียบปลั๊กชาร์จไฟจากบ้านจึงจะวิ่งได้', '[]'::jsonb, '{"value":false}'::jsonb, 'HEV ชาร์จแบตเตอรี่จากเครื่องยนต์และการเบรก เสียบปลั๊กไม่ได้ ส่วน PHEV เสียบได้', 'medium', false),
  ('0a5ab0cc-dbcf-4251-a76e-78b054beb39d', (select id from public.units where no = 1), '1.2', 1, 'fill', 'หน่วยที่ใช้บอกความจุแบตเตอรี่รถยนต์ไฟฟ้าคือ ______ (ตอบเป็นตัวย่อภาษาอังกฤษ)', '[]'::jsonb, '{"accept":["kWh","กิโลวัตต์-ชั่วโมง","กิโลวัตต์ชั่วโมง"]}'::jsonb, 'ความจุแบตเตอรี่วัดเป็นกิโลวัตต์-ชั่วโมง (kWh)', 'medium', false),
  ('fe07b0d2-edf9-4162-adb8-f58a8fccb17d', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'แบตเตอรี่ 60 kWh รถใช้พลังงาน 0.15 kWh ต่อกิโลเมตร จะวิ่งได้ประมาณกี่กิโลเมตร', '["900 กม.","400 กม.","250 กม.","90 กม."]'::jsonb, '{"index":1}'::jsonb, '60 ÷ 0.15 = 400 กิโลเมตร', 'hard', false),
  ('e6f53ce1-b2d2-439b-ae54-ba3fabf1a798', (select id from public.units where no = 1), '1.3', 1, 'mcq', 'เทคโนโลยีใดอ่านข้อมูลได้หลายชิ้นพร้อมกันโดยไม่ต้องหันป้ายเข้าหาเครื่องอ่าน', '["GPS","Barcode","RFID","QR Code"]'::jsonb, '{"index":2}'::jsonb, 'RFID ใช้คลื่นวิทยุ อ่านผ่านกล่องและอ่านพร้อมกันได้หลายชิ้น', 'easy', false),
  ('0a4c4cf9-a511-4eb7-a5e9-653433e8289a', (select id from public.units where no = 1), '1.3', 1, 'mcq', 'ถ้าต้องการติดตามตำแหน่งรถขนส่งแบบเรียลไทม์ ควรใช้เทคโนโลยีใด', '["Barcode","บรรจุภัณฑ์กันกระแทก","ระบบชำระเงิน","GPS"]'::jsonb, '{"index":3}'::jsonb, 'GPS ระบุตำแหน่งด้วยดาวเทียม', 'easy', false),
  ('d3b313c9-e08a-435f-a4b1-ad27760e2209', (select id from public.units where no = 1), '1.3', 1, 'true_false', 'โลจิสติกส์เกี่ยวข้องเฉพาะการขนส่งสินค้าเท่านั้น ไม่เกี่ยวกับข้อมูล', '[]'::jsonb, '{"value":false}'::jsonb, 'โลจิสติกส์จัดการทั้งสินค้า ข้อมูล และบริการ', 'easy', false),
  ('3a04662d-2d35-4c80-afb8-e7a3a42ba097', (select id from public.units where no = 1), '1.3', 1, 'matching', 'จับคู่องค์ประกอบของโลจิสติกส์กับหน้าที่', '{"left":["การขนส่ง","คลังสินค้า","บรรจุภัณฑ์","ระบบสารสนเทศ"],"right":["ปกป้องสินค้าและระบุข้อมูล","บอกตำแหน่งและจำนวนคงเหลือ","เก็บ ตรวจนับ และคัดแยกสินค้า","เคลื่อนย้ายสินค้าจากที่หนึ่งไปอีกที่หนึ่ง"]}'::jsonb, '{"pairs":[3,2,0,1]}'::jsonb, 'องค์ประกอบทั้งหมดทำงานร่วมกัน', 'medium', false),
  ('34350ca6-93eb-4c57-a72d-7c9c2c0c8c09', (select id from public.units where no = 1), '1.3', 1, 'mcq', 'ร้านค้าออนไลน์ต้องการลดเวลาตรวจนับสินค้าในคลังขนาดใหญ่ ควรเลือกใช้ข้อใดมากที่สุด', '["เพิ่มพนักงานขนส่ง","ถ่ายรูปสินค้าทุกชิ้น","เขียนรายการด้วยมือ","ป้าย RFID กับเครื่องอ่าน"]'::jsonb, '{"index":3}'::jsonb, 'RFID ตรวจนับได้ทั้งพาเลทในครั้งเดียว', 'medium', false),
  ('a6967dd8-d46b-4706-a1bf-90e33ed27cf2', (select id from public.units where no = 1), '1', 1, 'mcq', 'หม้อหุงข้าวไฟฟ้าตัดไฟอัตโนมัติได้เพราะใช้ความรู้เรื่องใด', '["เสียง","ความร้อน","แสง","แม่เหล็กถาวร"]'::jsonb, '{"index":1}'::jsonb, 'อุปกรณ์ตรวจวัดความร้อนตัดไฟเมื่อน้ำงวด', 'easy', false),
  ('ef846ee7-f840-4290-a244-c554f7d14a2e', (select id from public.units where no = 1), '1', 1, 'true_false', 'อาหารหนึ่งจานเกี่ยวข้องกับเทคโนโลยีหลายอย่าง ตั้งแต่การผลิตวัตถุดิบจนถึงการขนส่ง', '[]'::jsonb, '{"value":true}'::jsonb, 'ทั้งฟาร์ม การแปรรูป การเก็บรักษา และการขนส่งล้วนใช้เทคโนโลยี', 'easy', false),
  ('a236f254-2692-4b9f-a4a2-1bc97fd72a6b', (select id from public.units where no = 1), '1', 1, 'mcq', 'การที่ร้านอาหารเปลี่ยนมารับออเดอร์ผ่านแอปเดลิเวอรี เป็นผลจากปัจจัยด้านใดมากที่สุด', '["สังคมและพฤติกรรมผู้บริโภคเปลี่ยน","ศาสนา","ทรัพยากรธรรมชาติลดลง","ภูมิอากาศ"]'::jsonb, '{"index":0}'::jsonb, 'พฤติกรรมคนสั่งอาหารออนไลน์มากขึ้น', 'medium', false),
  ('87a14241-93cc-4de6-a4e7-77bee711a88c', (select id from public.units where no = 1), '1', 1, 'mcq', 'บรรจุภัณฑ์เก็บความร้อนสำหรับส่งอาหาร ใช้ความรู้วิทยาศาสตร์เรื่องใด', '["แรงโน้มถ่วง","เสียงสะท้อน","การหักเหของแสง","การนำความร้อนของวัสดุ"]'::jsonb, '{"index":3}'::jsonb, 'วัสดุนำความร้อนต่ำช่วยเก็บความร้อน', 'medium', false),
  ('afbc56b8-fdae-4811-a843-09d6a2630005', (select id from public.units where no = 1), '1', 1, 'true_false', 'ร้านอาหารเล็ก ๆ ควรเลือกเทคโนโลยีที่ล้ำที่สุดเสมอ เช่น หุ่นยนต์หรือโดรน จึงจะแก้ปัญหาได้', '[]'::jsonb, '{"value":false}'::jsonb, 'ควรเลือกเทคโนโลยีที่ตรงปัญหา คุ้มค่า และคนใช้เป็น ไม่จำเป็นต้องล้ำที่สุด', 'easy', false),
  ('db4857b3-ef8c-4b76-ab0a-ab1e09e036e4', (select id from public.units where no = 1), '1', 1, 'mcq', 'ข้อใดไม่ใช่ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยนแปลง', '["สีที่เราชอบ","ความต้องการของมนุษย์","เศรษฐกิจ","ความรู้วิทยาศาสตร์"]'::jsonb, '{"index":0}'::jsonb, 'ความชอบส่วนตัวไม่ใช่ปัจจัยหลักของการเปลี่ยนแปลงเทคโนโลยี', 'easy', false),
  ('28d86a4f-d234-46a2-a0e2-9b25a7c368e5', (select id from public.units where no = 1), '1', 1, 'true_false', 'เทคโนโลยีใหม่มีแต่ผลดี ไม่มีผลกระทบด้านลบ', '[]'::jsonb, '{"value":false}'::jsonb, 'ต้องพิจารณาผลกระทบ เช่น ขยะแบตเตอรี่ ความเป็นส่วนตัว', 'medium', false),
  ('bfa08e89-818b-4f86-a19e-76e2a381dd1e', (select id from public.units where no = 1), '1', 1, 'mcq', 'การคำนวณค่าไฟในการชาร์จรถยนต์ไฟฟ้า เป็นการใช้ความรู้ศาสตร์ใดร่วมกับเทคโนโลยี', '["ประวัติศาสตร์","ศิลปะ","ภาษาไทย","คณิตศาสตร์"]'::jsonb, '{"index":3}'::jsonb, 'การคำนวณค่าใช้จ่ายใช้คณิตศาสตร์', 'medium', false),
  ('3954eee7-de1b-4d81-a075-3e2897e93885', (select id from public.units where no = 1), '1', 1, 'matching', 'จับคู่เทคโนโลยีกับปัญหาที่ช่วยแก้', '{"left":["5G","รถยนต์ไฟฟ้า","RFID"],"right":["มลพิษจากไอเสีย","ตรวจนับสินค้าช้า","สื่อสารล่าช้าในงานที่ต้องตอบสนองทันที"]}'::jsonb, '{"pairs":[2,0,1]}'::jsonb, 'เทคโนโลยีเกิดขึ้นเพื่อแก้ปัญหาหรือตอบความต้องการ', 'medium', false),
  ('33caec38-142d-4eab-a9e2-b94d83dd0a9e', (select id from public.units where no = 1), '1', 1, 'mcq', 'นโยบายลดภาษีรถยนต์ไฟฟ้าของรัฐ เป็นปัจจัยการเปลี่ยนแปลงเทคโนโลยีด้านใด', '["ความรู้วิทยาศาสตร์","นโยบายของรัฐและเศรษฐกิจ","วัฒนธรรมท้องถิ่น","ภัยธรรมชาติ"]'::jsonb, '{"index":1}'::jsonb, 'นโยบายรัฐส่งผลต่อราคาและการตัดสินใจซื้อ', 'hard', false),
  ('961c0913-e30a-450d-a7a1-39c04f098ea6', (select id from public.units where no = 2), '2.1', 3, 'ordering', 'เรียงลำดับกระบวนการออกแบบเชิงวิศวกรรมให้ถูกต้อง', '["วางแผนและดำเนินการแก้ปัญหา","ทดสอบ ประเมินผล และปรับปรุงแก้ไข","ระบุปัญหา","นำเสนอผลการแก้ปัญหา","รวบรวมข้อมูลและแนวคิดที่เกี่ยวข้อง","ออกแบบวิธีการแก้ปัญหา"]'::jsonb, '{"order":[2,4,5,0,1,3]}'::jsonb, 'กระบวนการ 6 ขั้น และวนกลับไปปรับปรุงได้', 'easy', false),
  ('62e2cb84-4e42-473d-adca-ed8020afa4d3', (select id from public.units where no = 2), '2.1', 3, 'mcq', 'เกษตรกรรดน้ำไม่ทัน ควรใช้เทคโนโลยีใดช่วยมากที่สุด', '["ป้ายบาร์โค้ด","เครื่องพิมพ์ 3 มิติ","ระบบรดน้ำอัตโนมัติด้วยเซนเซอร์ความชื้น","ลำโพงบลูทูท"]'::jsonb, '{"index":2}'::jsonb, 'เซนเซอร์ความชื้นสั่งรดน้ำเมื่อดินแห้ง', 'easy', false),
  ('55aa02a6-e40b-47b6-a121-54baeb24784d', (select id from public.units where no = 2), '2.1', 3, 'true_false', 'กระบวนการออกแบบเชิงวิศวกรรมต้องทำจากขั้นที่ 1 ถึง 6 เพียงรอบเดียวเท่านั้น', '[]'::jsonb, '{"value":false}'::jsonb, 'ถ้าทดสอบไม่ผ่านสามารถย้อนกลับไปปรับปรุงได้หลายรอบ', 'medium', false),
  ('f1805b3b-a3ba-46f1-a8d5-0f9ed7a5c827', (select id from public.units where no = 2), '2.1', 3, 'mcq', '"สร้างต้นแบบตามแผนที่วางไว้" อยู่ในขั้นใดของกระบวนการออกแบบเชิงวิศวกรรม', '["ระบุปัญหา","วางแผนและดำเนินการแก้ปัญหา","นำเสนอ","รวบรวมข้อมูล"]'::jsonb, '{"index":1}'::jsonb, 'การลงมือสร้างอยู่ในขั้นวางแผนและดำเนินการ', 'medium', false),
  ('76203c69-12c8-48fe-ab26-2694286b4b91', (select id from public.units where no = 2), '2.1', 3, 'mcq', 'แม่ค้าออนไลน์จัดการออเดอร์ไม่ทัน เทคโนโลยีใดช่วยได้ตรงที่สุด', '["เครื่องคิดเลข","ไฟฉาย","GPS","ระบบจัดการคำสั่งซื้ออัตโนมัติ"]'::jsonb, '{"index":3}'::jsonb, 'ระบบจัดการคำสั่งซื้อลดงานซ้ำและความผิดพลาด', 'easy', false),
  ('41ec6e4b-cfe6-4c18-a02d-784f8a9aa4bc', (select id from public.units where no = 2), '2.2', 2, 'mcq', 'คำถามข้อใดเป็นคำถามปลายเปิด', '["มีปัญหาไหม","ใช้มือถือหรือเปล่า","ปัญหาที่เจอบ่อยที่สุดคืออะไร","ร้านขายดีไหม"]'::jsonb, '{"index":2}'::jsonb, 'คำถามปลายเปิดให้ผู้ตอบเล่ารายละเอียด ไม่ใช่ตอบแค่ใช่/ไม่ใช่', 'easy', false),
  ('904e52e4-3ae9-46e2-a0f9-0eeb808532fe', (select id from public.units where no = 2), '2.2', 2, 'matching', 'จับคู่ 5W1H กับความหมาย', '{"left":["Who","Where","When","Why"],"right":["เกิดเมื่อไร บ่อยแค่ไหน","สาเหตุของปัญหา","เกิดปัญหาที่ไหน","ใครเจอปัญหา"]}'::jsonb, '{"pairs":[3,2,0,1]}'::jsonb, '5W1H ช่วยวิเคราะห์ปัญหาให้ครบทุกด้าน', 'medium', false),
  ('0539ef29-7d8c-49bc-aa61-b571052f54f6', (select id from public.units where no = 2), '2.2', 2, 'true_false', 'ก่อนบันทึกเสียงหรือถ่ายภาพผู้ให้สัมภาษณ์ ต้องขออนุญาตก่อน', '[]'::jsonb, '{"value":true}'::jsonb, 'เป็นการเคารพสิทธิส่วนบุคคล', 'easy', false),
  ('f1d7a5fd-d5ad-4400-ae61-c9c24c1c0df3', (select id from public.units where no = 2), '2.2', 2, 'mcq', 'ข้อใดเป็น "เงื่อนไข" ในกรอบของปัญหา', '["ผักมีหลายชนิด","ตลาดเปิดตอนเช้า","ป้าขายผักเหี่ยวเร็ว","ต้องใช้งบไม่เกิน 300 บาท"]'::jsonb, '{"index":3}'::jsonb, 'กรอบของปัญหาระบุเงื่อนไขและข้อจำกัด เช่น งบประมาณ', 'medium', false),
  ('4074cca7-5680-449b-a1f9-e6f1eed1cb99', (select id from public.units where no = 2), '2.2', 2, 'fill', 'การวิเคราะห์ปัญหาด้วยคำถาม ใคร อะไร ที่ไหน เมื่อไร ทำไม อย่างไร เรียกว่า ______', '[]'::jsonb, '{"accept":["5W1H","5w1h"]}'::jsonb, '5W1H = Who What Where When Why How', 'medium', false),
  ('a2fb3978-bedf-405e-ac17-edb5cfd8ff90', (select id from public.units where no = 2), '2.3', 2, 'mcq', 'ข้อใดเป็นข้อมูลปฐมภูมิ', '["ผลการสัมภาษณ์ที่นักเรียนเก็บเอง","งานวิจัยที่ตีพิมพ์แล้ว","บทความในเว็บไซต์","ข้อมูลจากหนังสือเรียน"]'::jsonb, '{"index":0}'::jsonb, 'ข้อมูลปฐมภูมิคือข้อมูลที่เก็บด้วยตนเอง', 'easy', false),
  ('c0de1c8d-f464-43a1-aee6-e65ec0e83cd1', (select id from public.units where no = 2), '2.3', 2, 'true_false', 'ระหว่างระดมสมอง ควรวิจารณ์และตัดแนวคิดที่ไม่ดีทิ้งทันที', '[]'::jsonb, '{"value":false}'::jsonb, 'ช่วงระดมสมองควรเสนอให้มากที่สุดก่อน ยังไม่ตัดสิน', 'easy', false),
  ('884f4ec4-5e80-44db-aa41-ef8e87007633', (select id from public.units where no = 2), '2.3', 2, 'mcq', 'ข้อใดช่วยตรวจความน่าเชื่อถือของข้อมูลบนอินเทอร์เน็ต', '["ดูว่ามีคนกดถูกใจมาก","เลือกเว็บที่สวยที่สุด","ดูผู้เขียน วันที่เผยแพร่ และเทียบกับแหล่งอื่น","เลือกข้อมูลที่สั้นที่สุด"]'::jsonb, '{"index":2}'::jsonb, 'ตรวจผู้เขียน ความทันสมัย หลักฐาน และความสอดคล้องกับแหล่งอื่น', 'medium', false),
  ('d7c6a5d9-f16c-4f1f-ace5-b1ca47bb65e8', (select id from public.units where no = 2), '2.3', 3, 'mcq', 'แนวคิด A ได้คะแนนรวมเท่ากับแนวคิด B ควรตัดสินใจอย่างไร', '["พิจารณาเกณฑ์ที่สำคัญที่สุดตามกรอบของปัญหา","เลือกแบบสุ่ม","ทิ้งทั้งสองแนวคิด","เลือกแนวคิดที่ชอบ"]'::jsonb, '{"index":0}'::jsonb, 'ใช้เกณฑ์ที่สำคัญที่สุดเป็นตัวตัดสินพร้อมเหตุผล', 'medium', false),
  ('dd634b3c-ac88-409f-a9e6-62c0ba29f3ea', (select id from public.units where no = 2), '2.3', 2, 'true_false', 'การนำภาพจากอินเทอร์เน็ตมาใช้ในรายงาน ควรอ้างอิงแหล่งที่มาทุกครั้ง', '[]'::jsonb, '{"value":true}'::jsonb, 'ภาพเป็นทรัพย์สินทางปัญญาของผู้สร้าง', 'easy', false),
  ('f1784e7f-e81c-48a5-affa-7c19cc8e8dd8', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'ภาพแบบใดเหมาะกับการร่างแนวคิดอย่างรวดเร็วด้วยมือ', '["ภาพ 3 มิติจากโปรแกรม","ภาพถ่าย","ภาพร่าง (Sketch)","แผนที่"]'::jsonb, '{"index":2}'::jsonb, 'ภาพร่างวาดเร็วเพื่อสื่อสารรูปร่างและส่วนประกอบ', 'easy', false),
  ('2a32acc3-d97d-424a-a1ad-e5038f7e6c63', (select id from public.units where no = 2), '2.4', 3, 'true_false', 'ภาพร่างที่ดีควรระบุขนาดและวัสดุของแต่ละส่วน', '[]'::jsonb, '{"value":true}'::jsonb, 'ช่วยให้สร้างได้จริงและสื่อสารกับคนอื่นได้ชัด', 'easy', false),
  ('441b7553-0c8e-4434-aa0d-000589622c91', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'ต้องการชิ้นงานที่ใช้กลางแจ้งและโดนฝนบ่อย ควรเลือกวัสดุใด', '["ผ้าฝ้าย","พลาสติกหรือไม้เคลือบกันน้ำ","กระดาษแข็ง","กระดาษลัง"]'::jsonb, '{"index":1}'::jsonb, 'เลือกวัสดุตามสมบัติให้ตรงเงื่อนไขการใช้งาน', 'medium', false),
  ('41a3ff36-817a-4d76-a1b5-a4b017f4fef4', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'การทำต้นแบบเล็ก ๆ ด้วยกระดาษก่อนสร้างจริง มีประโยชน์อย่างไร', '["ทำให้ชิ้นงานสวยขึ้น","ใช้แทนรายงาน","ไม่ต้องทดสอบชิ้นงานจริง","เห็นข้อบกพร่องเร็วและประหยัดวัสดุ"]'::jsonb, '{"index":3}'::jsonb, 'Mock-up ช่วยลองแนวคิดก่อนลงทุนวัสดุจริง', 'medium', false),
  ('031ba8cf-0cf4-4806-a68a-44c9c6ced232', (select id from public.units where no = 2), '2.4', 3, 'fill', 'แผนภาพที่ใช้สัญลักษณ์แสดงลำดับขั้นตอนการทำงาน เรียกว่า ______', '[]'::jsonb, '{"accept":["ผังงาน","flowchart","โฟลวชาร์ต"]}'::jsonb, 'ผังงาน (Flowchart) แสดงขั้นตอนการทำงาน', 'medium', false),
  ('f561c9b0-a746-4ad9-a4e2-c5c6ca9fee2e', (select id from public.units where no = 2), '2.4', 4, 'mcq', 'ก่อนใช้สว่านเจาะ ควรปฏิบัติอย่างไร', '["เจาะเร็วที่สุด","รวบผมและสวมแว่นตานิรภัย","สวมถุงมือผ้าให้หนา","ปล่อยชิ้นงานให้ลอย"]'::jsonb, '{"index":1}'::jsonb, 'รวบผม สวมแว่น และจับชิ้นงานให้แน่น ห้ามถุงมือผ้าใกล้ดอกสว่าน', 'easy', false),
  ('2bdb388f-b174-4149-a63c-a50a31ef2c74', (select id from public.units where no = 2), '2.4', 4, 'true_false', 'เวลาตัดด้วยคัตเตอร์ควรตัดเข้าหาตัว เพื่อให้ควบคุมได้ง่าย', '[]'::jsonb, '{"value":false}'::jsonb, 'ต้องตัดออกจากตัวเพื่อความปลอดภัย', 'easy', false),
  ('10feaf04-a6f6-4699-aa3a-befc8f1e5b3e', (select id from public.units where no = 2), '2.4', 4, 'mcq', 'ข้อใดเป็นพฤติกรรมไม่ปลอดภัยในการใช้อุปกรณ์ไฟฟ้า', '["ถอดปลั๊กเมื่อเลิกใช้","จับปลั๊กขณะมือเปียก","วางหัวแร้งบนขาตั้ง","ตรวจสายไฟก่อนใช้"]'::jsonb, '{"index":1}'::jsonb, 'มือเปียกนำไฟฟ้า เสี่ยงไฟดูด', 'medium', false),
  ('d131f23e-7be6-490d-a6cf-de7f8732b8f9', (select id from public.units where no = 2), '2.4', 4, 'matching', 'จับคู่งานกับเครื่องมือที่เหมาะสม', '{"left":["ตัดไม้","เจาะรู","ติดชิ้นงานด้วยกาว","บัดกรีวงจร"],"right":["หัวแร้ง","ปืนกาวร้อน","สว่าน","เลื่อย"]}'::jsonb, '{"pairs":[3,2,1,0]}'::jsonb, 'ใช้เครื่องมือให้ถูกประเภทงาน', 'medium', false),
  ('14777cd5-d2b5-4e5c-af84-4931d175197c', (select id from public.units where no = 2), '2.4', 4, 'true_false', 'ถ้าไม่แน่ใจวิธีใช้เครื่องมือ ควรถามครูก่อนใช้งาน', '[]'::jsonb, '{"value":true}'::jsonb, 'ป้องกันอุบัติเหตุจากการใช้ผิดวิธี', 'easy', false),
  ('8b4c2816-37ae-4c04-af81-aaa7e211d2ca', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'ต้นแบบ (Prototype) สร้างขึ้นเพื่ออะไร', '["ใช้ขายทันที","ใช้ตกแต่งห้อง","ทดแทนรายงาน","ทดสอบแนวคิดก่อนทำชิ้นจริง"]'::jsonb, '{"index":3}'::jsonb, 'ต้นแบบใช้ทดสอบว่าแนวคิดทำงานได้จริงหรือไม่', 'easy', false),
  ('9a3d4a0f-c747-471f-af0e-5ac32cdef616', (select id from public.units where no = 2), '2.4', 3, 'true_false', 'ต้นแบบต้องสวยงามสมบูรณ์เหมือนสินค้าจริงเสมอ', '[]'::jsonb, '{"value":false}'::jsonb, 'ต้นแบบต้องทำงานได้ตามหลักการ ยังไม่ต้องสวย', 'easy', false),
  ('dc777e4e-9031-4aec-a7d1-3b8b1c577ed3', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'ระหว่างสร้างต้นแบบ ถ้าต้องเปลี่ยนวัสดุจากแผนเดิม ควรทำอย่างไร', '["ลบแผนเดิมทิ้ง","จดเหตุผลการเปลี่ยนไว้","หยุดทำโครงงาน","เปลี่ยนเงียบ ๆ"]'::jsonb, '{"index":1}'::jsonb, 'บันทึกการเปลี่ยนแปลงไว้ใช้ในรายงาน', 'medium', false),
  ('db375985-849f-43cf-aa9e-31c197fbec7c', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'การวางไม้บรรทัดข้างชิ้นงานตอนถ่ายภาพมีประโยชน์อย่างไร', '["ไม่มีประโยชน์","ให้ภาพสว่าง","ให้เห็นขนาดจริงของชิ้นงาน","ให้ภาพสวย"]'::jsonb, '{"index":2}'::jsonb, 'ผู้ดูประมาณขนาดจริงได้', 'easy', false),
  ('60321cfa-c738-49dd-adc6-3d26434f379b', (select id from public.units where no = 2), '2.4', 3, 'true_false', 'ควรถ่ายภาพขั้นตอนสำคัญระหว่างสร้างชิ้นงานเก็บไว้', '[]'::jsonb, '{"value":true}'::jsonb, 'ใช้เป็นหลักฐานในรายงานและการนำเสนอ', 'easy', false),
  ('8ed36254-7a88-45e1-a76a-54fc06bcf9df', (select id from public.units where no = 2), '2.5', 4, 'mcq', 'การทดสอบชิ้นงานควรทำอย่างไรจึงน่าเชื่อถือ', '["ทดสอบครั้งเดียว","ไม่ต้องบันทึกผล","ให้เพื่อนเดาผล","ทดสอบหลายครั้งแล้วหาค่าเฉลี่ย"]'::jsonb, '{"index":3}'::jsonb, 'ทดสอบซ้ำหลายครั้งลดความคลาดเคลื่อน', 'easy', false),
  ('7e548010-fc2e-4db8-acba-f848c98016a0', (select id from public.units where no = 2), '2.5', 4, 'mcq', 'ทดสอบรับน้ำหนัก 3 ครั้งได้ 420, 480 และ 510 กรัม ค่าเฉลี่ยคือเท่าใด', '["450 กรัม","480 กรัม","510 กรัม","470 กรัม"]'::jsonb, '{"index":3}'::jsonb, '(420+480+510)/3 = 470', 'medium', false),
  ('57a20529-3cf6-43cb-a02b-88517dc53393', (select id from public.units where no = 2), '2.5', 4, 'true_false', 'ถ้าทดสอบแล้วชิ้นงานไม่ผ่าน แปลว่าโครงงานล้มเหลวและต้องเลิกทำ', '[]'::jsonb, '{"value":false}'::jsonb, 'ใช้ผลทดสอบหาสาเหตุแล้วปรับปรุง', 'easy', false),
  ('9fa2c3de-77a9-4e7b-a391-ca56150b003f', (select id from public.units where no = 2), '2.5', 4, 'ordering', 'เรียงขั้นตอนการปรับปรุงเมื่อพบข้อบกพร่อง', '["ระบุส่วนที่ไม่ทำงาน","ทดสอบซ้ำ","หาสาเหตุของข้อบกพร่อง","เสนอวิธีแก้ไข"]'::jsonb, '{"order":[0,2,3,1]}'::jsonb, 'วิเคราะห์ก่อนแก้ แล้วทดสอบซ้ำเพื่อยืนยัน', 'medium', false),
  ('7e85d3bf-7318-45e1-a0c3-690ace0886a3', (select id from public.units where no = 2), '2.5', 4, 'mcq', 'ขาตั้งงอเมื่อวางน้ำหนัก ข้อใดเป็นการปรับปรุงที่สมเหตุสมผล', '["ลดการทดสอบ","เสริมโครงขาตั้งด้วยวัสดุที่แข็งแรงขึ้น","เปลี่ยนชื่อชิ้นงาน","ทาสีใหม่"]'::jsonb, '{"index":1}'::jsonb, 'แก้ที่สาเหตุคือโครงสร้างไม่แข็งแรงพอ', 'medium', false),
  ('2edd6573-6c39-46ec-a959-d4c7f9d8b506', (select id from public.units where no = 2), '2.6', 4, 'ordering', 'เรียงส่วนของรายงานโครงงานตามลำดับ', '["ปก","บทนำ","บทคัดย่อ","สรุปและข้อเสนอแนะ","ผลการดำเนินงาน","วิธีดำเนินงาน","สารบัญ","บรรณานุกรม"]'::jsonb, '{"order":[0,2,6,1,5,4,3,7]}'::jsonb, 'ลำดับมาตรฐานของรายงาน', 'medium', false),
  ('424594cc-81aa-4539-abb7-3850670f885b', (select id from public.units where no = 2), '2.6', 4, 'mcq', 'ที่มาและความสำคัญของปัญหา อยู่ในส่วนใดของรายงาน', '["ผลการดำเนินงาน","บรรณานุกรม","ภาคผนวก","บทนำ"]'::jsonb, '{"index":3}'::jsonb, 'บทนำกล่าวถึงที่มา ปัญหา วัตถุประสงค์ และขอบเขต', 'easy', false),
  ('c6bf3f6a-cf2a-4cad-aac0-4c6f15f38fa6', (select id from public.units where no = 2), '2.6', 4, 'true_false', 'ควรเขียนบทคัดย่อเป็นส่วนสุดท้ายหลังรู้ผลทั้งหมดแล้ว', '[]'::jsonb, '{"value":true}'::jsonb, 'บทคัดย่อสรุปทั้งโครงงาน จึงเขียนเมื่อรู้ผลแล้ว', 'medium', false),
  ('6989fd59-cbfd-4221-a3ab-8171d06b6fe9', (select id from public.units where no = 2), '2.6', 4, 'mcq', 'รายชื่อหนังสือและเว็บไซต์ที่ใช้ค้นข้อมูล ใส่ไว้ในส่วนใด', '["ปก","บทคัดย่อ","บรรณานุกรม","สารบัญ"]'::jsonb, '{"index":2}'::jsonb, 'บรรณานุกรมรวบรวมแหล่งอ้างอิง', 'easy', false),
  ('6bcb8638-2a18-4239-a038-18e4b4b62c49', (select id from public.units where no = 2), '2.6', 4, 'mcq', 'ตารางและกราฟผลการทดสอบ ควรอยู่ในส่วนใด', '["กิตติกรรมประกาศ","ผลการดำเนินงาน","บทนำ","ปก"]'::jsonb, '{"index":1}'::jsonb, 'ผลการดำเนินงานแสดงผลการทดสอบ', 'medium', false),
  ('54231507-3223-468c-af41-e363debc5f32', (select id from public.units where no = 2), '2.7', 4, 'mcq', 'ข้อใดเป็นเทคนิคการนำเสนอที่ดี', '["ใส่ข้อความเต็มสไลด์","อ่านสไลด์ทุกคำ","สบตาผู้ฟังและซ้อมจับเวลา","พูดเบา ๆ"]'::jsonb, '{"index":2}'::jsonb, 'สบตา พูดชัด และซ้อมก่อน', 'easy', false),
  ('1176482b-a9fe-4bcd-aa3c-bb279afd3722', (select id from public.units where no = 2), '2.7', 4, 'true_false', 'การนำเสนอควรมีผลการทดสอบและการปรับปรุงชิ้นงานด้วย', '[]'::jsonb, '{"value":true}'::jsonb, 'แสดงว่าแก้ปัญหาได้จริงและพัฒนาอย่างไร', 'easy', false),
  ('8c51eb41-06c5-4687-a695-8e9a887708a6', (select id from public.units where no = 2), '2.7', 4, 'mcq', 'ถ้าต้องการให้ผู้ฟังเห็นการทำงานของชิ้นงานจริง ควรเลือกรูปแบบใด', '["โปสเตอร์อย่างเดียว","อ่านรายงาน","สาธิตจริงหรือคลิปวิดีโอ","ส่งไฟล์ให้อ่านเอง"]'::jsonb, '{"index":2}'::jsonb, 'การสาธิตเห็นการทำงานชัดที่สุด', 'medium', false),
  ('1601c54e-3643-4e7b-a040-1bb52545ccc0', (select id from public.units where no = 2), '2.7', 4, 'mcq', 'เมื่อผู้ฟังให้ข้อเสนอแนะ ควรทำอย่างไร', '["โต้แย้งทันที","จบการนำเสนอ","รับฟังและจดไว้พัฒนาต่อ","ไม่สนใจ"]'::jsonb, '{"index":2}'::jsonb, 'ข้อเสนอแนะช่วยพัฒนาผลงาน', 'easy', false),
  ('bb2025ac-61df-41d4-a6fb-3a6be23abf07', (select id from public.units where no = 2), '2.7', 4, 'true_false', 'สไลด์ที่ดีควรมีข้อความยาวมากเพื่อให้ผู้ฟังอ่านเองได้ครบ', '[]'::jsonb, '{"value":false}'::jsonb, 'สไลด์ควรข้อความน้อย ภาพเยอะ', 'medium', false),
  ('56cbcb95-a21b-4786-a027-79b40839f7da', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'การเปลี่ยนกล่องข้าวเกรียบให้ปิดซ้ำได้และเก็บความกรอบ เป็นการเพิ่มมูลค่าด้านใด', '["ขยายร้าน","บรรจุภัณฑ์","ลดราคา","เปลี่ยนสูตร"]'::jsonb, '{"index":1}'::jsonb, 'เพิ่มมูลค่าด้วยการพัฒนาบรรจุภัณฑ์', 'easy', false),
  ('60e0bc70-b5e5-40d3-aa75-583affd94ad0', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'กระติกน้ำที่บอกอุณหภูมิน้ำได้ เป็นการเพิ่มมูลค่าด้านใด', '["รูปลักษณ์","การตลาด","ฟังก์ชันการใช้งาน","วัสดุ"]'::jsonb, '{"index":2}'::jsonb, 'เพิ่มความสามารถใหม่ = เพิ่มฟังก์ชัน', 'medium', false),
  ('334931af-2bd5-4493-ad5f-226e582896f6', (select id from public.units where no = 3), '3.1', 3, 'true_false', 'การเล่าเรื่องภูมิปัญญาชุมชนที่อยู่เบื้องหลังสินค้า ช่วยเพิ่มมูลค่าได้', '[]'::jsonb, '{"value":true}'::jsonb, 'การเล่าเรื่องแบรนด์ทำให้สินค้ามีคุณค่าในใจผู้ซื้อ', 'easy', false),
  ('2aa2ca57-c86c-4653-a621-bb780b021616', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'เดิมขายผ้าทอผืนละ 300 บาท หลังออกแบบใหม่ขาย 500 บาท ต้นทุนเพิ่ม 80 บาท กำไรเพิ่มขึ้นผืนละเท่าใด', '["500 บาท","80 บาท","200 บาท","120 บาท"]'::jsonb, '{"index":3}'::jsonb, 'มูลค่าเพิ่ม 200 − ต้นทุนเพิ่ม 80 = 120 บาท', 'hard', false),
  ('a9c60950-301e-4832-ae26-9945751678e5', (select id from public.units where no = 3), '3.1', 3, 'matching', 'จับคู่แนวทางเพิ่มมูลค่ากับตัวอย่าง', '{"left":["รูปลักษณ์","วัสดุ","การตลาด"],"right":["ใช้วัสดุธรรมชาติย่อยสลายได้","ขายผ่านช่องทางออนไลน์พร้อมเรื่องราวแบรนด์","เปลี่ยนลายผ้าให้ทันสมัย"]}'::jsonb, '{"pairs":[2,0,1]}'::jsonb, 'มูลค่าเพิ่มได้หลายด้าน', 'medium', false),
  ('5bb8ca86-3ee6-4977-aa56-c3321cb0d589', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'เพลงที่แต่งขึ้นใหม่ได้รับความคุ้มครองตามทรัพย์สินทางปัญญาประเภทใด', '["สิทธิบัตร","เครื่องหมายการค้า","ลิขสิทธิ์","สิ่งบ่งชี้ทางภูมิศาสตร์"]'::jsonb, '{"index":2}'::jsonb, 'งานสร้างสรรค์ เช่น เพลง หนังสือ ภาพ ได้รับลิขสิทธิ์', 'easy', false),
  ('767ae732-b89d-4c64-abbb-659dedd6aa53', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'โลโก้ของแบรนด์สินค้าควรจดทะเบียนเป็นทรัพย์สินทางปัญญาประเภทใด', '["ความลับทางการค้า","อนุสิทธิบัตร","เครื่องหมายการค้า","ลิขสิทธิ์"]'::jsonb, '{"index":2}'::jsonb, 'เครื่องหมายการค้าใช้แยกสินค้า/บริการของเรากับผู้อื่น', 'easy', false),
  ('33295c27-400e-4dd2-a6b6-184bad9988f4', (select id from public.units where no = 3), '3.2', 3, 'true_false', 'ลิขสิทธิ์เกิดขึ้นทันทีที่สร้างผลงาน โดยไม่ต้องจดทะเบียน', '[]'::jsonb, '{"value":true}'::jsonb, 'ต่างจากสิทธิบัตรและเครื่องหมายการค้าที่ต้องยื่นจดทะเบียน', 'medium', false),
  ('56f56510-1190-45d6-a643-207379bdaa48', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'สูตรน้ำจิ้มของร้านที่ไม่เปิดเผยให้ใครรู้ จัดเป็นทรัพย์สินทางปัญญาประเภทใด', '["สิทธิบัตรการประดิษฐ์","ความลับทางการค้า","สิ่งบ่งชี้ทางภูมิศาสตร์","ลิขสิทธิ์"]'::jsonb, '{"index":1}'::jsonb, 'ข้อมูลที่มีมูลค่าเพราะเป็นความลับ', 'medium', false),
  ('ce4fa0b9-8706-47eb-aa45-39b12dd32223', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'ข้าวหอมมะลิทุ่งกุลาร้องไห้ เป็นตัวอย่างของทรัพย์สินทางปัญญาประเภทใด', '["ลิขสิทธิ์","อนุสิทธิบัตร","สิ่งบ่งชี้ทางภูมิศาสตร์","เครื่องหมายการค้า"]'::jsonb, '{"index":2}'::jsonb, 'คุณภาพสินค้าเชื่อมโยงกับแหล่งผลิตเฉพาะถิ่น', 'medium', false),
  ('65fea9d7-9bcc-4488-a061-65bd82e9d382', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'การประดิษฐ์ที่ปรับปรุงเล็กน้อย ไม่ซับซ้อนมาก เช่น ด้ามจับพับได้ เหมาะกับการขอรับความคุ้มครองแบบใด', '["อนุสิทธิบัตร","สิ่งบ่งชี้ทางภูมิศาสตร์","ลิขสิทธิ์","ความลับทางการค้า"]'::jsonb, '{"index":0}'::jsonb, 'อนุสิทธิบัตรเหมาะกับการประดิษฐ์ที่ไม่ซับซ้อน', 'medium', false),
  ('8b0d2271-735d-4379-a99c-1b052fa42eda', (select id from public.units where no = 3), '3.2', 3, 'true_false', 'การนำภาพของคนอื่นมาใช้ในโฆษณาสินค้าของเรา ควรขออนุญาตเจ้าของก่อน', '[]'::jsonb, '{"value":true}'::jsonb, 'การใช้เชิงพาณิชย์ต้องได้รับอนุญาต', 'easy', false),
  ('a26b9026-0980-4559-a4ba-be4ee0aaa8c3', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'ก่อนตัดสินใจเพิ่มมูลค่าผลงาน ควรเริ่มจากข้อใด', '["ตั้งราคาสูงที่สุด","ลอกแบบสินค้าดัง","เลือกสีที่ตนชอบ","ศึกษาความต้องการของผู้ใช้กลุ่มเป้าหมาย"]'::jsonb, '{"index":3}'::jsonb, 'มูลค่าเพิ่มต้องตอบความต้องการจริงของผู้ใช้', 'medium', false),
  ('c89df1e2-ffc1-4a67-a988-08b4fbb2945f', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'ก่อนนำชื่อแบรนด์ที่คิดเองไปจดเครื่องหมายการค้า ควรตรวจสอบสิ่งใด', '["มีสีสวย","ไม่ซ้ำหรือคล้ายของผู้อื่น","ยาวที่สุด","เป็นภาษาอังกฤษ"]'::jsonb, '{"index":1}'::jsonb, 'เครื่องหมายต้องไม่ซ้ำหรือคล้ายจนสับสน', 'medium', false),
  ('bfb9e4d9-7828-4f10-adf6-d714cde7d418', (select id from public.units where no = 3), '3.1', 3, 'true_false', 'การเพิ่มมูลค่าควรคำนึงถึงผลกระทบต่อสิ่งแวดล้อมด้วย', '[]'::jsonb, '{"value":true}'::jsonb, 'เช่น เลือกวัสดุที่ย่อยสลายได้', 'medium', false),
  ('e26d7b43-985d-436e-af80-301514608e63', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'เครือข่ายยุคใดเป็นยุคแรกที่ใช้สัญญาณดิจิทัล', '["2G","1G","3G","5G"]'::jsonb, '{"index":0}'::jsonb, '1G เป็นแอนะล็อก 2G เริ่มดิจิทัล', 'easy', false),
  ('ad1ae853-7de1-4b58-a1fb-95504b0f9447', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'การดูวิดีโอสตรีมมิงความละเอียดสูงบนมือถือได้ลื่นไหล เริ่มแพร่หลายในยุคใด', '["2G","1G","4G","ยังทำไม่ได้"]'::jsonb, '{"index":2}'::jsonb, '4G ความเร็วสูงรองรับสตรีมมิง', 'easy', false),
  ('962d8f5e-6fab-4a6b-af18-54655a10a513', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'ข้อใดเป็นตัวอย่างของ Smart City', '["ไฟจราจรปรับเวลาตามปริมาณรถอัตโนมัติ","สร้างตึกสูง","เพิ่มป้ายรถเมล์","ปลูกต้นไม้ริมถนน"]'::jsonb, '{"index":0}'::jsonb, 'ใช้ข้อมูลและ IoT บริหารเมือง', 'medium', false),
  ('d7b6aa60-b092-47d3-a497-7c6634cfee11', (select id from public.units where no = 1), '1.1', 1, 'true_false', 'คลื่นความถี่สูงของ 5G เดินทางได้ไกลและทะลุสิ่งกีดขวางได้ดีกว่าคลื่นความถี่ต่ำ', '[]'::jsonb, '{"value":false}'::jsonb, 'คลื่นความถี่สูงเดินทางได้ใกล้กว่า จึงต้องมีเสาถี่ขึ้น', 'medium', false),
  ('b7bbae8e-e922-48a7-acee-263bd1cac21f', (select id from public.units where no = 1), '1.1', 1, 'mcq', 'การผ่าตัดทางไกลต้องอาศัยคุณสมบัติใดของเครือข่ายมากที่สุด', '["ราคาแพ็กเกจถูก","แบตเตอรี่อึด","หน้าจอใหญ่","ความหน่วงต่ำและเสถียร"]'::jsonb, '{"index":3}'::jsonb, 'แพทย์ต้องควบคุมเครื่องมือแบบทันที', 'medium', false),
  ('e453ffa6-55e2-44e6-a573-3e8e1984625d', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'รถยนต์ประเภทใดมีทั้งเครื่องยนต์และมอเตอร์ไฟฟ้า และเสียบปลั๊กชาร์จได้', '["BEV","HEV","PHEV","FCEV"]'::jsonb, '{"index":2}'::jsonb, 'PHEV = Plug-in Hybrid', 'easy', false),
  ('dad1a993-fbb1-4e28-a161-6ddd3b786d6b', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'ข้อใดเป็นข้อจำกัดของรถยนต์ไฟฟ้าในปัจจุบัน', '["สถานีชาร์จยังไม่ทั่วถึง","ไม่มีไอเสียจากท่อ","บำรุงรักษาง่าย","เสียงเงียบ"]'::jsonb, '{"index":0}'::jsonb, 'ข้ออื่นเป็นข้อดี', 'medium', false),
  ('cca04f17-b505-4499-ab25-c4449d886528', (select id from public.units where no = 1), '1.2', 1, 'true_false', 'เมื่อรถยนต์ไฟฟ้าเบรก มอเตอร์สามารถเปลี่ยนพลังงานกลกลับเป็นพลังงานไฟฟ้าเก็บในแบตเตอรี่ได้', '[]'::jsonb, '{"value":true}'::jsonb, 'เรียกว่า Regenerative braking', 'medium', false),
  ('3ce93ae8-737d-418d-a7dc-3eb79a703cd6', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'ชาร์จแบตเตอรี่ 40 kWh เต็มหนึ่งครั้ง ค่าไฟหน่วยละ 4 บาท จะเสียค่าไฟประมาณเท่าใด', '["400 บาท","160 บาท","40 บาท","80 บาท"]'::jsonb, '{"index":1}'::jsonb, '40 × 4 = 160 บาท', 'hard', false),
  ('e0535157-5556-4bb7-aefa-46055b025fd1', (select id from public.units where no = 1), '1.2', 1, 'mcq', 'มอเตอร์ไฟฟ้าทำงานโดยอาศัยความรู้วิทยาศาสตร์เรื่องใด', '["การระเหย","การหักเหของแสง","เสียงก้อง","แม่เหล็กไฟฟ้า"]'::jsonb, '{"index":3}'::jsonb, 'มอเตอร์เปลี่ยนพลังงานไฟฟ้าเป็นพลังงานกลด้วยแม่เหล็กไฟฟ้า', 'medium', false),
  ('bd73493b-954a-476f-a742-9701fce9866b', (select id from public.units where no = 1), '1.3', 1, 'mcq', 'เครื่องสแกนที่จุดชำระเงินในร้านสะดวกซื้อ ส่วนใหญ่อ่านข้อมูลจากสิ่งใด', '["Barcode","ดาวเทียม","GPS","RFID ฝังในตัวลูกค้า"]'::jsonb, '{"index":0}'::jsonb, 'ป้ายบาร์โค้ดบนสินค้า', 'easy', false),
  ('06d8ff25-11ce-4822-a779-4f8b4fe6f911', (select id from public.units where no = 1), '1.3', 1, 'mcq', 'ลูกค้าใช้มือถือสแกนเพื่อดูสถานะพัสดุ ควรพิมพ์สิ่งใดบนใบปะหน้า', '["ภาพการ์ตูน","QR Code","ลายเซ็น","GPS"]'::jsonb, '{"index":1}'::jsonb, 'QR Code สแกนด้วยกล้องมือถือได้ง่าย', 'medium', false),
  ('f6358b10-275b-47f7-ac4a-f3eb0cf1a697', (select id from public.units where no = 1), '1.3', 1, 'true_false', 'ระบบจัดการคลังสินค้า (WMS) ช่วยบอกตำแหน่งที่เก็บและจำนวนสินค้าคงเหลือ', '[]'::jsonb, '{"value":true}'::jsonb, 'WMS = Warehouse Management System', 'easy', false),
  ('c7340a6e-85fb-4fb5-a828-98c4667817ca', (select id from public.units where no = 1), '1.3', 1, 'mcq', 'ขนส่งสินค้าสดจากเชียงใหม่ไปญี่ปุ่นให้ถึงภายใน 1 วัน ควรเลือกการขนส่งแบบใด', '["ทางอากาศ","ทางเรือ","ทางท่อ","ทางรถไฟ"]'::jsonb, '{"index":0}'::jsonb, 'ทางอากาศเร็วที่สุดสำหรับระยะไกลข้ามประเทศ', 'hard', false),
  ('c06e6bea-1d73-4c6a-a1be-75685b2ccd20', (select id from public.units where no = 1), '1', 1, 'mcq', 'ข้อใดเป็นปัจจัยด้านสิ่งแวดล้อมที่ผลักดันให้เกิดรถยนต์ไฟฟ้า', '["คนชอบรถสีขาว","ราคาน้ำมันลดลง","ปัญหามลพิษทางอากาศ","ถนนกว้างขึ้น"]'::jsonb, '{"index":2}'::jsonb, 'มลพิษจากไอเสียเป็นแรงผลักดันสำคัญ', 'medium', false),
  ('8546c1c9-7d7c-4173-a323-1133419c4edf', (select id from public.units where no = 1), '1', 1, 'matching', 'จับคู่ปัจจัยการเปลี่ยนแปลงเทคโนโลยีกับตัวอย่าง', '{"left":["ความต้องการของมนุษย์","เศรษฐกิจ","สิ่งแวดล้อม","ความรู้วิทยาศาสตร์"],"right":["ค้นพบวัสดุแบตเตอรี่แบบใหม่","ต้องการลดการปล่อยไอเสีย","บริษัทแข่งกันลดต้นทุน","อยากสื่อสารเห็นหน้ากันแม้อยู่ไกล"]}'::jsonb, '{"pairs":[3,2,1,0]}'::jsonb, 'ปัจจัยหลายด้านส่งผลร่วมกัน', 'medium', false),
  ('add88f27-0d48-4890-ad5e-866ce21420b9', (select id from public.units where no = 1), '1', 1, 'true_false', 'เทคโนโลยีกับวิทยาศาสตร์และคณิตศาสตร์ไม่มีความเกี่ยวข้องกัน', '[]'::jsonb, '{"value":false}'::jsonb, 'เทคโนโลยีนำความรู้วิทยาศาสตร์และคณิตศาสตร์มาใช้แก้ปัญหา', 'easy', false),
  ('ffb70467-1e03-497e-a129-9221f1885db3', (select id from public.units where no = 1), '1.1', 1, 'fill', 'อินเทอร์เน็ตของสรรพสิ่ง มีชื่อย่อภาษาอังกฤษว่า ______', '[]'::jsonb, '{"accept":["IoT","iot"]}'::jsonb, 'Internet of Things', 'medium', false),
  ('1a0bb3fc-9807-4b09-a3c6-1c6dc79b3767', (select id from public.units where no = 1), '1.1', 1, 'ordering', 'เรียงยุคของเครือข่ายโทรศัพท์เคลื่อนที่จากเก่าไปใหม่', '["4G สตรีมมิงความเร็วสูง","3G อินเทอร์เน็ตบนมือถือ","1G โทรด้วยเสียงแอนะล็อก","5G หน่วงต่ำ เชื่อมอุปกรณ์จำนวนมาก","2G ส่ง SMS ได้"]'::jsonb, '{"order":[2,4,1,0,3]}'::jsonb, '1G → 5G', 'medium', false),
  ('cd0fed41-2b9d-42d3-a926-3eb8add0caca', (select id from public.units where no = 1), '1', 1, 'short', 'เลือกเทคโนโลยี 1 อย่างจากหน่วยนี้ อธิบายว่าเกี่ยวข้องกับวิทยาศาสตร์หรือคณิตศาสตร์อย่างไร', '[]'::jsonb, null, 'ครูตรวจ: ระบุเทคโนโลยีและเชื่อมโยงความรู้วิทยาศาสตร์/คณิตศาสตร์ได้ถูกต้อง', 'medium', false),
  ('94ed83a4-c216-43a7-ad94-4acfc3319148', (select id from public.units where no = 2), '2.1', 3, 'mcq', 'ขั้นแรกของกระบวนการออกแบบเชิงวิศวกรรมคือข้อใด', '["นำเสนอ","ระบุปัญหา","ซื้อวัสดุ","ทดสอบชิ้นงาน"]'::jsonb, '{"index":1}'::jsonb, 'ต้องรู้ปัญหาก่อนจึงจะแก้ได้ตรงจุด', 'easy', false),
  ('0f2f88bd-950b-480b-aeb6-8bf9ce1396bf', (select id from public.units where no = 2), '2.1', 3, 'mcq', '"ค้นข้อมูลวิธีแก้ปัญหาที่คนอื่นเคยทำ" อยู่ในขั้นใด', '["ระบุปัญหา","นำเสนอ","ทดสอบ","รวบรวมข้อมูลและแนวคิดที่เกี่ยวข้อง"]'::jsonb, '{"index":3}'::jsonb, 'เป็นการรวบรวมข้อมูลและแนวคิด', 'medium', false),
  ('d07c006c-c75f-44a0-a8b7-68a3c4759cf2', (select id from public.units where no = 2), '2.1', 3, 'matching', 'จับคู่สถานการณ์กับขั้นตอนการออกแบบเชิงวิศวกรรม', '{"left":["สัมภาษณ์ชาวบ้านเรื่องปัญหาน้ำท่วมขัง","วาดภาพร่างชิ้นงาน","วัดว่าชิ้นงานรับน้ำหนักได้เท่าไร","ทำโปสเตอร์เล่าผลงาน"],"right":["ทดสอบ ประเมินผล ปรับปรุง","ออกแบบวิธีการแก้ปัญหา","นำเสนอ","ระบุปัญหา"]}'::jsonb, '{"pairs":[3,1,0,2]}'::jsonb, 'แต่ละกิจกรรมอยู่ในขั้นที่ต่างกัน', 'medium', false),
  ('41bf8586-2782-4eca-a059-ea5d0c2d7898', (select id from public.units where no = 2), '2.2', 2, 'mcq', 'เครื่องมือใดช่วยวิเคราะห์ปัญหาให้ครบทุกแง่มุม', '["ตารางสูตรคูณ","5W1H","SWOT ของบริษัท","ปฏิทิน"]'::jsonb, '{"index":1}'::jsonb, '5W1H ครอบคลุม ใคร อะไร ที่ไหน เมื่อไร ทำไม อย่างไร', 'easy', false),
  ('101b21f8-cc1b-4234-aa60-59a6dace6398', (select id from public.units where no = 2), '2.2', 2, 'mcq', 'ข้อใดเป็นกรอบของปัญหาที่ชัดเจนที่สุด', '["ออกแบบที่บังแดดแผงผัก งบไม่เกิน 300 บาท ไม่ใช้ไฟฟ้า ยกได้คนเดียว","ช่วยแม่ค้า","ทำให้ผักไม่เหี่ยว","ทำของสวย ๆ ให้ตลาด"]'::jsonb, '{"index":0}'::jsonb, 'ระบุสิ่งที่ต้องทำพร้อมเงื่อนไขชัดเจน', 'medium', false),
  ('93cec945-e551-427b-ad0e-b7c43ed85dc8', (select id from public.units where no = 2), '2.2', 2, 'true_false', 'การสังเกตและการสัมภาษณ์เป็นวิธีค้นหาปัญหาในชุมชนได้', '[]'::jsonb, '{"value":true}'::jsonb, 'ได้ข้อมูลจากผู้ที่เจอปัญหาจริง', 'easy', false),
  ('6860dc65-901b-4f59-a8ca-6ab3c1afc43a', (select id from public.units where no = 2), '2.3', 2, 'mcq', 'ข้อใดเป็นข้อมูลทุติยภูมิ', '["สำรวจจำนวนรถหน้าโรงเรียนด้วยตนเอง","ทดลองเอง","สถิติจากเว็บไซต์หน่วยงานรัฐ","สัมภาษณ์ครู"]'::jsonb, '{"index":2}'::jsonb, 'ข้อมูลที่ผู้อื่นรวบรวมไว้แล้ว', 'medium', false),
  ('45b5d5f7-d178-43dc-ab45-1ba6a69286eb', (select id from public.units where no = 2), '2.3', 3, 'mcq', 'เกณฑ์ใดไม่เหมาะใช้เปรียบเทียบแนวคิดแก้ปัญหา', '["ความปลอดภัย","ชื่อเพื่อนที่เสนอ","ความเป็นไปได้","ต้นทุน"]'::jsonb, '{"index":1}'::jsonb, 'ต้องใช้เกณฑ์ที่วัดคุณภาพของแนวคิด', 'medium', false),
  ('fb17cb2a-7314-4dd0-a71f-deb1b68b9453', (select id from public.units where no = 2), '2.3', 2, 'true_false', 'การคัดลอกข้อความจากเว็บไซต์มาใส่รายงานโดยไม่อ้างอิง ถือเป็นการละเมิดทรัพย์สินทางปัญญา', '[]'::jsonb, '{"value":true}'::jsonb, 'ต้องอ้างอิงแหล่งที่มา', 'medium', false),
  ('2d4d4754-29f7-4061-ac38-3da31316adf1', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'การเลือกวัสดุควรพิจารณาข้อใดเป็นหลัก', '["วัสดุที่แพงที่สุด","สีที่ชอบ","สมบัติของวัสดุ ราคา และความปลอดภัย","ยี่ห้อดัง"]'::jsonb, '{"index":2}'::jsonb, 'เลือกตามความเหมาะสมกับงานและเงื่อนไข', 'easy', false),
  ('6b14547f-2606-4d2b-afb8-4df24cec9574', (select id from public.units where no = 2), '2.4', 3, 'mcq', 'ภาพที่แสดงด้านหน้า ด้านข้าง และด้านบนของชิ้นงาน พร้อมบอกขนาด เรียกว่าอะไร', '["ภาพถ่าย","การ์ตูน","ภาพฉาย","ภาพร่างอิสระ"]'::jsonb, '{"index":2}'::jsonb, 'ภาพฉายแสดงมุมมองหลายด้านพร้อมขนาด', 'medium', false),
  ('7fc4d507-f06b-4c24-a500-1f979e5acba9', (select id from public.units where no = 2), '2.4', 4, 'true_false', 'ระหว่างใช้เครื่องมือที่มีฝุ่นหรือเศษกระเด็น ควรสวมแว่นตานิรภัย', '[]'::jsonb, '{"value":true}'::jsonb, 'ป้องกันอันตรายต่อดวงตา', 'easy', false),
  ('6e7438e3-09ac-43d4-a22e-deb18a56244b', (select id from public.units where no = 2), '2.4', 4, 'mcq', 'การใช้ปืนกาวร้อนอย่างปลอดภัยคือข้อใด', '["วางบนขาตั้งเมื่อไม่ใช้","ใช้ใกล้น้ำ","เสียบทิ้งไว้ข้ามคืน","จับหัวปืนเพื่อทดสอบความร้อน"]'::jsonb, '{"index":0}'::jsonb, 'หัวปืนร้อนมาก ต้องวางบนขาตั้ง', 'medium', false),
  ('c5bb4ea3-437d-448f-a1f8-48c653c172a2', (select id from public.units where no = 2), '2.5', 4, 'mcq', 'ข้อใดเป็นเกณฑ์การทดสอบที่วัดผลได้ชัดเจน', '["เพื่อนชอบ","ชิ้นงานดูดี","ใช้งานได้พอสมควร","รับน้ำหนักได้อย่างน้อย 500 กรัม"]'::jsonb, '{"index":3}'::jsonb, 'เกณฑ์ที่ดีต้องวัดเป็นตัวเลขได้', 'medium', false),
  ('1ed32e32-050c-4459-a2e4-3000be73b5c2', (select id from public.units where no = 2), '2.5', 4, 'true_false', 'การบันทึกผลทดสอบควรบันทึกตามจริง แม้ผลจะไม่ผ่าน', '[]'::jsonb, '{"value":true}'::jsonb, 'ผลจริงใช้วิเคราะห์และปรับปรุง', 'medium', false),
  ('005d2f3e-c82c-4bee-a344-3b1742c95641', (select id from public.units where no = 2), '2.6', 4, 'mcq', 'วัตถุประสงค์และขอบเขตของโครงงาน อยู่ในส่วนใดของรายงาน', '["บรรณานุกรม","บทนำ","ภาคผนวก","ปก"]'::jsonb, '{"index":1}'::jsonb, 'อยู่ในบทนำ', 'easy', false),
  ('80ab36ba-9c35-4b20-a71f-1d963bf248fa', (select id from public.units where no = 2), '2.7', 4, 'mcq', 'โครงเรื่องการนำเสนอโครงงานข้อใดเหมาะสมที่สุด', '["ปัญหา → แนวคิด → การสร้าง → ผลทดสอบ → สรุป","สรุป → ปก → ผลทดสอบ","แสดงแต่ภาพสวย ๆ","เล่าแต่ความยากลำบาก"]'::jsonb, '{"index":0}'::jsonb, 'เล่าตามกระบวนการแก้ปัญหา', 'medium', false),
  ('13cdd027-8147-411c-a715-e561e6440ea5', (select id from public.units where no = 2), '2.4', 3, 'fill', 'ชิ้นงานที่สร้างขึ้นเพื่อทดสอบแนวคิดก่อนผลิตจริง เรียกว่า ______', '[]'::jsonb, '{"accept":["ต้นแบบ","ชิ้นงานต้นแบบ","prototype","โพรโทไทป์"]}'::jsonb, 'ต้นแบบ (Prototype)', 'medium', false),
  ('98405264-a3d6-4225-ac4c-710319f11e23', (select id from public.units where no = 2), '2.5', 4, 'ordering', 'เรียงขั้นตอนการทดสอบชิ้นงาน', '["วิเคราะห์ผลและปรับปรุง","บันทึกผลลงตาราง","ทดสอบหลายครั้ง","กำหนดสิ่งที่จะทดสอบและเกณฑ์ผ่าน"]'::jsonb, '{"order":[3,2,1,0]}'::jsonb, 'วางแผนก่อนทดสอบ แล้วบันทึกและวิเคราะห์', 'hard', false),
  ('b9270064-7f6b-4b9d-a95a-a44ae9bdcbab', (select id from public.units where no = 2), '2.2', 2, 'short', 'เขียนกรอบของปัญหาของโครงงานตนเอง พร้อมเงื่อนไขอย่างน้อย 2 ข้อ', '[]'::jsonb, null, 'ครูตรวจ: ระบุปัญหาชัดเจน มีเงื่อนไข/ข้อจำกัดอย่างน้อย 2 ข้อ', 'medium', false),
  ('80aaccdc-bf3c-4559-a8b9-22c844157196', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'การเพิ่มมูลค่าให้ผลิตภัณฑ์หมายถึงข้อใด', '["ลดคุณภาพเพื่อลดต้นทุน","ขึ้นราคาโดยไม่ปรับปรุง","ทำให้ผู้ใช้เห็นคุณค่ามากขึ้น","เลิกผลิต"]'::jsonb, '{"index":2}'::jsonb, 'ทำให้ผลิตภัณฑ์มีคุณค่าในสายตาผู้ใช้มากขึ้น', 'easy', false),
  ('b17b2432-4ac4-483f-a3ec-c57bc18d0a61', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'การออกแบบลวดลายผ้าทอให้ทันสมัยขึ้น เป็นการเพิ่มมูลค่าด้านใด', '["ฟังก์ชัน","การขนส่ง","รูปลักษณ์","บรรจุภัณฑ์"]'::jsonb, '{"index":2}'::jsonb, 'เปลี่ยนรูปลักษณ์ภายนอก', 'medium', false),
  ('713911b0-6b8e-411a-aac7-b5ae7f5305f6', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'ข้อใดเป็นการเพิ่มมูลค่าด้านการตลาด', '["เปลี่ยนสี","ทำเพจเล่าเรื่องชุมชนและขายออนไลน์","ใช้วัสดุใหม่","เพิ่มช่องใส่ของ"]'::jsonb, '{"index":1}'::jsonb, 'การตลาดรวมถึงช่องทางขายและการเล่าเรื่อง', 'medium', false),
  ('9a322e11-25a1-401f-a672-5d3920689235', (select id from public.units where no = 3), '3.1', 3, 'true_false', 'การเพิ่มมูลค่าทุกครั้งต้องทำให้ต้นทุนลดลง', '[]'::jsonb, '{"value":false}'::jsonb, 'อาจเพิ่มต้นทุนได้ แต่ราคาขายหรือคุณค่าต้องเพิ่มขึ้นคุ้มค่า', 'medium', false),
  ('4dc38a5d-2d49-4024-ac97-914188f1406a', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'ข้าวเกรียบขายถุงละ 20 บาท เปลี่ยนบรรจุภัณฑ์ใหม่ต้นทุนเพิ่ม 5 บาท ขายได้ 35 บาท มูลค่าที่เพิ่มขึ้น (ราคาขาย) เท่าใด', '["35 บาท","5 บาท","10 บาท","15 บาท"]'::jsonb, '{"index":3}'::jsonb, '35 − 20 = 15 บาท (กำไรเพิ่มจริง 10 บาท)', 'hard', false),
  ('eaa03df6-0930-40e3-a4d9-e260715a4fd1', (select id from public.units where no = 3), '3.1', 3, 'fill', 'มาตรฐานผลิตภัณฑ์ชุมชน มีชื่อย่อว่า ______', '[]'::jsonb, '{"accept":["มผช.","มผช"]}'::jsonb, 'มผช. = มาตรฐานผลิตภัณฑ์ชุมชน', 'easy', false),
  ('a65c7f6f-fbac-4fb0-a1d2-5c767e8d3ff4', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'หน่วยงานที่ดูแลเรื่องทรัพย์สินทางปัญญาในประเทศไทยคือข้อใด', '["กรมการขนส่งทางบก","กรมทรัพย์สินทางปัญญา","กรมสรรพากร","กรมอุตุนิยมวิทยา"]'::jsonb, '{"index":1}'::jsonb, 'กรมทรัพย์สินทางปัญญา กระทรวงพาณิชย์', 'easy', false),
  ('d83dadcb-b16c-4873-a6c2-4ac647bce8ab', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'โปรแกรมคอมพิวเตอร์ที่เขียนขึ้นใหม่ได้รับความคุ้มครองแบบใด', '["สิ่งบ่งชี้ทางภูมิศาสตร์","ความลับทางการค้าเท่านั้น","ลิขสิทธิ์","เครื่องหมายการค้า"]'::jsonb, '{"index":2}'::jsonb, 'โปรแกรมคอมพิวเตอร์เป็นงานอันมีลิขสิทธิ์', 'easy', false),
  ('538d14c2-5f16-4fe7-a59e-09dece24d6ba', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'รูปทรงขวดน้ำแบบใหม่ที่สวยงามแปลกตา ควรขอรับความคุ้มครองแบบใด', '["ลิขสิทธิ์เพลง","สิ่งบ่งชี้ทางภูมิศาสตร์","สิทธิบัตรการออกแบบผลิตภัณฑ์","ความลับทางการค้า"]'::jsonb, '{"index":2}'::jsonb, 'คุ้มครองรูปร่าง ลวดลาย สีของผลิตภัณฑ์', 'medium', false),
  ('8004f195-3f6e-4160-a2ad-8c6f22a7ef89', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'กลไกใหม่ของเครื่องจักรที่มีขั้นการประดิษฐ์สูงขึ้น ควรขอรับความคุ้มครองแบบใด', '["สิทธิบัตรการประดิษฐ์","ลิขสิทธิ์","สิ่งบ่งชี้ทางภูมิศาสตร์","เครื่องหมายการค้า"]'::jsonb, '{"index":0}'::jsonb, 'การประดิษฐ์ใหม่ที่มีขั้นการประดิษฐ์สูงขึ้น', 'medium', false),
  ('8a53af86-c93d-4824-ad71-9e1b0e3e3e40', (select id from public.units where no = 3), '3.2', 3, 'true_false', 'สิทธิบัตรและเครื่องหมายการค้าต้องยื่นจดทะเบียนจึงจะได้รับความคุ้มครอง', '[]'::jsonb, '{"value":true}'::jsonb, 'ต่างจากลิขสิทธิ์ที่เกิดขึ้นทันที', 'medium', false),
  ('29298ae0-bed9-46db-a107-d45a700d958c', (select id from public.units where no = 3), '3.2', 3, 'matching', 'จับคู่ตัวอย่างกับประเภททรัพย์สินทางปัญญา', '{"left":["นิยายที่แต่งเอง","โลโก้ร้านกาแฟ","สูตรลับของน้ำซุป","ส้มโอนครชัยศรี"],"right":["สิ่งบ่งชี้ทางภูมิศาสตร์","เครื่องหมายการค้า","ความลับทางการค้า","ลิขสิทธิ์"]}'::jsonb, '{"pairs":[3,1,2,0]}'::jsonb, 'แต่ละประเภทคุ้มครองต่างกัน', 'medium', false),
  ('f15b16a1-1ff1-459e-a203-9bc6a4f47cda', (select id from public.units where no = 3), '3.2', 3, 'true_false', 'ดาวน์โหลดภาพยนตร์ละเมิดลิขสิทธิ์มาแจกเพื่อน ไม่ผิดถ้าไม่ได้ขาย', '[]'::jsonb, '{"value":false}'::jsonb, 'การเผยแพร่โดยไม่ได้รับอนุญาตเป็นการละเมิด แม้ไม่ได้ขาย', 'easy', false),
  ('01d5cd60-ae34-4137-a323-cb96c983f1ba', (select id from public.units where no = 3), '3.2', 3, 'mcq', 'ข้อใดเป็นวิธีใช้ผลงานของผู้อื่นอย่างถูกต้อง', '["ใช้สื่อ Creative Commons ตามเงื่อนไขที่กำหนด","แก้สีแล้วอ้างว่าเป็นของตน","ลบชื่อเจ้าของออก","ใช้ได้เลยถ้าหาเจอในอินเทอร์เน็ต"]'::jsonb, '{"index":0}'::jsonb, 'ใช้ตามสัญญาอนุญาตและอ้างอิง', 'medium', false),
  ('04a51edc-f09d-46e5-ad48-ca14a61e9da4', (select id from public.units where no = 3), '3.2', 3, 'mcq', '"ด้ามจับกระทะแบบพับได้" ที่ปรับปรุงจากของเดิมเล็กน้อย เหมาะกับข้อใด', '["ลิขสิทธิ์","สิ่งบ่งชี้ทางภูมิศาสตร์","อนุสิทธิบัตร","ความลับทางการค้า"]'::jsonb, '{"index":2}'::jsonb, 'การประดิษฐ์ที่ไม่ซับซ้อนมาก', 'medium', false),
  ('635e4295-d0b9-437a-a127-2c27fea11ebb', (select id from public.units where no = 3), '3.1', 3, 'true_false', 'การเพิ่มมูลค่าควรคำนึงถึงความต้องการของผู้ใช้เป็นสำคัญ', '[]'::jsonb, '{"value":true}'::jsonb, 'ผู้ใช้เป็นผู้ตัดสินคุณค่า', 'easy', false),
  ('f9cab181-06fb-4556-a763-6d5d4a5db9df', (select id from public.units where no = 3), '3.1', 3, 'mcq', 'การใช้ใบตองหรือวัสดุธรรมชาติแทนพลาสติกในบรรจุภัณฑ์ เพิ่มมูลค่าด้านใดเด่นที่สุด', '["ราคาถูกที่สุดเสมอ","เป็นมิตรต่อสิ่งแวดล้อม","เก็บได้นานที่สุด","ทำให้สินค้าหนักขึ้น"]'::jsonb, '{"index":1}'::jsonb, 'ตอบกระแสผู้บริโภคที่ใส่ใจสิ่งแวดล้อม', 'medium', false),
  ('d61ca3e4-87f5-4834-a5b7-ef9ccdc78951', (select id from public.units where no = 3), '3.1', 3, 'ordering', 'เรียงขั้นตอนการวางแผนเพิ่มมูลค่าผลงาน', '["ศึกษาผู้ใช้กลุ่มเป้าหมาย","ประมาณต้นทุนและราคาขาย","เลือกแนวทางเพิ่มมูลค่า","ร่างแบบผลงานใหม่"]'::jsonb, '{"order":[0,2,3,1]}'::jsonb, 'เริ่มจากผู้ใช้ แล้วออกแบบและคำนวณความคุ้มค่า', 'medium', false),
  ('7dd1ebbe-b9fc-42b1-a400-ea2f209dcf9f', (select id from public.units where no = 3), '3.2', 3, 'fill', 'ชื่อสินค้าที่บ่งบอกว่าคุณภาพมาจากแหล่งผลิตเฉพาะ เรียกว่า สิ่งบ่งชี้ทาง ______', '[]'::jsonb, '{"accept":["ภูมิศาสตร์"]}'::jsonb, 'สิ่งบ่งชี้ทางภูมิศาสตร์ (GI)', 'medium', false),
  ('3875bf31-e08e-4278-aa60-79dfa9e55de6', (select id from public.units where no = 3), '3.1', 3, 'short', 'เสนอแนวทางเพิ่มมูลค่าผลงานโครงงานของตนเอง 2 ด้าน พร้อมเหตุผล', '[]'::jsonb, null, 'ครูตรวจ: เสนอได้ 2 ด้าน เหมาะสมกับผู้ใช้ มีเหตุผล', 'medium', false)
on conflict (id) do nothing;

insert into public.exams (id, title, kind, unit_id, session_no, assignment_id, question_ids, duration_min, shuffle, shuffle_choices, max_attempts, show_answers, require_fullscreen)
values
  ('523403fc-da1a-4623-a817-2d100d744a2d', 'Exit ticket คาบที่ 1', 'exit_ticket', null, 1, null, array['95084506-a968-45d0-aa14-69ae457d65f4', '057a9dc2-255a-46d4-a28e-f36c73d47d75', '185ab34b-636d-46cb-aa91-a0771bc5f5ec', 'd49bb688-e097-4790-a0d4-b2b2a0bd8826', '7ba4c06b-ffbf-447b-a1d4-752169c18515']::uuid[], 10, false, false, 1, true, false),
  ('50c7255c-e1e1-4f09-a841-d358855254df', 'Exit ticket คาบที่ 2', 'exit_ticket', (select id from public.units where no = 1), 2, null, array['d331c688-1837-4ae9-ac54-ab93565683ff', 'b53f6419-139d-4c40-aff2-9cef0a102608', 'b9acb494-55d5-46d5-a472-28eefda90180', '89d22c67-b51f-47e7-a3db-e86dcb34ac67', '18210625-1b6a-4710-a37f-68aa3352c3e0']::uuid[], 10, false, false, 1, true, false),
  ('5f5f79b0-48a9-493f-aa7c-4349eddce703', 'Exit ticket คาบที่ 3', 'exit_ticket', (select id from public.units where no = 1), 3, null, array['7eb316de-3e6d-4cf5-a1b3-ef3dddbe15f3', '625c4795-8890-4e1d-a2ec-ed3106bf3806', '23e8dc11-485b-4457-a02e-1a35bd0d4637', '0a5ab0cc-dbcf-4251-a76e-78b054beb39d', 'fe07b0d2-edf9-4162-adb8-f58a8fccb17d']::uuid[], 10, false, false, 1, true, false),
  ('d56fe9ea-5b5a-4dbf-aae8-943a71818fd1', 'Exit ticket คาบที่ 4', 'exit_ticket', (select id from public.units where no = 1), 4, null, array['e6f53ce1-b2d2-439b-ae54-ba3fabf1a798', '0a4c4cf9-a511-4eb7-a5e9-653433e8289a', 'd3b313c9-e08a-435f-a4b1-ad27760e2209', '3a04662d-2d35-4c80-afb8-e7a3a42ba097', '34350ca6-93eb-4c57-a72d-7c9c2c0c8c09']::uuid[], 10, false, false, 1, true, false),
  ('9ce54fcf-261f-417a-a135-53e7632e75ce', 'Exit ticket คาบที่ 5', 'exit_ticket', (select id from public.units where no = 1), 5, null, array['a6967dd8-d46b-4706-a1bf-90e33ed27cf2', 'ef846ee7-f840-4290-a244-c554f7d14a2e', 'a236f254-2692-4b9f-a4a2-1bc97fd72a6b', '87a14241-93cc-4de6-a4e7-77bee711a88c', 'afbc56b8-fdae-4811-a843-09d6a2630005']::uuid[], 10, false, false, 1, true, false),
  ('b292d8e7-0d5a-4618-a08e-4440b8498778', 'Exit ticket คาบที่ 6', 'exit_ticket', (select id from public.units where no = 1), 6, null, array['db4857b3-ef8c-4b76-ab0a-ab1e09e036e4', '28d86a4f-d234-46a2-a0e2-9b25a7c368e5', 'bfa08e89-818b-4f86-a19e-76e2a381dd1e', '3954eee7-de1b-4d81-a075-3e2897e93885', '33caec38-142d-4eab-a9e2-b94d83dd0a9e']::uuid[], 10, false, false, 1, true, false),
  ('ed564367-8cc6-468e-a757-79762761222a', 'Exit ticket คาบที่ 8', 'exit_ticket', (select id from public.units where no = 2), 8, null, array['961c0913-e30a-450d-a7a1-39c04f098ea6', '62e2cb84-4e42-473d-adca-ed8020afa4d3', '55aa02a6-e40b-47b6-a121-54baeb24784d', 'f1805b3b-a3ba-46f1-a8d5-0f9ed7a5c827', '76203c69-12c8-48fe-ab26-2694286b4b91']::uuid[], 10, false, false, 1, true, false),
  ('059d9b2c-0de2-4dc4-a67b-3b6e90eb659c', 'Exit ticket คาบที่ 9', 'exit_ticket', (select id from public.units where no = 2), 9, null, array['41ec6e4b-cfe6-4c18-a02d-784f8a9aa4bc', '904e52e4-3ae9-46e2-a0f9-0eeb808532fe', '0539ef29-7d8c-49bc-aa61-b571052f54f6', 'f1d7a5fd-d5ad-4400-ae61-c9c24c1c0df3', '4074cca7-5680-449b-a1f9-e6f1eed1cb99']::uuid[], 10, false, false, 1, true, false),
  ('82118a3d-0641-4664-aa63-3f2606282121', 'Exit ticket คาบที่ 10', 'exit_ticket', (select id from public.units where no = 2), 10, null, array['a2fb3978-bedf-405e-ac17-edb5cfd8ff90', 'c0de1c8d-f464-43a1-aee6-e65ec0e83cd1', '884f4ec4-5e80-44db-aa41-ef8e87007633', 'd7c6a5d9-f16c-4f1f-ace5-b1ca47bb65e8', 'dd634b3c-ac88-409f-a9e6-62c0ba29f3ea']::uuid[], 10, false, false, 1, true, false),
  ('64bc543a-2911-489c-a505-995c33147ac5', 'Exit ticket คาบที่ 11', 'exit_ticket', (select id from public.units where no = 2), 11, null, array['f1784e7f-e81c-48a5-affa-7c19cc8e8dd8', '2a32acc3-d97d-424a-a1ad-e5038f7e6c63', '441b7553-0c8e-4434-aa0d-000589622c91', '41a3ff36-817a-4d76-a1b5-a4b017f4fef4', '031ba8cf-0cf4-4806-a68a-44c9c6ced232']::uuid[], 10, false, false, 1, true, false),
  ('b4855628-aae9-4e8d-ac77-87231488c988', 'Exit ticket คาบที่ 12', 'exit_ticket', (select id from public.units where no = 2), 12, null, array['f561c9b0-a746-4ad9-a4e2-c5c6ca9fee2e', '2bdb388f-b174-4149-a63c-a50a31ef2c74', '10feaf04-a6f6-4699-aa3a-befc8f1e5b3e', 'd131f23e-7be6-490d-a6cf-de7f8732b8f9', '14777cd5-d2b5-4e5c-af84-4931d175197c']::uuid[], 10, false, false, 1, true, false),
  ('10de0c8a-c950-4450-a01b-8a726f20fd5f', 'Exit ticket คาบที่ 13', 'exit_ticket', (select id from public.units where no = 2), 13, null, array['8b4c2816-37ae-4c04-af81-aaa7e211d2ca', '9a3d4a0f-c747-471f-af0e-5ac32cdef616', 'dc777e4e-9031-4aec-a7d1-3b8b1c577ed3', 'db375985-849f-43cf-aa9e-31c197fbec7c', '60321cfa-c738-49dd-adc6-3d26434f379b']::uuid[], 10, false, false, 1, true, false),
  ('dadf779c-f588-4f52-ae36-f914ace8f856', 'Exit ticket คาบที่ 14', 'exit_ticket', (select id from public.units where no = 2), 14, null, array['8ed36254-7a88-45e1-a76a-54fc06bcf9df', '7e548010-fc2e-4db8-acba-f848c98016a0', '57a20529-3cf6-43cb-a02b-88517dc53393', '9fa2c3de-77a9-4e7b-a391-ca56150b003f', '7e85d3bf-7318-45e1-a0c3-690ace0886a3']::uuid[], 10, false, false, 1, true, false),
  ('73b193a0-05a6-4af5-aaad-4de91ee13acd', 'Exit ticket คาบที่ 15', 'exit_ticket', (select id from public.units where no = 2), 15, null, array['2edd6573-6c39-46ec-a959-d4c7f9d8b506', '424594cc-81aa-4539-abb7-3850670f885b', 'c6bf3f6a-cf2a-4cad-aac0-4c6f15f38fa6', '6989fd59-cbfd-4221-a3ab-8171d06b6fe9', '6bcb8638-2a18-4239-a038-18e4b4b62c49']::uuid[], 10, false, false, 1, true, false),
  ('efb97129-444d-4b38-a5d2-ce8a5c1a4a30', 'Exit ticket คาบที่ 16', 'exit_ticket', (select id from public.units where no = 2), 16, null, array['54231507-3223-468c-af41-e363debc5f32', '1176482b-a9fe-4bcd-aa3c-bb279afd3722', '8c51eb41-06c5-4687-a695-8e9a887708a6', '1601c54e-3643-4e7b-a040-1bb52545ccc0', 'bb2025ac-61df-41d4-a6fb-3a6be23abf07']::uuid[], 10, false, false, 1, true, false),
  ('545ef70d-2a5b-495e-a331-40a184377f3f', 'Exit ticket คาบที่ 17', 'exit_ticket', (select id from public.units where no = 3), 17, null, array['56cbcb95-a21b-4786-a027-79b40839f7da', '60e0bc70-b5e5-40d3-aa75-583affd94ad0', '334931af-2bd5-4493-ad5f-226e582896f6', '2aa2ca57-c86c-4653-a621-bb780b021616', 'a9c60950-301e-4832-ae26-9945751678e5']::uuid[], 10, false, false, 1, true, false),
  ('418609fe-31d7-4e1d-a076-140358c9e08c', 'Exit ticket คาบที่ 18', 'exit_ticket', (select id from public.units where no = 3), 18, null, array['5bb8ca86-3ee6-4977-aa56-c3321cb0d589', '767ae732-b89d-4c64-abbb-659dedd6aa53', '33295c27-400e-4dd2-a6b6-184bad9988f4', '56f56510-1190-45d6-a643-207379bdaa48', 'ce4fa0b9-8706-47eb-aa45-39b12dd32223']::uuid[], 10, false, false, 1, true, false),
  ('5192157d-5f8b-42b6-a5e9-6db4d5dfbebf', 'Exit ticket คาบที่ 19', 'exit_ticket', (select id from public.units where no = 3), 19, null, array['65fea9d7-9bcc-4488-a061-65bd82e9d382', '8b0d2271-735d-4379-a99c-1b052fa42eda', 'a26b9026-0980-4559-a4ba-be4ee0aaa8c3', 'c89df1e2-ffc1-4a67-a988-08b4fbb2945f', 'bfb9e4d9-7828-4f10-adf6-d714cde7d418']::uuid[], 10, false, false, 1, true, false),
  ('03631993-42af-4c24-a867-5e5f51ae8f4f', 'ทดสอบท้ายหน่วยที่ 1', 'unit_test', (select id from public.units where no = 1), 6, (select id from public.assignments where session_no = 6 and title = 'ทดสอบท้ายหน่วยที่ 1' limit 1), array['e26d7b43-985d-436e-af80-301514608e63', 'ad1ae853-7de1-4b58-a1fb-95504b0f9447', '962d8f5e-6fab-4a6b-af18-54655a10a513', 'd7b6aa60-b092-47d3-a497-7c6634cfee11', 'b7bbae8e-e922-48a7-acee-263bd1cac21f', 'e453ffa6-55e2-44e6-a573-3e8e1984625d', 'dad1a993-fbb1-4e28-a161-6ddd3b786d6b', 'cca04f17-b505-4499-ab25-c4449d886528', '3ce93ae8-737d-418d-a7dc-3eb79a703cd6', 'e0535157-5556-4bb7-aefa-46055b025fd1', 'bd73493b-954a-476f-a742-9701fce9866b', '06d8ff25-11ce-4822-a779-4f8b4fe6f911', 'f6358b10-275b-47f7-ac4a-f3eb0cf1a697', 'c7340a6e-85fb-4fb5-a828-98c4667817ca', 'c06e6bea-1d73-4c6a-a1be-75685b2ccd20', '8546c1c9-7d7c-4173-a323-1133419c4edf', 'add88f27-0d48-4890-ad5e-866ce21420b9', 'ffb70467-1e03-497e-a129-9221f1885db3', '1a0bb3fc-9807-4b09-a3c6-1c6dc79b3767', 'cd0fed41-2b9d-42d3-a926-3eb8add0caca']::uuid[], 30, true, true, 1, false, true),
  ('ccfced6b-1a0e-4e15-a7b7-ae124bb6a421', 'ทดสอบท้ายหน่วยที่ 2', 'unit_test', (select id from public.units where no = 2), 16, (select id from public.assignments where session_no = 16 and title = 'ทดสอบท้ายหน่วยที่ 2' limit 1), array['94ed83a4-c216-43a7-ad94-4acfc3319148', '0f2f88bd-950b-480b-aeb6-8bf9ce1396bf', 'd07c006c-c75f-44a0-a8b7-68a3c4759cf2', '41bf8586-2782-4eca-a059-ea5d0c2d7898', '101b21f8-cc1b-4234-aa60-59a6dace6398', '93cec945-e551-427b-ad0e-b7c43ed85dc8', '6860dc65-901b-4f59-a8ca-6ab3c1afc43a', '45b5d5f7-d178-43dc-ab45-1ba6a69286eb', 'fb17cb2a-7314-4dd0-a71f-deb1b68b9453', '2d4d4754-29f7-4061-ac38-3da31316adf1', '6b14547f-2606-4d2b-afb8-4df24cec9574', '7fc4d507-f06b-4c24-a500-1f979e5acba9', '6e7438e3-09ac-43d4-a22e-deb18a56244b', 'c5bb4ea3-437d-448f-a1f8-48c653c172a2', '1ed32e32-050c-4459-a2e4-3000be73b5c2', '005d2f3e-c82c-4bee-a344-3b1742c95641', '80ab36ba-9c35-4b20-a71f-1d963bf248fa', '13cdd027-8147-411c-a715-e561e6440ea5', '98405264-a3d6-4225-ac4c-710319f11e23', 'b9270064-7f6b-4b9d-a95a-a44ae9bdcbab']::uuid[], 30, true, true, 1, false, true),
  ('eb75aea9-f0be-4282-a7e0-b492c194ddca', 'ทดสอบท้ายหน่วยที่ 3', 'unit_test', (select id from public.units where no = 3), 19, (select id from public.assignments where session_no = 19 and title = 'ทดสอบท้ายหน่วยที่ 3' limit 1), array['80aaccdc-bf3c-4559-a8b9-22c844157196', 'b17b2432-4ac4-483f-a3ec-c57bc18d0a61', '713911b0-6b8e-411a-aac7-b5ae7f5305f6', '9a322e11-25a1-401f-a672-5d3920689235', '4dc38a5d-2d49-4024-ac97-914188f1406a', 'eaa03df6-0930-40e3-a4d9-e260715a4fd1', 'a65c7f6f-fbac-4fb0-a1d2-5c767e8d3ff4', 'd83dadcb-b16c-4873-a6c2-4ac647bce8ab', '538d14c2-5f16-4fe7-a59e-09dece24d6ba', '8004f195-3f6e-4160-a2ad-8c6f22a7ef89', '8a53af86-c93d-4824-ad71-9e1b0e3e3e40', '29298ae0-bed9-46db-a107-d45a700d958c', 'f15b16a1-1ff1-459e-a203-9bc6a4f47cda', '01d5cd60-ae34-4137-a323-cb96c983f1ba', '04a51edc-f09d-46e5-ad48-ca14a61e9da4', '635e4295-d0b9-437a-a127-2c27fea11ebb', 'f9cab181-06fb-4556-a763-6d5d4a5db9df', 'd61ca3e4-87f5-4834-a5b7-ef9ccdc78951', '7dd1ebbe-b9fc-42b1-a400-ea2f209dcf9f', '3875bf31-e08e-4278-aa60-79dfa9e55de6']::uuid[], 30, true, true, 1, false, true),
  ('bc9c6c4e-3822-4758-a9f3-edbe5c8204d2', 'สอบปลายภาค', 'final', null, 20, (select id from public.assignments where session_no = 20 and title = 'สอบปลายภาค' limit 1), array['e453ffa6-55e2-44e6-a573-3e8e1984625d', 'f6358b10-275b-47f7-ac4a-f3eb0cf1a697', '8546c1c9-7d7c-4173-a323-1133419c4edf', 'd7b6aa60-b092-47d3-a497-7c6634cfee11', 'bd73493b-954a-476f-a742-9701fce9866b', 'e0535157-5556-4bb7-aefa-46055b025fd1', 'b53f6419-139d-4c40-aff2-9cef0a102608', '7eb316de-3e6d-4cf5-a1b3-ef3dddbe15f3', 'ef846ee7-f840-4290-a244-c554f7d14a2e', 'bfa08e89-818b-4f86-a19e-76e2a381dd1e', '2d4d4754-29f7-4061-ac38-3da31316adf1', '94ed83a4-c216-43a7-ad94-4acfc3319148', '98405264-a3d6-4225-ac4c-710319f11e23', '41bf8586-2782-4eca-a059-ea5d0c2d7898', '6b14547f-2606-4d2b-afb8-4df24cec9574', '80ab36ba-9c35-4b20-a71f-1d963bf248fa', '6860dc65-901b-4f59-a8ca-6ab3c1afc43a', '45b5d5f7-d178-43dc-ab45-1ba6a69286eb', 'fb17cb2a-7314-4dd0-a71f-deb1b68b9453', '0f2f88bd-950b-480b-aeb6-8bf9ce1396bf', '1ed32e32-050c-4459-a2e4-3000be73b5c2', '7fc4d507-f06b-4c24-a500-1f979e5acba9', 'bb2025ac-61df-41d4-a6fb-3a6be23abf07', 'd131f23e-7be6-490d-a6cf-de7f8732b8f9', 'f1784e7f-e81c-48a5-affa-7c19cc8e8dd8', '10feaf04-a6f6-4699-aa3a-befc8f1e5b3e', '6989fd59-cbfd-4221-a3ab-8171d06b6fe9', '7e85d3bf-7318-45e1-a0c3-690ace0886a3', 'f9cab181-06fb-4556-a763-6d5d4a5db9df', '9a322e11-25a1-401f-a672-5d3920689235', '29298ae0-bed9-46db-a107-d45a700d958c', '04a51edc-f09d-46e5-ad48-ca14a61e9da4', 'd61ca3e4-87f5-4834-a5b7-ef9ccdc78951', 'a65c7f6f-fbac-4fb0-a1d2-5c767e8d3ff4', 'b17b2432-4ac4-483f-a3ec-c57bc18d0a61', '8004f195-3f6e-4160-a2ad-8c6f22a7ef89', '60e0bc70-b5e5-40d3-aa75-583affd94ad0', '56cbcb95-a21b-4786-a027-79b40839f7da', '8b0d2271-735d-4379-a99c-1b052fa42eda', 'bfb9e4d9-7828-4f10-adf6-d714cde7d418']::uuid[], 60, true, true, 1, false, true),
  ('87f61662-a2f3-4ff8-a56d-b6b058a030cf', 'แบบทดสอบก่อนเรียน', 'pretest', null, 1, null, array['e26d7b43-985d-436e-af80-301514608e63', '3ce93ae8-737d-418d-a7dc-3eb79a703cd6', 'f6358b10-275b-47f7-ac4a-f3eb0cf1a697', 'e453ffa6-55e2-44e6-a573-3e8e1984625d', '962d8f5e-6fab-4a6b-af18-54655a10a513', 'dad1a993-fbb1-4e28-a161-6ddd3b786d6b', 'ad1ae853-7de1-4b58-a1fb-95504b0f9447', '6860dc65-901b-4f59-a8ca-6ab3c1afc43a', '98405264-a3d6-4225-ac4c-710319f11e23', '45b5d5f7-d178-43dc-ab45-1ba6a69286eb', '6e7438e3-09ac-43d4-a22e-deb18a56244b', '1ed32e32-050c-4459-a2e4-3000be73b5c2', 'd07c006c-c75f-44a0-a8b7-68a3c4759cf2', '7fc4d507-f06b-4c24-a500-1f979e5acba9', '29298ae0-bed9-46db-a107-d45a700d958c', 'eaa03df6-0930-40e3-a4d9-e260715a4fd1', 'a65c7f6f-fbac-4fb0-a1d2-5c767e8d3ff4', '8a53af86-c93d-4824-ad71-9e1b0e3e3e40', '7dd1ebbe-b9fc-42b1-a400-ea2f209dcf9f', '8004f195-3f6e-4160-a2ad-8c6f22a7ef89']::uuid[], 30, false, false, 1, false, false),
  ('aea07957-557b-43e7-a39d-236d4cd40572', 'แบบทดสอบหลังเรียน', 'posttest', null, 20, null, array['e26d7b43-985d-436e-af80-301514608e63', '3ce93ae8-737d-418d-a7dc-3eb79a703cd6', 'f6358b10-275b-47f7-ac4a-f3eb0cf1a697', 'e453ffa6-55e2-44e6-a573-3e8e1984625d', '962d8f5e-6fab-4a6b-af18-54655a10a513', 'dad1a993-fbb1-4e28-a161-6ddd3b786d6b', 'ad1ae853-7de1-4b58-a1fb-95504b0f9447', '6860dc65-901b-4f59-a8ca-6ab3c1afc43a', '98405264-a3d6-4225-ac4c-710319f11e23', '45b5d5f7-d178-43dc-ab45-1ba6a69286eb', '6e7438e3-09ac-43d4-a22e-deb18a56244b', '1ed32e32-050c-4459-a2e4-3000be73b5c2', 'd07c006c-c75f-44a0-a8b7-68a3c4759cf2', '7fc4d507-f06b-4c24-a500-1f979e5acba9', '29298ae0-bed9-46db-a107-d45a700d958c', 'eaa03df6-0930-40e3-a4d9-e260715a4fd1', 'a65c7f6f-fbac-4fb0-a1d2-5c767e8d3ff4', '8a53af86-c93d-4824-ad71-9e1b0e3e3e40', '7dd1ebbe-b9fc-42b1-a400-ea2f209dcf9f', '8004f195-3f6e-4160-a2ad-8c6f22a7ef89']::uuid[], 30, false, false, 1, true, false)
on conflict (id) do nothing;

-- >>>>>>>>>> seed_games.sql
-- =============================================================
-- Seed เกม 20 เกม และเหรียญ 8 เหรียญ (สร้างอัตโนมัติ — ห้ามแก้ตรง)
-- แก้ supabase/games/*.json แล้วรัน: node scripts/build-game-seed.mjs
-- รันหลัง seed.sql
-- =============================================================

insert into public.games (slug, unit_id, title, description, config, max_score, max_xp, min_duration_sec)
values
  ('warmup', null, 'อุ่นเครื่อง', 'เกมทดลองระบบ ตอบคำถามง่าย ๆ เกี่ยวกับเทคโนโลยีรอบตัว', '{"engine":"quiz","instructions":"ตอบคำถาม 5 ข้อ เลือกคำตอบที่ถูกที่สุด ตอบถูกได้เสียงติ๊ง!","timePerQuestionSec":20,"questions":[{"q":"ข้อใดเป็นเทคโนโลยี","choices":["ก้อนหิน","ดินสอ","เมฆ","ใบไม้"],"answer":1,"explain":"ดินสอเป็นสิ่งที่มนุษย์สร้างขึ้นเพื่อแก้ปัญหา จึงเป็นเทคโนโลยี"},{"q":"เทคโนโลยีสร้างขึ้นเพื่ออะไรเป็นหลัก","choices":["ทำให้ของแพงขึ้น","แก้ปัญหาหรือตอบความต้องการ","ใช้ประดับบ้าน","ไม่มีจุดประสงค์"],"answer":1,"explain":"เทคโนโลยีช่วยแก้ปัญหาและอำนวยความสะดวก"},{"q":"ช้อนส้อมเป็นเทคโนโลยีหรือไม่","choices":["เป็น","ไม่เป็น","เป็นเฉพาะช้อน","เป็นเฉพาะส้อม"],"answer":0,"explain":"เทคโนโลยีไม่จำเป็นต้องเป็นอุปกรณ์ไฟฟ้า"},{"q":"เว็บห้องเรียนนี้ ส่งงานได้รูปแบบใดบ้าง","choices":["ข้อความอย่างเดียว","ข้อความ ตาราง ไฟล์ และลิงก์","ไฟล์เสียงเท่านั้น","ส่งไม่ได้"],"answer":1,"explain":"ส่งงานได้หลายรูปแบบตามที่ครูกำหนด"},{"q":"เล่นเกมซ้ำในวันเดียวกัน ได้ XP สูงสุดกี่รอบต่อเกม","choices":["1 รอบ","3 รอบ","10 รอบ","ไม่จำกัด"],"answer":1,"explain":"ได้ XP วันละ 3 รอบต่อเกม รอบแรกได้เต็ม รอบต่อไปได้ 20%"}]}'::jsonb, 100, 10, 10),
  ('ipo-sorter', null, 'IPO Sorter', 'แยกอุปกรณ์และการทำงานของคอมพิวเตอร์ลงกล่อง Input / Process / Output', '{"engine":"sort","mode":"board","instructions":"ลาก (หรือแตะการ์ด แล้วแตะกล่อง) อุปกรณ์หรือการทำงานแต่ละอย่างไปไว้ในขั้นที่ถูกต้อง แล้วกดตรวจคำตอบ จบแล้วมีคำถามโบนัส","timeLimitSec":150,"buckets":[{"id":"input","label":"Input (รับเข้า)","icon":"⌨️"},{"id":"process","label":"Process (ประมวลผล)","icon":"🧠"},{"id":"output","label":"Output (แสดงผล)","icon":"🖥️"}],"cards":[{"text":"คีย์บอร์ดพิมพ์ข้อความ","bucket":"input"},{"text":"เมาส์คลิกสั่งงาน","bucket":"input"},{"text":"ไมโครโฟนรับเสียงพูด","bucket":"input"},{"text":"สแกนเนอร์รับภาพเอกสาร","bucket":"input"},{"text":"กล้องมือถืออ่าน QR Code","bucket":"input"},{"text":"CPU คำนวณผลบวกคะแนน","bucket":"process","explain":"การคำนวณเป็นงานของหน่วยประมวลผล"},{"text":"จัดเรียงรายชื่อจาก ก-ฮ","bucket":"process"},{"text":"ตรวจว่ารหัสผ่านถูกต้องไหม","bucket":"process","explain":"การตรวจสอบ/เปรียบเทียบเป็นการประมวลผลเชิงตรรกะ"},{"text":"ดึงไฟล์จากหน่วยความจำมาใช้งาน","bucket":"process"},{"text":"จอภาพแสดงข้อความ","bucket":"output"},{"text":"เครื่องพิมพ์พิมพ์ใบเสร็จ","bucket":"output"},{"text":"ลำโพงเล่นเพลง","bucket":"output"}],"bonus":[{"q":"CPU ย่อมาจากอะไร","choices":["Computer Personal Unit","Central Processing Unit","Control Print Unit","Central Program User"],"answer":1,"explain":"CPU = Central Processing Unit หน่วยประมวลผลกลาง"},{"q":"ข้อมูลที่ผ่านการประมวลผลแล้ว นำไปใช้ตัดสินใจได้ เรียกว่าอะไร","choices":["ข้อมูลดิบ","สารสนเทศ (Information)","อุปกรณ์รับเข้า","โปรแกรม"],"answer":1,"explain":"Process เปลี่ยนข้อมูลให้เป็นสารสนเทศ"}]}'::jsonb, 100, 40, 20),
  ('5g-time-machine', (select id from public.units where no = 1), '5G Time Machine', 'ลากความสามารถไปวางในยุคเครือข่าย 1G–5G ให้ถูกก่อนหมดเวลา', '{"engine":"sort","mode":"board","instructions":"ลาก (หรือแตะการ์ด แล้วแตะยุค) ความสามารถแต่ละอย่างไปไว้ในยุคที่เริ่มทำได้ แล้วกดตรวจคำตอบ","timeLimitSec":120,"buckets":[{"id":"1g","label":"1G","icon":"📞"},{"id":"2g","label":"2G","icon":"✉️"},{"id":"3g","label":"3G","icon":"🌐"},{"id":"4g","label":"4G","icon":"🎬"},{"id":"5g","label":"5G","icon":"🚗"}],"cards":[{"text":"โทรคุยด้วยเสียงแบบแอนะล็อก","bucket":"1g"},{"text":"ส่งข้อความสั้น SMS","bucket":"2g"},{"text":"สัญญาณดิจิทัลยุคแรก","bucket":"2g"},{"text":"เปิดเว็บไซต์บนมือถือ","bucket":"3g"},{"text":"วิดีโอคอลยุคแรก","bucket":"3g"},{"text":"ดูวิดีโอสตรีมมิงความละเอียดสูง","bucket":"4g"},{"text":"ไลฟ์สดผ่านโซเชียลมีเดีย","bucket":"4g"},{"text":"รถยนต์ไร้คนขับสื่อสารกันทันที","bucket":"5g"},{"text":"ผ่าตัดทางไกล","bucket":"5g"},{"text":"เชื่อมต่ออุปกรณ์ IoT นับล้านชิ้น","bucket":"5g"}]}'::jsonb, 100, 40, 20),
  ('ev-garage', (select id from public.units where no = 1), 'EV Garage', 'อ่านคำอธิบายรถทีละคัน แล้วจอดเข้าโรงรถ HEV / PHEV / BEV / FCEV', '{"engine":"sort","mode":"stream","instructions":"รถเข้ามาทีละคัน อ่านระบบขับเคลื่อนแล้วกดเลือกโรงรถที่ถูกต้อง จบแล้วมีคำถามโบนัส","buckets":[{"id":"hev","label":"HEV","icon":"⛽🔋"},{"id":"phev","label":"PHEV","icon":"🔌⛽"},{"id":"bev","label":"BEV","icon":"🔋"},{"id":"fcev","label":"FCEV","icon":"💧"}],"cards":[{"text":"มีเครื่องยนต์และมอเตอร์ ชาร์จแบตจากการเบรก เสียบปลั๊กไม่ได้","bucket":"hev"},{"text":"ใช้แบตเตอรี่และมอเตอร์ไฟฟ้าอย่างเดียว ไม่มีถังน้ำมัน","bucket":"bev"},{"text":"เติมไฮโดรเจน ผลิตไฟฟ้าในตัวรถ ปล่อยไอน้ำ","bucket":"fcev"},{"text":"มีเครื่องยนต์ แบตใหญ่ขึ้น เสียบชาร์จที่บ้านได้","bucket":"phev"},{"text":"วิ่งระยะสั้นด้วยไฟฟ้าล้วน หมดไฟแล้วใช้น้ำมันต่อ และชาร์จจากปลั๊กได้","bucket":"phev"},{"text":"ต้องหาสถานีชาร์จเมื่อแบตใกล้หมด เพราะไม่มีเครื่องยนต์เลย","bucket":"bev"},{"text":"รถไฮบริดทั่วไป ประหยัดน้ำมัน แต่ไม่มีช่องเสียบสายชาร์จ","bucket":"hev"},{"text":"ใช้เซลล์เชื้อเพลิง ต้องมีสถานีเติมไฮโดรเจน","bucket":"fcev"}],"bonus":[{"q":"ข้อใดเป็นข้อดีของรถยนต์ไฟฟ้า","choices":["ราคาเริ่มต้นถูกที่สุด","ไม่มีไอเสียจากท่อไอเสีย","ชาร์จเสร็จใน 1 นาที","สถานีชาร์จมีทุกซอย"],"answer":1,"explain":"ข้ออื่นยังเป็นข้อจำกัด"},{"q":"ข้อใดเป็นข้อจำกัดของรถยนต์ไฟฟ้า","choices":["เสียงเงียบ","ค่าพลังงานต่อกิโลเมตรต่ำ","ใช้เวลาชาร์จนานกว่าเติมน้ำมัน","บำรุงรักษาง่าย"],"answer":2,"explain":"เวลาชาร์จยังนานกว่าการเติมน้ำมัน"}]}'::jsonb, 100, 40, 20),
  ('logistics-rush', (select id from public.units where no = 1), 'Logistics Rush', 'เลือกเทคโนโลยีให้เหมาะกับงานขนส่ง แล้วหาเส้นทางส่งพัสดุที่สั้นที่สุด', '{"engine":"route","instructions":"ด่าน 1 เลือกเทคโนโลยีที่เหมาะกับสถานการณ์ · ด่าน 2 แตะช่องทีละช่องจาก 🏭 ไปถึง 🏠 ให้สั้นที่สุด หลบสิ่งกีดขวาง","scenarios":[{"q":"คลังสินค้าต้องตรวจนับสินค้าทั้งพาเลทโดยไม่ต้องแกะกล่อง","choices":["Barcode","RFID","GPS","เขียนด้วยมือ"],"answer":1,"explain":"RFID อ่านผ่านกล่องและอ่านหลายชิ้นพร้อมกัน"},{"q":"ลูกค้าอยากรู้ว่ารถส่งของอยู่ตรงไหนตอนนี้","choices":["GPS","Barcode","ใบเสร็จ","บรรจุภัณฑ์"],"answer":0,"explain":"GPS ติดตามตำแหน่งแบบเรียลไทม์"},{"q":"ร้านสะดวกซื้อต้องการคิดเงินเร็วที่จุดชำระเงิน","choices":["GPS","Barcode","ดาวเทียม","โดรน"],"answer":1,"explain":"สแกนบาร์โค้ดบนสินค้าได้เร็ว"},{"q":"บริษัทต้องรู้ว่าสินค้าแต่ละชนิดเก็บอยู่ชั้นไหน เหลือกี่ชิ้น","choices":["ระบบจัดการคลังสินค้า (WMS)","ไฟฉาย","รถบรรทุก","เทปกาว"],"answer":0,"explain":"WMS บอกตำแหน่งและจำนวนคงเหลือ"}],"grids":[{"label":"ส่งพัสดุในหมู่บ้าน","rows":5,"cols":6,"start":[0,0],"goal":[4,5],"walls":[[1,1],[1,2],[1,3],[3,2],[3,3],[3,4],[2,5]]},{"label":"ส่งของเข้าตัวเมือง","rows":6,"cols":6,"start":[5,0],"goal":[0,5],"walls":[[4,1],[3,1],[2,1],[2,2],[2,3],[4,3],[4,4],[1,4],[0,3]]}]}'::jsonb, 100, 40, 25),
  ('chicken-rice-rush', (select id from public.units where no = 1), 'เส้นทางข้าวมันไก่', 'พาจานข้าวมันไก่เดินทางจากฟาร์มถึงมือลูกค้า แก้ปัญหาแต่ละจุดด้วยเทคโนโลยีที่เหมาะ ระวังตัวหลอกที่ฟังดูล้ำแต่ไม่คุ้ม', '{"engine":"journey","instructions":"จานข้าวมันไก่จะเดินทาง 6 จุด แต่ละจุดมีปัญหา 1 ข้อ แตะเลือกเทคโนโลยีที่แก้ได้ (บางรอบถูก 2 ข้อ ต้องเลือกให้ครบ) แล้วกดตรวจ · รอบที่มีป้าย ⚠️ มีตัวหลอก · รอบสุดท้ายเรียงวิวัฒนาการการจ่ายเงิน","stages":[{"icon":"🐔","label":"ฟาร์มไก่"},{"icon":"🏭","label":"โรงงาน"},{"icon":"🚚","label":"ขนส่ง"},{"icon":"🏪","label":"ตลาด"},{"icon":"🍳","label":"ร้านป้าศรี"},{"icon":"🛵","label":"ถึงลูกค้า"}],"rounds":[{"stage":0,"problem":"หน้าร้อนอากาศ 38 °C ไก่ในโรงเรือนเครียด กินอาหารน้อย ป่วยง่าย","choices":[{"text":"โรงเรือนระบบปิด พัดลม + ม่านน้ำ คุมอุณหภูมิ","ok":true,"why":"ลมพัดผ่านม่านน้ำทำให้อากาศเย็นลง (การระเหยดูดความร้อน) เซนเซอร์สั่งพัดลมเปิด-ปิดเอง"},{"text":"ป้ายเมนูดิจิทัล","ok":false,"why":"ใช้ที่ร้านอาหาร ไม่เกี่ยวกับความร้อนในฟาร์ม"},{"text":"แอปสั่งอาหารเดลิเวอรี","ok":false,"why":"ช่วยการขาย ไม่ได้ช่วยไก่ในฟาร์ม"},{"text":"กล่องเก็บความร้อน","ok":false,"why":"เก็บความร้อนไว้ ยิ่งทำให้ร้อนกว่าเดิม"}]},{"stage":1,"problem":"ไก่ชำแหละแล้วต้องรอส่ง 1 คืน ถ้าวางไว้อุณหภูมิห้อง เชื้อโรคจะเพิ่มเร็วมาก","choices":[{"text":"ห้องเย็น / ห้องแช่แข็ง","ok":true,"why":"ความเย็นทำให้เชื้อโรคเพิ่มจำนวนช้าลงมาก เนื้อไก่จึงสดนานขึ้น"},{"text":"พัดลมตั้งพื้น","ok":false,"why":"แค่ทำให้อากาศเคลื่อนที่ ไม่ได้ลดอุณหภูมิเนื้อไก่ให้ต่ำพอ"},{"text":"ตากแดดให้แห้ง","ok":false,"why":"ความร้อนทำให้เชื้อโรคเพิ่มเร็วขึ้น"},{"text":"QR Code จ่ายเงิน","ok":false,"why":"เป็นเทคโนโลยีการขาย ไม่ช่วยเก็บรักษาอาหาร"}]},{"stage":2,"problem":"ส่งไก่สด 2 ตันจากโรงงานไปตลาดไกล 200 กม. ต้องสดตลอดทาง และร้านอยากรู้ว่ารถอยู่ไหน","choices":[{"text":"รถบรรทุกห้องเย็น","ok":true,"why":"คุมความเย็นตลอดทาง ไก่จึงถึงตลาดในสภาพสด (ถูกสภาพ)"},{"text":"GPS ติดตามรถ","ok":true,"why":"บอกตำแหน่งรถแบบเรียลไทม์ ร้านกะเวลารับของได้ (ถูกเวลา)"},{"text":"รถกระบะเปิดหลังคลุมผ้าใบ","ok":false,"why":"ไม่มีความเย็น 200 กม. ไก่เสียก่อนถึง"},{"text":"ส่งทางเครื่องบิน","ok":false,"why":"เร็วแต่แพงมากเกินไปสำหรับไก่ 2 ตันระยะ 200 กม. (ไม่ถูกต้นทุน)"}]},{"stage":3,"problem":"แม่ค้าในตลาดชั่งไก่ด้วยตาชั่งสปริงเก่า ลูกค้าบ่นว่าน้ำหนักไม่ตรง ราคาคิดผิดบ่อย","choices":[{"text":"เครื่องชั่งดิจิทัลที่คำนวณราคาให้","ok":true,"why":"อ่านค่าละเอียด คูณราคาต่อกิโลกรัมให้เอง ลดการคิดเลขผิด"},{"text":"กล้องวงจรปิด","ok":false,"why":"ช่วยเรื่องความปลอดภัย แต่ไม่ได้ทำให้ชั่งแม่นขึ้น"},{"text":"ป้ายราคาเขียนมือแผ่นใหญ่ขึ้น","ok":false,"why":"อ่านง่ายขึ้น แต่น้ำหนักจากตาชั่งเก่ายังไม่ตรงเหมือนเดิม"},{"text":"ตู้แช่เย็น","ok":false,"why":"เก็บของให้สด แต่ไม่เกี่ยวกับการชั่ง"}]},{"stage":4,"trap":true,"problem":"ร้านป้าศรีคิวยาวช่วงเที่ยง ลูกค้าบางคนรอไม่ไหวเดินกลับ ร้านเล็ก งบน้อย ลูกค้าส่วนใหญ่มีมือถือ","choices":[{"text":"รับสั่งล่วงหน้าทางแชท/แอป แล้วมารับ","ok":true,"why":"ทำรอไว้ก่อน ลูกค้ามาถึงรับได้เลย ใช้มือถือที่มีอยู่แล้ว ค่าใช้จ่ายน้อย"},{"text":"บัตรคิว / คิวออนไลน์","ok":true,"why":"ลูกค้าไม่ต้องยืนรอ ไปทำธุระก่อนแล้วกลับมาตามคิว"},{"text":"หุ่นยนต์เสิร์ฟอาหารราคาหลักแสนบาท","ok":false,"why":"ตัวหลอก! ฟังดูล้ำ แต่แพงเกินร้านเล็ก และปัญหาคือ \"รอสั่ง-รอทำ\" ไม่ใช่ \"เดินเสิร์ฟ\""},{"text":"ทีวีจอใหญ่ให้ลูกค้าดูระหว่างรอ","ok":false,"why":"ทำให้รอเพลินขึ้น แต่คิวไม่ได้สั้นลงเลย"}]},{"stage":5,"trap":true,"problem":"ส่งข้าวมันไก่ให้ลูกค้าบ้านห่าง 5 กม. ถึงมือแล้วข้าวเย็นชืด ไก่แห้ง","choices":[{"text":"กล่อง/กระเป๋าเก็บความร้อน","ok":true,"why":"ฉนวนกันความร้อนไม่ให้ไหลออก อาหารจึงยังอุ่นเมื่อถึงมือลูกค้า"},{"text":"โดรนส่งอาหาร","ok":false,"why":"ตัวหลอก! ฟังดูล้ำแต่ราคาแพง ต้องขออนุญาตบิน และไม่ได้ช่วยเก็บความร้อน"},{"text":"ใส่ถุงพลาสติกบางใบเดียว","ok":false,"why":"ความร้อนออกได้ง่าย ข้าวจะเย็นเร็ว"},{"text":"รถห้องเย็น","ok":false,"why":"ทำให้อาหารเย็นลง ตรงข้ามกับที่ต้องการ"}]}],"order":{"prompt":"เรียงวิธีจ่ายเงินที่ร้านข้าวมันไก่ จากอดีตถึงอนาคต","items":["💵 จ่ายเงินสด ทอนด้วยมือ","🏦 โอนผ่านแอป พิมพ์เลขบัญชีเอง","🔳 สแกน QR จ่ายทันที","🙂 จ่ายด้วยใบหน้า / นาฬิกา"]}}'::jsonb, 100, 40, 30),
  ('factor-hunter', (select id from public.units where no = 1), 'นักล่าปัจจัย', 'อ่านเหตุการณ์ที่ทำให้เทคโนโลยีเปลี่ยน แล้วหาว่าเกิดจากปัจจัยหลักข้อไหน ความต้องการ วิทย์-คณิต เศรษฐกิจ หรือสิ่งแวดล้อม', '{"engine":"sort","mode":"stream","instructions":"เหตุการณ์จะเข้ามาทีละข้อ อ่านแล้วกดเลือกปัจจัยหลักที่ผลักดันให้เกิดเทคโนโลยีนั้น จบแล้วมีคำถามโบนัส 4 ข้อ","buckets":[{"id":"need","label":"ความต้องการ","icon":"🙋"},{"id":"science","label":"วิทย์-คณิต","icon":"🔬"},{"id":"economy","label":"เศรษฐกิจ","icon":"💰"},{"id":"env","label":"สิ่งแวดล้อม","icon":"🌏"}],"cards":[{"text":"ผู้สูงอายุอยากปรึกษาหมอโดยไม่ต้องเดินทางไกล จึงมีการแพทย์ทางไกล","bucket":"need","explain":"อยากสะดวก ไม่ต้องเดินทาง คือความต้องการของมนุษย์"},{"text":"ค้นพบว่าคลื่นความถี่สูงส่งข้อมูลได้มาก จึงพัฒนา 5G","bucket":"science","explain":"ค้นพบหลักการใหม่ คือความรู้วิทยาศาสตร์"},{"text":"น้ำมันแพงขึ้น คนจึงหันมาใช้รถยนต์ไฟฟ้า","bucket":"economy","explain":"ราคาและค่าใช้จ่าย คือปัจจัยเศรษฐกิจ"},{"text":"อยากลดฝุ่น PM2.5 ในเมือง จึงมีรถเมล์ไฟฟ้า","bucket":"env","explain":"ลดมลพิษ คือปัจจัยสิ่งแวดล้อม"},{"text":"คนอยากรู้ว่าพัสดุอยู่ตรงไหน จึงมีระบบติดตามพัสดุ","bucket":"need","explain":"อยากรู้และอยากมั่นใจ คือความต้องการ"},{"text":"ใช้คณิตศาสตร์เข้ารหัสข้อมูล จึงจ่ายเงินออนไลน์ได้อย่างปลอดภัย","bucket":"science","explain":"เบื้องหลังคือคณิตศาสตร์ของการเข้ารหัส"},{"text":"แบตเตอรี่ราคาถูกลง รถยนต์ไฟฟ้าจึงราคาลดลงตาม","bucket":"economy","explain":"ต้นทุนลดลง คือปัจจัยเศรษฐกิจ"},{"text":"ร้านอยากลดขยะโฟม จึงเปลี่ยนมาใช้กล่องกระดาษย่อยสลายได้","bucket":"env","explain":"ลดขยะ คือปัจจัยสิ่งแวดล้อม"},{"text":"นักเรียนอยากพกหนังสือหลายเล่มโดยไม่หนัก จึงมีหนังสืออิเล็กทรอนิกส์","bucket":"need","explain":"อยากสะดวก คือความต้องการ"},{"text":"ค้นพบว่าความเย็นชะลอเชื้อโรค จึงมีรถห้องเย็นขนไก่สด","bucket":"science","explain":"หลักการทางวิทยาศาสตร์ว่าด้วยความเย็นกับเชื้อโรค"},{"text":"ร้านอยากลดต้นทุนส่งของซ้ำหลายรอบ จึงตั้งตู้รับพัสดุ","bucket":"economy","explain":"ลดต้นทุน คือปัจจัยเศรษฐกิจ"},{"text":"ลดการใช้พลังงาน จึงเปลี่ยนจากหลอดไส้เป็นหลอด LED","bucket":"env","explain":"ประหยัดพลังงานและทรัพยากร คือปัจจัยสิ่งแวดล้อม"},{"text":"ใช้สูตรคำนวณหาเส้นทางที่สั้นที่สุด ระบบจึงจัดเส้นทางส่งของได้","bucket":"science","explain":"คณิตศาสตร์ช่วยคำนวณเส้นทาง"},{"text":"จ่ายรายเดือนถูกกว่าซื้อทีละแผ่น คนจึงฟังเพลงสตรีมมิง","bucket":"economy","explain":"จ่ายน้อยลงต่อเพลง คือปัจจัยเศรษฐกิจ"},{"text":"อยากลดการเผาถ่านหินผลิตไฟ จึงติดโซลาร์เซลล์","bucket":"env","explain":"ลดมลพิษและก๊าซเรือนกระจก"},{"text":"คนอยากสั่งอาหารไปกินที่ทำงานโดยไม่ต้องออกไปซื้อ จึงมีแอปเดลิเวอรี","bucket":"need","explain":"อยากสะดวก คือความต้องการ"}],"bonus":[{"q":"ข้อใดเป็นเหตุผลด้านเศรษฐกิจที่ทำให้คนติดโซลาร์เซลล์","choices":["ชอบสีของแผง","ค่าไฟแพงขึ้น และแผงราคาถูกลง","อยากให้เพื่อนบ้านเห็น","ครูสั่งให้ทำ"],"answer":1,"explain":"ราคาและค่าใช้จ่ายเป็นปัจจัยเศรษฐกิจ"},{"q":"เทคโนโลยีหนึ่งอย่างมักเกิดจากกี่ปัจจัย","choices":["ปัจจัยเดียวเท่านั้น","หลายปัจจัยพร้อมกัน","ไม่มีปัจจัยเลย","เฉพาะนโยบายรัฐ"],"answer":1,"explain":"เช่น รถยนต์ไฟฟ้าเกิดจากเศรษฐกิจ สิ่งแวดล้อม นโยบาย และความต้องการ"},{"q":"ค่าไฟหน่วยละ 5 บาท ระบบโซลาร์ผลิตไฟใช้แทนได้ 360 หน่วยต่อเดือน ประหยัดเดือนละเท่าไร","choices":["1,080 บาท","1,500 บาท","1,800 บาท","2,160 บาท"],"answer":2,"explain":"360 × 5 = 1,800 บาท"},{"q":"ข้อใดเป็นผลกระทบด้านลบของการฟังเพลงแบบสตรีมมิง","choices":["ฟังได้ทุกที่","มีเพลงให้เลือกหลายล้านเพลง","ศิลปินบางกลุ่มได้รายได้ต่อการฟังน้อย","ไม่ต้องผลิตแผ่น"],"answer":2,"explain":"อีก 3 ข้อเป็นด้านบวก"}]}'::jsonb, 100, 40, 30),
  ('boss-unit-1', (select id from public.units where no = 1), 'Boss Battle หน่วย 1', 'ตอบถูกเพื่อลดพลังปีศาจเทคโนโลยีล้าหลัง ตอบผิดเสียหัวใจ', '{"engine":"boss","instructions":"มีหัวใจ 3 ดวง ตอบถูกโจมตีบอส ตอบผิดเสียหัวใจ 1 ดวง ล้มบอสให้ได้!","hearts":3,"timePerQuestionSec":25,"stages":[{"name":"ปีศาจเทคโนโลยีล้าหลัง","emoji":"👾","questions":[{"q":"ยุคใดเริ่มส่ง SMS ได้","choices":["1G","2G","4G","5G"],"answer":1},{"q":"จุดเด่นของ 5G ที่สำคัญต่อการผ่าตัดทางไกล","choices":["ความหน่วงต่ำ","ราคาถูก","เสาสัญญาณน้อย","ใช้คลื่นต่ำ"],"answer":0},{"q":"รถประเภทใดใช้ไฮโดรเจน","choices":["HEV","BEV","FCEV","PHEV"],"answer":2},{"q":"รถประเภทใดเสียบปลั๊กไม่ได้","choices":["HEV","PHEV","BEV","ทุกข้อเสียบได้"],"answer":0},{"q":"เทคโนโลยีใดอ่านป้ายได้หลายชิ้นพร้อมกันผ่านกล่อง","choices":["QR Code","Barcode","RFID","GPS"],"answer":2},{"q":"การคำนวณระยะทางที่รถไฟฟ้าวิ่งได้ ใช้ความรู้ศาสตร์ใด","choices":["คณิตศาสตร์","ดนตรี","พลศึกษา","ภาษาอังกฤษ"],"answer":0},{"q":"ข้อใดไม่ใช่ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยนแปลง","choices":["ความต้องการของมนุษย์","ความรู้วิทยาศาสตร์","สิ่งแวดล้อม","สีโปรดของเรา"],"answer":3},{"q":"IoT ย่อมาจากอะไร","choices":["Internet of Things","Input of Tech","Island of Technology","Inside of Tablet"],"answer":0}]}]}'::jsonb, 100, 50, 30),
  ('process-puzzle', (select id from public.units where no = 2), 'Process Puzzle', 'เรียงกระบวนการออกแบบเชิงวิศวกรรม 6 ขั้น แล้วจับคู่สถานการณ์กับขั้นตอน', '{"engine":"sequence","instructions":"ด่าน 1 เรียงขั้นตอนด้วยปุ่มลูกศร · ด่าน 2 เลือกว่าแต่ละสถานการณ์อยู่ขั้นใด","items":["ระบุปัญหา","รวบรวมข้อมูลและแนวคิดที่เกี่ยวข้อง","ออกแบบวิธีการแก้ปัญหา","วางแผนและดำเนินการแก้ปัญหา","ทดสอบ ประเมินผล และปรับปรุงแก้ไข","นำเสนอผลการแก้ปัญหา"],"match":[{"situation":"สัมภาษณ์แม่ค้าว่าเจอปัญหาอะไร","step":0},{"situation":"ค้นวิธีที่คนอื่นเคยใช้แก้ปัญหาคล้ายกัน","step":1},{"situation":"วาดภาพร่างชิ้นงาน 3 มุม","step":2},{"situation":"ตัดไม้และประกอบชิ้นงานตามแผน","step":3},{"situation":"วัดว่าชิ้นงานรับน้ำหนักได้กี่กรัม","step":4},{"situation":"ทำโปสเตอร์เล่าผลงานให้เพื่อนฟัง","step":5}]}'::jsonb, 100, 40, 20),
  ('problem-detective', (select id from public.units where no = 2), 'Problem Detective', 'อ่านเรื่องราวชุมชน แยกข้อมูล 5W1H แล้วเลือกกรอบของปัญหาที่ดีที่สุด', '{"engine":"sort","mode":"board","instructions":"อ่านเรื่องราว แล้วจัดข้อมูลแต่ละชิ้นเข้ากล่อง 5W1H จากนั้นตอบคำถามโบนัส","story":"ทุกเช้าวันเสาร์ ป้าแดงขายผักที่ตลาดนัดหน้าโรงเรียน แผงของป้าอยู่กลางแดดไม่มีที่บัง ช่วง 9–11 โมงผักจะเหี่ยวเร็วเพราะร้อนจัด ทำให้ขายไม่ได้ราคา ป้าอยากได้ที่บังแดดที่ยกเก็บได้คนเดียว ใช้งบไม่เกิน 300 บาท","buckets":[{"id":"who","label":"Who ใคร"},{"id":"what","label":"What อะไร"},{"id":"where","label":"Where ที่ไหน"},{"id":"when","label":"When เมื่อไร"},{"id":"why","label":"Why ทำไม"},{"id":"how","label":"How ส่งผล/อยากให้แก้อย่างไร"}],"cards":[{"text":"ป้าแดงแม่ค้าขายผัก","bucket":"who"},{"text":"ผักเหี่ยวเร็ว","bucket":"what"},{"text":"แผงตลาดนัดหน้าโรงเรียน","bucket":"where"},{"text":"เช้าวันเสาร์ ช่วง 9–11 โมง","bucket":"when"},{"text":"แผงอยู่กลางแดด อากาศร้อนจัด","bucket":"why"},{"text":"ขายไม่ได้ราคา อยากได้ที่บังแดดยกเก็บได้","bucket":"how"}],"bonus":[{"q":"กรอบของปัญหาข้อใดดีที่สุด","choices":["ทำให้ผักสวย","ออกแบบที่บังแดดแผงผัก ยกเก็บได้คนเดียว งบไม่เกิน 300 บาท","ซื้อตู้เย็นให้ป้า","ย้ายตลาด"],"answer":1,"explain":"ระบุสิ่งที่ต้องทำพร้อมเงื่อนไขชัดเจน"}]}'::jsonb, 100, 40, 25),
  ('idea-picker', (select id from public.units where no = 2), 'Idea Picker', 'ให้คะแนนแนวคิดตามเกณฑ์ แล้วเลือกแนวคิดที่ดีที่สุดพร้อมเหตุผล', '{"engine":"idea","instructions":"อ่านข้อมูลแนวคิด ให้คะแนนแต่ละเกณฑ์ 1–3 (3 = ดีที่สุด) แล้วเลือกแนวคิดที่ดีที่สุดและเหตุผล","problem":"ที่บังแดดแผงผักของป้าแดง งบไม่เกิน 300 บาท ยกเก็บได้คนเดียว","criteria":["ต้นทุน","ความปลอดภัย","ความเป็นไปได้","เวลาที่ใช้สร้าง"],"ideas":[{"name":"ร่มชายหาดดัดแปลง","desc":"ร่มเก่า 150 บาท ปักกับขาตั้ง ลมแรงอาจล้ม สร้าง 1 ชั่วโมง","truth":[3,1,3,3]},{"name":"โครงท่อ PVC + ผ้าใบ","desc":"วัสดุ 280 บาท ต่อแน่น พับเก็บได้ สร้าง 1 วัน","truth":[2,3,3,2]},{"name":"หลังคาเหล็กเชื่อม","desc":"วัสดุ 1,500 บาท หนักมาก ต้องใช้ช่างเชื่อม สร้าง 1 สัปดาห์","truth":[1,3,1,1]}],"reasons":[{"text":"ไม่เกินงบ ปลอดภัย และยกเก็บได้คนเดียวตามกรอบของปัญหา","correct":true},{"text":"เพราะดูแข็งแรงที่สุด แม้จะเกินงบ","correct":false},{"text":"เพราะสร้างเร็วที่สุด ไม่ต้องคิดเรื่องอื่น","correct":false}]}'::jsonb, 100, 40, 30),
  ('blueprint-builder', (select id from public.units where no = 2), 'Blueprint Builder', 'จับคู่เครื่องมือและวัสดุให้เหมาะกับงานในแบบร่าง', '{"engine":"sort","mode":"board","instructions":"จัดงานแต่ละอย่างให้ตรงกับเครื่องมือที่เหมาะสม","buckets":[{"id":"saw","label":"เลื่อย","icon":"🪚"},{"id":"drill","label":"สว่าน","icon":"🔩"},{"id":"glue","label":"ปืนกาวร้อน","icon":"🔥"},{"id":"cutter","label":"คัตเตอร์ + แผ่นรองตัด","icon":"✂️"},{"id":"ruler","label":"ไม้บรรทัด/ตลับเมตร","icon":"📏"}],"cards":[{"text":"ตัดไม้ระแนงยาว 50 ซม.","bucket":"saw"},{"text":"เจาะรูยึดน็อตบนแผ่นไม้","bucket":"drill"},{"text":"ติดชิ้นฟิวเจอร์บอร์ดเข้าด้วยกัน","bucket":"glue"},{"text":"ตัดกระดาษลังตามแบบ","bucket":"cutter"},{"text":"วัดขนาดก่อนตัดตามแบบร่าง","bucket":"ruler"},{"text":"ตัดท่อ PVC ให้ได้ความยาวเท่ากัน","bucket":"saw"},{"text":"ทำรูร้อยเชือกบนแผ่นอะคริลิก","bucket":"drill"}]}'::jsonb, 100, 30, 15),
  ('safety-check', (select id from public.units where no = 2), 'Safety Check', 'แยกพฤติกรรมปลอดภัย / ไม่ปลอดภัย ในการใช้เครื่องมือ', '{"engine":"sort","mode":"stream","instructions":"พฤติกรรมขึ้นมาทีละข้อ กดเลือกว่าปลอดภัยหรือไม่ปลอดภัย","cardTimeSec":10,"buckets":[{"id":"safe","label":"ปลอดภัย","icon":"✅"},{"id":"unsafe","label":"ไม่ปลอดภัย","icon":"⛔"}],"cards":[{"text":"สวมแว่นตานิรภัยขณะเจาะ","bucket":"safe"},{"text":"ตัดคัตเตอร์เข้าหาตัว","bucket":"unsafe","explain":"ต้องตัดออกจากตัว"},{"text":"รวบผมยาวก่อนใช้สว่าน","bucket":"safe"},{"text":"จับปลั๊กไฟขณะมือเปียก","bucket":"unsafe","explain":"มือเปียกเสี่ยงไฟดูด"},{"text":"วางปืนกาวร้อนบนขาตั้งเมื่อไม่ใช้","bucket":"safe"},{"text":"วิ่งเล่นในห้องปฏิบัติการ","bucket":"unsafe"},{"text":"ใช้ปากกาจับชิ้นงานให้แน่นก่อนเลื่อย","bucket":"safe"},{"text":"สวมถุงมือผ้าขณะใช้สว่าน","bucket":"unsafe","explain":"ถุงมือผ้าอาจถูกดอกสว่านดึงพันเข้าไป"},{"text":"ถอดปลั๊กหัวแร้งเมื่อเลิกใช้","bucket":"safe"},{"text":"เก็บใบมีดคัตเตอร์ทิ้งไว้บนโต๊ะ","bucket":"unsafe"}]}'::jsonb, 100, 30, 15),
  ('fix-the-bug', (select id from public.units where no = 2), 'Fix the Bug', 'ดูผลทดสอบต้นแบบที่ล้มเหลว เลือกสาเหตุและวิธีปรับปรุง', '{"engine":"quiz","instructions":"อ่านผลทดสอบ แล้วเลือกสาเหตุหรือวิธีแก้ที่สมเหตุสมผลที่สุด","timePerQuestionSec":30,"questions":[{"q":"🧪 ชั้นวางหนังสือรับน้ำหนักได้ 400 กรัม (เป้าหมาย 1 กก.) ขาตั้งงอ — สาเหตุที่เป็นไปได้มากที่สุด?","choices":["สีไม่สวย","ขาตั้งบางเกินไป วัสดุไม่แข็งแรงพอ","ตั้งชื่อผิด","ทดสอบตอนกลางวัน"],"answer":1},{"q":"🧪 จากข้อที่แล้ว ควรปรับปรุงอย่างไร","choices":["เพิ่มค้ำยัน/ใช้วัสดุหนาขึ้น แล้วทดสอบซ้ำ","เลิกทดสอบ","ทาสีใหม่","ลดเป้าหมายเหลือ 100 กรัม"],"answer":0},{"q":"🧪 กระถางรดน้ำอัตโนมัติ น้ำไหลออกหมดใน 10 นาที (เป้าหมาย 1 วัน) — แก้ที่ใด","choices":["ทำรูน้ำหยดให้เล็กลง","เพิ่มน้ำให้มากขึ้น","เปลี่ยนสีกระถาง","ย้ายไปไว้กลางแดด"],"answer":0},{"q":"🧪 รถของเล่นพลังยางยืดวิ่งเบี้ยวไปทางซ้ายทุกครั้ง — สาเหตุที่ควรตรวจก่อน","choices":["แกนล้อไม่ตรง/ล้อไม่เท่ากัน","ยางยืดสีแดง","พื้นห้องสะอาด","คนทดสอบใส่เสื้อสีฟ้า"],"answer":0},{"q":"🧪 ทดสอบ 3 ครั้งได้ผล 12, 30, 13 วินาที ควรทำอย่างไรกับค่า 30","choices":["ตรวจว่าครั้งนั้นมีความผิดปกติไหม แล้วทดสอบเพิ่ม","ลบทิ้งโดยไม่บอกใคร","ใช้ค่า 30 อย่างเดียว","เลิกทำโครงงาน"],"answer":0},{"q":"🧪 ที่บังแดดผ้าใบพลิกเมื่อลมแรง — วิธีปรับปรุงที่ดีที่สุด","choices":["ถ่วงน้ำหนักฐานหรือยึดเชือกกับพื้น","เปลี่ยนเป็นผ้าสีเข้ม","ไม่ใช้ตอนกลางวัน","ทำให้สูงขึ้นอีก"],"answer":0}]}'::jsonb, 100, 40, 20),
  ('report-order', (select id from public.units where no = 2), 'Report Order', 'เรียงหัวข้อรายงานโครงงานให้ถูกต้อง', '{"engine":"sequence","instructions":"เรียงส่วนประกอบของรายงานโครงงานจากหน้าแรกถึงหน้าสุดท้าย","items":["ปก","บทคัดย่อ","กิตติกรรมประกาศ","สารบัญ","บทนำ","ข้อมูลและแนวคิดที่เกี่ยวข้อง","วิธีดำเนินงาน","ผลการดำเนินงาน","สรุป อภิปรายผล และข้อเสนอแนะ","บรรณานุกรม","ภาคผนวก"]}'::jsonb, 100, 30, 15),
  ('boss-unit-2', (select id from public.units where no = 2), 'Boss Battle หน่วย 2', 'ล้มบอสปัญหาเรื้อรังด้วยกระบวนการออกแบบเชิงวิศวกรรม', '{"engine":"boss","instructions":"มีหัวใจ 3 ดวง ตอบถูกโจมตีบอส ตอบผิดเสียหัวใจ","hearts":3,"timePerQuestionSec":25,"stages":[{"name":"บอสปัญหาเรื้อรัง","emoji":"🐲","questions":[{"q":"ขั้นแรกของกระบวนการออกแบบเชิงวิศวกรรม","choices":["ทดสอบ","ระบุปัญหา","นำเสนอ","สร้างชิ้นงาน"],"answer":1},{"q":"คำถามใดเป็นคำถามปลายเปิด","choices":["มีปัญหาไหม","ใช่หรือไม่","ปัญหาที่เจอบ่อยที่สุดคืออะไร","ชอบไหม"],"answer":2},{"q":"ข้อมูลที่เก็บเองจากการสัมภาษณ์เรียกว่า","choices":["ข้อมูลปฐมภูมิ","ข้อมูลทุติยภูมิ","ข้อมูลลับ","ข้อมูลเท็จ"],"answer":0},{"q":"ระหว่างระดมสมองควรทำอย่างไร","choices":["ตัดสินทันที","เสนอให้มากที่สุดก่อน","ให้คนเดียวพูด","เงียบ"],"answer":1},{"q":"ก่อนใช้สว่านควร","choices":["สวมถุงมือผ้า","รวบผม สวมแว่น","เจาะเร็ว ๆ","ไม่ต้องจับชิ้นงาน"],"answer":1},{"q":"เกณฑ์ทดสอบที่ดีต้อง","choices":["วัดเป็นตัวเลขได้","ใช้ความรู้สึก","เพื่อนชอบ","ดูสวย"],"answer":0},{"q":"ที่มาและความสำคัญอยู่ในส่วนใดของรายงาน","choices":["บทนำ","ภาคผนวก","บรรณานุกรม","ปก"],"answer":0},{"q":"สไลด์นำเสนอที่ดี","choices":["ข้อความเต็มหน้า","ข้อความน้อย ภาพประกอบชัด","ไม่มีภาพ","ตัวอักษรเล็กมาก"],"answer":1}]}]}'::jsonb, 100, 50, 30),
  ('value-up-shop', (select id from public.units where no = 3), 'Value Up Shop', 'อัปเกรดสินค้าท้องถิ่นภายใต้งบจำกัด ให้มูลค่าเพิ่มขึ้นมากที่สุด', '{"engine":"shop","instructions":"เลือกการอัปเกรดได้หลายอย่าง แต่ต้นทุนรวมต้องไม่เกินงบ ระบบจะคำนวณมูลค่าที่เพิ่มขึ้น เทียบกับแผนที่ดีที่สุด","products":[{"name":"ข้าวเกรียบสมุนไพร","emoji":"🍘","basePrice":20,"budget":12,"upgrades":[{"name":"ถุงซิปล็อกเก็บความกรอบ","kind":"บรรจุภัณฑ์","cost":4,"value":6},{"name":"โลโก้และเรื่องเล่าสูตรยาย","kind":"เล่าเรื่องแบรนด์","cost":3,"value":5},{"name":"เพิ่มรสต้มยำ","kind":"เพิ่มฟังก์ชัน/ตัวเลือก","cost":5,"value":4},{"name":"กล่องกระดาษพิมพ์ลายสวย","kind":"ออกแบบใหม่","cost":6,"value":7},{"name":"ขายผ่านเพจออนไลน์","kind":"การตลาด","cost":2,"value":3}]},{"name":"ผ้าทอมือ","emoji":"🧣","basePrice":300,"budget":150,"upgrades":[{"name":"ออกแบบลายร่วมสมัย","kind":"ออกแบบใหม่","cost":80,"value":150},{"name":"ตัดเป็นกระเป๋าใช้งานได้","kind":"เพิ่มฟังก์ชัน","cost":100,"value":180},{"name":"ป้ายเล่าเรื่องช่างทอ","kind":"เล่าเรื่องแบรนด์","cost":20,"value":60},{"name":"ย้อมสีธรรมชาติ","kind":"วัสดุ","cost":50,"value":90},{"name":"กล่องของขวัญ","kind":"บรรจุภัณฑ์","cost":30,"value":40}]}]}'::jsonb, 100, 40, 20),
  ('ip-hunter', (select id from public.units where no = 3), 'IP Hunter', 'การ์ดตัวอย่างไหลลงมา รีบจัดเข้าตะกร้าทรัพย์สินทางปัญญาให้ถูก', '{"engine":"sort","mode":"stream","instructions":"การ์ดตกลงมาทีละใบ กดตะกร้าทรัพย์สินทางปัญญาที่ถูกก่อนการ์ดตกถึงพื้น!","cardTimeSec":12,"buckets":[{"id":"copyright","label":"ลิขสิทธิ์","icon":"©️"},{"id":"invention","label":"สิทธิบัตรการประดิษฐ์","icon":"⚙️"},{"id":"design","label":"สิทธิบัตรการออกแบบผลิตภัณฑ์","icon":"🎨"},{"id":"petty","label":"อนุสิทธิบัตร","icon":"🔧"},{"id":"trademark","label":"เครื่องหมายการค้า","icon":"™️"},{"id":"secret","label":"ความลับทางการค้า","icon":"🤫"},{"id":"gi","label":"สิ่งบ่งชี้ทางภูมิศาสตร์","icon":"📍"}],"cards":[{"text":"เพลงที่แต่งขึ้นใหม่","bucket":"copyright"},{"text":"โลโก้ร้านกาแฟ","bucket":"trademark"},{"text":"สูตรน้ำจิ้มลับของร้าน","bucket":"secret"},{"text":"ข้าวหอมมะลิทุ่งกุลาร้องไห้","bucket":"gi"},{"text":"กลไกใหม่ของเครื่องยนต์ที่ประหยัดน้ำมันกว่าเดิมมาก","bucket":"invention"},{"text":"รูปทรงขวดน้ำหอมแบบใหม่","bucket":"design"},{"text":"ด้ามจับกระทะแบบพับได้ (ปรับปรุงเล็กน้อย)","bucket":"petty"},{"text":"โปรแกรมเกมที่เขียนขึ้นเอง","bucket":"copyright"},{"text":"ชื่อแบรนด์รองเท้า","bucket":"trademark"},{"text":"ส้มโอนครชัยศรี","bucket":"gi"}]}'::jsonb, 100, 40, 20),
  ('boss-unit-3', (select id from public.units where no = 3), 'Boss Battle หน่วย 3', 'ปกป้องผลงานจากจอมก๊อปปี้', '{"engine":"boss","instructions":"มีหัวใจ 3 ดวง ตอบถูกโจมตีจอมก๊อปปี้ ตอบผิดเสียหัวใจ","hearts":3,"timePerQuestionSec":25,"stages":[{"name":"จอมก๊อปปี้","emoji":"🦹","questions":[{"q":"เปลี่ยนถุงข้าวเกรียบให้ปิดซ้ำได้ เป็นการเพิ่มมูลค่าด้านใด","choices":["บรรจุภัณฑ์","ราคา","สูตร","ที่ตั้งร้าน"],"answer":0},{"q":"โลโก้แบรนด์คุ้มครองด้วย","choices":["ลิขสิทธิ์","เครื่องหมายการค้า","อนุสิทธิบัตร","สิ่งบ่งชี้ทางภูมิศาสตร์"],"answer":1},{"q":"ลิขสิทธิ์เกิดขึ้นเมื่อใด","choices":["ทันทีที่สร้างผลงาน","เมื่อจดทะเบียน","เมื่อขายได้","เมื่อครบ 1 ปี"],"answer":0},{"q":"สูตรลับของร้านอาหาร","choices":["ความลับทางการค้า","ลิขสิทธิ์","สิทธิบัตร","เครื่องหมายการค้า"],"answer":0},{"q":"หน่วยงานที่ดูแลทรัพย์สินทางปัญญาในไทย","choices":["กรมทรัพย์สินทางปัญญา","กรมป่าไม้","กรมอุตุนิยมวิทยา","กรมการปกครอง"],"answer":0},{"q":"ใช้ภาพคนอื่นในโฆษณาสินค้า ควร","choices":["ขออนุญาตเจ้าของ","ใช้ได้เลย","ลบชื่อเจ้าของ","แก้สีนิดหน่อย"],"answer":0},{"q":"ขายผ้าทอพร้อมเล่าเรื่องช่างทอ เป็นการเพิ่มมูลค่าด้าน","choices":["การตลาด/เล่าเรื่องแบรนด์","วัสดุ","ฟังก์ชัน","การขนส่ง"],"answer":0},{"q":"ส้มโอนครชัยศรี เป็นตัวอย่างของ","choices":["สิ่งบ่งชี้ทางภูมิศาสตร์","ลิขสิทธิ์","อนุสิทธิบัตร","ความลับทางการค้า"],"answer":0}]}]}'::jsonb, 100, 50, 30),
  ('final-quest', null, 'Final Quest', 'ด่านต่อเนื่อง 3 ด่าน ทบทวนทุกหน่วยก่อนสอบปลายภาค', '{"engine":"boss","instructions":"ผ่าน 3 ด่านด้วยหัวใจ 3 ดวง (ไม่เติมระหว่างด่าน) ด่านละหน่วย","hearts":3,"timePerQuestionSec":25,"stages":[{"name":"ด่าน 1: เทคโนโลยีเปลี่ยนโลก","emoji":"🤖","questions":[{"q":"ยุคใดเริ่มใช้อินเทอร์เน็ตบนมือถือ","choices":["1G","2G","3G","ไม่มี"],"answer":2},{"q":"รถไฟฟ้าล้วนคือ","choices":["BEV","HEV","FCEV","PHEV"],"answer":0},{"q":"ติดตามตำแหน่งรถส่งของแบบเรียลไทม์ใช้","choices":["GPS","Barcode","QR","WMS"],"answer":0},{"q":"ปัจจัยด้านสิ่งแวดล้อมที่ผลักดันรถไฟฟ้า","choices":["มลพิษทางอากาศ","แฟชั่น","ดนตรี","กีฬา"],"answer":0}]},{"name":"ด่าน 2: เทคโนโลยีแก้ปัญหา","emoji":"🐲","questions":[{"q":"ขั้นสุดท้ายของกระบวนการออกแบบเชิงวิศวกรรม","choices":["นำเสนอผลการแก้ปัญหา","ระบุปัญหา","ทดสอบ","ออกแบบ"],"answer":0},{"q":"When ใน 5W1H หมายถึง","choices":["เมื่อไร","ที่ไหน","ใคร","ทำไม"],"answer":0},{"q":"ทดสอบไม่ผ่าน ควร","choices":["หาสาเหตุแล้วปรับปรุง","เลิกทำ","แก้ผลทดสอบ","ไม่บอกใคร"],"answer":0},{"q":"รายชื่อแหล่งอ้างอิงอยู่ในส่วน","choices":["บรรณานุกรม","บทนำ","ปก","สารบัญ"],"answer":0}]},{"name":"ด่าน 3: เทคโนโลยีเพิ่มมูลค่า","emoji":"🦹","questions":[{"q":"ตัดผ้าทอเป็นกระเป๋า เป็นการเพิ่มมูลค่าด้าน","choices":["ฟังก์ชันการใช้งาน","ราคา","การขนส่ง","สี"],"answer":0},{"q":"รูปทรงผลิตภัณฑ์ใหม่คุ้มครองด้วย","choices":["สิทธิบัตรการออกแบบผลิตภัณฑ์","ความลับทางการค้า","ลิขสิทธิ์เพลง","GI"],"answer":0},{"q":"การประดิษฐ์ที่ไม่ซับซ้อนเหมาะกับ","choices":["อนุสิทธิบัตร","เครื่องหมายการค้า","ลิขสิทธิ์","GI"],"answer":0},{"q":"ใช้สื่อ Creative Commons ต้อง","choices":["ทำตามเงื่อนไขที่เจ้าของกำหนด","ลบชื่อเจ้าของ","ขายต่อได้เสมอ","ห้ามใช้"],"answer":0}]}]}'::jsonb, 100, 50, 45)
on conflict (slug) do nothing;

insert into public.badges (code, name, icon, rule)
values
  ('5g-master', 'เจ้าแห่ง 5G', '📡', '{"kind":"game_score","slug":"5g-time-machine","min_pct":80}'::jsonb),
  ('ev-fan', 'สายรถไฟฟ้า', '🚗', '{"kind":"game_score","slug":"ev-garage","min_pct":80}'::jsonb),
  ('fast-courier', 'นักส่งของเร็ว', '📦', '{"kind":"game_score","slug":"logistics-rush","min_pct":80}'::jsonb),
  ('problem-detective', 'นักสืบปัญหา', '🔍', '{"kind":"game_score","slug":"problem-detective","min_pct":80}'::jsonb),
  ('prototype-maker', 'ช่างต้นแบบ', '🛠️', '{"kind":"submission_session","session_no":13}'::jsonb),
  ('ip-guardian', 'ผู้พิทักษ์ลิขสิทธิ์', '🛡️', '{"kind":"game_score","slug":"ip-hunter","min_pct":80}'::jsonb),
  ('unit-complete', 'ส่งงานครบทั้งหน่วย', '📚', '{"kind":"unit_complete"}'::jsonb),
  ('attendance-5', 'ไม่ขาดเรียน 5 คาบ', '🗓️', '{"kind":"attendance","count":5}'::jsonb)
on conflict (code) do nothing;

-- >>>>>>>>>> seed_dbquest.sql
-- =============================================================
-- Seed DB Quest ม.5 (สร้างอัตโนมัติจาก scripts/build-dbquest-seed.mjs — ห้ามแก้ตรง)
-- รันซ้ำได้ ไม่สร้างข้อมูลซ้ำ
--   คาบเรียน 20 คาบ + เหรียญตรา
-- =============================================================

insert into public.dbq_lessons (session_no, unit_no, kind, title, is_unlocked_default) values
  (1, 1, 'lesson', 'คำศัพท์คอมพิวเตอร์ที่ต้องรู้', true),
  (2, 1, 'lesson', 'คำศัพท์ฐานข้อมูลในชีวิตจริง', false),
  (3, 2, 'lesson', 'ลำดับชั้นของข้อมูล Bit → Database', false),
  (4, 2, 'lesson', 'ฐานข้อมูล (DB) กับระบบจัดการฐานข้อมูล (DBMS)', false),
  (5, 3, 'lesson', 'โมเดลแบบตาราง ต้นไม้ และเครือข่าย', false),
  (6, 3, 'lesson', 'โมเดลกราฟและเอกสาร เลือกโมเดลให้เหมาะงาน', false),
  (7, null, 'midterm', 'สอบกลางภาค (คาบ 1–6)', false),
  (8, 4, 'lesson', 'วิเคราะห์ความต้องการ หา Entity และ Attribute', false),
  (9, 4, 'lesson', 'ความสัมพันธ์ 1:1, 1:M, M:N และ E-R Diagram', false),
  (10, 4, 'lesson', 'คีย์หลัก (Primary Key) คีย์นอก (Foreign Key) และตารางเชื่อม', false),
  (11, 5, 'lesson', 'ความซ้ำซ้อนและความผิดปกติ (Anomaly) กับ 1NF', false),
  (12, 5, 'lesson', '2NF และ 3NF', false),
  (13, 6, 'lesson', 'DDL: สร้างตาราง (CREATE TABLE)', false),
  (14, 6, 'lesson', 'DDL: แก้ไขตารางและข้อกำหนด (ALTER, DROP, Constraint)', false),
  (15, 6, 'lesson', 'DML: INSERT, UPDATE, DELETE', false),
  (16, 6, 'lesson', 'SELECT, WHERE, ORDER BY, LIKE', false),
  (17, 6, 'lesson', 'ฟังก์ชันรวม GROUP BY และ JOIN', false),
  (18, 7, 'lesson', 'สิทธิ์ผู้ใช้ การสำรองและกู้คืนข้อมูล', false),
  (19, null, 'project', 'โครงงานฐานข้อมูลห้องสมุด นำเสนอ/ส่งงาน', false),
  (20, null, 'final', 'สอบปลายภาค (หน่วย 1–7) + สรุปผล', false)
on conflict (session_no) do update
  set unit_no = excluded.unit_no, kind = excluded.kind, title = excluded.title;

update public.dbq_lessons l set game_key = v.game_key
from (values
  (1, 'memory-match'),
  (2, 'db-terms-match'),
  (3, 'data-hierarchy-match'),
  (4, 'dbms-match'),
  (5, 'bst-quest'),
  (6, 'model-pick')
) as v(session_no, game_key)
where l.session_no = v.session_no;

insert into public.dbq_assignments (item_id, session_no, title, max_score, type, sort_order) values
  ('ws-s01', 1, 'ใบงานที่ 1: ข้อมูลหรือสารสนเทศรอบตัวฉัน', 5, 'text', 1),
  ('ws-s02', 2, 'ใบงานที่ 2: ออกแบบตารางจากชีวิตจริง', 5, 'text', 2),
  ('ws-s03', 3, 'ใบงานที่ 3: ไล่ลำดับชั้นข้อมูลจากระบบจริง', 5, 'text', 3),
  ('ws-s04', 4, 'ใบงานที่ 4: ฐานข้อมูลและ DBMS ของระบบจริง', 5, 'text', 4),
  ('ws-s05', 5, 'ใบงานที่ 5: เก็บข้อมูลของระบบจริงด้วยตารางและต้นไม้ทวิภาค', 5, 'text', 5),
  ('ws-s06', 6, 'ใบงานที่ 6: ระบบเดียวกัน เก็บเป็นตาราง กราฟ และเอกสาร', 5, 'text', 6)
on conflict (item_id) do update
  set session_no = excluded.session_no, title = excluded.title, max_score = excluded.max_score,
      type = excluded.type, sort_order = excluded.sort_order;

insert into public.dbq_badges (key, name, description, icon, sort_order) values
  ('unit-complete', 'จบหน่วยแรก', 'เรียนครบทุกขั้นของหน่วยใดหน่วยหนึ่ง', '🎓', 1),
  ('all-units', 'นักผจญภัยครบ 7 หน่วย', 'เรียนครบทุกหน่วย', '🗺️', 2),
  ('three-stars', 'สามดาวแรก', 'ทำเกมใดเกมหนึ่งได้ 3 ดาว', '⭐', 3),
  ('on-time-5', 'ส่งตรงเวลา 5 ครั้งติด', 'ส่งใบงานก่อนกำหนด 5 ครั้งติดต่อกัน', '⏰', 4),
  ('sql-no-hint', 'SQL ไร้คำใบ้', 'ผ่านด่าน SQL Quest โดยไม่ใช้คำใบ้', '🧙', 5),
  ('streak-5', 'มาเรียนต่อเนื่อง 5 คาบ', 'เข้าเรียนต่อเนื่อง 5 คาบไม่ขาด', '🔥', 6)
on conflict (key) do update
  set name = excluded.name, description = excluded.description, icon = excluded.icon, sort_order = excluded.sort_order;

-- >>>>>>>>>> seed/answer_keys.sql
-- =============================================================
-- เฉลย DB Quest (สร้างอัตโนมัติจาก supabase/answer_keys/*.json — ห้ามแก้ตรง)
-- ต้องรันหลัง seed_dbquest.sql · รันซ้ำได้ (อัปเดตเฉลยตามไฟล์ต้นฉบับ)
-- ⚠️ ไฟล์นี้มีเฉลยทั้งหมด ห้ามนำไปไว้ใน src/ หรือ public/
-- =============================================================

insert into public.dbq_answer_keys (item_id, item_type, grade_type, unit_no, session_no, answer, explanation, hint, rubric, teacher_notes) values
  ('s01-c1-q', 'check', 'mcq', 1, 1, '{"choice":2}'::jsonb, 'การสรุปว่าวันไหนร้อนที่สุดต้องนำค่าที่วัดได้ทั้งสัปดาห์มาเปรียบเทียบ (ประมวลผล) และนำไปตัดสินใจได้ทันที จึงเป็นสารสนเทศ ส่วนข้ออื่นเป็นค่าที่บันทึกไว้ตรง ๆ (ข้อมูล)', 'ข้อไหนต้องนำค่าหลาย ๆ ค่ามาเทียบหรือสรุปก่อน และช่วยให้ตัดสินใจได้', null, 'นักเรียนอาจเลือกข้อ 1 เพราะเป็นตัวเลขที่ดูมีความหมาย ชวนถามว่า "ตัวเลขนี้ตัวเดียวบอกได้ไหมว่าควรงดกีฬาหรือเปล่า"'),
  ('s01-c2-q', 'check', 'classify', 1, 1, '{"pairs":{"i-1":"hw","i-2":"data","i-3":"sw","i-4":"people","i-5":"data"}}'::jsonb, 'เครื่องอ่านบัตรจับต้องได้ = ฮาร์ดแวร์, โปรแกรมตัดเงินเป็นชุดคำสั่ง = ซอฟต์แวร์, ยอดเงินและเมนู/ราคาเป็นสิ่งที่ระบบเก็บไว้ = ข้อมูล, แม่ค้าเป็นคนใช้งานระบบ = บุคลากร', 'ถามตัวเองทีละชิ้น: จับได้ไหม? เป็นคำสั่งให้เครื่องทำงานไหม? เป็นสิ่งที่ถูกเก็บไว้ไหม? หรือเป็นคน?', null, 'จุดที่มักสับสนคือ "เมนูและราคา" ซึ่งนักเรียนมองว่าเป็นส่วนของโปรแกรม ชวนเทียบว่าถ้าแม่ค้าขึ้นราคา โปรแกรมต้องเขียนใหม่ไหม หรือแค่แก้ข้อมูล'),
  ('s01-c3-q', 'check', 'classify', 1, 1, '{"pairs":{"d-1":"client","d-2":"server","d-3":"client","d-4":"client"}}'::jsonb, 'เครื่องที่เก็บข้อมูลกลางและให้บริการทุกคนคือเครื่องแม่ข่าย (ตั้งอยู่บนคลาวด์) ส่วนมือถือลูกค้า แท็บเล็ตร้าน และมือถือไรเดอร์ล้วนส่งคำขอไปรับ/ส่งข้อมูลจากเครื่องแม่ข่าย จึงเป็นเครื่องลูกข่าย', 'เครื่องไหน "ให้บริการ" คนจำนวนมาก และเครื่องไหน "ขอใช้บริการ"', null, 'แท็บเล็ตของร้านดูเหมือนเป็นฝั่งผู้ให้บริการ แต่ในระบบนี้มันแค่รับออเดอร์จากเครื่องแม่ข่าย จึงเป็น Client ชวนคุยว่าบทบาทขึ้นกับหน้าที่ ไม่ใช่ว่าเป็นของใคร'),
  ('s01-p1', 'practice', 'match', 1, 1, '{"pairs":{"data":"m-f","info":"m-w","cloud":"m-q"}}'::jsonb, 'Data = ข้อเท็จจริงดิบ, Information = ข้อมูลที่ประมวลผลแล้ว, Cloud = บริการเครื่องแม่ข่ายผ่านอินเทอร์เน็ต', 'เริ่มจากคำที่มั่นใจที่สุดก่อน แล้วตัดตัวเลือกที่ใช้ไปแล้วออก', null, ''),
  ('s01-p2', 'practice', 'fill', 1, 1, '{"accept":["ฮาร์ดแวร์","hardware","ฮาร์ดแวร์ (Hardware)","ฮาร์ดแวร์(hardware)"]}'::jsonb, 'ฮาร์ดแวร์ (Hardware) คือส่วนที่จับต้องได้ของระบบคอมพิวเตอร์', 'นึกถึงจอ คีย์บอร์ด เมาส์ — สิ่งเหล่านี้เรียกรวมว่าอะไร', null, 'ระบบไม่สนใจตัวพิมพ์เล็ก-ใหญ่และช่องว่าง'),
  ('ws-s01', 'worksheet', 'rubric', 1, 1, '{"sample":"1) ร้านสะดวกซื้อ: ข้อมูล = รายการสินค้าที่ขายในแต่ละใบเสร็จ → สารสนเทศ = สินค้าขายดี 5 อันดับต่อวัน → ผู้จัดการร้านตัดสินใจสั่งสินค้าเพิ่ม\n2) โรงเรียน: ข้อมูล = เวลามาโรงเรียนของนักเรียนแต่ละคน → สารสนเทศ = ร้อยละนักเรียนมาสายของแต่ละห้อง → ครูประจำชั้นตัดสินใจนัดคุยผู้ปกครอง\n3) บ้าน: ข้อมูล = ค่าไฟแต่ละเดือน → สารสนเทศ = กราฟค่าไฟ 6 เดือน เห็นว่าเดือนเมษาสูงสุด → พ่อแม่ตัดสินใจลดการเปิดแอร์"}'::jsonb, 'คำตอบที่ดีต้องแยกข้อมูลดิบกับสารสนเทศได้ชัด และบอกได้ว่าสารสนเทศนั้นช่วยตัดสินใจเรื่องอะไร', '', '[{"criterion":"ยกตัวอย่างข้อมูล (Data) ได้ถูกต้องครบ 3 ตัวอย่าง","points":2},{"criterion":"บอกสารสนเทศที่ได้จากการประมวลผลได้สมเหตุสมผล","points":2},{"criterion":"บอกการนำสารสนเทศไปใช้ตัดสินใจ","points":1}]'::jsonb, 'จุดที่มักผิด: นักเรียนเขียนสารสนเทศเป็นข้อมูลอีกชุด (เช่น "ราคาสินค้า") ให้ถามว่า "ผ่านการคำนวณหรือสรุปอะไรมา"'),
  ('s01-w1', 'wrapup', 'classify', 1, 1, '{"pairs":{"w1-a":"data","w1-b":"info","w1-c":"hw","w1-d":"sw","w1-e":"people"}}'::jsonb, 'รายการที่สั่งแต่ละคนคือข้อเท็จจริงดิบ (ข้อมูล) ส่วนสรุปเมนูขายดีผ่านการประมวลผลแล้ว (สารสนเทศ) แท็บเล็ตจับต้องได้ (ฮาร์ดแวร์) แอปคือชุดคำสั่ง (ซอฟต์แวร์) และแม่ครัวคือคนใช้ระบบ (บุคลากร)', 'ข้อมูลกับสารสนเทศต่างกันตรงที่ "ผ่านการสรุป/คำนวณแล้วหรือยัง" ส่วนที่เหลือถามว่า จับได้ไหม หรือเป็นคน', null, 'ข้อนี้รวมการ์ด 1 และ 2 ไว้ด้วยกัน ถ้านักเรียนสลับข้อมูลกับสารสนเทศ ให้กลับไปดูภาพกรวยในการ์ด 1'),
  ('s01-w2', 'wrapup', 'order', 1, 1, '{"order":["o1","o2","o3","o4"]}'::jsonb, 'Client (มือถือ) ส่งคำขอก่อน → Server บนคลาวด์บันทึกลงฐานข้อมูล → แท็บเล็ตซึ่งเป็น Client อีกเครื่องขอข้อมูลล่าสุด → แสดงบนจอให้แม่ครัวเห็น', 'เริ่มจากคนที่กดปุ่มก่อน ข้อมูลต้องไปถึงเครื่องแม่ข่ายก่อนเครื่องอื่นจะดึงไปใช้ได้', null, 'ชี้ให้เห็นว่าแท็บเล็ตหน้าร้านก็เป็น Client เหมือนมือถือ'),
  ('s01-w3', 'wrapup', 'mcq', 1, 1, '{"choice":1}'::jsonb, 'เครื่องแม่ข่ายอยู่บนคลาวด์ ต้องติดต่อผ่านอินเทอร์เน็ต เมื่อเน็ตล่ม มือถือจึงส่งคำสั่งไปไม่ถึง แต่ข้อมูลในฐานข้อมูลยังอยู่บนเครื่องแม่ข่าย ไม่ได้หายไป', 'คลาวด์คือการใช้เครื่องแม่ข่ายผ่านอินเทอร์เน็ต ถ้าทางเชื่อมขาด อะไรไปไม่ถึง', null, 'นักเรียนบางคนคิดว่าข้อมูลหาย ชวนคุยว่า "ข้อมูลอยู่ที่ไหน" กับ "เราติดต่อมันผ่านอะไร" ต่างกัน'),
  ('s01-w4', 'wrapup', 'multi', 1, 1, '{"choices":[0,2]}'::jsonb, 'ยอดขายเทียบสัปดาห์ และเมนูขายหมดเร็ว 3 อันดับ ผ่านการสรุปแล้ว นำไปตัดสินใจได้ทันที ส่วนชื่อคนสั่ง 1 คน และเวลาที่กดสั่ง 1 ครั้ง ยังเป็นข้อมูลดิบ', 'สารสนเทศต้องรวมข้อมูลหลายชิ้นมาสรุป ข้อที่พูดถึงคนเดียว ครั้งเดียว ยังเป็นข้อมูลดิบ', null, ''),
  ('s02-c1-q', 'check', 'mcq', 1, 2, '{"choice":1}'::jsonb, 'ระบบทะเบียนเก็บข้อมูลนักเรียนที่เกี่ยวข้องกันไว้อย่างเป็นระเบียบและค้นหาได้ จึงเป็นฐานข้อมูล ส่วนกระดาษโน้ตกระจัดกระจาย รูป 1 รูป และเพลง 1 เพลง เป็นแค่ข้อมูลชิ้นเดียวหรือไม่เป็นระเบียบ', 'ฐานข้อมูลต้องมีข้อมูลหลายรายการที่เกี่ยวข้องกัน และจัดไว้เป็นระเบียบให้ค้นหาได้', null, 'ถ้านักเรียนเลือกกระดาษโน้ต ให้ถามว่า "ถ้ามี 500 แผ่น หาเบอร์หนึ่งเบอร์ใช้เวลาเท่าไร"'),
  ('s02-c2-q', 'check', 'classify', 1, 2, '{"pairs":{"i-1":"rec","i-2":"fld","i-3":"rec","i-4":"fld"}}'::jsonb, 'ข้อมูลทั้งแถวของสิ่งหนึ่งสิ่ง (นักเรียน 1 คน หนังสือ 1 เล่ม) คือระเบียน ส่วนคอลัมน์ (ห้อง ราคา) คือเขตข้อมูล', 'ถามตัวเองว่า เป็น "ของ 1 สิ่ง" (แถว) หรือ "คุณสมบัติ 1 อย่างของทุกสิ่ง" (คอลัมน์)', null, 'ชี้บนตารางจริงบนกระดาน ลากมือตามแนวนอน = ระเบียน ตามแนวตั้ง = เขตข้อมูล'),
  ('s02-c3-q', 'check', 'mcq', 1, 2, '{"choice":2}'::jsonb, 'รหัสนักเรียนไม่ซ้ำกันและทุกคนต้องมี จึงใช้เป็นคีย์หลักได้ ส่วนชื่อ ชื่อเล่น และห้อง ซ้ำกันได้', 'หาคอลัมน์ที่ "ไม่มีวันซ้ำกัน" แม้มีนักเรียนเป็นพันคน', null, 'ชวนคิดต่อ: ถ้าทั้งโรงเรียนมีคนชื่อจริงซ้ำกัน ระบบตัดเกรดจะเกิดอะไรขึ้น'),
  ('s02-p1', 'practice', 'match', 1, 2, '{"pairs":{"db":"m-c","rec":"m-a","fld":"m-d","pk":"m-b"}}'::jsonb, 'Database = ที่เก็บข้อมูลอย่างเป็นระเบียบ, Record = 1 แถว, Field = 1 คอลัมน์, Primary Key = เขตข้อมูลที่ค่าไม่ซ้ำ', 'เริ่มจากคู่ที่มั่นใจที่สุด เช่น "แถว" กับ "คอลัมน์" ก่อน', null, ''),
  ('s02-p2', 'practice', 'multi', 1, 2, '{"choices":[0,2]}'::jsonb, 'เลขประจำตัวประชาชนและหมายเลขพัสดุถูกออกแบบมาให้ไม่ซ้ำกัน ส่วนชื่อ วันเกิด และสีที่ชอบ มีคนซ้ำกันได้', 'ลองนึกว่าในประเทศมีคนเป็นล้าน ค่าไหนที่ไม่มีทางมีสองคนซ้ำกัน', null, 'ถ้านักเรียนเลือกวันเกิด ให้ถามว่าในห้องมีคนเกิดวันเดียวกันไหม'),
  ('s02-p3', 'practice', 'fill', 1, 2, '{"accept":["30","30 ระเบียน","30ระเบียน","30 record","30 records"]}'::jsonb, 'จำนวนระเบียนเท่ากับจำนวนแถว คือ 30 ส่วน 6 คอลัมน์คือจำนวนเขตข้อมูล', 'ระเบียน = แถว หรือ คอลัมน์?', null, 'ข้อนี้ดักคนที่ตอบ 6 หรือ 180'),
  ('ws-s02', 'worksheet', 'rubric', 1, 2, '{"sample":"ระบบ: ร้านชานม\n1) ทำไมใช้ฐานข้อมูล: ร้านมีสมาชิกหลายร้อยคน ต้องหาแต้มของแต่ละคนให้เร็วและไม่สับสนคนชื่อซ้ำ\n2) ตาราง: สมาชิก · เขตข้อมูล: รหัสสมาชิก, ชื่อเล่น, เบอร์โทร, แต้มสะสม\n3) ระเบียน: (M001, มิว, 0812345678, 7) (M002, โอ๊ต, 0898765432, 2) (M003, แพรว, 0861112222, 10)\n4) คีย์หลัก: รหัสสมาชิก เพราะร้านออกให้ใหม่ทุกครั้งที่สมัคร ไม่มีทางซ้ำ ส่วนชื่อเล่นซ้ำกันได้\n5) คำถามสืบค้น: ใครบ้างที่มีแต้มครบ 10 แก้วแล้ว · คำตอบ: แพรว (M003)"}'::jsonb, 'คำตอบที่ดีครอบคลุมทั้งคาบ: บอกได้ว่าฐานข้อมูลช่วยระบบอย่างไร เขตข้อมูลเข้ากับระบบ ระเบียนกรอกครบทุกเขตข้อมูล คีย์หลักไม่ซ้ำพร้อมเหตุผล และตั้งคำถามสืบค้นที่ตอบได้จากข้อมูลตัวอย่าง', '', '[{"criterion":"บอกได้ว่าระบบนี้ใช้ฐานข้อมูลเก็บอะไร และทำไมต้องใช้ (ค้นหาเร็ว/เป็นระเบียบ)","points":1},{"criterion":"ตั้งชื่อตารางและระบุเขตข้อมูลอย่างน้อย 4 เขตข้อมูลที่เหมาะกับระบบ","points":1},{"criterion":"ตัวอย่างระเบียน 3 ระเบียน กรอกครบทุกเขตข้อมูล","points":1},{"criterion":"เลือกคีย์หลักที่ไม่ซ้ำ และอธิบายเหตุผลได้","points":1},{"criterion":"ตั้งคำถามสืบค้น (Query) ที่ใช้ตารางนี้ได้ และตอบถูกตามระเบียนตัวอย่าง","points":1}]'::jsonb, 'จุดที่มักผิด: เลือกชื่อหรือเบอร์โทรเป็นคีย์หลัก (เบอร์โทรเปลี่ยนได้/ใช้ร่วมกันได้) และตั้งคำถามสืบค้นที่ตอบจากตารางตัวเองไม่ได้ · ใบงานที่ส่งก่อนเปลี่ยนรูปแบบจะไม่มีส่วนที่ 1 และ 5'),
  ('s02-w1', 'wrapup', 'fill', 1, 2, '{"accept":["3","3 ระเบียน","3ระเบียน"]}'::jsonb, 'ระเบียน = แถว ตารางนี้มีการยืม 3 แถว (B001–B003) ส่วน 5 คอลัมน์คือเขตข้อมูล', 'นับแถว ไม่ใช่คอลัมน์', null, 'ดักคนที่ตอบ 5 หรือ 15'),
  ('s02-w2', 'wrapup', 'mcq', 1, 2, '{"choice":1}'::jsonb, 'นักเรียนรหัส 50012 ยืมไปแล้ว 2 ครั้ง (B001 และ B003) รหัสนักเรียนจึงซ้ำในตารางนี้ คีย์หลักต้องไม่ซ้ำ จึงใช้ "รหัสการยืม" แทน', 'ดูในตารางว่ามีรหัสนักเรียนไหนโผล่มากกว่า 1 ครั้งไหม', null, 'จุดสำคัญ: รหัสนักเรียนเป็นคีย์หลักของตารางนักเรียนได้ แต่ไม่ใช่ของตารางการยืม คีย์ขึ้นกับว่าตารางเก็บเรื่องอะไร'),
  ('s02-w3', 'wrapup', 'classify', 1, 2, '{"pairs":{"w3-a":"fld","w3-b":"rec","w3-c":"fld","w3-d":"rec"}}'::jsonb, 'คอลัมน์ (หมายเลขร่ม, สถานะ) คือเขตข้อมูล ส่วนข้อมูลทั้งแถวของการยืม 1 ครั้งคือระเบียน', 'คอลัมน์ = คุณสมบัติ 1 อย่าง · แถว = เรื่อง 1 เรื่อง', null, ''),
  ('s02-w4', 'wrapup', 'mcq', 1, 2, '{"choice":2}'::jsonb, 'การถามคำถามเพื่อดึงข้อมูลที่ตรงเงื่อนไขออกมาจากฐานข้อมูล (สถานะ = ยังไม่คืน) คือการสืบค้น (Query)', 'เราไม่ได้เพิ่ม ลบ หรือเปลี่ยนโครงสร้างอะไรเลย แค่ "ถาม"', null, 'ปูไปหน่วย 6 ได้: คำถามนี้เขียนเป็น SQL ว่า SELECT ... WHERE สถานะ = ''ยังไม่คืน'''),
  ('s03-c1-q', 'check', 'mcq', 2, 3, '{"choice":2}'::jsonb, '1 ไบต์ = 8 บิต เรียงกัน เช่น 01000001 (ตัว A) ใช้แทนอักขระ 1 ตัว', 'นับสวิตช์ในสื่อ "8 บิต = 1 ไบต์" ดูอีกครั้ง', null, 'ถ้าตอบ 2 บิต ให้แยกว่า "บิต 1 ตัวมี 2 ค่า (0/1)" ไม่ใช่ "1 ไบต์มี 2 บิต"'),
  ('s03-c2-q', 'check', 'classify', 2, 3, '{"pairs":{"i-1":"byte","i-2":"fld","i-3":"rec","i-4":"fld","i-5":"byte"}}'::jsonb, 'อักขระ 1 ตัว (Z, 7) = 1 ไบต์ · ข้อมูล 1 อย่างที่มีความหมาย (ชื่อเล่น เบอร์โทร) = เขตข้อมูล · ข้อมูลครบทุกช่องของนักเรียน 1 คน = ระเบียน', 'ตัวเดียว = ไบต์ · ข้อมูล 1 อย่าง = เขตข้อมูล · ทุกช่องของ 1 คน = ระเบียน', null, 'เบอร์โทรมีตัวเลขหลายตัวแต่เป็นข้อมูลเรื่องเดียว จึงเป็นเขตข้อมูล ไม่ใช่ไบต์'),
  ('s03-c3-q', 'check', 'mcq', 2, 3, '{"choice":3}'::jsonb, 'แฟ้มข้อมูลหลายแฟ้มที่เกี่ยวข้องกัน (นักเรียน วิชา คะแนน) รวมกันเป็นฐานข้อมูล', 'ชั้นที่ใหญ่ที่สุดในลำดับชั้นของข้อมูลคืออะไร', null, 'เน้นคำว่า "เกี่ยวข้องกัน" แฟ้มคะแนนอ้างถึงทั้งนักเรียนและวิชา'),
  ('s03-c4-q', 'check', 'order', 2, 3, '{"order":["h-bit","h-byte","h-fld","h-rec","h-file","h-db"]}'::jsonb, 'บิต → ไบต์ → เขตข้อมูล → ระเบียน → แฟ้มข้อมูล → ฐานข้อมูล ชั้นที่ใหญ่กว่าเกิดจากชั้นที่เล็กกว่าหลายชิ้นรวมกัน', 'เริ่มจาก 0/1 แล้วถามว่า "หลายชิ้นของสิ่งนี้รวมกันได้อะไร"', null, 'จุดที่สลับบ่อย: เขตข้อมูลกับระเบียน และแฟ้มข้อมูลกับฐานข้อมูล'),
  ('s03-p1', 'practice', 'match', 2, 3, '{"pairs":{"bit":"m-b","byte":"m-d","fld":"m-e","rec":"m-c","file":"m-a"}}'::jsonb, 'บิต = 0/1 · ไบต์ = 8 บิตแทนอักขระ 1 ตัว · เขตข้อมูล = อักขระรวมกันมีความหมาย · ระเบียน = เขตข้อมูลของสิ่งเดียวกัน · แฟ้มข้อมูล = ระเบียนเรื่องเดียวกันรวมกัน', 'เริ่มจากคู่ที่มั่นใจที่สุด เช่น บิตกับ 0/1 ก่อน', null, ''),
  ('s03-p2', 'practice', 'fill', 2, 3, '{"accept":["40","40 บิต","40บิต","40 bit","40 bits"]}'::jsonb, 'HELLO มี 5 ตัวอักษร = 5 ไบต์ และ 1 ไบต์ = 8 บิต จึงได้ 5 × 8 = 40 บิต', 'นับตัวอักษรก่อน แล้วคูณด้วย 8', null, 'ดักคนที่ตอบ 5 (ตอบเป็นไบต์) หรือ 13 (5 + 8)'),
  ('s03-p3', 'practice', 'mcq', 2, 3, '{"choice":2}'::jsonb, 'หนังสือ 1 เล่ม = 1 ระเบียน เมื่อรวมระเบียนหนังสือทุกเล่ม (เรื่องเดียวกัน) เป็นตารางเดียว จึงเป็นแฟ้มข้อมูล', '"ทุกเล่ม" รวมกันเป็นตาราง ใหญ่กว่าระเบียน 1 แถว', null, 'ถ้าตอบระเบียน ให้ถามว่าหนังสือ 1 เล่มกับหนังสือทุกเล่มต่างกันอย่างไร'),
  ('ws-s03', 'worksheet', 'rubric', 2, 3, '{"sample":"ระบบ: ร้านชานม\n1) ตาราง (แฟ้มข้อมูล): สมาชิก · เขตข้อมูล: รหัสสมาชิก, ชื่อเล่น, เบอร์โทร, แต้มสะสม\n2) ระเบียน: (M001, Mew, 0812345678, 7) (M002, Oat, 0898765432, 2) (M003, Praew, 0861112222, 10)\n3) ข้อมูลที่เลือก: M001 (เขตข้อมูลรหัสสมาชิก ระเบียนที่ 1) มี 4 อักขระ = 4 ไบต์ = 4 × 8 = 32 บิต\n4) แฟ้มอื่น: แฟ้มเมนู (ชื่อเมนู ราคา) · แฟ้มการซื้อ (สมาชิกคนไหนซื้อเมนูอะไร วันไหน) เชื่อมกับแฟ้มสมาชิกด้วยรหัสสมาชิก\n5) คีย์หลัก: รหัสสมาชิก เพราะร้านออกให้ใหม่ทุกครั้งที่สมัคร ไม่ซ้ำ"}'::jsonb, 'คำตอบที่ดีไล่ลำดับชั้นได้ครบ: ตาราง = แฟ้มข้อมูล มีเขตข้อมูลและระเบียนที่เข้ากับระบบ นับไบต์/บิตของข้อมูล 1 ช่องถูกต้องพร้อมวิธีคิด และบอกแฟ้มอื่นที่เกี่ยวข้องกันจนเป็นฐานข้อมูล', '', '[{"criterion":"ตั้งชื่อตาราง (แฟ้มข้อมูล) และเขตข้อมูลอย่างน้อย 3 เขตข้อมูลที่เหมาะกับระบบ","points":1},{"criterion":"ตัวอย่างระเบียน 3 ระเบียน กรอกครบทุกเขตข้อมูล","points":1},{"criterion":"นับอักขระ ไบต์ และบิตของข้อมูลที่เลือกได้ถูกต้อง พร้อมวิธีคิด","points":1},{"criterion":"บอกแฟ้มข้อมูลอื่นอย่างน้อย 2 แฟ้มที่เกี่ยวข้องกับตารางของเรา (รวมเป็นฐานข้อมูลได้)","points":1},{"criterion":"เลือกคีย์หลักที่ไม่ซ้ำ และอธิบายเหตุผลได้","points":1}]'::jsonb, 'ถ้านักเรียนเลือกช่องภาษาไทย ให้รับวิธีคิดแบบ 1 อักขระ = 1 ไบต์ตามบทเรียน (หรือ 3 ไบต์ถ้าอ้าง UTF-8 ถูกต้อง) · จุดที่มักผิด: บอกแฟ้มอื่นที่ไม่เกี่ยวกับระบบ หรือลืมคูณ 8'),
  ('s03-q1', 'quiz', 'mcq', 2, 3, '{"choice":1}'::jsonb, 'บิตเป็นหน่วยเล็กที่สุด มีค่า 0 หรือ 1', '', null, ''),
  ('s03-q2', 'quiz', 'mcq', 2, 3, '{"choice":1}'::jsonb, 'บิตมี 2 สถานะ คือ 0 (ไม่มีไฟ) กับ 1 (มีไฟ)', '', null, ''),
  ('s03-q3', 'quiz', 'fill', 2, 3, '{"accept":["4","4 ไบต์","4ไบต์","4 byte","4 bytes"]}'::jsonb, 'D A T A = 4 อักขระ = 4 ไบต์', '', null, 'ดักคนที่ตอบ 32 (ตอบเป็นบิต)'),
  ('s03-q4', 'quiz', 'fill', 2, 3, '{"accept":["24","24 บิต","24บิต","24 bit","24 bits"]}'::jsonb, '1 ไบต์ = 8 บิต → 3 × 8 = 24 บิต', '', null, 'ดักคนที่ตอบ 11 (3 + 8)'),
  ('s03-q5', 'quiz', 'mcq', 2, 3, '{"choice":1}'::jsonb, 'รหัสนักเรียนเป็นข้อมูล 1 อย่าง (1 ช่อง) จึงเป็นเขตข้อมูล แม้จะประกอบด้วยตัวเลขหลายตัว', '', null, 'จุดที่ผิดบ่อย: ตอบไบต์เพราะเห็นเป็นตัวเลข'),
  ('s03-q6', 'quiz', 'mcq', 2, 3, '{"choice":1}'::jsonb, 'ข้อมูลครบทุกช่องของสิ่งเดียว (หนังสือ 1 เล่ม) = 1 แถว = ระเบียน', '', null, ''),
  ('s03-q7', 'quiz', 'mcq', 2, 3, '{"choice":2}'::jsonb, 'ระเบียนนักเรียนทุกคน (เรื่องเดียวกัน) รวมเป็นตารางเดียว = แฟ้มข้อมูล', '', null, ''),
  ('s03-q8', 'quiz', 'multi', 2, 3, '{"choices":[0,2]}'::jsonb, 'ฐานข้อมูลคือแฟ้มข้อมูลหลายแฟ้มที่เกี่ยวข้องกัน (ห้องสมุด โรงพยาบาล) ส่วนชื่อเล่น 1 คนเป็นเขตข้อมูล และตัวอักษร 1 ตัวเป็นไบต์', '', null, 'ต้องเลือกครบทั้ง 2 ข้อจึงได้คะแนน'),
  ('s03-q9', 'quiz', 'order', 2, 3, '{"order":["o-db","o-file","o-rec","o-fld"]}'::jsonb, 'ใหญ่ → เล็ก: ฐานข้อมูล → แฟ้มข้อมูล → ระเบียน → เขตข้อมูล', '', null, 'ข้อนี้กลับทิศจากในบทเรียน (เล็ก → ใหญ่) อ่านโจทย์ให้ดี'),
  ('s03-q10', 'quiz', 'mcq', 2, 3, '{"choice":2}'::jsonb, '4 MB × 500 = 2,000 MB และ 1,000 MB ≈ 1 GB จึงประมาณ 2 GB', '', null, ''),
  ('s03-w1', 'wrapup', 'fill', 2, 3, '{"accept":["3","3 ไบต์","3ไบต์","3 byte","3 bytes"]}'::jsonb, 'C01 มี 3 อักขระ (C, 0, 1) อักขระ 1 ตัว = 1 ไบต์ จึงใช้ 3 ไบต์ (= 24 บิต)', 'นับทีละตัว: C … 0 … 1', null, 'ดักคนที่ตอบ 24 (ตอบเป็นบิต)'),
  ('s03-w2', 'wrapup', 'mcq', 2, 3, '{"choice":1}'::jsonb, 'ข้อมูลครบทุกช่องของสมาชิก 1 คน (1 แถว) คือระเบียน', 'ทั้งแถวของ 1 คน', null, ''),
  ('s03-w3', 'wrapup', 'classify', 2, 3, '{"pairs":{"w3-a":"fld","w3-b":"file","w3-c":"db","w3-d":"fld"}}'::jsonb, 'ชื่อเล่นและเบอร์โทรเป็นข้อมูล 1 ช่อง = เขตข้อมูล · ทั้งตารางสมาชิก = แฟ้มข้อมูล · 3 แฟ้มที่เกี่ยวข้องกันรวมกัน = ฐานข้อมูลของร้าน', '1 ช่อง / ทั้งตาราง / หลายตารางรวมกัน', null, 'ชวนสังเกต: ชื่อเล่น Fah ซ้ำกัน 2 คน จึงต้องมีรหัสสมาชิกเป็นคีย์หลัก (ทบทวนคาบ 2)'),
  ('s03-w4', 'wrapup', 'mcq', 2, 3, '{"choice":2}'::jsonb, '3 MB × 1,000 = 3,000 MB และ 1,000 MB ≈ 1 GB จึงประมาณ 3 GB', 'คูณก่อน แล้วเลื่อนหน่วยขึ้น 1 ขั้นทุก ๆ 1,000', null, 'ใช้ค่าประมาณ 1,000 ตามบทเรียน ถ้านักเรียนถามเรื่อง 1,024 ให้บอกว่าคำตอบยังเป็นราว 3 GB เหมือนเดิม'),
  ('s04-c1-q', 'check', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'ข้อมูลเรื่องเดียวกัน (แต้มของลูกค้าคนเดียว) แต่ละแฟ้มไม่ตรงกัน เรียกว่าความไม่สอดคล้องของข้อมูล (Inconsistency) เกิดจากการเก็บซ้ำหลายที่แล้วแก้ไม่ครบ', 'ดูฉากที่ 3 ของภาพเคลื่อนไหว: แก้ที่หนึ่ง อีกที่ยังเป็นค่าเก่า', null, 'ถ้าตอบความซ้ำซ้อน ให้แยกว่า ซ้ำซ้อน = เก็บหลายที่ · ไม่สอดคล้อง = หลายที่แล้วค่าไม่ตรงกัน (ข้อนี้ไม่มีตัวเลือกซ้ำซ้อนให้เลือก)'),
  ('s04-c2-q', 'check', 'classify', 2, 4, '{"pairs":{"i-1":"db","i-2":"dbms","i-3":"db","i-4":"dbms","i-5":"dbms"}}'::jsonb, 'ข้อมูลสินค้าและตารางของห้องสมุดเป็นตัวข้อมูล (DB) · MySQL, PostgreSQL และซอฟต์แวร์ที่สร้างตาราง/ค้นหาข้อมูลเป็นโปรแกรมจัดการข้อมูล (DBMS)', 'เป็น "ข้อมูล" หรือเป็น "โปรแกรม"', null, 'จุดพลาดบ่อย: คิดว่าตารางคือ DBMS เพราะเห็นในโปรแกรม ให้ย้ำว่าตาราง = ข้อมูล'),
  ('s04-c3-q', 'check', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'วันที่ 31 กุมภาพันธ์ไม่มีจริง DBMS ไม่รับข้อมูลที่ผิดกฎที่ตั้งไว้ จึงเป็นหน้าที่ตรวจความถูกต้องของข้อมูล', 'ข้อมูลนี้ "ผิดกฎ" หรือคนบันทึก "ไม่มีสิทธิ์"', null, 'เทียบกับตัวอย่างคะแนน 80 จากเต็ม 10 ในสื่อ dbms-guard'),
  ('s04-c4-q', 'check', 'classify', 2, 4, '{"pairs":{"r-1":"dev","r-2":"dba","r-3":"user","r-4":"dba"}}'::jsonb, 'เขียนแอป = นักพัฒนาโปรแกรม · กำหนดสิทธิ์ ตั้งสำรองข้อมูล ติดตั้งและดูแล DBMS = ผู้บริหารฐานข้อมูล (DBA) · ใช้แอปดูคะแนน = ผู้ใช้ทั่วไป', 'ใครใช้ · ใครสร้างแอป · ใครดูแลระบบหลังบ้าน', null, ''),
  ('s04-p1', 'practice', 'match', 2, 4, '{"pairs":{"f1":"m-a","f2":"m-b","f3":"m-c","f4":"m-d","f5":"m-e"}}'::jsonb, 'ค้นเจอหนังสือ = เก็บและค้นคืน · แคชเชียร์แก้เงินเดือนไม่ได้ = สิทธิ์ · เบอร์โทรไม่รับตัวอักษร = ตรวจความถูกต้อง · ที่นั่งขายคนเดียว = ใช้พร้อมกัน · ข้อมูลเมื่อวานกู้กลับมาได้ = สำรองและกู้คืน', 'เริ่มจากคู่ที่มั่นใจที่สุดก่อน เช่น ไฟดับแล้วกู้ข้อมูลได้', null, ''),
  ('s04-p2', 'practice', 'multi', 2, 4, '{"choices":[0,2,4]}'::jsonb, 'MySQL, PostgreSQL และ SQLite เป็นโปรแกรมจัดการฐานข้อมูล ส่วน Chrome (เว็บเบราว์เซอร์) Word (พิมพ์งาน) และ Canva (ออกแบบ) ไม่ใช่', 'หาชื่อที่มักมีคำว่า SQL', null, 'ถ้าเลือก Word ให้ถามว่า Word สร้างตารางที่ค้นหาและกำหนดสิทธิ์รายแถวได้ไหม'),
  ('s04-p3', 'practice', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'หนังสือบนชั้นเปรียบเป็นข้อมูล (DB) ส่วนบรรณารักษ์ที่ค้น ตรวจสิทธิ์ และจดบันทึกให้ ทำหน้าที่เหมือน DBMS', 'บรรณารักษ์เป็น "ของที่ถูกเก็บ" หรือ "คนที่จัดการของ"', null, ''),
  ('ws-s04', 'worksheet', 'rubric', 2, 4, '{"sample":"ระบบ: ร้านชานม\n1) ตาราง: สมาชิก · เขตข้อมูล: รหัสสมาชิก, ชื่อเล่น, เบอร์โทร, แต้มสะสม\n2) ระเบียน: (M001, Mew, 0812345678, 7) (M002, Oat, 0898765432, 2) (M003, Praew, 0861112222, 10)\n3) คีย์หลัก: รหัสสมาชิก เพราะร้านออกให้ใหม่ทุกครั้งที่สมัคร ไม่ซ้ำ\n4) DBMS: MySQL · หน้าที่: ค้นหาสมาชิกจากเบอร์ได้ทันที / ไม่ยอมให้แต้มติดลบ / ไม่ยอมให้รหัสสมาชิกซ้ำ / สำรองข้อมูลทุกคืน\n5) ผู้ใช้: ลูกค้า ดูแต้มของตัวเองได้อย่างเดียว · พนักงาน เพิ่มสมาชิกและเพิ่มแต้มได้ แต่ลบสมาชิกไม่ได้ · เจ้าของร้าน ดู แก้ และลบได้ทั้งหมด"}'::jsonb, 'คำตอบที่ดีออกแบบตารางที่เข้ากับระบบ เลือกโปรแกรม DBMS ได้ถูก บอกหน้าที่ของ DBMS ที่ผูกกับข้อมูลของระบบนี้จริง (ไม่ใช่แค่ท่องชื่อหน้าที่) และกำหนดสิทธิ์ของผู้ใช้แต่ละกลุ่มได้สมเหตุสมผล', '', '[{"criterion":"ตั้งชื่อตารางและเขตข้อมูลอย่างน้อย 3 เขตข้อมูลที่เหมาะกับระบบ","points":1},{"criterion":"ตัวอย่างระเบียน 3 ระเบียนครบทุกเขตข้อมูล และเลือกคีย์หลักพร้อมเหตุผลถูกต้อง","points":1},{"criterion":"เลือกโปรแกรม DBMS ได้ถูกต้อง (เช่น MySQL, PostgreSQL, SQLite, Access)","points":1},{"criterion":"บอกหน้าที่ของ DBMS อย่างน้อย 3 อย่าง ที่เชื่อมกับข้อมูลของระบบนี้","points":1},{"criterion":"บอกผู้ใช้อย่างน้อย 2 กลุ่ม พร้อมสิทธิ์ที่เหมาะสม (ให้เท่าที่จำเป็น)","points":1}]'::jsonb, 'ถ้าเขียนหน้าที่ลอย ๆ (เช่น "เก็บข้อมูล") ให้ครึ่งเกณฑ์ข้อ 4 แนะให้ยกตัวอย่างกับตารางของตัวเอง'),
  ('s04-q1', 'quiz', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'DBMS = Database Management System ระบบจัดการฐานข้อมูล', '', null, ''),
  ('s04-q2', 'quiz', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'ฐานข้อมูลคือข้อมูลที่เกี่ยวข้องกัน เก็บไว้อย่างเป็นระบบ', '', null, ''),
  ('s04-q3', 'quiz', 'multi', 2, 4, '{"choices":[0,1,3]}'::jsonb, 'แฟ้มแยกทำให้ข้อมูลซ้ำซ้อน ไม่สอดคล้อง และใช้ร่วมกันยาก ส่วน "ทุกฝ่ายเห็นข้อมูลชุดเดียวกัน" เป็นข้อดีของฐานข้อมูล', '', null, ''),
  ('s04-q4', 'quiz', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'การจำกัดว่าใครดูข้อมูลส่วนไหนได้ คือหน้าที่กำหนดสิทธิ์และความปลอดภัย', '', null, ''),
  ('s04-q5', 'quiz', 'mcq', 2, 4, '{"choice":0}'::jsonb, 'หลายคนใช้ข้อมูลเดียวกันพร้อมกัน DBMS จัดให้ทีละคนไม่ให้ชนกัน คือการควบคุมการใช้งานพร้อมกัน', '', null, ''),
  ('s04-q6', 'quiz', 'fill', 2, 4, '{"accept":["สำรอง","สำรองข้อมูล","backup","Backup","แบ็กอัป","แบคอัพ","แบ็คอัพ"]}'::jsonb, 'การสำรองข้อมูล (Backup) และกู้คืนข้อมูล (Recovery)', '', null, ''),
  ('s04-q7', 'quiz', 'order', 2, 4, '{"order":["o-user","o-app","o-dbms","o-db"]}'::jsonb, 'ผู้ใช้กดแอป → แอปส่งคำขอไปที่ DBMS → DBMS จัดการข้อมูลในฐานข้อมูล', '', null, ''),
  ('s04-q8', 'quiz', 'mcq', 2, 4, '{"choice":2}'::jsonb, 'PowerPoint เป็นโปรแกรมนำเสนอ ส่วน MySQL, SQLite และ PostgreSQL เป็น DBMS', '', null, ''),
  ('s04-q9', 'quiz', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'ผู้บริหารฐานข้อมูล (Database Administrator: DBA) ดูแลระบบฐานข้อมูลทั้งหมด', '', null, ''),
  ('s04-q10', 'quiz', 'mcq', 2, 4, '{"choice":1}'::jsonb, 'เก็บที่เดียวให้ทุกฝ่ายใช้ร่วมกัน ข้อมูลจึงไม่ซ้ำซ้อนและตรงกัน แต่ยังต้องมีคีย์หลักและยังพิมพ์ผิดได้', '', null, ''),
  ('s04-w1', 'wrapup', 'mcq', 2, 4, '{"choice":0}'::jsonb, 'ข้อมูลคุณนิดถูกเก็บ 3 ที่ (ซ้ำซ้อน) และเบอร์ในไฟล์การเงินไม่ตรงกับอีก 2 ไฟล์ (ไม่สอดคล้อง)', 'ดูทั้งจำนวนไฟล์ที่เก็บ และเบอร์ในแต่ละไฟล์', null, ''),
  ('s04-w2', 'wrapup', 'classify', 2, 4, '{"pairs":{"w2-a":"dbms","w2-b":"db","w2-c":"dbms","w2-d":"db"}}'::jsonb, 'PostgreSQL และส่วนที่ตรวจสิทธิ์เป็น DBMS · ข้อมูลเจ้าของสัตว์ วัคซีน และตารางนัดหมายเป็นฐานข้อมูล', 'ตัวข้อมูล = DB · โปรแกรมหรือส่วนที่จัดการ = DBMS', null, ''),
  ('s04-w3', 'wrapup', 'mcq', 2, 4, '{"choice":0}'::jsonb, 'ให้สิทธิ์เท่าที่จำเป็น เคาน์เตอร์ต้องดูยอดเพื่อแจ้งลูกค้า แต่การแก้ค่ารักษาเป็นงานของฝ่ายการเงิน', 'เคาน์เตอร์ต้องใช้ค่ารักษาทำอะไร', null, ''),
  ('s04-w4', 'wrapup', 'multi', 2, 4, '{"choices":[0,1,3]}'::jsonb, 'ฐานข้อมูลทำให้ข้อมูลตรงกันและใช้พร้อมกันได้ และ DBMS ช่วยสำรอง/กู้คืน แต่ยังต้องสำรองข้อมูลเสมอ', 'ระวังข้อที่บอกว่า "ไม่ต้อง…อีกเลย"', null, ''),
  ('s05-c1-q', 'check', 'mcq', 3, 5, '{"choice":1}'::jsonb, 'รหัสสมาชิกมีอยู่ในทั้งสองตาราง และเป็นคีย์หลักของตารางสมาชิก ตารางการซื้อจึงเก็บแค่รหัสสมาชิก แล้วตามไปหาชื่อเล่นในตารางสมาชิกได้', 'หาเขตข้อมูลที่มีอยู่ใน "ทั้งสอง" ตาราง', null, 'ถ้าตอบเลขใบเสร็จ ให้ชี้ว่าเลขใบเสร็จมีแค่ในตารางการซื้อ เชื่อมไปตารางสมาชิกไม่ได้'),
  ('s05-c2-q', 'check', 'order', 3, 5, '{"order":["f-drive","f-study","f-m5","f-file"]}'::jsonb, 'เริ่มจากราก (ไดรฟ์ D:) → โฟลเดอร์งานเรียน → โฟลเดอร์ ม.5 → ไฟล์รายงาน ไฟล์อยู่ล่างสุดเป็นใบของต้นไม้', 'ราก = ชั้นบนสุด · ไฟล์ = ใบที่อยู่ล่างสุด โฟลเดอร์ที่ใหญ่กว่าอยู่ชั้นบนกว่า', null, 'ชวนเปิดโฟลเดอร์ในเครื่องจริงให้ดูเส้นทาง (path) ด้านบนหน้าต่าง'),
  ('s05-c3-q', 'check', 'mcq', 3, 5, '{"choice":0}'::jsonb, '30 < 45 ไปซ้ายเจอ 25 · 30 > 25 ไปขวาเจอ 35 · 30 < 35 ไปซ้าย เจอช่องว่าง จึงเป็นลูกซ้ายของ 35', 'วาดต้นไม้จาก 45, 25, 70, 15, 35 ก่อน แล้วเดินจากราก 45', null, 'ข้อพลาดบ่อย: เทียบกับรากครั้งเดียวแล้ววางเลย ให้ย้ำว่าต้องเทียบจนถึงช่องว่าง'),
  ('s05-c4-q', 'check', 'fill', 3, 5, '{"accept":["3","๓","สาม","3 ครั้ง","๓ ครั้ง","สามครั้ง"]}'::jsonb, '20 < 30 ไปซ้ายเจอ 15 · 20 > 15 ไปขวาเจอ 20 จึงเทียบกับ 30, 15, 20 รวม 3 ครั้ง', 'วาดต้นไม้ก่อน 30 เป็นราก แล้วนับทุกโหนดที่เทียบ รวมโหนดที่เจอด้วย', null, 'ข้อพลาดบ่อย: ลืมนับโหนดที่เจอ (ตอบ 2)'),
  ('s05-c5-q', 'check', 'classify', 3, 5, '{"pairs":{"m-1":"tree","m-2":"net","m-3":"table","m-4":"tree"}}'::jsonb, 'หมวดหมู่สินค้าและผังบริษัทเป็นลำดับชั้นหนึ่งต่อหลาย (ต้นไม้) · นักเรียนกับวิชาเป็นหลายต่อหลาย (เครือข่าย) · ตารางเชื่อมด้วยรหัสสินค้าคือแบบตาราง', 'ถามว่าลูก 1 ตัวมีพ่อแม่กี่ตัว และข้อมูลเก็บเป็นตารางที่มีคีย์หรือไม่', null, 'ระบบจริงเก็บนักเรียน-วิชาด้วยแบบตาราง (ตารางเชื่อม) ได้ แต่ข้อนี้ถามโมเดลที่ตรงกับลักษณะหลายต่อหลายที่สุด'),
  ('s05-p1', 'practice', 'match', 3, 5, '{"pairs":{"t1":"d-a","t2":"d-b","t3":"d-c","t4":"d-d"}}'::jsonb, 'ตาราง = แถว/คอลัมน์ เชื่อมด้วยคีย์ · ต้นไม้ = รากเดียว ลูกมีพ่อแม่ตัวเดียว · เครือข่าย = ลูกมีพ่อแม่หลายตัว · ต้นไม้ทวิภาค = น้อยกว่าซ้าย มากกว่าขวา', 'นึกภาพรูปร่างของแต่ละโมเดล', null, ''),
  ('s05-p2', 'practice', 'order', 3, 5, '{"order":["n55","n35","n45","n40"]}'::jsonb, '40 < 55 ไปซ้ายเจอ 35 · 40 > 35 ไปขวาเจอ 45 · 40 < 45 ไปซ้ายเจอ 40 จึงเทียบ 55 → 35 → 45 → 40', 'ใส่ทีละตัวตามลำดับ 55 เป็นราก แล้ววาดต้นไม้ก่อน', null, ''),
  ('s05-p3', 'practice', 'fill', 3, 5, '{"accept":["3","๓","สาม","3 ครั้ง","๓ ครั้ง","สามครั้ง"]}'::jsonb, '50 < 55 ไปซ้าย (35) · 50 > 35 ไปขวา (45) · 50 > 45 ไปขวา เจอช่องว่าง เทียบกับ 55, 35, 45 รวม 3 ครั้ง', 'นับเฉพาะโหนดที่มีข้อมูล ช่องว่างไม่นับ', null, ''),
  ('s05-p4', 'practice', 'mcq', 3, 5, '{"choice":0}'::jsonb, 'ทุกรหัสมากกว่าตัวก่อนหน้า จึงไปทางขวาหมด ต้นไม้เอียงเป็นเส้นยาว 6 ชั้น ค้นหา 106 ต้องเทียบ 6 ครั้ง เท่ากับไล่ดูทีละตัว', 'ใส่ 101 เป็นราก แล้วดูว่า 102 ไปทางไหน 103 ไปทางไหน', null, 'โยงไปถึง B-Tree ที่ DBMS ใช้ปรับสมดุลเอง'),
  ('s05-p5', 'practice', 'classify', 3, 5, '{"pairs":{"x-1":"tree","x-2":"net","x-3":"table","x-4":"tree","x-5":"table"}}'::jsonb, 'ต้นไม้: ลูกมีพ่อแม่ตัวเดียว เส้นทางจากรากชัด · เครือข่าย: โยงได้หลายทางแต่ซับซ้อน · ตาราง: ใช้ SQL ได้หลายแบบ และแยกเรื่องละตาราง', 'นึกถึงรูปร่างของแต่ละโมเดล แล้วถามว่าข้อนี้เกิดกับรูปร่างไหน', null, ''),
  ('s05-w1', 'wrapup', 'mcq', 3, 5, '{"choice":2}'::jsonb, 'สมาชิก 1 คนยืมได้หลายเล่ม และหนังสือ 1 เล่มถูกยืมโดยหลายคน จึงเป็นหลายต่อหลาย (M:N)', 'ถามสองทาง แล้วดูว่าทั้งสองทางเป็น "หลาย" ไหม', null, ''),
  ('s05-w2', 'wrapup', 'mcq', 3, 5, '{"choice":0}'::jsonb, 'แบบตารางเก็บความสัมพันธ์หลายต่อหลายด้วยตารางการยืม ที่มีรหัสสมาชิกกับเลขทะเบียนเป็นตัวเชื่อม ข้อมูลไม่ซ้ำซ้อน', 'เลือกวิธีที่ไม่เขียนข้อมูลเดียวกันซ้ำหลายที่', null, 'ปูพื้นตารางเชื่อม (Junction table) ที่จะเรียนในคาบ 9'),
  ('s05-w3', 'wrapup', 'order', 3, 5, '{"order":["b52","b31","b40"]}'::jsonb, 'ต้นไม้: 52 เป็นราก · 31 ซ้าย · 74 ขวา · 18 ซ้ายของ 31 · 40 ขวาของ 31 ค้นหา 40: 52 → 31 → 40', 'เลขทะเบียนตัวแรก (52) เป็นราก', null, ''),
  ('s05-w4', 'wrapup', 'fill', 3, 5, '{"accept":["2","๒","สอง","2 ครั้ง","๒ ครั้ง","สองครั้ง"]}'::jsonb, '60 > 52 ไปขวาเจอ 74 · 60 < 74 ไปซ้าย เจอช่องว่าง เทียบ 2 ครั้งก็รู้ว่าไม่มี', 'เดินจากราก 52 แล้วนับเฉพาะโหนดที่มีข้อมูล', null, ''),
  ('ws-s05', 'worksheet', 'rubric', 3, 5, '{"sample":"ระบบ: ห้องสมุดโรงเรียน\n1) ตาราง: หนังสือ · เขตข้อมูล: เลขทะเบียน, ชื่อหนังสือ, ผู้แต่ง, หมวด\n2) ระเบียน: (52, ฐานข้อมูลเบื้องต้น, ครูเอ, คอมพิวเตอร์) (31, รักการอ่าน, ครูบี, ภาษาไทย) (74, ดาราศาสตร์น่ารู้, ครูซี, วิทยาศาสตร์) · คีย์หลัก: เลขทะเบียน เพราะห้องสมุดออกเลขใหม่ให้ทุกเล่ม ไม่ซ้ำ\n3) คีย์ที่ใส่ลงต้นไม้: 52, 31, 74, 18, 40, 60\n4) ค้นหา 40: 52 → 31 → 40 เทียบ 3 ครั้ง\n5) แบบตาราง เพราะสมาชิกยืมหนังสือได้หลายเล่มและหนังสือถูกยืมได้หลายคน (หลายต่อหลาย) เก็บเป็นตารางสมาชิก ตารางหนังสือ และตารางการยืม เชื่อมด้วยรหัสสมาชิกกับเลขทะเบียน ค้นหาด้วย SQL ได้หลายแบบ"}'::jsonb, 'คำตอบที่ดีออกแบบตารางที่เข้ากับระบบ ใส่คีย์ลงต้นไม้ได้ถูกตามกฎ เขียนเส้นทางค้นหาตรงกับต้นไม้ที่วาดได้ และเลือกโมเดลโดยอ้างลักษณะความสัมพันธ์ของข้อมูลจริง (1:M หรือ M:N)', '', '[{"criterion":"ตั้งชื่อตารางและเขตข้อมูลอย่างน้อย 3 เขตข้อมูลที่เหมาะกับระบบ","points":1},{"criterion":"ตัวอย่างระเบียน 3 ระเบียนครบทุกเขตข้อมูล และเลือกคีย์หลักพร้อมเหตุผลถูกต้อง","points":1},{"criterion":"ใส่คีย์ตัวเลขไม่ซ้ำอย่างน้อย 5 ตัวลงต้นไม้ทวิภาค (ระบบวาดต้นไม้ให้ ตรวจว่าใช้คีย์จากระบบของตัวเอง)","points":1},{"criterion":"เส้นทางค้นหา 1 คีย์ถูกต้องตามต้นไม้ และนับจำนวนครั้งที่เทียบถูก","points":1},{"criterion":"เลือกโมเดลได้เหมาะสม พร้อมเหตุผลที่อ้างลักษณะความสัมพันธ์ของข้อมูล (1:M หรือ M:N)","points":1}]'::jsonb, 'ดูต้นไม้ที่ระบบวาดในหน้าตรวจ แล้วเดินตามเส้นทางที่นักเรียนเขียน ถ้าเส้นทางไม่ตรงต้นไม้ ให้ 0 ในเกณฑ์ข้อ 4 · ถ้าเลือกโมเดลแต่เหตุผลลอย ๆ (เช่น "เพราะดีที่สุด") ให้ครึ่งเกณฑ์ข้อ 5'),
  ('s05-q1', 'quiz', 'mcq', 3, 5, '{"choice":0}'::jsonb, 'โมเดลฐานข้อมูลคือรูปแบบการจัดเก็บและเชื่อมโยงข้อมูล เช่น แบบตาราง ต้นไม้ เครือข่าย', '', null, ''),
  ('s05-q2', 'quiz', 'mcq', 3, 5, '{"choice":1}'::jsonb, 'โมเดลแบบตารางเชื่อมตารางด้วยคีย์ที่มีค่าตรงกัน เช่น รหัสชมรมในตารางนักเรียนกับคีย์หลักของตารางชมรม', '', null, ''),
  ('s05-q3', 'quiz', 'mcq', 3, 5, '{"choice":1}'::jsonb, 'พ่อแม่ 1 ตัวมีลูกได้หลายตัว แต่ลูกมีพ่อแม่ได้ตัวเดียว จึงเป็นหนึ่งต่อหลาย (1:M)', '', null, ''),
  ('s05-q4', 'quiz', 'fill', 3, 5, '{"accept":["ราก","root","โหนดราก","รูท","ราก (root)","root node"]}'::jsonb, 'โหนดบนสุดที่ไม่มีพ่อแม่เรียกว่า ราก (Root)', '', null, 'ถ้าตอบ "Root" ตัวพิมพ์ใหญ่ ระบบปรับตัวพิมพ์ให้แล้ว'),
  ('s05-q5', 'quiz', 'mcq', 3, 5, '{"choice":1}'::jsonb, 'โมเดลแบบเครือข่ายให้ลูกมีพ่อแม่ได้หลายตัว จึงเก็บความสัมพันธ์หลายต่อหลายได้โดยไม่ต้องเก็บข้อมูลซ้ำ', '', null, ''),
  ('s05-q6', 'quiz', 'mcq', 3, 5, '{"choice":1}'::jsonb, 'กฎของต้นไม้ค้นหาแบบทวิภาค: น้อยกว่าไปซ้าย มากกว่าไปขวา', '', null, ''),
  ('s05-q7', 'quiz', 'multi', 3, 5, '{"choices":[0,1,3]}'::jsonb, 'โหนดมีลูกไม่เกิน 2 ตัว กิ่งซ้ายน้อยกว่าพ่อแม่ และอ่านจากซ้ายไปขวาได้ข้อมูลเรียงจากน้อยไปมาก ส่วนการค้นหาไม่ต้องดูครบทุกตัว เพราะตัดกิ่งอีกข้างทิ้งได้ทุกครั้งที่เทียบ', '', null, ''),
  ('s05-q8', 'quiz', 'order', 3, 5, '{"order":["k60","k40","k50"]}'::jsonb, 'ต้นไม้: 60 เป็นราก · 40 ซ้าย · 80 ขวา · 50 ขวาของ 40 ค้นหา 50: 60 → 40 → 50', '', null, ''),
  ('s05-q9', 'quiz', 'mcq', 3, 5, '{"choice":1}'::jsonb, '25 < 40 ไปซ้ายเจอ 20 · 25 > 20 ไปขวา เจอช่องว่าง จึงเป็นลูกขวาของ 20', '', null, ''),
  ('s05-q10', 'quiz', 'mcq', 3, 5, '{"choice":0}'::jsonb, 'ถ้าเดินตามกฎแล้วเจอช่องว่าง แปลว่าข้อมูลนั้นไม่มีในต้นไม้ ไม่ต้องไล่ดูโหนดอื่นอีก', '', null, ''),
  ('s06-c1-q', 'check', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'สถานีเป็นสิ่งที่เราสนใจจึงเป็นจุด (Node) ส่วนทางรางที่เชื่อมสองสถานีคือความสัมพันธ์ จึงเป็นเส้น (Edge)', 'จุด = สิ่งของหรือสถานที่ · เส้น = สิ่งที่เชื่อมจุดสองจุดเข้าด้วยกัน', null, 'ถ้าตอบข้อ 2 (สลับจุดกับเส้น) ให้ชี้ว่าเส้นต้องมีจุดอยู่ 2 ปลายเสมอ'),
  ('s06-c2-q', 'check', 'fill', 3, 6, '{"accept":["3","๓","สาม","3 เส้น","๓ เส้น","สามเส้น"]}'::jsonb, 'ต้า → นิว → แพท → โอ๊ค ผ่าน 3 เส้น (ทางอื่นจากต้าไปมายและเฟิร์นไม่ถึงโอ๊ค)', 'วาดจุดและเส้นตามคู่เพื่อนก่อน แล้วเดินจากต้านับจำนวนเส้น ไม่ใช่จำนวนคนระหว่างทาง', null, 'ข้อพลาดบ่อย: นับจำนวนคนระหว่างทาง (2 คน) แทนจำนวนเส้น (3 เส้น)'),
  ('s06-c3-q', 'check', 'fill', 3, 6, '{"accept":["3","๓","สาม","3 ค่า","๓ ค่า","สามค่า"]}'::jsonb, 'ช่องแท็กเป็นรายการ มี 3 ค่า คือ ดาราศาสตร์ เด็ก และ ภาพประกอบ นี่คือข้อดีของเอกสารที่ช่องเดียวเก็บได้หลายค่า', 'นับรายการที่อยู่ในวงเล็บเหลี่ยมของช่องแท็ก', null, ''),
  ('s06-c4-q', 'check', 'multi', 3, 6, '{"choices":[0,2]}'::jsonb, 'สินค้าที่รายละเอียดต่างกันและโพสต์ที่มีข้อมูลซ้อนกันไม่เท่ากัน เหมาะกับเอกสาร ส่วนบัญชีที่ต้องรวมยอดและทะเบียนที่ช่องเหมือนกันทุกคน เหมาะกับตาราง', 'ถามว่าช่องข้อมูลของแต่ละชิ้นเหมือนกันทุกชิ้นไหม และต้องรวมยอดหรือไม่', null, 'ชวนคุยว่าระบบจริงใช้ทั้งสองแบบร่วมกันได้'),
  ('s06-c5-q', 'check', 'classify', 3, 6, '{"pairs":{"m-1":"tree","m-2":"table","m-3":"graph","m-4":"doc"}}'::jsonb, 'ผังโฟลเดอร์เป็นลำดับชั้น (ต้นไม้) · บัญชีที่เชื่อมด้วยรหัสคือตาราง · เพื่อนจากเพื่อนที่รู้จักร่วมกันคือกราฟ · สินค้าที่ช่องต่างกันคือเอกสาร', 'ดูคำใบ้: ชั้นจากราก / ตารางเชื่อมด้วยคีย์ / ตามเส้นหลายต่อ / ช่องไม่เท่ากัน', null, ''),
  ('s06-p1', 'practice', 'match', 3, 6, '{"pairs":{"t1":"d-a","t2":"d-b","t3":"d-c","t4":"d-d"}}'::jsonb, 'กราฟ = จุดกับเส้น · เอกสาร = 1 สิ่ง 1 ใบ ช่องไม่เท่ากันได้ · ตาราง = แถวกับคอลัมน์เชื่อมด้วยคีย์ · ต้นไม้ = รากเดียว ลูกมีพ่อแม่ตัวเดียว', 'นึกภาพรูปร่างของแต่ละโมเดล', null, ''),
  ('s06-p2', 'practice', 'fill', 3, 6, '{"accept":["2","๒","สอง","2 คน","๒ คน","สองคน"]}'::jsonb, 'เพื่อนตรง ๆ ของมิ้นท์คือเจและอาร์ม ห่างพอดี 2 เส้นคือปอ (ผ่านเจหรืออาร์ม นับครั้งเดียว) และเบล (ผ่านอาร์ม) ส่วนฟิล์มห่าง 3 เส้น จึงมี 2 คน', 'หาเพื่อนตรง ๆ ก่อน แล้วตามเส้นต่ออีก 1 ต่อ คนที่เป็นเพื่อนตรง ๆ ไม่นับ', null, 'ข้อพลาดบ่อย: นับปอสองครั้ง (ตอบ 3) หรือนับฟิล์มรวม (ตอบ 3)'),
  ('s06-p3', 'practice', 'classify', 3, 6, '{"pairs":{"x-1":"graph","x-2":"graph","x-3":"doc","x-4":"doc","x-5":"table"}}'::jsonb, 'แนะนำเพื่อนและหาเส้นทางต้องตามเส้น (กราฟ) · สินค้าและโพสต์ที่ช่องไม่เท่ากันซ้อนกัน (เอกสาร) · ทะเบียนที่ช่องเหมือนกันและเชื่อมด้วยรหัส (ตาราง)', 'ถามว่างานหลักคือตามความสัมพันธ์ หรือเก็บชิ้นที่ช่องไม่เท่ากัน หรือรายการที่ช่องเหมือนกัน', null, ''),
  ('s06-p4', 'practice', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'เอกสารเพิ่มช่องใหม่เฉพาะเอกสารที่ต้องมี ไม่ต้องแก้ข้อมูลเดิม ส่วนตารางต้องเพิ่มคอลัมน์ให้ทุกแถว ทำให้แถวเดิมมีช่องว่างจำนวนมาก', 'ถามว่าเพิ่มช่องแล้วต้องแก้ข้อมูลเดิมกี่ชิ้น', null, 'ชี้ว่าตารางก็เพิ่มคอลัมน์ได้ (ALTER TABLE ในหน่วย 6) แต่แถวเดิมจะว่างทั้งหมด'),
  ('s06-p5', 'practice', 'order', 3, 6, '{"order":["g-home","g-stop","g-market","g-lib"]}'::jsonb, 'บ้าน → ป้ายรถ → ตลาด → ห้องสมุด ผ่าน 3 เส้น ส่วนทางอ้อมผ่านวัด สวน สระ ผ่าน 4 เส้นจึงยาวกว่า', 'นับเส้นของทั้งสองทางจากบ้านถึงห้องสมุด ทางที่เส้นน้อยกว่าคือทางสั้น', null, ''),
  ('s06-w1', 'wrapup', 'mcq', 3, 6, '{"choice":1}'::jsonb, 'เพื่อนของเพื่อนคือการตามเส้นต่ออีก 1 ต่อ โมเดลแบบกราฟเก็บความสัมพันธ์เป็นเส้นจึงทำได้ตรงที่สุด', 'งานหลักคือตามความสัมพันธ์หลายต่อ', null, ''),
  ('s06-w2', 'wrapup', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'โปรไฟล์แต่ละคนมีช่องไม่เท่ากัน เอกสารเลือกช่องของตัวเองได้โดยไม่ต้องเว้นช่องว่าง', 'ช่องข้อมูลไม่เท่ากันแต่ละคน', null, ''),
  ('s06-w3', 'wrapup', 'order', 3, 6, '{"order":["c-fai","c-kla","c-bim","c-phu"]}'::jsonb, 'ฝ้าย → กล้า → บีม → ภู ผ่าน 3 เส้น เป็นทางเดียวที่ไปถึงภู (ฝ้ายอีกเส้นไปไอซ์ ซึ่งไปต่อได้แค่ปอนด์)', 'วาดจุดและเส้นจากตารางคู่เพื่อน แล้วเดินจากฝ้าย', null, ''),
  ('s06-w4', 'wrapup', 'fill', 3, 6, '{"accept":["1","๑","หนึ่ง","1 คน","๑ คน","หนึ่งคน"]}'::jsonb, 'เพื่อนตรง ๆ ของภูคือบีมกับแนน ห่างพอดี 2 เส้นคือกล้า (ผ่านบีม) ส่วนแนนไม่มีเพื่อนคนอื่น จึงมี 1 คน', 'หาเพื่อนตรง ๆ ของภูก่อน แล้วดูเส้นอื่นที่ออกจากเพื่อนเหล่านั้น', null, 'ข้อพลาดบ่อย: นับฝ้ายด้วย (ฝ้ายห่างจากภู 3 เส้น)'),
  ('ws-s06', 'worksheet', 'rubric', 3, 6, '{"sample":"ระบบ: ร้านของฝาก\n1) ตาราง: สินค้า · เขตข้อมูล: รหัส, ชื่อ, ราคา\n2) ระเบียน: (P1, เสื้อยืด, 259) (P2, สมุด, 45) (P3, ขนมปลาแผ่น, 35) · คีย์หลัก: รหัส เพราะแต่ละสินค้ามีรหัสไม่ซ้ำ\n3) เส้นความสัมพันธ์: ลูกค้ามิว - ขนมปลาแผ่น · ลูกค้านุ่น - ขนมปลาแผ่น · ลูกค้านุ่น - สมุด · ลูกค้าต้น - สมุด · เพื่อนของเพื่อน: คนที่ซื้อสมุดเหมือนนุ่นคือต้น (ห่าง 2 เส้นจากขนมปลาแผ่น) ใช้แนะนำสินค้า\n4) เอกสาร: ชื่อ: ขนมปลาแผ่น · ราคา: 35 · วันหมดอายุ: 2027-03-01 · แท็ก: ของฝาก, ขนม · เขตข้อมูลที่ตารางต้องเว้นว่าง: วันหมดอายุ เพราะมีเฉพาะสินค้ากินได้\n5) ใช้ผสม: ตารางสำหรับราคาและยอดขายที่ต้องแม่น ใช้กราฟแนะนำสินค้าจากคนที่ซื้อคล้ายกัน และใช้เอกสารเก็บรายละเอียดสินค้าที่ช่องไม่เท่ากัน"}'::jsonb, 'คำตอบที่ดีออกแบบตารางได้ถูก เขียนเส้นของกราฟตรงกับความสัมพันธ์จริงของระบบและตามเส้นต่อได้ เขียนเอกสารที่มีช่องมากกว่าหรือต่างจากตารางพร้อมบอกช่องที่ตารางต้องเว้นว่าง และเลือกโมเดลโดยอ้างงานที่ระบบทำบ่อยที่สุด', '', '[{"criterion":"ตั้งชื่อตารางและเขตข้อมูลอย่างน้อย 3 เขตข้อมูลที่เหมาะกับระบบ","points":1},{"criterion":"ตัวอย่างระเบียน 3 ระเบียนครบทุกเขตข้อมูล และเลือกคีย์หลักพร้อมเหตุผลถูกต้อง","points":1},{"criterion":"เขียนเส้นความสัมพันธ์อย่างน้อย 3 เส้นที่สมเหตุสมผลกับระบบ และเขียนเพื่อนของเพื่อนหรือทางสั้นที่สุดของ 1 จุดได้ตรงกับกราฟที่วาด","points":1},{"criterion":"เขียนเอกสาร 1 ใบอย่างน้อย 3 เขตข้อมูล และระบุเขตข้อมูลที่เอกสารมีได้แต่ตารางต้องเว้นว่างพร้อมเหตุผล","points":1},{"criterion":"เลือกโมเดลได้เหมาะสม พร้อมเหตุผลที่อ้างลักษณะข้อมูลหรือสิ่งที่ระบบทำบ่อยที่สุด","points":1}]'::jsonb, 'ระบบของนักเรียนมักเป็นร้านค้า ชมรม หรือแอปเกม ตรวจว่าเส้นของกราฟเป็นความสัมพันธ์จริง (ไม่ใช่แค่ลิสต์ชื่อ) และเอกสารไม่ใช่การคัดลอกแถวของตารางทั้งหมด'),
  ('s06-q1', 'quiz', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'โมเดลแบบกราฟเก็บข้อมูลเป็นจุด (Node) แทนสิ่งที่สนใจ และเส้น (Edge) แทนความสัมพันธ์', '', null, ''),
  ('s06-q2', 'quiz', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'เส้นแทนความสัมพันธ์ระหว่างสองจุด เช่น เป็นเพื่อนกัน', '', null, ''),
  ('s06-q3', 'quiz', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'สี่แยกหรือสถานที่เป็นสิ่งที่สนใจจึงเป็นจุด ส่วนถนนที่เชื่อมระหว่างสี่แยกเป็นเส้น', '', null, ''),
  ('s06-q4', 'quiz', 'fill', 3, 6, '{"accept":["2","๒","สอง","2 เส้น","๒ เส้น","สองเส้น"]}'::jsonb, 'ก → จ → ง ผ่าน 2 เส้น ส่วน ก → ข → ค → ง ผ่าน 3 เส้น จึงยาวกว่า', '', null, ''),
  ('s06-q5', 'quiz', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'โมเดลแบบเอกสารเก็บสิ่งหนึ่งอย่างไว้ใน 1 เอกสาร ในรูปแบบชื่อช่องกับค่า เช่น JSON', '', null, ''),
  ('s06-q6', 'quiz', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'เอกสารแต่ละใบมีช่องไม่เท่ากันได้และเก็บข้อมูลซ้อนกันได้ ส่วนการรวมยอดให้แม่นยำเป็นจุดเด่นของตาราง', '', null, ''),
  ('s06-q7', 'quiz', 'multi', 3, 6, '{"choices":[0,1,3]}'::jsonb, 'หาคนรู้จักร่วม หาทางที่ผ่านจุดน้อยที่สุด และแนะนำสินค้าจากความสัมพันธ์ ล้วนต้องตามเส้น จึงเหมาะกับกราฟ ส่วนใบเสร็จที่ช่องเหมือนกันทุกใบเหมาะกับตาราง', '', null, ''),
  ('s06-q8', 'quiz', 'order', 3, 6, '{"order":["o-1","o-2","o-3","o-4"]}'::jsonb, 'ดูข้อมูล → ดูสิ่งที่ระบบถามบ่อย → เทียบจุดเด่นของโมเดล → เลือก (และเผื่อใช้หลายแบบร่วมกัน)', '', null, ''),
  ('s06-q9', 'quiz', 'classify', 3, 6, '{"pairs":{"z-1":"table","z-2":"doc","z-3":"graph"}}'::jsonb, 'จ่ายเงินเดือนต้องรวมยอดและตรวจความถูกต้อง (ตาราง) · โปรไฟล์ที่ช่องไม่เท่ากันเพิ่มช่องบ่อย (เอกสาร) · ตามหาความเกี่ยวข้องหลายต่อ (กราฟ)', '', null, ''),
  ('s06-q10', 'quiz', 'mcq', 3, 6, '{"choice":0}'::jsonb, 'NoSQL อ่านว่า Not only SQL หมายถึงฐานข้อมูลที่ไม่ได้ใช้ตารางกับ SQL แบบเดิมเป็นหลัก เช่น แบบกราฟและแบบเอกสาร ไม่ได้แปลว่าห้ามใช้ SQL', '', null, '')
on conflict (item_id) do update
  set item_type = excluded.item_type, grade_type = excluded.grade_type, unit_no = excluded.unit_no,
      session_no = excluded.session_no, answer = excluded.answer, explanation = excluded.explanation,
      hint = excluded.hint, rubric = excluded.rubric, teacher_notes = excluded.teacher_notes, updated_at = now();

-- สำรับเกม <- supabase/dbq_games/*.json
insert into public.dbq_game_decks (game_key, config) values
  ('bst-quest', '{"type":"bst","title":"🌳 BST Quest: ใส่และดึงข้อมูลในต้นไม้ทวิภาค","instructions":"ห้องสมุดของน้องดาต้าจัดหนังสือเป็นต้นไม้ค้นหาแบบทวิภาค เลขบนหนังสือคือคีย์ เริ่มที่รากทุกครั้ง แล้วเลือก ⬅️ ซ้าย (น้อยกว่า) หรือ ขวา ➡️ (มากกว่า) จนถึงช่องว่างเพื่อใส่ข้อมูล หรือกด 🎯 เจอแล้ว เมื่อดึงข้อมูลที่ตามหาได้ เลือกผิดหักครั้งละ 5 คะแนน","time_limit_sec":600,"rounds":[{"title":"ด่าน 1: ปลูกต้นไม้ชั้นหนังสือ","story":"ชั้นหนังสือมีเล่ม 50 เป็นรากอยู่แล้ว นำหนังสือใหม่ 6 เล่มใส่ลงต้นไม้ทีละเล่ม","start":[50],"ops":[{"op":"insert","key":30},{"op":"insert","key":70},{"op":"insert","key":20},{"op":"insert","key":40},{"op":"insert","key":60},{"op":"insert","key":80}]},{"title":"ด่าน 2: ดึงข้อมูลออกมา","story":"เพื่อน ๆ มาขอยืมหนังสือ ค้นหาจากรากให้เจอเร็วที่สุด ถ้าเดินไปเจอช่องว่าง แปลว่าห้องสมุดไม่มีเล่มนั้น","start":[50,30,70,20,40,60,80],"ops":[{"op":"search","key":60},{"op":"search","key":20},{"op":"search","key":45},{"op":"search","key":80}]},{"title":"ด่าน 3: ห้องสมุดโตขึ้น","story":"หนังสือใหม่มาอีก 4 เล่ม ใส่ให้ถูกที่ แล้วช่วยเพื่อนค้นหาอีก 3 รอบ ต้นไม้ลึกขึ้นแล้ว ระวังให้ดี","start":[50,30,70,20,40,60,80],"ops":[{"op":"insert","key":45},{"op":"insert","key":65},{"op":"insert","key":10},{"op":"insert","key":75},{"op":"search","key":65},{"op":"search","key":35},{"op":"search","key":10}]},{"title":"ด่าน 4: ต้นไม้เอียง","story":"หนังสือชุดใหม่มาเรียงเลขจากน้อยไปมาก ลองใส่ตามลำดับแล้วดูว่าต้นไม้หน้าตาเป็นอย่างไร ค้นหาจะเร็วเหมือนเดิมไหม","start":[10],"ops":[{"op":"insert","key":20},{"op":"insert","key":30},{"op":"insert","key":40},{"op":"insert","key":50},{"op":"search","key":50},{"op":"search","key":5}]},{"title":"ด่าน 5: ภารกิจท้าทาย","story":"ห้องสมุดใหญ่ขึ้นแล้ว ต้นไม้เริ่มต้นมี 7 เล่ม ใส่เพิ่ม 4 เล่ม แล้วค้นหาอีก 5 ครั้ง บางเล่มไม่มีในห้องสมุด ตั้งใจเทียบทีละชั้น","start":[50,25,75,12,37,62,88],"ops":[{"op":"insert","key":30},{"op":"insert","key":70},{"op":"insert","key":90},{"op":"insert","key":5},{"op":"search","key":37},{"op":"search","key":62},{"op":"search","key":29},{"op":"search","key":90},{"op":"search","key":99}]}]}'::jsonb),
  ('data-hierarchy-match', '{"title":"🪜 Memory Match: ลำดับชั้นของข้อมูล","instructions":"เปิดไพ่ทีละ 2 ใบ หาคู่ชั้นของข้อมูลกับความหมายให้ครบ 6 คู่ ไม่จำกัดเวลา ยิ่งจบเร็วยิ่งได้คะแนนสูง เปิดผิดไม่หักคะแนน","time_limit_sec":150,"pairs":[{"id":"bit","term":"บิต (Bit)","meaning":"0 หรือ 1 หน่วยข้อมูลที่เล็กที่สุด"},{"id":"byte","term":"ไบต์ (Byte)","meaning":"8 บิต ใช้แทนอักขระ 1 ตัว"},{"id":"fld","term":"เขตข้อมูล (Field)","meaning":"อักขระหลายตัวรวมกันมีความหมาย เช่น ชื่อ"},{"id":"rec","term":"ระเบียน (Record)","meaning":"เขตข้อมูลทุกช่องของ 1 สิ่ง (1 แถว)"},{"id":"file","term":"แฟ้มข้อมูล (File)","meaning":"ระเบียนเรื่องเดียวกันหลายแถว (1 ตาราง)"},{"id":"db","term":"ฐานข้อมูล (Database)","meaning":"แฟ้มข้อมูลหลายแฟ้มที่เกี่ยวข้องกัน"}]}'::jsonb),
  ('db-terms-match', '{"title":"🗂️ Memory Match: ศัพท์ฐานข้อมูล","instructions":"เปิดไพ่ทีละ 2 ใบ หาคู่ศัพท์ฐานข้อมูลกับความหมายให้ครบ 6 คู่ ไม่จำกัดเวลา ยิ่งจบเร็วยิ่งได้คะแนนสูง เปิดผิดไม่หักคะแนน","time_limit_sec":150,"pairs":[{"id":"db","term":"ฐานข้อมูล (Database)","meaning":"ที่เก็บข้อมูลที่เกี่ยวข้องกันอย่างเป็นระเบียบ"},{"id":"table","term":"ตาราง (Table)","meaning":"ที่เก็บข้อมูลเรื่องเดียว เป็นแถวและคอลัมน์"},{"id":"rec","term":"ระเบียน (Record)","meaning":"ข้อมูล 1 แถวของสิ่งหนึ่งสิ่ง"},{"id":"fld","term":"เขตข้อมูล (Field)","meaning":"คอลัมน์ที่เก็บคุณสมบัติ 1 อย่าง"},{"id":"pk","term":"คีย์หลัก (Primary Key)","meaning":"ค่าไม่ซ้ำและไม่ว่าง ใช้ระบุแต่ละระเบียน"},{"id":"query","term":"การสืบค้น (Query)","meaning":"การถามคำถามเพื่อดึงข้อมูลจากฐานข้อมูล"}]}'::jsonb),
  ('dbms-match', '{"title":"🧰 Memory Match: DB กับ DBMS","instructions":"เปิดไพ่ทีละ 2 ใบ หาคู่คำศัพท์กับความหมายให้ครบ 6 คู่ ไม่จำกัดเวลา ยิ่งจบเร็วยิ่งได้คะแนนสูง เปิดผิดไม่หักคะแนน","time_limit_sec":150,"pairs":[{"id":"db","term":"ฐานข้อมูล (DB)","meaning":"ข้อมูลที่เกี่ยวข้องกัน เก็บไว้อย่างเป็นระบบ"},{"id":"dbms","term":"DBMS","meaning":"โปรแกรมที่ใช้สร้าง จัดการ และเข้าถึงฐานข้อมูล"},{"id":"red","term":"ความซ้ำซ้อน (Redundancy)","meaning":"ข้อมูลเดียวกันถูกเก็บไว้หลายที่"},{"id":"inc","term":"ความไม่สอดคล้อง (Inconsistency)","meaning":"ข้อมูลเรื่องเดียวกันแต่ละที่ไม่ตรงกัน"},{"id":"dba","term":"ผู้บริหารฐานข้อมูล (DBA)","meaning":"ผู้ดูแลระบบ กำหนดสิทธิ์ และสำรองข้อมูล"},{"id":"mysql","term":"MySQL","meaning":"ตัวอย่างโปรแกรม DBMS ที่นิยมใช้กับเว็บไซต์"}]}'::jsonb),
  ('memory-match', '{"title":"🃏 Memory Match","instructions":"เปิดไพ่ทีละ 2 ใบ หาคู่คำศัพท์กับความหมายให้ครบ 8 คู่ ไม่จำกัดเวลา ยิ่งจบเร็วยิ่งได้คะแนนสูง เปิดผิดไม่หักคะแนน","time_limit_sec":180,"pairs":[{"id":"data","term":"ข้อมูล (Data)","meaning":"ข้อเท็จจริงดิบที่ยังไม่ผ่านการประมวลผล"},{"id":"info","term":"สารสนเทศ (Information)","meaning":"ข้อมูลที่ประมวลผลแล้ว นำไปใช้ตัดสินใจได้"},{"id":"hw","term":"ฮาร์ดแวร์ (Hardware)","meaning":"ส่วนของคอมพิวเตอร์ที่จับต้องได้"},{"id":"sw","term":"ซอฟต์แวร์ (Software)","meaning":"ชุดคำสั่งที่สั่งให้ฮาร์ดแวร์ทำงาน"},{"id":"people","term":"บุคลากร (Peopleware)","meaning":"คนที่ใช้งานและดูแลระบบ"},{"id":"server","term":"เครื่องแม่ข่าย (Server)","meaning":"รับคำขอแล้วค้นข้อมูลส่งกลับไปให้"},{"id":"client","term":"เครื่องลูกข่าย (Client)","meaning":"เครื่องของผู้ใช้ที่ส่งคำขอไปขอข้อมูล"},{"id":"cloud","term":"คลาวด์ (Cloud)","meaning":"ใช้เครื่องแม่ข่ายของผู้ให้บริการผ่านอินเทอร์เน็ต"}]}'::jsonb),
  ('model-pick', '{"type":"pick","title":"🧭 Model Pick: เลือกโมเดลให้เหมาะกับงาน","instructions":"น้องดาต้ารับงานจากหลายร้านและหลายแอป อ่านสถานการณ์แล้วแตะโมเดลที่เหมาะที่สุด: 📋 ตาราง 🌲 ต้นไม้ 🕸️ เครือข่าย 🔗 กราฟ หรือ 📄 เอกสาร เลือกผิดหักครั้งละ 5 คะแนน และต้องเลือกให้ถูกจึงไปข้อต่อไป","time_limit_sec":600,"rounds":[{"title":"ด่าน 1: ตาราง หรือ เอกสาร","story":"ดูว่าข้อมูลทุกชิ้นมีช่องเหมือนกันหรือไม่ ถ้าเหมือนกันทุกชิ้นใช้ตาราง ถ้าแต่ละชิ้นมีช่องไม่เท่ากันใช้เอกสาร","models":["table","doc"],"cases":[{"text":"ทะเบียนนักเรียน ทุกคนมีรหัส ชื่อ และห้อง เหมือนกันทุกแถว","model":"table","why":"ช่องข้อมูลเหมือนกันทุกระเบียน เหมาะกับตาราง"},{"text":"รายละเอียดสินค้าในแอปซื้อของ โทรศัพท์มีช่องแรม แต่เสื้อมีช่องไซซ์","model":"doc","why":"แต่ละสินค้ามีช่องไม่เท่ากัน เหมาะกับเอกสาร"},{"text":"ใบเสร็จร้านค้า ทุกใบมีเลขที่ วันที่ และยอดเงิน เท่ากัน","model":"table","why":"ทุกใบมีช่องเหมือนกัน และต้องสรุปยอดเงินให้แม่น เหมาะกับตาราง"},{"text":"โพสต์ในแอปที่มีรูป แท็ก และคอมเมนต์ซ้อนอยู่ข้างใน แต่ละโพสต์ไม่เท่ากัน","model":"doc","why":"ข้อมูลซ้อนกันและไม่เท่ากัน เหมาะกับเอกสาร"},{"text":"คะแนนสอบของทั้งห้อง ต้องหาค่าเฉลี่ยและจัดอันดับ","model":"table","why":"ข้อมูลช่องเดียวกันทุกแถว นำมาคำนวณรวมได้ เหมาะกับตาราง"},{"text":"โปรไฟล์ผู้เล่นเกม บางคนมีของสะสมหลายชนิด บางคนไม่มีเลย","model":"doc","why":"ช่องข้อมูลของแต่ละคนไม่เท่ากัน เหมาะกับเอกสาร"}]},{"title":"ด่าน 2: กราฟ หรือ ตาราง","story":"ถ้าคำถามหลักคือ ใครเกี่ยวข้องกับใคร หรือไปถึงกันได้ทางไหน ให้นึกถึงกราฟ ถ้าเป็นรายการที่ช่องเหมือนกันใช้ตาราง","models":["graph","table"],"cases":[{"text":"แอปแนะนำ คนที่คุณอาจรู้จัก จากเพื่อนของเพื่อน","model":"graph","why":"ตามเส้นความสัมพันธ์ไป 2 ต่อ เหมาะกับกราฟ"},{"text":"สมุดบัญชีรายรับรายจ่าย ช่องเหมือนกันทุกแถว","model":"table","why":"เป็นรายการที่ช่องเหมือนกัน เหมาะกับตาราง"},{"text":"หาเส้นทางรถเมล์ที่ต้องต่อรถน้อยที่สุด","model":"graph","why":"หาทางสั้นที่สุดตามเส้น เหมาะกับกราฟ"},{"text":"รายชื่อสมาชิกชมรมพร้อมเบอร์ติดต่อ","model":"table","why":"เป็นรายการช่องเหมือนกัน เหมาะกับตาราง"},{"text":"ดูว่าสองคนรู้จักกันผ่านใครได้บ้าง","model":"graph","why":"ตามเส้นระหว่างสองจุด เหมาะกับกราฟ"},{"text":"แนะนำสินค้าจากคนที่ซื้อของคล้ายกับเรา","model":"graph","why":"ตามความสัมพันธ์ ลูกค้า ↔ สินค้า เหมาะกับกราฟ"}]},{"title":"ด่าน 3: ต้นไม้ เครือข่าย หรือ กราฟ","story":"ต้นไม้มีรากเดียว ลูกมีพ่อแม่ตัวเดียว · เครือข่ายให้ลูกมีพ่อแม่ได้หลายตัวในโครงสร้างที่วางไว้ล่วงหน้า · กราฟโยงเส้นอิสระและตามเส้นหลายชั้นได้","models":["tree","network","graph"],"cases":[{"text":"โฟลเดอร์ในมือถือ ไดรฟ์ → โฟลเดอร์ → ไฟล์","model":"tree","why":"เป็นชั้น มีรากเดียว ไฟล์อยู่ในโฟลเดอร์เดียว เหมาะกับต้นไม้"},{"text":"นักเรียนลงทะเบียนได้หลายวิชา และแต่ละวิชามีนักเรียนหลายคน ระบบวางโครงสร้างไว้ตายตัว","model":"network","why":"หลายต่อหลายในโครงสร้างที่วางไว้ล่วงหน้า เหมาะกับเครือข่าย"},{"text":"สังคมออนไลน์ที่ใครจะติดตามใครก็ได้ และต้องตามเส้นต่อกันหลายชั้นเพื่อหาคนรู้จักร่วม","model":"graph","why":"เส้นอิสระและตามต่อหลายชั้น เหมาะกับกราฟ"},{"text":"ผังองค์กร ผู้อำนวยการ → หัวหน้าฝ่าย → พนักงาน","model":"tree","why":"เป็นลำดับชั้น ลูกมีพ่อแม่ตัวเดียว เหมาะกับต้นไม้"},{"text":"หมวดสินค้า เสื้อผ้า → เสื้อ → เสื้อยืด","model":"tree","why":"หมวดซ้อนเป็นชั้นจากรากเดียว เหมาะกับต้นไม้"},{"text":"ชมรมกับสมาชิก สมาชิก 1 คนเข้าได้หลายชมรม ในระบบเก่าของโรงเรียนที่ผังตายตัว","model":"network","why":"หลายต่อหลายในผังตายตัว เหมาะกับเครือข่าย"}]},{"title":"ด่าน 4: ด่านกับดัก 🪤","story":"ระวังคำที่ฟังดูเหมือนอีกโมเดล ให้ดูว่างานต้องทำอะไรกับข้อมูลจริง ๆ ตอนนี้ตัวเลือกมีครบทั้ง 5 แบบ","models":["table","tree","network","graph","doc"],"cases":[{"text":"รายชื่อเพื่อนในห้อง 40 คน เก็บเลขที่ ชื่อ เบอร์ ทุกคนช่องเหมือนกัน ไม่ต้องตามความสัมพันธ์ใด ๆ","model":"table","why":"แม้มีคำว่าเพื่อน แต่เป็นรายการช่องเหมือนกัน เหมาะกับตาราง"},{"text":"ตารางสอนที่แต่ละคาบมีรายละเอียดต่างกันมาก บางคาบมีไฟล์แนบหลายชิ้น บางคาบไม่มี","model":"doc","why":"แม้มีคำว่าตาราง แต่ช่องไม่เท่ากัน เหมาะกับเอกสาร"},{"text":"สารบัญหนังสือ บท → หัวข้อ → หัวข้อย่อย","model":"tree","why":"เป็นชั้นจากรากเดียว เหมาะกับต้นไม้"},{"text":"ผังสถานีรถไฟฟ้าหลายสายที่ตัดกัน ต้องหาทางที่ผ่านสถานีน้อยที่สุด","model":"graph","why":"หาทางสั้นที่สุดตามเส้น เหมาะกับกราฟ"},{"text":"ข้อมูลหลายตารางเชื่อมกันด้วยรหัสสินค้า และค้นหาด้วยภาษา SQL","model":"table","why":"ตารางเชื่อมด้วยคีย์ เหมาะกับตาราง"},{"text":"กลุ่มในแอปที่ 1 คนอยู่ได้หลายกลุ่ม และ 1 กลุ่มมีหลายคน ระบบเก่าวางผังไว้ล่วงหน้า","model":"network","why":"หลายต่อหลายในผังตายตัว เหมาะกับเครือข่าย"}]},{"title":"ด่าน 5: ท้าทาย เลือกให้เหมาะที่สุด 🏆","story":"งานจริงต้องดูว่า สิ่งที่ระบบต้องทำบ่อยที่สุดคืออะไร แล้วเลือกโมเดลที่ตอบสิ่งนั้นได้ง่ายที่สุด","models":["table","tree","network","graph","doc"],"cases":[{"text":"แอปห้องสมุดที่ต้องคิดค่าปรับและออกรายงานยอดเงินที่แม่นยำทุกเดือน","model":"table","why":"ต้องคำนวณและสรุปข้อมูลช่องเหมือนกัน เหมาะกับตาราง"},{"text":"แอปแชตที่อยากแนะนำเพื่อนใหม่จากเพื่อนที่รู้จักร่วมกัน","model":"graph","why":"ตามเส้นเพื่อนของเพื่อน เหมาะกับกราฟ"},{"text":"ระบบจัดเก็บเอกสารโรงเรียน แฟ้ม → โฟลเดอร์ → ไฟล์ ค้นตามเส้นทางจากราก","model":"tree","why":"เป็นชั้นจากรากเดียว เหมาะกับต้นไม้"},{"text":"แอปขายของที่สินค้าแต่ละประเภทมีรายละเอียดต่างกัน และเพิ่มประเภทใหม่ทุกสัปดาห์","model":"doc","why":"ช่องไม่เท่ากันและเปลี่ยนบ่อย เหมาะกับเอกสาร"},{"text":"ระบบเดิมของโรงเรียนที่นักเรียนกับชมรมโยงหลายต่อหลาย โครงสร้างตายตัวและไม่เปลี่ยน","model":"network","why":"หลายต่อหลายในผังตายตัว เหมาะกับเครือข่าย"},{"text":"แอปท่องเที่ยวที่เก็บโพสต์ รูป และรีวิวซ้อนกัน แต่ละสถานที่มีช่องข้อมูลไม่เท่ากัน","model":"doc","why":"ข้อมูลซ้อนกันและไม่เท่ากัน เหมาะกับเอกสาร"}]}]}'::jsonb)
on conflict (game_key) do update set config = excluded.config, updated_at = now();
