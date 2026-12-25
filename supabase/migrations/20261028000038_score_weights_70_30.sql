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
