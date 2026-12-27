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
