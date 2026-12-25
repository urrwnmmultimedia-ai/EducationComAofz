// สร้างข้อสอบกลางภาค (คาบ 7) จาก supabase/midterm/m3.txt, m5.txt
//   supabase/seed_midterm.sql            <- ข้อสอบ+เฉลย (ติดตั้งใหม่)
//   supabase/updates/midterm_session7.sql <- ฐานข้อมูลที่ติดตั้งแล้ว: ตาราง/ฟังก์ชัน + ย้ายคาบ + ข้อสอบ (รันไฟล์เดียว)
// ใช้: node scripts/build-midterm.mjs (รันหลัง build-dbquest-seed.mjs)
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
const q = (s) => `'${String(s).replaceAll("'", "''")}'`

const hash = (s) => createHash('md5').update(s).digest('hex')

export function parsePaper(text, name) {
  const questions = []
  const answers = {}
  const sessions = {}
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const [session, prompt, ...items] = line.split('|')
    if (items.length !== 4) throw new Error(`${name} บรรทัด ${i + 1}: ต้องมีตัวเลือก 4 ข้อ`)
    if (new Set(items).size !== 4) throw new Error(`${name} บรรทัด ${i + 1}: ตัวเลือกซ้ำ`)
    const id = `q${String(questions.length + 1).padStart(2, '0')}`
    // สลับตัวเลือกแบบคงที่ (คำตอบถูกในไฟล์ต้นฉบับอยู่ตัวแรกเสมอ)
    const order = [0, 1, 2, 3].sort((a, b) => hash(`${name}:${prompt}:${a}`).localeCompare(hash(`${name}:${prompt}:${b}`)))
    questions.push({ id, prompt, choices: order.map((k) => items[k]) })
    answers[id] = order.indexOf(0)
    sessions[id] = Number(session)
  }
  if (questions.length !== 30) throw new Error(`${name}: มี ${questions.length} ข้อ (ต้อง 30)`)
  return { questions, answers, sessions }
}

const papers = [
  { course: 'design_m3', file: 'm3', title: 'สอบกลางภาค ม.3 (คาบ 1–6)' },
  { course: 'dbquest_m5', file: 'm5', title: 'สอบกลางภาค ม.5 (คาบ 1–6)' },
].map((p) => ({ ...p, ...parsePaper(read(`supabase/midterm/${p.file}.txt`), p.file) }))

const paperSql = `insert into public.midterm_papers (course, session_no, title, questions, answers) values
${papers.map((p) => `  (${q(p.course)}, 7, ${q(p.title)}, ${q(JSON.stringify(p.questions))}::jsonb, ${q(JSON.stringify(p.answers))}::jsonb)`).join(',\n')}
on conflict (course) do update
  set session_no = excluded.session_no, title = excluded.title, questions = excluded.questions,
      answers = excluded.answers, updated_at = now();
`

const warn = '-- ⚠️ มีเฉลยข้อสอบ ห้ามนำไปไว้ใน src/ หรือ public/'

writeFileSync(
  join(root, 'supabase/seed_midterm.sql'),
  `-- =============================================================
-- ข้อสอบกลางภาค (สร้างอัตโนมัติจาก scripts/build-midterm.mjs — ห้ามแก้ตรง) · รันซ้ำได้
${warn}
-- =============================================================

${paperSql}`,
)

// ชื่อคาบ ม.5 (7 = สอบกลางภาค, เดิม 7–11 เลื่อนเป็น 8–12) มาจาก course.json
const course = JSON.parse(read('src/content/units/course.json'))
const lessonsSql = `insert into public.dbq_lessons (session_no, unit_no, kind, title, is_unlocked_default) values
${course.sessions.map((s) => `  (${s.no}, ${s.unit ?? 'null'}, ${q(s.kind)}, ${q(s.title)}, ${s.no === 1})`).join(',\n')}
on conflict (session_no) do update
  set unit_no = excluded.unit_no, kind = excluded.kind, title = excluded.title;
`

writeFileSync(
  join(root, 'supabase/updates/midterm_session7.sql'),
  `-- =============================================================
-- คาบ 7 = สอบกลางภาค (ม.3 และ ม.5) สำหรับฐานข้อมูลที่ติดตั้งแล้ว
-- สร้างอัตโนมัติจาก scripts/build-midterm.mjs — SQL Editor → วางทั้งไฟล์ → Run (รันซ้ำได้)
${warn}
-- =============================================================

begin;

${read('supabase/migrations/20261028000037_midterm.sql')}
${read('supabase/midterm/renumber_m3.sql')}
${read('supabase/migrations/20261028000038_score_weights_70_30.sql')}
-- ม.5: ล็อกคาบ 7 ก่อน (เฉพาะครั้งแรกที่เปลี่ยนเป็นสอบกลางภาค) ครูเปิดเองตอนจะสอบ
delete from public.dbq_classroom_unlocks u
where u.session_no = 7 and exists (select 1 from public.dbq_lessons l where l.session_no = 7 and l.kind <> 'midterm');

-- ม.5: ชื่อ/ชนิดคาบใหม่
${lessonsSql}
${paperSql}
commit;
`,
)
console.log(`midterm: ${papers.map((p) => `${p.file} ${p.questions.length} ข้อ`).join(' · ')}`)
