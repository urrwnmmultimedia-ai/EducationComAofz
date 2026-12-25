-- ม.3: ย้ายสอบกลางภาคมาคาบ 7 แล้วเลื่อนบทเรียนคาบ 7 เป็นต้นไปออกไป 1 คาบ (รันซ้ำได้)
-- ข้อมูลที่ผูกกับคาบ (บทเรียน งาน ข้อสอบ การปลดล็อก ความคืบหน้า) ย้ายตามด้วย on update cascade
do $mid$
declare
  v_mid int;
  v_i   int;
begin
  select session_no into v_mid from public.class_sessions where title like '%สอบกลางภาค%' order by session_no limit 1;
  if v_mid is null then
    raise exception 'ไม่พบคาบสอบกลางภาคเดิมของ ม.3';
  end if;
  if v_mid < 7 then
    raise exception 'คาบสอบกลางภาคอยู่ก่อนคาบ 7 ตรวจลำดับคาบก่อน';
  end if;
  if v_mid > 7 then
    update public.class_sessions set session_no = -1000000 where session_no = v_mid;
    for v_i in reverse v_mid - 1 .. 7 loop
      update public.class_sessions set session_no = v_i + 1 where session_no = v_i;
    end loop;
    update public.class_sessions set session_no = 7 where session_no = -1000000;
    -- ข้อสอบต้องเริ่มจากล็อก ครูเปิดเองตอนจะสอบ (ทำเฉพาะครั้งที่ย้ายคาบ รันซ้ำไม่ล็อกใหม่)
    delete from public.classroom_session_unlocks where session_no = 7;
  end if;
end
$mid$;

update public.class_sessions
set unit_id = null,
    title = 'สอบกลางภาค',
    summary = 'สอบกลางภาค ความรู้คาบ 1–6 จำนวน 50 ข้อ 4 ตัวเลือก',
    work_label = 'สอบกลางภาค (20 คะแนน)',
    game_slug = null,
    steps = '[{"key":"work","label":"สอบกลางภาค","minutes":120}]'::jsonb
where session_no = 7;

update public.lessons
set title = 'สอบกลางภาค',
    content_md = $md$
## ขอบเขตการสอบกลางภาค
ความรู้จากคาบ 1–6: IPO · 5G · รถยนต์ไฟฟ้า · โลจิสติกส์ · ข้าวมันไก่กับเทคโนโลยี · ปัจจัยที่ทำให้เทคโนโลยีเปลี่ยนแปลง
$md$
where session_no = 7;

-- ชุดสอบกลางภาค 30 ข้อแบบเดิม (ถูกแทนด้วยชุด 50 ข้อ): ยังไม่มีใครสอบ = ลบ · มีคนสอบแล้ว = ถอดออกจากคาบ
delete from public.exams e
where e.kind = 'midterm' and not exists (select 1 from public.exam_attempts a where a.exam_id = e.id);
update public.exams set session_no = null where kind = 'midterm';

update public.exams set title = 'Exit ticket คาบที่ ' || session_no
where kind = 'exit_ticket' and session_no is not null and title like 'Exit ticket คาบที่ %';

update public.assignment_keys k set session_no = a.session_no
from public.assignments a
where a.title = k.title and a.session_no is not null and k.session_no is distinct from a.session_no;
