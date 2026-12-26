import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, CircleX, ClipboardCheck } from 'lucide-react'
import type { Question } from '@/content/lesson'
import { GUARD_RULE, GuardedExam } from '@/features/examGuard/GuardedExam'
import { useExamGuard } from '@/features/examGuard/useExamGuard'
import { LeaveReport } from '@/features/examGuard/LeaveReport'
import type { Json } from '@/lib/database.types'
import { DbqMarkdown } from './DbqMarkdown'
import { QuestionInputs } from './QuestionCard'
import { initialDraft, isDraftComplete, type Draft } from './questionDraft'
import { submitQuiz, type QuizResult } from './dbqLessonApi'

// สอบท้ายคาบ: อ่านกติกา → ตอบทีละข้อ (ยังไม่ตรวจ) → ตรวจทาน → ส่งครั้งเดียว → ดูคะแนน + ถูก/ผิดรายข้อ
// คำตอบที่กำลังทำเก็บในเครื่อง (ปิดหน้าแล้วกลับมาทำต่อได้) · เฉลยไม่เคยมาถึงหน้าเว็บ

export type QuizContent = { title: string; intro?: string; questions: Question[] }

const primary =
  'tq-press min-h-12 rounded-2xl bg-action px-6 font-semibold text-white shadow-action hover:bg-brand-600 disabled:opacity-50 disabled:shadow-none'
const ghost =
  'tq-press min-h-12 rounded-2xl px-4 font-display text-dq-700 ring-2 ring-dq-200 hover:bg-dq-50 disabled:opacity-50 dark:text-dq-200 dark:ring-dq-700 dark:hover:bg-dq-800'

const draftKey = (no: number) => `dbq-quiz-${no}`

function loadDrafts(no: number, qs: Question[]): Record<string, Draft> {
  const base = Object.fromEntries(qs.map((q) => [q.id, initialDraft(q)]))
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey(no)) ?? '{}') as Record<string, Draft>
    for (const q of qs) {
      const d = saved[q.id]
      if (d && typeof d === 'object' && Object.keys(d)[0] === Object.keys(base[q.id]!)[0]) base[q.id] = d
    }
  } catch {
    // ไม่มีที่เก็บในเครื่อง = เริ่มใหม่
  }
  return base
}

// คะแนนเป็นวงแหวนค่อย ๆ เต็ม
export function ScoreRing({ score, max }: { score: number; max: number }) {
  const pct = max > 0 ? score / max : 0
  const tone = pct >= 0.8 ? 'text-mint-500' : pct >= 0.5 ? 'text-xp-500' : 'text-coral-400'
  return (
    <div className="relative mx-auto size-40" role="img" aria-label={`ได้ ${score} จาก ${max} คะแนน`}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r="50" fill="none" strokeWidth="12" className="stroke-dq-100 dark:stroke-dq-800" />
        <motion.circle
          cx="60"
          cy="60"
          r="50"
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          stroke="currentColor"
          className={tone}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: pct }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-display text-4xl text-dq-900 tabular-nums dark:text-white">
            {score}/{max}
          </p>
          <p className="text-sm text-slate-500 dark:text-dq-300">คะแนน</p>
        </div>
      </div>
    </div>
  )
}

function ResultView({ quiz, result }: { quiz: QuizContent; result: QuizResult }) {
  const pct = result.max > 0 ? result.score / result.max : 0
  return (
    <div className="space-y-5">
      <ScoreRing score={result.score} max={result.max} />
      <p className="text-center font-display text-xl text-dq-900 dark:text-white">
        {pct >= 0.8 ? '🏆 ยอดเยี่ยม! เข้าใจเรื่องนี้ดีมาก' : pct >= 0.5 ? '👍 ผ่านแล้ว ทบทวนข้อที่พลาดอีกนิด' : '💪 ลองทบทวนบทเรียนอีกรอบนะ'}
      </p>
      <p className="text-center text-base text-slate-600 dark:text-dq-300">คะแนนนี้เก็บเข้าหมวด “ทดสอบท้ายหน่วย” แล้ว · ครูจะเฉลยข้อที่พลาดในชั้นเรียน</p>
      <ol className="space-y-2">
        {quiz.questions.map((q, i) => {
          const ok = result.detail[q.id]
          return (
            <motion.li
              key={q.id}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.06 }}
              className={`flex items-start gap-3 rounded-2xl px-4 py-3 ${ok ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-rose-50 dark:bg-rose-950/40'}`}
            >
              {ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-mint-500" aria-label="ถูก" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-rose-600" aria-label="ผิด" />}
              <div className="min-w-0 text-base">
                <span className="font-display">ข้อ {i + 1}</span> <DbqMarkdown text={q.prompt} />
              </div>
            </motion.li>
          )
        })}
      </ol>
    </div>
  )
}

export function QuizExam({
  no,
  quiz,
  result: initialResult,
  preview,
  onSubmitted,
}: {
  no: number
  quiz: QuizContent
  result: QuizResult | null
  preview: boolean
  onSubmitted: (r: QuizResult) => void
}) {
  const qs = quiz.questions
  const [result, setResult] = useState<QuizResult | null>(initialResult)
  const [stage, setStage] = useState<'intro' | number | 'review'>('intro')
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => loadDrafts(no, qs))
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (result) return
    try {
      localStorage.setItem(draftKey(no), JSON.stringify(drafts))
    } catch {
      // เก็บในเครื่องไม่ได้ก็ทำต่อได้ตามปกติ
    }
  }, [drafts, no, result])

  const current = typeof stage === 'number' ? qs[stage] : undefined
  const answered = qs.filter((q) => isDraftComplete(q, drafts[q.id]!)).length
  const allAnswered = answered === qs.length

  const guard = useExamGuard({ examKey: `quiz-${no}`, tracked: !preview && !result, active: stage !== 'intro', onLimit: () => void send() })

  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await submitQuiz(no, Object.fromEntries(qs.map((q) => [q.id, (isDraftComplete(q, drafts[q.id]!) ? drafts[q.id] : {}) as Json])))
      guard.finish()
      setResult(r)
      onSubmitted(r)
      try {
        localStorage.removeItem(draftKey(no))
      } catch {
        // ไม่เป็นไร
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setBusy(false)
    }
  }

  if (result) return <ResultView quiz={quiz} result={result} />

  return (
    <GuardedExam guard={guard} busy={busy} error={error} onSubmitNow={() => void send()}>
    <div className="space-y-5">
      {preview && <LeaveReport examKey={`quiz-${no}`} course="dbquest_m5" />}
      {/* แถบข้อ: แตะไปข้อไหนก็ได้ จุดเขียว = ตอบแล้ว */}
      {stage !== 'intro' && (
        <nav aria-label="ข้อสอบ" className="flex flex-wrap items-center gap-1.5">
          {qs.map((q, i) => {
            const on = stage === i
            const ok = isDraftComplete(q, drafts[q.id]!)
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setStage(i)}
                aria-current={on ? 'step' : undefined}
                aria-label={`ข้อ ${i + 1}${ok ? ' ตอบแล้ว' : ''}`}
                className={`grid size-10 place-items-center rounded-full font-display transition ${
                  on ? 'tq-orb tq-glow scale-110' : ok ? 'bg-mint-400 text-white' : 'bg-white ring-2 ring-dq-200 dark:bg-dq-900 dark:ring-dq-700'
                }`}
              >
                {i + 1}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setStage('review')}
            aria-current={stage === 'review' ? 'step' : undefined}
            className={`ml-1 inline-flex min-h-10 items-center gap-1 rounded-full px-3 font-display ${stage === 'review' ? 'bg-action text-white' : 'ring-2 ring-dq-200 dark:ring-dq-700'}`}
          >
            <ClipboardCheck className="size-4" aria-hidden /> ตรวจทาน
          </button>
          <span className="ml-auto text-sm text-slate-500 dark:text-dq-300">
            ตอบแล้ว {answered}/{qs.length}
          </span>
        </nav>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={String(stage)}
          initial={{ opacity: 0, x: 28, rotateY: -8 }}
          animate={{ opacity: 1, x: 0, rotateY: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformPerspective: 1200 }}
          className="space-y-4"
        >
          {stage === 'intro' && (
            <div className="space-y-4">
              <div className="rounded-[1.5rem] bg-db-600 p-5 text-white sm:p-6">
                <p className="text-sm font-semibold text-db-100">สอบท้ายคาบ · เก็บคะแนน</p>
                <p className="mt-1 text-xl font-semibold leading-snug sm:text-2xl">{quiz.title}</p>
              </div>
              {quiz.intro && <DbqMarkdown text={quiz.intro} />}
              <ul className="grid gap-2 sm:grid-cols-3">
                <li className="rounded-2xl bg-dq-50 p-3 text-base dark:bg-dq-950">📝 {qs.length} ข้อ ข้อละ 1 คะแนน</li>
                <li className="rounded-2xl bg-dq-50 p-3 text-base dark:bg-dq-950">☝️ ส่งได้ครั้งเดียว ตรวจทานก่อนส่ง</li>
                <li className="rounded-2xl bg-dq-50 p-3 text-base dark:bg-dq-950">🔒 ระหว่างทำยังไม่บอกว่าถูกหรือผิด</li>
              </ul>
              <p className="rounded-2xl bg-rose-50 px-4 py-2 text-base font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">⚠️ {GUARD_RULE}</p>
              {preview && <p className="rounded-2xl bg-xp-300/40 px-4 py-2 text-base">โหมดครู: ส่งได้ ตรวจให้ดูคะแนน แต่ไม่บันทึก</p>}
              <button type="button" className={primary} onClick={() => {
                  if (!preview) guard.enterFullscreen()
                  setStage(0)
                }}
              >
                เริ่มทำข้อสอบ →
              </button>
            </div>
          )}

          {current && typeof stage === 'number' && (
            <div className="space-y-4 rounded-3xl bg-gradient-to-b from-white to-dq-50/70 p-4 ring-1 ring-dq-100 sm:p-5 dark:from-dq-900 dark:to-dq-950 dark:ring-dq-800">
              <p className="text-sm font-semibold text-action dark:text-dq-300">
                ข้อ {stage + 1} จาก {qs.length}
              </p>
              <div className="font-display text-lg text-dq-900 dark:text-white">
                <DbqMarkdown text={current.prompt} />
              </div>
              <QuestionInputs
                q={current}
                d={drafts[current.id]!}
                set={(d) => setDrafts((all) => ({ ...all, [current.id]: d }))}
                disabled={busy}
                verdict={null}
              />
              <div className="flex flex-wrap justify-between gap-3">
                <button type="button" className={ghost} disabled={stage === 0} onClick={() => setStage(stage - 1)}>
                  ← ข้อก่อนหน้า
                </button>
                <button type="button" className={primary} onClick={() => setStage(stage + 1 < qs.length ? stage + 1 : 'review')}>
                  {stage + 1 < qs.length ? 'ข้อถัดไป →' : 'ตรวจทานก่อนส่ง →'}
                </button>
              </div>
            </div>
          )}

          {stage === 'review' && (
            <div className="space-y-4">
              <p className="font-display text-lg text-dq-900 dark:text-white">ตรวจทานก่อนส่ง</p>
              <ol className="grid gap-2 sm:grid-cols-2">
                {qs.map((q, i) => {
                  const ok = isDraftComplete(q, drafts[q.id]!)
                  return (
                    <li key={q.id}>
                      <button
                        type="button"
                        onClick={() => setStage(i)}
                        className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left ${ok ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-amber-50 ring-2 ring-amber-300 dark:bg-amber-950/40'}`}
                      >
                        <span className="font-display">ข้อ {i + 1}</span>
                        <span className="text-sm">{ok ? '✓ ตอบแล้ว' : '⚠️ ยังไม่ได้ตอบ'}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
              <label className="flex items-center gap-2 text-base">
                <input type="checkbox" className="size-5 accent-[var(--color-action)]" checked={sure} onChange={(e) => setSure(e.target.checked)} />
                ตรวจทานแล้ว พร้อมส่ง (ส่งแล้วแก้ไม่ได้)
              </label>
              {!allAnswered && <p className="text-amber-800 dark:text-amber-200">ตอบให้ครบทุกข้อก่อนนะ (เหลือ {qs.length - answered} ข้อ)</p>}
              <button type="button" className={primary} disabled={!allAnswered || !sure || busy} onClick={() => void send()}>
                {busy ? 'กำลังส่ง…' : '📤 ส่งข้อสอบ'}
              </button>
              {error && (
                <p role="alert" className="text-rose-600 dark:text-rose-300">
                  {error}
                </p>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
    </GuardedExam>
  )
}
