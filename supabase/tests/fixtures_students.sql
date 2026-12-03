-- =============================================================
-- ห้อง ม.3/1 + นักเรียนตัวอย่าง 10001–10005 (เดิมอยู่ใน seed.sql) สำหรับ npm run test:db เท่านั้น (ฐานข้อมูลจำลอง PGlite)
-- ห้ามรันกับฐานข้อมูลจริง: ห้องจริงคือห้องที่ครูนำเข้ารายชื่อ (ม.3/1 กับ ม.5/1 ถูกลบออกแล้ว 2026-12-03)
-- =============================================================

insert into public.classrooms (name, sort_order, course) values
  ('ม.3/1', 1, 'design_m3')
on conflict (name) do nothing;

insert into public.students (student_code, prefix, first_name, last_name, nickname, classroom_id, number, avatar)
select v.code, v.prefix, v.first_name, v.last_name, v.nickname, c.id, v.number, v.avatar
from (values
  ('10001', 'เด็กชาย',  'ธนกร',    'ใจดี',     'ต้นกล้า', 'ม.3/1', 1,  'non'),
  ('10002', 'เด็กหญิง', 'พิมพ์ชนก', 'สายสุข',   'ใบเตย',  'ม.3/1', 2,  'namwan'),
  ('10003', 'เด็กชาย',  'ภูมิพัฒน์', 'รักเรียน',  'ภูมิ',    'ม.3/1', 3,  'non'),
  ('10004', 'เด็กหญิง', 'ณัฐธิดา',  'มีสุข',    'มายด์',  'ม.3/1', 4,  'namwan'),
  ('10005', 'เด็กชาย',  'กิตติพัศ',  'ศรีสว่าง',  'กิต',    'ม.3/1', 5,  'doctor')
) as v(code, prefix, first_name, last_name, nickname, classroom, number, avatar)
join public.classrooms c on c.name = v.classroom
on conflict (student_code) do nothing;
