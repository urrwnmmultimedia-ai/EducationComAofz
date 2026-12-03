-- =============================================================
-- ห้อง ม.5/1 + นักเรียนทดลอง 33333, 55555, 55501–55504 (เดิมอยู่ใน seed_dbquest.sql) สำหรับ npm run test:db เท่านั้น (ฐานข้อมูลจำลอง PGlite)
-- ห้ามรันกับฐานข้อมูลจริง: ห้องจริงคือห้องที่ครูนำเข้ารายชื่อ (ม.3/1 กับ ม.5/1 ถูกลบออกแล้ว 2026-12-03)
-- =============================================================

insert into public.classrooms (name, sort_order, course) values
  ('ม.3/1', 1, 'design_m3'),
  ('ม.5/1', 51, 'dbquest_m5')
on conflict (name) do nothing;

insert into public.students (student_code, prefix, first_name, last_name, nickname, classroom_id, number, avatar)
select v.code, v.prefix, v.first_name, v.last_name, v.nickname, c.id, v.number, v.avatar
from (values
  ('33333', 'เด็กชาย',  'ทดลอง',   'ม.สาม',    'สาม',    'ม.3/1', 99, 'non'),
  ('55555', 'นาย',     'ทดลอง',   'ม.ห้า',     'ห้า',     'ม.5/1', 1,  'robot'),
  ('55501', 'นางสาว',  'ศศิธร',    'ข้อมูลดี',  'ดาว',    'ม.5/1', 2,  'namwan'),
  ('55502', 'นาย',     'ปัณณวัฒน์', 'คีย์หลัก',  'ปัณ',    'ม.5/1', 3,  'non'),
  ('55503', 'นางสาว',  'ชนิดา',    'ตารางงาม', 'มิ้นท์',   'ม.5/1', 4,  'cat'),
  ('55504', 'นาย',     'ธีรภัทร์',  'คิวรี',     'ธีร์',    'ม.5/1', 5,  'owl')
) as v(code, prefix, first_name, last_name, nickname, classroom, number, avatar)
join public.classrooms c on c.name = v.classroom
on conflict (student_code) do nothing;
