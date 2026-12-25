import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Play, Star, Timer } from 'lucide-react'
import { Link } from 'react-router'
import { casesDone, currentCase, MODELS, pickModel, pickScore, startPick, totalCases, type ModelId, type PickRound, type PickState } from '../pick'
import type { PickDeck } from '../lesson/dbqLessonApi'
import { chip, clock, GameResultView, goldBtn, useGameSubmit, type Embedded } from './gameShell'
import { starsForScore } from './memoryMatch'

// เกม Model Pick (คาบ 6): อ่านสถานการณ์ แล้วแตะโมเดลที่เหมาะที่สุด · เลือกผิดหักครั้งละ 5 คะแนน (ต่ำสุด 40)
// คะแนนจากความแม่น (dbquest/pick.ts → pickScore) ส่งเข้าระบบเดียวกับ Memory Match และ BST Quest

type Phase = 'intro' | 'playing' | 'result'

export function PickGame({ deck, embedded }: { deck: PickDeck; embedded?: Embedded }) {
  const [phase, setPhase] = useState<Phase>('intro')
  const [round, setRound] = useState(0)
  const [final, setFinal] = useState<{ score: number; duration: number; state: PickState } | null>(null)
  const { submit, begin, finish } = useGameSubmit(deck.game_key, deck.session_no, embedded)

  const start = () => {
    setFinal(null)
    begin()
    setRound((r) => r + 1)
    setPhase('playing')
  }
  const onFinish = (state: PickState) => {
    const score = pickScore(state)
    const duration = finish(score)
    setFinal({ score, duration, state })
    setPhase('result')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {!embedded && (
        <Link to={`/db/lesson/${deck.session_no}`} className="text-base text-dq-700 underline-offset-2 hover:underline dark:text-dq-300">
          ← กลับไปคาบ {deck.session_no}
        </Link>
      )}
      {phase === 'intro' && <Intro deck={deck} onStart={start} />}
      {phase === 'playing' && <Board key={round} rounds={deck.rounds} onFinish={onFinish} />}
      {phase === 'result' && final && (
        <GameResultView
          heading="เลือกโมเดลครบทุกภารกิจ!"
          score={final.score}
          detail={`ใช้เวลา ${clock(final.duration)} · ครบ ${totalCases(deck.rounds)} ข้อ · เลือกผิด ${final.state.mistakes} ครั้ง`}
          sessionNo={deck.session_no}
          submit={submit}
          onAgain={start}
          embedded={embedded}
        />
      )}
    </div>
  )
}

function Intro({ deck, onStart }: { deck: PickDeck; onStart: () => void }) {
  return (
    <section className="dq-stage relative overflow-hidden rounded-[1.75rem] px-6 py-9 text-center text-white sm:px-10 sm:py-11">
      <div className="relative space-y-4">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-white/15 text-4xl shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_10px_24px_-10px_rgb(0_0_0/0.6)] ring-1 ring-white/30" aria-hidden>
          🧭
        </span>
        <h2 className="text-3xl leading-tight drop-shadow-[0_2px_6px_rgb(0_0_0/0.35)] sm:text-4xl">{deck.title}</h2>
        <p className="mx-auto max-w-lg text-dq-100">{deck.instructions}</p>
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-2 text-sm">
          {Object.values(MODELS).map((m) => (
            <div key={m.label} className="rounded-2xl bg-white/10 px-1 py-2 ring-1 ring-white/15">
              <p className="text-2xl" aria-hidden>
                {m.icon}
              </p>
              <p className="font-display text-base">{m.label}</p>
            </div>
          ))}
        </div>
        <ul className="flex flex-wrap justify-center gap-2 text-base">
          <li className={chip}>
            {deck.rounds.length} ด่าน · {totalCases(deck.rounds)} ข้อ
          </li>
          <li className={chip}>
            <Timer className="size-4" aria-hidden /> ไม่จำกัดเวลา
          </li>
          <li className={chip}>
            <Star className="size-4 fill-xp-400 text-xp-400" aria-hidden /> พลาดไม่เกิน 2 ครั้ง ได้ 3 ดาว · ไม่เกิน 6 ครั้ง ได้ 2 ดาว
          </li>
        </ul>
        <button type="button" onClick={onStart} className={goldBtn}>
          <Play className="size-5 fill-current" aria-hidden /> เริ่มเล่น
        </button>
      </div>
    </section>
  )
}

const choiceBtn = 'tq-press flex min-h-20 flex-1 flex-col items-center justify-center rounded-2xl bg-white px-2 font-display text-lg text-dq-900 ring-2 ring-dq-200 transition hover:bg-dq-50 sm:text-xl'

function Board({ rounds, onFinish }: { rounds: PickRound[]; onFinish: (s: PickState) => void }) {
  const [state, setState] = useState(startPick)
  const [wrong, setWrong] = useState<{ n: number; text: string } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const startAt = useRef(Date.now())
  const finished = useRef(false)
  const latest = useRef(onFinish)
  latest.current = onFinish

  useEffect(() => {
    if (state.done) return
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startAt.current) / 1000)), 1000)
    return () => clearInterval(id)
  }, [state.done])

  useEffect(() => {
    if (!state.done || finished.current) return
    finished.current = true
    const t = setTimeout(() => latest.current(state), 900)
    return () => clearTimeout(t)
  }, [state])

  const c = currentCase(rounds, state)
  const r = rounds[Math.min(state.round, rounds.length - 1)]!

  const pick = useCallback(
    (m: ModelId) => {
      const cur = currentCase(rounds, state)
      if (!cur) return
      const res = pickModel(rounds, state, m)
      if (!res.ok) {
        setWrong((w) => ({ n: (w?.n ?? 0) + 1, text: `${MODELS[m].icon} ${MODELS[m].label} ยังไม่ใช่ · คำใบ้: ${cur.why}` }))
        setState(res.state)
        return
      }
      setWrong(null)
      setState(res.state)
    },
    [rounds, state],
  )

  const done = casesDone(rounds, state)
  const total = totalCases(rounds)
  const stars = starsForScore(Math.max(40, 100 - 5 * state.mistakes))

  return (
    <section className="dq-stage space-y-4 rounded-[1.75rem] p-3 text-white sm:p-5">
      <div className="space-y-2 px-1 pt-1">
        <div className="flex flex-wrap items-center gap-2 font-display text-base">
          <span className={chip} role="timer" aria-label={`ใช้เวลา ${clock(elapsed)}`}>
            <Timer className="size-4" aria-hidden /> {clock(elapsed)}
          </span>
          <span className={chip} aria-live="polite">
            ✓ {done}/{total} ข้อ
          </span>
          <span className={chip}>❌ พลาด {state.mistakes}</span>
          <span className={chip} aria-label={`ตอนนี้ยังได้ ${stars} ดาว`}>
            {[1, 2, 3].map((i) => (
              <Star key={i} aria-hidden className={`size-4 transition-colors ${i <= stars ? 'fill-xp-400 text-xp-400' : 'fill-white/10 text-white/30'}`} />
            ))}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-black/30 shadow-[inset_0_1px_2px_rgb(0_0_0/0.45)]" aria-hidden>
          <div className="h-full rounded-full bg-linear-to-r from-xp-300 to-xp-500 transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      </div>

      <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
        <p className="font-display text-xl">{r.title}</p>
        <p className="text-base text-dq-100">{r.story}</p>
      </div>

      <AnimatePresence mode="wait">
        {c && (
          <motion.div
            key={`${state.round}-${state.idx}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="rounded-2xl bg-white px-4 py-4 text-ink shadow-lg"
          >
            <p className="text-sm font-semibold text-slate-500">ข้อมูลแบบนี้ ควรเก็บด้วยโมเดลไหน</p>
            <p className="mt-1 font-display text-xl leading-snug sm:text-2xl">{c.text}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div aria-live="assertive" className="min-h-12">
        {wrong ? (
          <motion.p key={wrong.n} animate={{ x: [0, -10, 10, -6, 6, 0] }} transition={{ duration: 0.4 }} className="rounded-2xl bg-rose-500/25 px-4 py-2 text-base text-rose-50 ring-1 ring-rose-300/40">
            ✋ {wrong.text}
          </motion.p>
        ) : state.last ? (
          <motion.p key={`${state.round}-${state.idx}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-emerald-400/20 px-4 py-2 text-base text-emerald-50 ring-1 ring-emerald-300/40">
            ✓ {MODELS[state.last.model].icon} {MODELS[state.last.model].label} · {state.last.why}
          </motion.p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 sm:gap-3">
        {r.models.map((m) => (
          <button key={m} type="button" disabled={!c} onClick={() => pick(m)} className={`${choiceBtn} min-w-[7rem]`}>
            <span className="text-3xl" aria-hidden>
              {MODELS[m].icon}
            </span>
            {MODELS[m].label}
          </button>
        ))}
      </div>
    </section>
  )
}
