-- =============================================================
-- อัปเดต: รูปประจำตัวจริง (เลือกรูป ตัดรอบหน้า ครูอนุมัติ ใช้แทนตัวการ์ตูน)
-- = migrations/20261028000034_avatar_photos.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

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

commit;
