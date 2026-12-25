import { useCallback, useMemo, useRef, useState } from 'react'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { scoreEvolutionOf, type ScoreStage } from '@/components/evolution/scoreEvolution'
import { useAsync } from '@/lib/useAsync'
import { fetchMidterm, resetMidterm, submitMidterm, type MidtermScore, type MidtermState } from './midtermApi'
import { pointsOf, powerOf, shownPaper, type MidtermCourse, type ShownQuestion } from './midtermModel'
import { PowerScene, type CharacterArt } from './PowerScene'

// สอบกลางภาค: ตอบทีละข้อ → ส่งครั้งเดียว → ฉากมอบพลังตามคะแนน (ไม่เฉลย ไม่บอกข้อถูกผิด)

export type Character = {
  art: CharacterArt
  stages: ScoreStage[]
  // evo = คะแนนวิวัฒนาการปัจจุบัน 0–100 (รวมกลางภาคแล้ว) · full = คะแนนเต็มกลางภาคในคะแนนรวม
  loadScore: () => Promise<{ evo: number; full: number }>
  // ใช้เมื่อครูดูตัวอย่าง หรือโหลดคะแนนไม่สำเร็จ
  full: number
}

const card = 'rounded-3xl bg-white p-5 shadow-raise ring-1 ring-brand-100 sm:p-7 dark:bg-slate-900 dark:ring-slate-700'
const primary = 'tq-press min-h-12 rounded-2xl bg-action px-6 font-semibold text-white shadow-action hover:bg-brand-600 disabled:opacity-50 disabled:shadow-none'
const ghost = 'tq-press min-h-12 rounded-2xl px-4 font-semibold text-action-strong ring-2 ring-brand-200 hover:bg-brand-50 disabled:opacity-40 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800'
const LETTERS = ['ก', 'ข', 'ค', 'ง']

function readDraft(key: string): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}') as unknown
    if (v && typeof v === 'object') return v as Record<string, number>
  } catch {
    // ไม่มีที่เก็บในเครื่อง = เริ่มใหม่
  }
  return {}
}

export function MidtermExam({ course, studentId, character }: { course: MidtermCourse; studentId: string | null; character: Character }) {
  const state = useAsync(() => fetchMidterm(course), [course, studentId])
  if (state.status === 'loading') return <LoadingBlock label="กำลังเปิดข้อสอบ…" />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  return <MidtermFlow course={course} studentId={studentId} character={character} data={state.data} reload={state.reload} />
}

function MidtermFlow({
  course,
  studentId,
  character,
  data,
  reload,
}: {
  course: MidtermCourse
  studentId: string | null
  character: Character
  data: MidtermState
  reload: () => void
}) {
  const [result, setResult] = useState<MidtermScore | null>(data.result)
  // เพิ่งส่ง = เล่นฉากทันที
  const [fresh, setFresh] = useState(false)
  const [round, setRound] = useState(0)

  if (result)
    return (
      <ResultPanel
        result={result}
        character={character}
        autoPlay={fresh}
        preview={data.preview}
        onRetry={
          data.preview
            ? () => {
                setResult(null)
                setRound((r) => r + 1)
              }
            : undefined
        }
      />
    )

  return (
    <div className="space-y-5">
      {data.preview && data.results && <TeacherResults results={data.results} onReset={reload} />}
      {data.preview && data.answers && <TeacherKey questions={data.questions} answers={data.answers} />}
      <Paper
        key={round}
        course={course}
        studentId={data.preview ? null : studentId}
        title={data.title}
        questions={shownPaper(data.questions, data.preview ? '' : (studentId ?? ''))}
        onDone={(r) => {
          setFresh(true)
          setResult(r)
          scrollTo({ top: 0 })
        }}
      />
    </div>
  )
}

function Paper({
  course,
  studentId,
  title,
  questions,
  onDone,
}: {
  course: MidtermCourse
  studentId: string | null
  title: string
  questions: ShownQuestion[]
  onDone: (r: MidtermScore) => void
}) {
  const draftKey = studentId ? `midterm-${course}-${studentId}` : ''
  const [answers, setAnswers] = useState<Record<string, number>>(() => (draftKey ? readDraft(draftKey) : {}))
  const [started, setStarted] = useState(() => Object.keys(answers).length > 0)
  const [index, setIndex] = useState(() => Math.max(0, questions.findIndex((q) => answers[q.id] === undefined)))
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const advance = useRef<ReturnType<typeof setTimeout>>(undefined)
  const q = questions[index]
  const answered = questions.filter((x) => answers[x.id] !== undefined).length
  const left = questions.length - answered

  if (!q) return <ErrorBlock message="ชุดนี้ยังไม่มีข้อสอบ" />

  if (!started)
    return (
      <section className={card}>
        <p className="font-semibold text-action">คาบที่ 7</p>
        <h2 className="text-2xl text-ink dark:text-white">{title}</h2>
        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-base text-ink-2 dark:text-slate-300">
          <li>{questions.length} ข้อ ปรนัย 4 ตัวเลือก ความรู้จากคาบ 1–6</li>
          <li>ส่งได้ครั้งเดียว เปลี่ยนคำตอบได้จนกว่าจะกดส่ง</li>
          <li>ส่งแล้วจะเห็นคะแนน แต่ไม่มีเฉลย</li>
          <li>คะแนนจะกลายเป็น “พลัง” มอบให้ตัวละครของเรา ⚡</li>
        </ul>
        <button type="button" className={`${primary} mt-5`} onClick={() => setStarted(true)}>
          เริ่มทำข้อสอบ
        </button>
      </section>
    )

  const go = (i: number) => {
    clearTimeout(advance.current)
    setConfirming(false)
    setIndex(Math.max(0, Math.min(questions.length - 1, i)))
  }

  const pick = (choice: number) => {
    const next = { ...answers, [q.id]: choice }
    setAnswers(next)
    if (draftKey) {
      try {
        localStorage.setItem(draftKey, JSON.stringify(next))
      } catch {
        // เก็บไม่ได้ก็ทำต่อได้ตามปกติ
      }
    }
    clearTimeout(advance.current)
    if (index < questions.length - 1) advance.current = setTimeout(() => setIndex(index + 1), 350)
    else setConfirming(true)
  }

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await submitMidterm(course, answers)
      if (draftKey) localStorage.removeItem(draftKey)
      onDone(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง')
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="sticky top-14 z-10 flex items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-md ring-1 ring-brand-100 backdrop-blur dark:bg-slate-900/95 dark:ring-slate-700">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface dark:bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-action to-gold-400 transition-[width] duration-300" style={{ width: `${(answered / questions.length) * 100}%` }} />
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink-2 dark:text-slate-300">
          ข้อ {index + 1}/{questions.length} · ตอบแล้ว {answered}
        </span>
      </header>

      <section key={q.id} className={`tq-verdict ${card} space-y-4`}>
        <p className="text-lg font-semibold leading-relaxed text-ink dark:text-white">
          {index + 1}. {q.prompt}
        </p>
        <div role="radiogroup" aria-label="ตัวเลือก" className="grid gap-3">
          {q.choices.map((c, i) => {
            const on = answers[q.id] === c.index
            return (
              <button
                key={c.index}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={busy}
                onClick={() => pick(c.index)}
                className={`tq-press flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 text-left text-base ring-2 ${
                  on ? 'bg-action-soft ring-action dark:bg-action/25' : 'ring-brand-100 hover:bg-brand-50 dark:ring-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-full font-bold ${on ? 'bg-action text-white' : 'bg-surface text-ink-2 dark:bg-slate-800 dark:text-slate-300'}`}>{LETTERS[i]}</span>
                <span className="text-ink dark:text-white">{c.text}</span>
              </button>
            )
          })}
        </div>
        <div className="flex justify-between gap-3">
          <button type="button" className={ghost} disabled={index === 0} onClick={() => go(index - 1)}>
            ← ข้อก่อน
          </button>
          <button type="button" className={ghost} disabled={index === questions.length - 1} onClick={() => go(index + 1)}>
            ข้อถัดไป →
          </button>
        </div>
      </section>

      <nav aria-label="เลือกข้อ" className="flex flex-wrap gap-1.5">
        {questions.map((x, i) => (
          <button
            key={x.id}
            type="button"
            onClick={() => go(i)}
            aria-current={i === index ? 'step' : undefined}
            aria-label={`ข้อ ${i + 1}${answers[x.id] === undefined ? ' ยังไม่ตอบ' : ' ตอบแล้ว'}`}
            className={`tq-press size-9 rounded-xl text-sm font-semibold tabular-nums ${
              i === index
                ? 'bg-action text-white'
                : answers[x.id] !== undefined
                  ? 'bg-brand-100 text-brand-800 dark:bg-slate-700 dark:text-white'
                  : 'bg-white text-slate-500 ring-1 ring-brand-100 dark:bg-slate-900 dark:ring-slate-700'
            }`}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      {confirming ? (
        <section className={card} role="alertdialog" aria-label="ยืนยันส่งข้อสอบ">
          <p className="text-lg font-semibold text-ink dark:text-white">ส่งข้อสอบเลยไหม?</p>
          <p className="text-base text-ink-2 dark:text-slate-300">
            {left > 0 && <span className="font-semibold text-rose-600">ยังไม่ได้ตอบ {left} ข้อ (ข้อที่ว่างไม่ได้คะแนน) · </span>}
            ส่งแล้วแก้ไขไม่ได้
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={busy} onClick={() => void submit()}>
              {busy ? 'กำลังส่ง…' : 'ยืนยันส่ง'}
            </button>
            <button type="button" className={ghost} disabled={busy} onClick={() => setConfirming(false)}>
              กลับไปตรวจคำตอบ
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-rose-600">
              {error}
            </p>
          )}
        </section>
      ) : (
        <button type="button" className={`${primary} self-center`} onClick={() => setConfirming(true)}>
          ส่งข้อสอบ
        </button>
      )}
    </div>
  )
}

function ResultPanel({
  result,
  character,
  autoPlay,
  preview,
  onRetry,
}: {
  result: MidtermScore
  character: Character
  autoPlay: boolean
  preview: boolean
  onRetry?: () => void
}) {
  const power = useMemo(() => powerOf(result.score, result.max), [result.score, result.max])
  const [playing, setPlaying] = useState(autoPlay)
  const close = useCallback(() => setPlaying(false), [])
  // ครูดูตัวอย่าง: ใช้คะแนนสอบเป็นคะแนนวิวัฒนาการสมมติ · โหลดไม่สำเร็จก็ใช้แบบเดียวกัน
  const evo = useAsync(async () => {
    const fallback = { evo: power.percent, full: character.full }
    return preview ? fallback : character.loadScore().catch(() => fallback)
  }, [preview, power.percent])
  if (evo.status === 'loading') return <LoadingBlock label="กำลังเตรียมมอบพลัง…" />
  const mine = evo.status === 'success' ? evo.data : { evo: power.percent, full: character.full }
  const e = scoreEvolutionOf(mine.evo, character.stages)
  const points = pointsOf(result.score, result.max, mine.full)
  // ร่างก่อนสอบ = คะแนนตอนนี้หักคะแนนกลางภาคที่เพิ่งได้ · ข้ามเกณฑ์ = เปลี่ยนร่างในฉาก
  const old = scoreEvolutionOf(Math.max(0, mine.evo - points), character.stages)
  const from = old.index < e.index ? { stage: old.index, name: old.stage.name } : null
  const [c1, c2] = power.tier.colors
  const Art = character.art

  return (
    <section className="flex flex-col items-center gap-3 overflow-hidden rounded-3xl bg-[#0b1023] p-6 text-center text-white shadow-lg">
      <p className="text-white/70">ส่งข้อสอบกลางภาคแล้ว{preview && ' (โหมดครู ไม่บันทึกผล)'}</p>
      <div className="relative grid size-56 place-items-center">
        <span aria-hidden className="absolute size-28 animate-pulse rounded-full" style={{ transform: `scale(${power.aura})`, background: `radial-gradient(circle, ${c2}dd 0%, ${c1}88 45%, transparent 70%)` }} />
        <span className="relative" style={{ filter: `drop-shadow(0 0 ${6 + power.level * 6}px ${c2})` }}>
          <Art stage={e.index} className="size-32" title={e.stage.name} />
        </span>
      </div>
      <p className="text-lg text-white/85">
        ตอบถูก <span className="font-semibold tabular-nums">{result.score}</span> จาก {result.max} ข้อ
      </p>
      <p className="font-display text-5xl tabular-nums">
        +{points}
        <span className="text-2xl text-white/60"> / {mine.full} คะแนน</span>
      </p>
      <p className="font-display text-2xl" style={{ color: c2 }}>
        ⚡ {power.tier.name}
      </p>
      <p className="max-w-md text-white/85">{power.tier.line}</p>
      {from && (
        <p className="font-semibold">
          ✨ เปลี่ยนร่าง: {from.name} → {e.stage.name}
        </p>
      )}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button type="button" className="tq-press min-h-12 rounded-2xl bg-white px-6 font-semibold text-slate-900" onClick={() => setPlaying(true)}>
          ▶ ดูฉากมอบพลัง
        </button>
        {onRetry && (
          <button type="button" className="tq-press min-h-12 rounded-2xl px-4 font-semibold ring-2 ring-white/40" onClick={onRetry}>
            ลองทำใหม่
          </button>
        )}
      </div>
      {playing && <PowerScene power={power} score={result.score} max={result.max} points={points} full={mine.full} art={Art} stage={e.index} stageName={e.stage.name} from={from} onClose={close} />}
    </section>
  )
}

// ปิดไว้ก่อนเสมอ กันเผลอฉายขึ้นจอให้นักเรียนเห็น · เลขข้อตรงกับโหมดครู
function TeacherKey({ questions, answers }: { questions: MidtermState['questions']; answers: Record<string, number> }) {
  return (
    <details className={card}>
      <summary className="cursor-pointer font-semibold text-ink dark:text-white">🔑 เฉลยข้อสอบ {questions.length} ข้อ (เฉพาะครู · ระวังอย่าเปิดขณะฉายจอ)</summary>
      <ol className="mt-3 divide-y divide-brand-100 dark:divide-slate-700">
        {questions.map((q, i) => {
          const a = answers[q.id] ?? -1
          return (
            <li key={q.id} className="py-3">
              <p className="font-semibold text-ink dark:text-white">
                {i + 1}. {q.prompt}
              </p>
              <p className="mt-1 text-emerald-700 dark:text-emerald-400">
                เฉลย {LETTERS[a]}. {q.choices[a]}
              </p>
            </li>
          )
        })}
      </ol>
    </details>
  )
}

function TeacherResults({ results, onReset }: { results: NonNullable<MidtermState['results']>; onReset: () => void }) {
  const [asking, setAsking] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reset = async (id: string) => {
    setError(null)
    try {
      await resetMidterm(id)
      setAsking(null)
      onReset()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'รีเซ็ตไม่สำเร็จ')
    }
  }
  return (
    <details className={card}>
      <summary className="cursor-pointer font-semibold text-ink dark:text-white">โหมดครู: ผลสอบนักเรียน ({results.length} คน) · ข้อสอบด้านล่างลองทำได้ ไม่บันทึก</summary>
      {results.length === 0 ? (
        <p className="mt-3 text-ink-2 dark:text-slate-300">ยังไม่มีนักเรียนส่งข้อสอบ</p>
      ) : (
        <ul className="mt-3 divide-y divide-brand-100 dark:divide-slate-700">
          {results.map((r) => (
            <li key={r.student_id} className="flex flex-wrap items-center gap-2 py-2 text-ink dark:text-white">
              <span className="min-w-0 flex-1">
                {r.room}
                {r.number != null && ` เลขที่ ${r.number}`} · {r.name}
              </span>
              <span className="font-semibold tabular-nums">
                {r.score}/{r.max}
              </span>
              {asking === r.student_id ? (
                <>
                  <button type="button" className="min-h-10 rounded-xl bg-rose-600 px-3 text-sm font-semibold text-white" onClick={() => void reset(r.student_id)}>
                    ยืนยันลบคะแนน ให้สอบใหม่
                  </button>
                  <button type="button" className="min-h-10 px-2 text-sm" onClick={() => setAsking(null)}>
                    ยกเลิก
                  </button>
                </>
              ) : (
                <button type="button" className="min-h-10 rounded-xl px-3 text-sm ring-1 ring-brand-200 dark:ring-slate-700" onClick={() => setAsking(r.student_id)}>
                  ให้สอบใหม่
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-rose-600">{error}</p>}
    </details>
  )
}
