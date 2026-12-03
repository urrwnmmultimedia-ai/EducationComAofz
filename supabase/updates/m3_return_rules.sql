-- อัปเดต ม.3: ส่งงานคืนให้แก้ต้องมีคอมเมนต์ และล้างคะแนน (= migrations/20261028000029_m3_return_rules.sql)
-- SQL Editor → วางทั้งไฟล์ → Run (รันซ้ำได้)
-- =============================================================

begin;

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

commit;

select pg_get_functiondef('public.grade_submission(uuid,numeric,text,text)'::regprocedure) like '%feedback_required%' as has_return_rules;
