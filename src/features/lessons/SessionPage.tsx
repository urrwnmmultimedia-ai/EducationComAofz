import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { motion } from 'framer-motion'
import { BookOpen, Flame, Gamepad2, PencilLine, Sparkles, Star, Target, Ticket, type LucideIcon } from 'lucide-react'
import { StepJourney } from '@/components/StepJourney'
import { useAuth } from '@/app/AuthContext'
import { Button } from '@/components/Button'
import { NamWan, Non } from '@/components/characters/Characters'
import { EmptyBlock, ErrorBlock, LoadingBlock, ProgressBar } from '@/components/StatusViews'
import type { AssignmentRow, ExamRow } from '@/lib/database.types'
import { GameView } from '@/features/games/GamePlayPage'
import { AssignmentView } from '@/features/assignments/AssignmentPage'
import { ExamView } from '@/features/exams/ExamPage'
import { LessonCards } from './LessonCards'
import { Markdown } from './Markdown'
import { composeGuess, GAME_PASS_SCORE, warmupQuestions, type SessionStep, type StepKey, type WarmupQuestion } from './sessionSteps'
import { useSessionPage } from './useSessionPage'
import { BUDDY_FROM_SESSION } from '@/components/evolution/buddyLines'
import { EvoBuddyM3 } from '@/features/student/EvoBuddyM3'
import { M3KruGate } from '@/components/kruScene/M3KruGate'
import { WARMUP_ACTIVITIES } from './warmupActivities'
import { MidtermM3 } from '@/features/student/MidtermM3'
import { MIDTERM_SESSION } from '@/features/midterm/midtermModel'

const STEP_ICON: Record<StepKey, LucideIcon> = {
  warmup: Flame,
  content: BookOpen,
  game: Gamepad2,
  work: PencilLine,
  exit: Ticket,
  summary: Star,
}

export function SessionPage() {
  const params = useParams()
  const sessionNo = Number(params.no)
  const { identity } = useAuth()
  const isStudent = identity.role === 'student'
  const { detail, steps, completed, setCompleted, savingStep, saveError, completeStep, work, markSent } = useSessionPage(
    sessionNo,
    isStudent,
    identity.student?.id ?? null,
  )
  const [search] = useSearchParams()
  const location = useLocation()
  // ?step=work เปิดขั้นนั้น · ?after=game เปิดขั้นถัดจากเกม (กลับมาจากเกม/งาน/ข้อสอบ)
  // ขั้นที่กดเลือกเองใช้ได้เฉพาะ URL เดิม — กลับมาด้วยลิงก์ ?after= ใหม่ ให้ URL เป็นตัวกำหนด
  const [pickedAt, setPickedAt] = useState<{ loc: string; step: StepKey } | null>(null)
  const picked = pickedAt?.loc === location.key ? pickedAt.step : null
  const [guess, setGuess] = useGuess(sessionNo)
  const [answers, setAnswers] = useStoredAnswers(sessionNo)
  // เล่นเกมผ่านในหน้าคาบ: รอให้เห็นผลสักครู่แล้วไปขั้นถัดไปเอง
  const [gamePassed, setGamePassed] = useState(false)

  if (!Number.isInteger(sessionNo) || sessionNo < 1) return <ErrorBlock message="ไม่พบคาบเรียนนี้" />
  if (detail.status === 'loading') return <LoadingBlock label="กำลังเปิดคาบเรียน…" />
  if (detail.status === 'error') return <ErrorBlock message={detail.error} onRetry={detail.reload} />
  if (!detail.data) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-white p-8 text-center ring-1 ring-brand-100">
        <span className="text-5xl" aria-hidden>
          🔒
        </span>
        <h1 className="text-xl text-brand-900">คาบที่ {sessionNo} ยังไม่เปิด</h1>
        <p className="text-slate-600">รอครูปลดล็อกคาบนี้ในชั่วโมงเรียนนะ</p>
        <Link to="/home" className="font-display text-brand-700 underline">
          กลับหน้าหลัก
        </Link>
      </div>
    )
  }

  const { session, lessons, assignments, exams, unit } = detail.data
  // คาบสอบกลางภาค: หน้าเดียวคือข้อสอบ ไม่มีขั้นตอนในคาบ
  if (session.session_no === MIDTERM_SESSION) return <MidtermM3 />
  const after = search.get('after')
  const afterIdx = after ? steps.findIndex((s) => s.key === after) : -1
  const wanted = picked ?? (search.get('step') as StepKey | null) ?? (afterIdx >= 0 ? steps[Math.min(afterIdx + 1, steps.length - 1)]?.key : undefined)
  const firstOpen = steps.find((s) => !completed.includes(s.key))?.key
  // นักเรียนต้องผ่านทีละขั้น: ไปได้ถึงขั้นแรกที่ยังไม่ผ่านเท่านั้น (ครูดูตัวอย่างได้ทุกขั้น)
  const openIdx = firstOpen ? steps.findIndex((s) => s.key === firstOpen) : steps.length - 1
  const reachable = (key: string) => !isStudent || steps.findIndex((s) => s.key === key) <= openIdx
  const locked = new Set(steps.filter((s) => !reachable(s.key)).map((s) => s.key))
  const target = wanted && reachable(wanted) ? wanted : firstOpen
  const current = steps.find((s) => s.key === target) ?? steps[0]
  const doneCount = steps.filter((s) => completed.includes(s.key)).length
  const percent = steps.length ? Math.round((doneCount / steps.length) * 100) : 0
  const currentIdx = current ? steps.indexOf(current) : -1
  const next = steps[currentIdx + 1]
  const currentDone = !!current && completed.includes(current.key)
  const examsInWork = !steps.some((x) => x.key === 'exit')
  const examsSent = !!work && exams.every((e) => work.examsDone.includes(e.id))
  const needsAnswer = !!(current?.question || current?.items?.length)
  // คาบแบบใหม่ (ครูตั้งช่องไกด์คำตอบ หรือเปิดคาบด้วยกิจกรรม): ทุกขั้นอยู่ในเวทีมีมิติ และเกมเริ่มเองต่อจากบทเรียน
  const deluxe = steps.some((s) => !!s.guide?.length || !!(s.activity && WARMUP_ACTIVITIES[s.activity]))
  // ขั้นที่ทำครบแล้วผ่านเอง ไม่มีปุ่มไปขั้นถัดไป: ส่งงาน/ข้อสอบครบ หรือขั้นที่ไม่มีอะไรให้ทำ
  // (ตอบคำถามเปิดคาบ อ่านการ์ดครบ และจบคาบ มีปุ่มของขั้นนั้นเอง · เกมผ่านเมื่อได้คะแนนถึงเกณฑ์)
  const autoReady: Record<StepKey, boolean> = {
    warmup: !needsAnswer,
    content: lessons.length === 0,
    game: !session.game_slug,
    work: !!work && assignments.every((a) => a.type === 'score_only' || work.submitted.includes(a.id)) && (!examsInWork || examsSent),
    exit: examsSent,
    summary: false,
  }
  const autoFinish = !!current && !currentDone && autoReady[current.key]
  const hint: Partial<Record<StepKey, string>> = {
    game: `เล่นเกมให้ได้อย่างน้อย ${GAME_PASS_SCORE} คะแนน จะไปขั้นถัดไปให้เอง`,
    work: work ? 'ส่งงานในขั้นนี้ให้ครบ จะไปขั้นถัดไปให้เอง' : 'กำลังตรวจสถานะการส่งงาน…',
    exit: work ? 'ทำ Exit ticket และส่งให้ครบ จะไปขั้นถัดไปให้เอง' : 'กำลังตรวจสถานะการส่ง…',
  }
  const currentHint = current && !currentDone && !autoFinish ? hint[current.key] : undefined

  const setActive = (step: StepKey) => {
    if (!reachable(step)) return
    setPickedAt({ loc: location.key, step })
    scrollTo({ top: 0, behavior: 'smooth' })
  }
  // ทำขั้นนี้เสร็จ (นักเรียนบันทึกผล ครูนับในหน้านี้เท่านั้น) แล้วไปขั้นถัดไป
  const finishCurrent = async () => {
    if (!current) return
    if (!currentDone) await completeStep(current.key)
    if (next) setPickedAt({ loc: location.key, step: next.key })
    scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="flex flex-col gap-5">
      <nav className="text-sm text-slate-500">
        <Link to="/lessons" className="hover:text-brand-700">
          บทเรียน
        </Link>
        {unit && (
          <>
            {' / '}
            <Link to={`/units/${unit.no}`} className="hover:text-brand-700">
              หน่วยที่ {unit.no}
            </Link>
          </>
        )}
        {' / '}คาบที่ {session.session_no}
      </nav>

      <header className="rounded-3xl bg-gradient-to-br from-brand-600 to-brand-700 p-5 text-white shadow-lg sm:p-6">
        <p className="text-sm text-brand-100">
          คาบที่ {session.session_no}
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl">{session.title}</h1>
        {session.summary && <p className="mt-2 text-brand-100">{session.summary}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <ProgressBar value={percent} className="w-40 bg-white/20" />
          <span>
            ทำแล้ว {doneCount}/{steps.length} ขั้น
          </span>
        </div>
      </header>

      <StepJourney
        label="ขั้นตอนในคาบ"
        steps={steps.map((s) => ({ key: s.key, label: s.label, icon: STEP_ICON[s.key] }))}
        current={current?.key ?? ''}
        done={new Set(completed)}
        locked={locked}
        onSelect={(k) => setActive(k as StepKey)}
      />

      {!isStudent && (
        <p className="rounded-2xl bg-sun-300/40 px-4 py-2 text-sm text-amber-900">
          โหมดครู: เห็นและทำได้เหมือนนักเรียนทุกขั้น แต่ไม่บันทึกผล (รีเฟรชแล้วเริ่มใหม่) · ครูกดข้ามขั้นได้ ส่วนนักเรียนต้องทำทีละขั้น ตอบคำถาม ส่งงาน หรือเล่นเกมให้ได้อย่างน้อย {GAME_PASS_SCORE} คะแนนก่อน จึงไปขั้นถัดไปได้
        </p>
      )}

      {/* ลิงคู่หู (คาบ 5 ขึ้นไป): ตัวละครขั้นปัจจุบันของนักเรียน + บทพูดของขั้นนี้ + อันดับในห้อง */}
      {current && session.session_no >= BUDDY_FROM_SESSION && (
        <EvoBuddyM3 sessionNo={session.session_no} step={current.key} refreshKey={completed.length} />
      )}

      {/* ฉากครูอ๊อฟ: เด้งเมื่อจบคาบ แล้วรอผลตรวจของครูแบบ Realtime */}
      <M3KruGate
        sessionNo={session.session_no}
        title={`คาบที่ ${session.session_no} · ${session.title}`}
        finished={steps.length > 0 && doneCount === steps.length}
        activities={steps.filter((s) => s.key !== 'exit' && s.key !== 'work').map((s) => s.label)}
        refreshKey={work?.submitted.length}
      />

      {current && (
        <section aria-live="polite">
          <StepStage key={`stage-${current.key}`} deluxe={deluxe} no={currentIdx + 1} label={current.label} Icon={STEP_ICON[current.key]}>
          <StepBody
            key={current.key}
            step={current}
            steps={steps}
            lessons={lessons}
            assignments={assignments}
            exams={exams}
            examsInWork={examsInWork}
            workLabel={session.work_label}
            gameSlug={session.game_slug}
            sessionNo={session.session_no}
            isStudent={isStudent}
            lessonsLocked={!currentDone}
            guess={guess}
            onGuess={setGuess}
            answers={answers}
            onAnswers={(qs, a) => {
              setAnswers(a)
              setGuess(composeGuess(qs, a))
            }}
            onLessonDone={() => void finishCurrent()}
            onGameStepDone={(c) => {
              // นักเรียนได้รายการจากเซิร์ฟเวอร์ · ครูได้แค่ ['game'] จึงรวมกับของเดิม
              setCompleted((prev) => [...new Set([...prev, ...c])])
              setGamePassed(true)
            }}
            stepDone={currentDone}
            saving={savingStep === current.key}
            onFinish={() => void finishCurrent()}
            sent={work}
            onSent={markSent}
            deluxe={deluxe}
          />
          </StepStage>
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm">
            {saveError && (
              <span className="text-rose-600">
                {saveError}{' '}
                <button type="button" className="underline" onClick={() => void finishCurrent()}>
                  ลองอีกครั้ง
                </button>
              </span>
            )}
            {currentHint && <span className="text-amber-700">🔒 {currentHint}</span>}
            {currentDone && current.key !== 'summary' && next && !gamePassed && (
              <span className="font-display text-mint-500">ทำขั้นนี้แล้ว ✓</span>
            )}
          </div>
          {autoFinish && next && <AutoAdvance key={`auto-${current.key}`} label={next.label} onFire={() => void finishCurrent()} />}
          {autoFinish && !next && <AutoAdvance key={`auto-${current.key}`} label="" onFire={() => void finishCurrent()} />}
          {gamePassed && current.key === 'game' && next && (
            <AutoAdvance
              key="game-passed"
              label={next.label}
              onFire={() => {
                setGamePassed(false)
                setActive(next.key)
              }}
            />
          )}
        </section>
      )}
    </div>
  )
}

// คำตอบ "ก่อนเรียน" ของขั้นเปิดคาบ เก็บในเบราว์เซอร์ ใช้ย้อนดูตอนสรุปท้ายคาบ
function useGuess(sessionNo: number): [string, (g: string) => void] {
  const storageKey = `tq-guess-${sessionNo}`
  const [guess, setGuessState] = useState(() => {
    try {
      return localStorage.getItem(storageKey) ?? ''
    } catch {
      return ''
    }
  })
  const setGuess = (g: string) => {
    setGuessState(g)
    try {
      localStorage.setItem(storageKey, g)
    } catch {
      // เบราว์เซอร์ไม่ให้เก็บ: ใช้ได้เฉพาะรอบนี้
    }
  }
  return [guess, setGuess]
}

// คำตอบรายช่องของขั้นเปิดคาบ (ช่องไกด์คำตอบ) เก็บในเบราว์เซอร์ เปิดหน้าใหม่ยังอยู่
function useStoredAnswers(sessionNo: number): [string[][], (a: string[][]) => void] {
  const storageKey = `tq-guide-${sessionNo}`
  const [answers, setState] = useState<string[][]>(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      return Array.isArray(raw) ? raw.map((r) => (Array.isArray(r) ? r.map((x) => (typeof x === 'string' ? x : '')) : [])) : []
    } catch {
      return []
    }
  })
  const setAnswers = (a: string[][]) => {
    setState(a)
    try {
      localStorage.setItem(storageKey, JSON.stringify(a))
    } catch {
      // เบราว์เซอร์ไม่ให้เก็บ: ใช้ได้เฉพาะรอบนี้
    }
  }
  return [answers, setAnswers]
}

interface StepBodyProps {
  step: SessionStep
  steps: SessionStep[]
  lessons: { id: string; title: string; content_md: string }[]
  assignments: AssignmentRow[]
  exams: ExamRow[]
  examsInWork: boolean // คาบที่ไม่มีขั้น Exit ticket (เช่น คาบสอบ) แสดงชุดสอบในขั้นงาน
  workLabel: string
  gameSlug: string | null
  sessionNo: number
  isStudent: boolean
  lessonsLocked: boolean // นักเรียนต้องตอบเช็กความเข้าใจถูกก่อนไปการ์ดถัดไป
  guess: string
  onGuess: (g: string) => void
  answers: string[][]
  onAnswers: (questions: WarmupQuestion[], answers: string[][]) => void
  onLessonDone: () => void
  onGameStepDone: (completed: string[]) => void
  stepDone: boolean
  saving: boolean
  onFinish: () => void // ปุ่มของขั้น (ส่งคำตอบเปิดคาบ / จบคาบ) บันทึกแล้วไปขั้นถัดไป
  sent: { submitted: string[]; examsDone: string[] } | null // งาน/ข้อสอบที่ส่งแล้ว
  onSent: (kind: 'assignment' | 'exam', id: string) => void
  deluxe: boolean
}

function StepBody({
  step,
  steps,
  lessons,
  assignments,
  exams,
  examsInWork,
  workLabel,
  gameSlug,
  sessionNo,
  isStudent,
  lessonsLocked,
  guess,
  onGuess,
  answers,
  onAnswers,
  onLessonDone,
  onGameStepDone,
  stepDone,
  saving,
  onFinish,
  sent,
  onSent,
  deluxe,
}: StepBodyProps) {
  // คาบที่ครูตั้งช่องไกด์คำตอบไว้: ตอบเป็นช่อง ๆ และต้องกรอกครบทุกช่อง
  const guided = !!step.guide?.length
  const questions = guided ? warmupQuestions(step) : []
  const slotCount = questions.reduce((n, q) => n + q.slots.length, 0)
  const filled = questions.reduce((n, q, i) => n + q.slots.filter((_, j) => answers[i]?.[j]?.trim()).length, 0)
  const ready = guided ? filled === slotCount : !!guess.trim()
  const setSlot = (qi: number, si: number, v: string) => {
    const next = questions.map((q, i) => q.slots.map((_, j) => (i === qi && j === si ? v : (answers[i]?.[j] ?? ''))))
    onAnswers(questions, next)
  }
  const answerButton = (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button loading={saving} disabled={!ready} onClick={onFinish}>
        {stepDone ? 'บันทึกคำตอบ ไปขั้นถัดไป →' : 'ตอบคำถาม ไปขั้นถัดไป →'}
      </Button>
      {guided && (
        <span className={`text-sm ${ready ? 'text-mint-500' : 'text-slate-500'}`}>
          ตอบแล้ว {filled}/{slotCount} ช่อง{ready ? ' ✓' : ' — กรอกให้ครบทุกช่องก่อนนะ'}
        </span>
      )}
    </div>
  )
  const Activity = step.activity ? WARMUP_ACTIVITIES[step.activity] : undefined
  switch (step.key) {
    case 'warmup':
      if (Activity) {
        // เปิดคาบด้วยกิจกรรมลงมือทำ: ด่านสุดท้ายตอบคำถามใหญ่ คำตอบนั้นกลับมาเทียบตอนสรุป
        return (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <NamWan className="hidden size-16 shrink-0 sm:block" />
              <div>
                <h2 className="text-xl text-brand-900">กิจกรรมเปิดคาบ: ลงมือทำก่อนเรียน</h2>
                <p className="text-slate-600">ทำทีละด่าน วางผิดไม่หักคะแนน ลองใหม่ได้เลย ด่านสุดท้ายเลือกคำตอบตามที่คิด ท้ายคาบจะกลับมาดูกันอีกที</p>
              </div>
            </div>
            <Activity question={step.question ?? ''} onGuess={onGuess} />
            <div className="flex flex-wrap items-center gap-3">
              <Button loading={saving} disabled={!guess.trim()} onClick={onFinish}>
                {stepDone ? 'บันทึกคำตอบ ไปขั้นถัดไป →' : 'เสร็จกิจกรรม ไปขั้นถัดไป →'}
              </Button>
              {!guess.trim() && <span className="text-sm text-slate-500">ทำให้ครบทุกด่าน แล้วเลือกคำตอบในด่านสุดท้ายก่อนนะ</span>}
            </div>
            <WhyGoals step={step} />
          </div>
        )
      }
      if (guided) {
        return (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <NamWan className="hidden size-16 shrink-0 sm:block" />
              <div>
                <h2 className="text-xl text-brand-900">คำถามก่อนเรียน</h2>
                <p className="text-slate-600">ตอบตามที่คิดทีละช่อง ไม่มีถูกผิด — ช่องสีจางคือตัวอย่างวิธีเริ่มประโยค ท้ายคาบจะกลับมาดูกันอีกที</p>
              </div>
            </div>
            {questions.map((q, qi) => (
              <GuideBoxes
                key={qi}
                no={questions.length > 1 ? qi + 1 : null}
                question={q}
                values={answers[qi] ?? []}
                onChange={(si, v) => setSlot(qi, si, v)}
              />
            ))}
            {answerButton}
          </div>
        )
      }
      if (step.question) return <OpeningStep step={step} guess={guess} onGuess={onGuess} action={answerButton} />
      return (
        <Panel character={<NamWan className="size-16" />} title="คำถามชวนคิด">
          {step.items && step.items.length > 0 ? (
            <ol className="list-decimal space-y-2 pl-6 text-lg">
              {step.items.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          ) : (
            <p className="text-slate-500">ครูจะถามคำถามอุ่นเครื่องในห้องเรียน</p>
          )}
          {step.items && step.items.length > 0 ? (
            <>
              <AnswerBox label="คำตอบของฉัน" placeholder="ตอบสั้น ๆ ตามที่คิด ไม่มีถูกผิด" value={guess} onChange={onGuess} />
              {answerButton}
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">คิดคำตอบในใจ หรือคุยกับเพื่อนข้าง ๆ แล้วครูจะสุ่มถาม</p>
          )}
        </Panel>
      )
    case 'content':
      return lessons.length === 0 ? (
        <EmptyBlock>ครูยังไม่ได้ใส่เนื้อหาคาบนี้</EmptyBlock>
      ) : (
        <div className="flex flex-col gap-6">
          {lessons.map((l, i) => (
            <LessonCards
              key={l.id}
              title={l.title}
              markdown={l.content_md}
              locked={lessonsLocked}
              depth={deluxe}
              onFinished={i === lessons.length - 1 ? onLessonDone : undefined}
            />
          ))}
        </div>
      )
    case 'game': {
      // คาบแบบ DB Quest (มีคำถามเปิดคาบ) ฝังเกมในหน้าคาบเลย · คาบอื่นเปิดหน้าเกมแยก
      const nextStep = steps[steps.findIndex((s) => s.key === 'game') + 1]
      if (gameSlug && (deluxe || steps.some((s) => s.question))) {
        return (
          <GameView
            slug={gameSlug}
            preview={!isStudent}
            sessionNo={isStudent ? sessionNo : null}
            backTo={`/sessions/${sessionNo}?after=game`}
            backLabel={nextStep ? `ไปขั้น${nextStep.label}` : 'กลับคาบเรียน'}
            onStepDone={onGameStepDone}
            autoStart={deluxe}
          />
        )
      }
      return (
        <Panel character={<Non className="size-16" />} title="เวลาเล่นเกม!">
          {gameSlug ? (
            <>
              <p>เกมประจำคาบนี้พร้อมให้ลองแล้ว</p>
              <Link
                to={`/games/${gameSlug}?session=${sessionNo}`}
                className="mt-4 inline-flex rounded-2xl tq-press bg-action px-5 py-2.5 font-semibold text-white shadow-action hover:bg-brand-600"
              >
                🎮 ไปเล่นเกม
              </Link>
            </>
          ) : (
            <p className="text-slate-500">คาบนี้ไม่มีเกม ใช้เวลาทำกิจกรรมเพิ่ม</p>
          )}
        </Panel>
      )
    }
    case 'work': {
      const items: WorkItem[] = [
        ...(examsInWork ? exams.map((e): WorkItem => ({ kind: 'exam', exam: e })) : []),
        ...assignments.map((a): WorkItem => ({ kind: 'assignment', assignment: a })),
      ]
      return (
        <div className="flex flex-col gap-4">
          {workLabel && <p className="font-display text-lg text-brand-900">{workLabel}</p>}
          {items.length === 0 ? (
            <Panel title="งาน / กิจกรรม">
              <p className="text-slate-500">ครูยังไม่ได้เปิดงานในเว็บสำหรับคาบนี้</p>
            </Panel>
          ) : (
            <WorkPager items={items} isStudent={isStudent} sent={sent} onSent={onSent} />
          )}
        </div>
      )
    }
    case 'exit':
      return (
        <div className="flex flex-col gap-4">
          <p className="font-display text-lg text-brand-900">ตอบคำถามท้ายคาบ</p>
          {exams.length === 0 ? (
            <Panel title="Exit ticket และแบบทดสอบ">
              <p className="text-sm text-slate-500">คาบนี้ยังไม่มีแบบทดสอบ</p>
            </Panel>
          ) : (
            <WorkPager items={exams.map((e) => ({ kind: 'exam', exam: e }))} isStudent={isStudent} sent={sent} onSent={onSent} />
          )}
        </div>
      )
    case 'summary':
      return (
        <Panel title="สรุปวันนี้">
          {guess.trim() && (
            <div className="mb-4 rounded-2xl bg-brand-50 p-4">
              <p className="text-sm font-semibold text-brand-700">ก่อนเรียน เราตอบคำถามเปิดคาบไว้ว่า</p>
              <p className="mt-1 whitespace-pre-line">“{guess}”</p>
              <p className="mt-2 text-sm text-slate-600">เรียนจบแล้ว คำตอบนี้ถูกไหม อยากเติมอะไรเพิ่ม? คุยกับเพื่อนข้าง ๆ หรือเขียนลงสมุด</p>
            </div>
          )}
          {step.recap && (
            <div className="mb-4 rounded-2xl bg-emerald-50 p-4 ring-2 ring-mint-400">
              <p className="text-sm font-semibold text-emerald-800">💡 เรียนจบแล้ว คำถามใหญ่ของคาบนี้ตอบได้ว่า</p>
              <div className="mt-1 text-emerald-950">
                <Markdown text={step.recap} />
              </div>
            </div>
          )}
          {step.items && step.items.length > 0 ? (
            <ul className="space-y-2">
              {step.items.map((s) => (
                <li key={s} className="flex gap-2">
                  <span aria-hidden>⭐</span>
                  {s}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">ร่วมกันสรุปสิ่งที่ได้เรียนรู้กับครู</p>
          )}
          {stepDone ? (
            <p className="mt-4 font-display text-mint-500">จบคาบแล้ว เก่งมาก! 🎉</p>
          ) : (
            <Button className="mt-4" loading={saving} onClick={onFinish}>
              จบคาบ ✓
            </Button>
          )}
        </Panel>
      )
  }
}

// ขั้นเปิดคาบแบบ DB Quest: คำถามใหญ่ → ตอบตามที่คิด (ไม่มีถูกผิด) → เรียนไปทำไม → เป้าหมาย → ชวนคิดเพิ่ม
function OpeningStep({ step, guess, onGuess, action }: { step: SessionStep; guess: string; onGuess: (g: string) => void; action: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-brand-100 sm:p-7">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-action to-action-strong p-5 pr-24 text-white sm:p-6 sm:pr-32">
        <NamWan className="pointer-events-none absolute -bottom-2 -right-2 size-24 drop-shadow-lg sm:size-28" />
        <p className="text-sm font-semibold text-brand-100">คำถามก่อนเรียน</p>
        <p className="mt-1 text-xl font-semibold leading-snug sm:text-2xl">{step.question}</p>
      </div>
      <AnswerBox
        label="คำตอบของฉัน (ก่อนเรียน) — ตอบตามที่คิด ไม่มีถูกผิด"
        placeholder="ตอบสั้น ๆ ตามที่คิด ท้ายคาบจะกลับมาดูกันอีกที"
        value={guess}
        onChange={onGuess}
      />
      <div>{action}</div>
      <WhyGoals step={step} />
      {step.items && step.items.length > 0 && (
        <div>
          <p className="mb-2 font-semibold text-ink">ชวนคิดเพิ่ม (คุยกับเพื่อนข้าง ๆ แล้วครูจะสุ่มถาม)</p>
          <ol className="list-decimal space-y-2 pl-6 text-lg">
            {step.items.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

// เรียนไปทำไม + เป้าหมายของคาบ (ขั้นเปิดคาบ)
function WhyGoals({ step }: { step: SessionStep }) {
  if (!step.why && !step.goals?.length) return null
  return (
        <div className="grid gap-4 md:grid-cols-2">
          {step.why && (
            <div className="rounded-2xl bg-brand-50 p-4">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
                <Sparkles className="size-5 text-amber-500" aria-hidden /> เรียนไปทำไม
              </p>
              <Markdown text={step.why} />
            </div>
          )}
          {step.goals && step.goals.length > 0 && (
            <div className="rounded-2xl bg-brand-50 p-4">
              <p className="mb-2 flex items-center gap-1.5 font-semibold text-ink">
                <Target className="size-5 text-action" aria-hidden /> จบคาบนี้ เราจะ…
              </p>
              <ol className="space-y-2">
                {step.goals.map((g, i) => (
                  <li key={g} className="flex gap-2.5">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-brand-700">{i + 1}</span>
                    <span className="leading-relaxed">{g}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
  )
}

// ทำขั้นนี้ครบแล้ว: แจ้งสั้น ๆ แล้วไปขั้นถัดไปเอง (ให้เห็นผลงาน/คะแนนก่อน)
function AutoAdvance({ label, onFire, delayMs = 2500 }: { label: string; onFire: () => void; delayMs?: number }) {
  const fire = useRef(onFire)
  fire.current = onFire
  useEffect(() => {
    const t = setTimeout(() => fire.current(), delayMs)
    return () => clearTimeout(t)
  }, [delayMs])
  return (
    <p role="status" className="mt-3 rounded-2xl bg-mint-400/20 px-4 py-3 text-center font-display text-emerald-800">
      ✓ ผ่านขั้นนี้แล้ว{label ? ` กำลังไปขั้น${label}…` : ''}
    </p>
  )
}

function AnswerBox({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="mt-4 block space-y-2">
      <span className="block font-display text-brand-900">{label}</span>
      <textarea
        className="min-h-24 w-full rounded-2xl border-2 border-brand-200 bg-white px-4 py-3 outline-none focus:border-brand-500"
        maxLength={500}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

// คำถามเปิดคาบหนึ่งข้อ + ช่องไกด์คำตอบ (ป้ายบอกว่าช่องนี้ตอบอะไร · ตัวอย่างประโยคเริ่มเป็นข้อความจางในช่อง)
function GuideBoxes({
  no,
  question,
  values,
  onChange,
}: {
  no: number | null
  question: WarmupQuestion
  values: string[]
  onChange: (slot: number, value: string) => void
}) {
  return (
    <fieldset className="tq-raised p-4 sm:p-5">
      <legend className="sr-only">{question.text}</legend>
      <div className="tq-banner relative flex items-center gap-3 overflow-hidden rounded-2xl p-4 text-white">
        <span className="tq-orb grid size-11 shrink-0 place-items-center rounded-full font-display text-lg" aria-hidden>
          {no ?? '?'}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand-100">{no ? `คำถามที่ ${no}` : 'คำถามใหญ่'}</p>
          <p className="mt-0.5 text-lg font-semibold leading-snug sm:text-xl">{question.text}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-3">
        {question.slots.map((s, i) => {
          const v = values[i] ?? ''
          const done = !!v.trim()
          return (
            <label key={`${s.label}-${i}`} className="grid gap-1.5 sm:grid-cols-[minmax(9rem,14rem)_1fr] sm:items-start sm:gap-3">
              <span className={`flex items-center gap-2 rounded-xl px-3 py-2 font-display text-sm sm:min-h-12 ${done ? 'bg-mint-400/25 text-emerald-900' : 'bg-white text-brand-800 ring-1 ring-brand-200'}`}>
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? 'bg-mint-500 text-white' : 'bg-brand-100 text-brand-700'}`}>
                  {done ? '✓' : i + 1}
                </span>
                {s.label}
              </span>
              <textarea
                rows={2}
                maxLength={300}
                value={v}
                placeholder={s.hint ?? 'ตอบสั้น ๆ ตามที่คิด'}
                onChange={(e) => onChange(i, e.target.value)}
                className={`min-h-12 w-full resize-y rounded-xl border-2 bg-white px-3 py-2 shadow-[inset_0_2px_4px_rgb(15_31_61/0.08)] outline-none placeholder:text-slate-400 focus:border-brand-500 ${done ? 'border-mint-400' : 'border-brand-200'}`}
              />
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

type WorkItem = { kind: 'assignment'; assignment: AssignmentRow } | { kind: 'exam'; exam: ExamRow }

// ใบงาน/ข้อสอบของขั้นนี้ แสดงในหน้าคาบเลยทีละชิ้น — นักเรียนต้องส่งชิ้นนี้ก่อนจึงไปชิ้นถัดไปได้
function WorkPager({
  items,
  isStudent,
  sent,
  onSent,
}: {
  items: WorkItem[]
  isStudent: boolean
  sent: StepBodyProps['sent']
  onSent: StepBodyProps['onSent']
}) {
  const isSent = (it: WorkItem) =>
    it.kind === 'assignment'
      ? it.assignment.type === 'score_only' || !!sent?.submitted.includes(it.assignment.id)
      : !!sent?.examsDone.includes(it.exam.id)
  // เปิดที่ชิ้นแรกที่ยังไม่ได้ส่ง
  const [index, setIndex] = useState(() => Math.max(0, items.findIndex((it) => !isSent(it))))
  const i = Math.min(index, items.length - 1)
  const item = items[i]
  if (!item) return null
  const reachable = (n: number) => !isStudent || items.slice(0, n).every(isSent)
  const canNext = i < items.length - 1 && reachable(i + 1)
  const go = (n: number) => {
    if (!reachable(n)) return
    setIndex(n)
    scrollTo({ top: 0, behavior: 'smooth' })
  }
  const id = item.kind === 'assignment' ? item.assignment.id : item.exam.id
  const title = item.kind === 'assignment' ? item.assignment.title : item.exam.title

  return (
    <div className="flex flex-col gap-4">
      {items.length > 1 && (
        <nav aria-label="ชิ้นงานในขั้นนี้" className="flex flex-wrap gap-2">
          {items.map((it, n) => {
            const itTitle = it.kind === 'assignment' ? it.assignment.title : it.exam.title
            const done = isSent(it)
            return (
              <button
                key={it.kind === 'assignment' ? it.assignment.id : it.exam.id}
                type="button"
                onClick={() => go(n)}
                disabled={!reachable(n)}
                aria-current={n === i ? 'step' : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-display disabled:cursor-not-allowed disabled:opacity-60 ${
                  n === i ? 'bg-brand-600 text-white' : done ? 'bg-mint-400/30 text-emerald-900' : 'bg-white text-slate-600 ring-1 ring-brand-100'
                }`}
              >
                {done ? '✓' : reachable(n) ? n + 1 : '🔒'} {it.kind === 'exam' ? '🎟️' : '📝'} {itTitle}
              </button>
            )
          })}
        </nav>
      )}
      <p className="text-sm text-slate-500">
        ชิ้นที่ {i + 1} จาก {items.length} · {title}
      </p>
      {/* ครูเห็นฟอร์มเดียวกับนักเรียน (ใบงานส่งไม่ได้ · ข้อสอบลองทำได้แต่ไม่บันทึก) */}
      {item.kind === 'assignment' ? (
        <AssignmentView key={id} id={id} embedded onSubmitted={() => onSent('assignment', id)} />
      ) : (
        <ExamView key={id} id={id} embedded onSubmitted={() => onSent('exam', id)} />
      )}
      {items.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" disabled={i === 0} onClick={() => go(i - 1)}>
            ← ชิ้นก่อนหน้า
          </Button>
          {i < items.length - 1 && (
            <div className="flex flex-wrap items-center gap-3">
              {!canNext && <span className="text-sm text-amber-700">🔒 ส่งชิ้นนี้ก่อน จึงไปชิ้นถัดไปได้</span>}
              <Button disabled={!canNext} onClick={() => go(i + 1)}>
                ชิ้นถัดไป →
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// เวทีของแต่ละขั้น (คาบแบบใหม่): พื้นนูนหลายชั้น หัวขั้นมีลูกแก้วไอคอน เปลี่ยนขั้นแล้วลอยขึ้นมาแบบ 3 มิติ
function StepStage({ deluxe, no, label, Icon, children }: { deluxe: boolean; no: number; label: string; Icon: LucideIcon; children: ReactNode }) {
  if (!deluxe) return <>{children}</>
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, rotateX: 8 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      style={{ transformPerspective: 1200 }}
      className="tq-stage p-3 sm:p-5"
    >
      <div className="mb-4 flex items-center gap-3 px-1">
        <span className="tq-orb grid size-12 shrink-0 place-items-center rounded-2xl" aria-hidden>
          <Icon className="size-6" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-action">ขั้นที่ {no}</p>
          <p className="font-display text-xl text-brand-900">{label}</p>
        </div>
      </div>
      {children}
    </motion.div>
  )
}

function Panel({ title, character, children }: { title: string; character?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-brand-100 sm:p-7">
      {character && <div className="hidden shrink-0 sm:block">{character}</div>}
      <div className="min-w-0 flex-1">
        <h2 className="mb-3 text-xl text-brand-900">{title}</h2>
        {children}
      </div>
    </div>
  )
}
