// สร้าง SQL เฉลยใบงาน ม.3 จาก supabase/m3_keys.json
//   → supabase/migrations/20261028000031_m3_answer_keys.sql และ supabase/updates/m3_answer_keys.sql (เนื้อหาเดียวกัน รันซ้ำได้)
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const { keys } = JSON.parse(readFileSync(join(root, 'supabase/m3_keys.json'), 'utf8'))
const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const json = (v) => (v == null ? 'null' : `${lit(JSON.stringify(v))}::jsonb`)

const values = keys
  .map((k) => `  (${k.session_no}, ${lit(k.title)}, ${lit(k.sample ?? null)}, ${json(k.rows ?? null)}, ${json(k.look_for ?? [])})`)
  .join(',\n')

const body = `-- =============================================================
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
${values}
on conflict (title) do update
  set session_no = excluded.session_no, sample = excluded.sample, sample_rows = excluded.sample_rows,
      look_for = excluded.look_for, updated_at = now();
`

writeFileSync(join(root, 'supabase/migrations/20261028000031_m3_answer_keys.sql'), body)
writeFileSync(
  join(root, 'supabase/updates/m3_answer_keys.sql'),
  `-- =============================================================
-- อัปเดต: เฉลยใบงาน ม.3 สำหรับครูตอนตรวจงาน
-- = migrations/20261028000031_m3_answer_keys.sql · รันใน SQL Editor (รันซ้ำได้)
-- =============================================================

begin;

${body}
commit;
`,
)
console.log(`m3 keys: ${keys.length} assignments`)
