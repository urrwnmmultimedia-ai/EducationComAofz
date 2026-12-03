import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Play, Star, Timer } from 'lucide-react'
import { Link } from 'react-router'
import { bstScore, choose, currentOp, opsDone, startGame, totalOps, type BstGameState, type BstRound, type Choice } from '../bst'
import { BstTreeView } from '../BstTreeView'
import type { BstDeck } from '../lesson/dbqLessonApi'
import { chip, clock, GameResultView, goldBtn, useGameSubmit, type Embedded } from './gameShell'
import { starsForScore } from './memoryMatch'

// เกม BST Quest (คาบ 5): ใส่ข้อมูลและดึงข้อมูลในต้นไม้ค้นหาแบบทวิภาค ทีละการตัดสินใจ (ซ้าย / ขวา / เจอแล้ว)
// คะแนนจากความแม่น (dbquest/bst.ts → bstScore) ส่งเข้าระบบเดียวกับ Memory Match

type Phase = 'intro' | 'playing' | 'result'

// จำนวนเล่มที่ต้องดูถ้าไล่หาทีละเล่มตามลำดับที่วางไว้ (เทียบให้เห็นว่าต้นไม้เร็วกว่า)
function linearLooks(order: number[], key: number): number {
  const i = order.indexOf(key)
  return i >= 0 ? i + 1 : order.length
}

export function BstGame({ deck, embedded }: { deck: BstDeck; embedded?: Embedded }) {
  const [phase, setPhase] = useState<Phase>('intro')
  const [round, setRound] = useState(0)
  const [final, setFinal] = useState<{ score: number; duration: number; state: BstGameState; linear: number } | null>(null)
  const { submit, begin, finish } = useGameSubmit(deck.game_key, deck.session_no, embedded)

  const start = () => {
    setFinal(null)
    begin()
    setRound((r) => r + 1)
    setPhase('playing')
  }
  const onFinish = (state: BstGameState, linear: number) => {
    const score = bstScore(state)
    const duration = finish(score)
    setFinal({ score, duration, state, linear })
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
          heading="ภารกิจห้องสมุดสำเร็จ!"
          score={final.score}
          detail={`ใช้เวลา ${clock(final.duration)} · ครบ ${totalOps(deck.rounds)} ภารกิจ · เลือกผิด ${final.state.mistakes} ครั้ง`}
          extra={
            <p className="mx-auto max-w-md rounded-2xl bg-white/10 px-4 py-3 text-base text-dq-50 ring-1 ring-white/15">
              🌳 ต้นไม้ทำให้ค้นหาโดยเทียบรวม <b className="text-xp-300">{final.state.compares} ครั้ง</b> · ถ้าไล่ดูทีละเล่มต้องดูประมาณ{' '}
              <b className="text-rose-200">{final.linear} เล่ม</b>
            </p>
          }
          sessionNo={deck.session_no}
          submit={submit}
          onAgain={start}
          embedded={embedded}
        />
      )}
    </div>
  )
}

function Intro({ deck, onStart }: { deck: BstDeck; onStart: () => void }) {
  return (
    <section className="dq-stage relative overflow-hidden rounded-[1.75rem] px-6 py-9 text-center text-white sm:px-10 sm:py-11">
      <div className="relative space-y-4">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-white/15 text-4xl shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_10px_24px_-10px_rgb(0_0_0/0.6)] ring-1 ring-white/30" aria-hidden>
          🌳
        </span>
        <h2 className="text-3xl leading-tight drop-shadow-[0_2px_6px_rgb(0_0_0/0.35)] sm:text-4xl">{deck.title}</h2>
        <p className="mx-auto max-w-lg text-dq-100">{deck.instructions}</p>
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2 text-sm">
          {[
            ['⬅️', 'ซ้าย', 'คีย์น้อยกว่า'],
            ['🎯', 'เจอแล้ว', 'คีย์เท่ากัน'],
            ['➡️', 'ขวา', 'คีย์มากกว่า'],
          ].map(([i, t, d]) => (
            <div key={t} className="rounded-2xl bg-white/10 px-2 py-2 ring-1 ring-white/15">
              <p className="text-2xl" aria-hidden>
                {i}
              </p>
              <p className="font-display text-base">{t}</p>
              <p className="text-dq-200">{d}</p>
            </div>
          ))}
        </div>
        <ul className="flex flex-wrap justify-center gap-2 text-base">
          <li className={chip}>
            {deck.rounds.length} ด่าน · {totalOps(deck.rounds)} ภารกิจ
          </li>
          <li className={chip}>
            <Timer className="size-4" aria-hidden /> ไม่จำกัดเวลา
          </li>
          <li className={chip}>
            <Star className="size-4 fill-xp-400 text-xp-400" aria-hidden /> พลาดไม่เกิน 2 ครั้ง ได้ 3 ดาว · ไม่เกิน 6 ครั้ง ได้ 2 ดาว
          </li>
          <li className={chip}>ใช้ปุ่มลูกศร ← → และ Enter บนคีย์บอร์ดได้</li>
        </ul>
        <button type="button" onClick={onStart} className={goldBtn}>
          <Play className="size-5 fill-current" aria-hidden /> เริ่มเล่น
        </button>
      </div>
    </section>
  )
}

const choiceBtn =
  'tq-press flex min-h-16 flex-1 flex-col items-center justify-center rounded-2xl px-2 font-display text-lg ring-2 transition disabled:opacity-40 sm:text-xl'

function Board({ rounds, onFinish }: { rounds: BstRound[]; onFinish: (s: BstGameState, linear: number) => void }) {
  const [state, setState] = useState(() => startGame(rounds))
  const [wrong, setWrong] = useState<{ n: number; text: string } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const startAt = useRef(Date.now())
  // จำนวนเล่มที่ต้องไล่ดูถ้าไม่มีต้นไม้ (สะสมจากทุกภารกิจค้นหา)
  const linear = useRef(0)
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
    const t = setTimeout(() => latest.current(state, linear.current), 900)
    return () => clearTimeout(t)
  }, [state])

  const op = currentOp(rounds, state)
  const here = state.tree.get(state.cursor)

  const pick = useCallback(
    (c: Choice) => {
      const o = currentOp(rounds, state)
      if (!o) return
      const res = choose(rounds, state, c)
      if (!res.ok) {
        const v = state.tree.get(state.cursor)
        const why =
          v === undefined
            ? ''
            : o.key === v
              ? `${o.key} เท่ากับ ${v} แล้ว กด 🎯 เจอแล้ว`
              : o.key < v
                ? `${o.key} น้อยกว่า ${v} ต้องไปทาง ⬅️ ซ้าย`
                : `${o.key} มากกว่า ${v} ต้องไปทาง ขวา ➡️`
        setWrong((w) => ({ n: (w?.n ?? 0) + 1, text: why }))
        setState(res.state)
        return
      }
      setWrong(null)
      if (o.op === 'search' && res.state.last && res.state.last !== state.last) linear.current += linearLooks([...state.tree.values()], o.key)
      setState(res.state)
    },
    [rounds, state],
  )

  // คีย์บอร์ด: ← ซ้าย · → ขวา · Enter/Space เจอแล้ว
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName) && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (e.key === 'ArrowLeft') pick('L')
      else if (e.key === 'ArrowRight') pick('R')
      else if (e.key === 'Enter' || e.key === ' ') pick('found')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pick])

  const done = opsDone(rounds, state)
  const total = totalOps(rounds)
  const stars = starsForScore(Math.max(40, 100 - 5 * state.mistakes))
  const r = rounds[state.round]

  return (
    <section className="dq-stage space-y-4 rounded-[1.75rem] p-3 text-white sm:p-5">
      <div className="space-y-2 px-1 pt-1">
        <div className="flex flex-wrap items-center gap-2 font-display text-base">
          <span className={chip} role="timer" aria-label={`ใช้เวลา ${clock(elapsed)}`}>
            <Timer className="size-4" aria-hidden /> {clock(elapsed)}
          </span>
          <span className={chip} aria-live="polite">
            ✓ {done}/{total} ภารกิจ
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

      {r && (
        <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
          <p className="font-display text-xl">{r.title}</p>
          <p className="text-base text-dq-100">{r.story}</p>
        </div>
      )}

      {/* ภารกิจตอนนี้ + การเทียบที่โหนดปัจจุบัน */}
      <AnimatePresence mode="wait">
        {op && (
          <motion.div
            key={`${state.round}-${state.op}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-3 text-ink shadow-lg"
          >
            <span className={`grid size-12 place-items-center rounded-xl text-2xl ${op.op === 'insert' ? 'bg-sky-100' : 'bg-violet-100'}`} aria-hidden>
              {op.op === 'insert' ? '📥' : '🔎'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl">
                {op.op === 'insert' ? 'ใส่ข้อมูล' : 'ดึงข้อมูล'} <span className="rounded-lg bg-xp-300 px-2">{op.key}</span>
              </p>
              <p className="text-base text-slate-600">
                {op.op === 'insert' ? 'เลือกทางไปจนถึงช่องว่าง แล้วหนังสือจะเข้าที่เอง' : 'เลือกทางจนเจอ แล้วกด 🎯 · ถ้าทางไปเป็นช่องว่าง แปลว่าไม่มี'}
              </p>
            </div>
            {here !== undefined && (
              <p className="font-display text-2xl tabular-nums" aria-live="polite">
                {op.key} <span className="text-action">?</span> {here}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        key={wrong?.n ?? 0}
        animate={wrong ? { x: [0, -10, 10, -6, 6, 0] } : {}}
        transition={{ duration: 0.4 }}
        className="rounded-2xl bg-dq-950/40 p-2 ring-1 ring-white/10"
      >
        <BstTreeView
          tree={state.tree}
          cursor={op ? state.cursor : null}
          fresh={state.last?.result === 'placed' ? state.last.slot : null}
          found={state.last?.result === 'found' && !op ? state.last.slot : null}
          token={op ? { slot: state.cursor, text: String(op.key), kind: op.op } : null}
          minLevels={4}
          tone="stage"
          label={`ต้นไม้มีข้อมูล ${[...state.tree.values()].join(', ')}${op && here !== undefined ? ` กำลังเทียบ ${op.key} กับ ${here}` : ''}`}
        />
      </motion.div>

      <div aria-live="assertive" className="min-h-12">
        {wrong ? (
          <p className="rounded-2xl bg-rose-500/25 px-4 py-2 text-base text-rose-50 ring-1 ring-rose-300/40">✋ ยังไม่ใช่ · {wrong.text}</p>
        ) : state.last ? (
          <motion.p
            key={`${state.round}-${state.op}-${state.last.slot}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl px-4 py-2 text-base ring-1 ${state.last.result === 'missing' ? 'bg-amber-400/20 text-amber-50 ring-amber-300/40' : 'bg-emerald-400/20 text-emerald-50 ring-emerald-300/40'}`}
          >
            {state.last.result === 'placed' && `✓ ใส่ ${state.last.op.key} แล้ว · เทียบ ${state.last.compares} ครั้ง`}
            {state.last.result === 'found' && `🎯 เจอ ${state.last.op.key} · เทียบแค่ ${state.last.compares} ครั้ง`}
            {state.last.result === 'missing' && `❌ ไม่มี ${state.last.op.key} ในต้นไม้ · เดินถึงช่องว่างหลังเทียบ ${state.last.compares} ครั้ง`}
          </motion.p>
        ) : null}
      </div>

      <div className="flex gap-2 sm:gap-3">
        <button type="button" disabled={!op} onClick={() => pick('L')} className={`${choiceBtn} bg-sky-50 text-sky-950 ring-sky-300 hover:bg-sky-100`}>
          <span aria-hidden>⬅️</span> ซ้าย
          <span className="text-sm text-sky-700">น้อยกว่า</span>
        </button>
        <button
          type="button"
          disabled={!op || op.op === 'insert'}
          onClick={() => pick('found')}
          className={`${choiceBtn} bg-emerald-50 text-emerald-950 ring-emerald-300 hover:bg-emerald-100`}
        >
          <span aria-hidden>🎯</span> เจอแล้ว
          <span className="text-sm text-emerald-700">เท่ากัน</span>
        </button>
        <button type="button" disabled={!op} onClick={() => pick('R')} className={`${choiceBtn} bg-amber-50 text-amber-950 ring-amber-300 hover:bg-amber-100`}>
          <span aria-hidden>➡️</span> ขวา
          <span className="text-sm text-amber-700">มากกว่า</span>
        </button>
      </div>
    </section>
  )
}
