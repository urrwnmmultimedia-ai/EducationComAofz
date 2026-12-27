import { useState } from 'react'
import { BookOpen, Lightbulb, NotebookPen, TriangleAlert } from 'lucide-react'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { course } from '@/content/course'
import { hasSessionContent, loadSessionContent, type Question, type SessionContent } from '@/content/lesson'
import { fetchMidterm } from '@/features/midterm/midtermApi'
import type { MidtermCourse } from '@/features/midterm/midtermModel'
import { useAsync } from '@/lib/useAsync'
import { input, PageHeader, panel } from './adminUi'
import { fetchAnswerKeys, type AnswerKeyItem } from './dbqAdminApi'

const LETTERS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ']
const TYPE_LABEL: Record<string, string> = { check: 'เช็กความเข้าใจ', practice: 'ฝึกปฏิบัติ', wrapup: 'ภารกิจปิดคาบ', worksheet: 'ใบงาน', game: 'เกม', quiz: 'ข้อสอบ', project: 'โครงงาน' }

const MIDTERMS: { value: MidtermCourse; label: string }[] = [
  { value: 'design_m3', label: 'สอบกลางภาค ม.3' },
  { value: 'dbquest_m5', label: 'สอบกลางภาค ม.5' },
]

// ที่เดียวสำหรับเฉลยของครู: สอบกลางภาคทั้ง ม.3 ม.5 และเฉลยรายคาบของ ม.5
export function DbqAdminKeys() {
  const lessons = course.sessions.filter((s) => hasSessionContent(s.no))
  const [pick, setPick] = useState<string>(MIDTERMS[0]!.value)
  const midterm = MIDTERMS.find((m) => m.value === pick)

  return (
    <div className="space-y-4">
      <PageHeader title="เฉลยทั้งหมด">
        <select className={`${input} min-w-0 max-w-full`} aria-label="เลือกชุดเฉลย" value={pick} onChange={(e) => setPick(e.target.value)}>
          <optgroup label="ข้อสอบกลางภาค">
            {MIDTERMS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="รายคาบ ม.5">
            {lessons.map((s) => (
              <option key={s.no} value={String(s.no)}>
                คาบ {s.no}: {s.title}
              </option>
            ))}
          </optgroup>
        </select>
      </PageHeader>
      <p className="flex items-center gap-1.5 text-sm text-slate-600"><TriangleAlert className="inline size-4 shrink-0 align-[-0.2em]" aria-hidden /> หน้านี้เปิดได้เฉพาะครู ระวังเปิดจอขณะฉายโปรเจกเตอร์</p>
      {midterm ? <MidtermKeys key={midterm.value} courseKey={midterm.value} /> : <SessionKeys key={pick} no={Number(pick)} />}
    </div>
  )
}

// เฉลยสอบกลางภาค (เซิร์ฟเวอร์ส่งให้บัญชีครูเท่านั้น) · ลำดับข้อ/ตัวเลือกตามต้นฉบับ
function MidtermKeys({ courseKey }: { courseKey: MidtermCourse }) {
  const res = useAsync(() => fetchMidterm(courseKey), [courseKey])
  if (res.status === 'loading') return <LoadingBlock />
  if (res.status === 'error') return <ErrorBlock message={res.error} onRetry={res.reload} />
  const { questions, answers } = res.data
  if (!answers) return <p className={`${panel} text-slate-500`}>ยังไม่มีเฉลยของชุดนี้ในฐานข้อมูล</p>
  return (
    <ol className="space-y-3">
      {questions.map((q, i) => {
        const a = answers[q.id] ?? -1
        return (
          <li key={q.id} className={`${panel} space-y-2`}>
            <p className="font-display text-dq-900">
              {i + 1}. {q.prompt}
            </p>
            <p className="rounded-xl bg-emerald-50 p-3 font-display text-emerald-900">
              ✓ {LETTERS[a]}. {q.choices[a]}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

function SessionKeys({ no }: { no: number }) {
  const res = useAsync(async () => {
    const [keys, content] = await Promise.all([fetchAnswerKeys(no), loadSessionContent(no)])
    return { keys, content }
  }, [no])

  if (res.status === 'loading') return <LoadingBlock />
  if (res.status === 'error') return <ErrorBlock message={res.error} onRetry={res.reload} />
  if (res.data.keys.length === 0) return <p className={`${panel} text-slate-500`}>ยังไม่มีเฉลยของคาบนี้ในฐานข้อมูล (รัน supabase/updates/dbquest_content.sql)</p>
  return (
    <ul className="space-y-3">
      {res.data.keys.map((k) => (
        <li key={k.item_id}>
          <KeyCard item={k} question={findQuestion(res.data.content, k.item_id)} />
        </li>
      ))}
    </ul>
  )
}

function findQuestion(c: SessionContent | null, id: string): Question | undefined {
  if (!c) return undefined
  return [...c.cards.map((x) => x.check), ...c.practice, ...(c.closing?.questions ?? [])].find((q) => q.id === id)
}

// แปลงเฉลย (รูปแบบเดียวกับที่เซิร์ฟเวอร์ตรวจ) เป็นข้อความที่ครูอ่านได้
export function describeAnswer(q: Question | undefined, answer: Record<string, unknown>): string[] {
  if (!q) return [JSON.stringify(answer)]
  const text = (list: { id: string; text: string }[], id: unknown) => list.find((x) => x.id === id)?.text ?? String(id)
  switch (q.type) {
    case 'mcq': {
      const i = Number(answer.choice)
      return [`${LETTERS[i] ?? i}. ${q.choices[i] ?? ''}`]
    }
    case 'multi':
      return (answer.choices as number[]).map((i) => `${LETTERS[i] ?? i}. ${q.choices[i] ?? ''}`)
    case 'fill':
      return [`รับคำตอบ: ${(answer.accept as string[]).join(' / ')}`]
    case 'order':
      return (answer.order as string[]).map((id, i) => `${i + 1}. ${text(q.items, id)}`)
    case 'match':
      return Object.entries(answer.pairs as Record<string, string>).map(([l, r]) => `${text(q.left, l)} → ${text(q.right, r)}`)
    case 'classify':
      return Object.entries(answer.pairs as Record<string, string>).map(([i, c]) => `${text(q.items, i)} → ${text(q.categories, c)}`)
  }
}

function KeyCard({ item, question }: { item: AnswerKeyItem; question?: Question }) {
  const sample = typeof item.answer.sample === 'string' ? item.answer.sample : null
  return (
    <article className={`${panel} space-y-2`}>
      <p className="text-xs text-slate-500">
        {TYPE_LABEL[item.item_type] ?? item.item_type} · <span className="font-mono">{item.item_id}</span>
      </p>
      {question && <p className="font-display text-dq-900">{question.prompt.replaceAll('**', '')}</p>}
      {item.grade_type === 'rubric' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <ul className="space-y-1 text-sm">
            {item.rubric?.map((r, i) => (
              <li key={i}>
                • {r.criterion} <span className="font-display">({r.points})</span>
              </li>
            ))}
          </ul>
          {sample && <p className="whitespace-pre-wrap rounded-xl bg-emerald-50 p-3 text-sm">{sample}</p>}
        </div>
      ) : (
        <ul className="rounded-xl bg-emerald-50 p-3 font-display text-emerald-900">
          {describeAnswer(question, item.answer).map((line, i) => (
            <li key={i}>✓ {line}</li>
          ))}
        </ul>
      )}
      {item.explanation && <p className="flex gap-1.5 text-sm"><BookOpen className="inline size-4 shrink-0 align-[-0.2em]" aria-hidden /> {item.explanation}</p>}
      {item.hint && <p className="flex gap-1.5 text-sm text-slate-600"><Lightbulb className="inline size-4 shrink-0 align-[-0.2em]" aria-hidden /> คำใบ้ที่นักเรียนเห็น: {item.hint}</p>}
      {item.teacher_notes && <p className="flex gap-1.5 text-sm text-amber-800"><NotebookPen className="inline size-4 shrink-0 align-[-0.2em]" aria-hidden /> {item.teacher_notes}</p>}
    </article>
  )
}
