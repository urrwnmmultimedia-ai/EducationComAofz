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
