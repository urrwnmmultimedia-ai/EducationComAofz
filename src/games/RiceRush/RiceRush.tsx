import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button } from '@/components/Button'
import { gradeJourneyOrder, gradeJourneyPick, scrambled } from '@/games/shared/logic'
import type { JourneyConfig } from '@/games/shared/schemas'
import type { GameProps, Mistake } from '@/games/shared/types'

// เส้นทางข้าวมันไก่ (engine: journey · คาบ 5)
//   จานข้าวมันไก่เดินทางไปตามเส้นทาง ฟาร์ม → … → ลูกค้า แต่ละจุดมีปัญหา 1 ข้อ
//   แตะเลือกเทคโนโลยีที่แก้ได้ (บางรอบถูกมากกว่า 1 ข้อ ต้องเลือกครบ) → ตรวจ → ดูเหตุผลของทุกตัวเลือก → ไปต่อ
//   รอบหลอก (trap) มีตัวเลือกที่ฟังดูล้ำแต่ไม่คุ้ม · รอบท้าทายสุดท้าย: แตะเรียงวิวัฒนาการตามเวลา
export function RiceRush({ config, onFinish, sfx }: GameProps<JourneyConfig>) {
  const total = config.rounds.length + (config.order ? 1 : 0)
  const [ri, setRi] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [mistakes, setMistakes] = useState<Mistake[]>([])
  const inOrder = ri >= config.rounds.length

  const advance = (ok: boolean, m: Mistake | null) => {
    const c = correct + (ok ? 1 : 0)
    const ms = m ? [...mistakes, m] : mistakes
    if (ri + 1 >= total) onFinish({ correct: c, total, mistakes: ms })
    else {
      setCorrect(c)
      setMistakes(ms)
      setRi(ri + 1)
    }
  }

  const round = config.rounds[ri]
  const stageAt = inOrder ? config.stages.length - 1 : (round?.stage ?? 0)

  return (
    <div className="flex flex-col gap-4">
      <JourneyBar stages={config.stages} at={stageAt} done={inOrder} />
      <p className="text-center font-display text-sm text-slate-500">
        รอบ {ri + 1}/{total} · ถูกแล้ว {correct} รอบ
      </p>
      <AnimatePresence mode="wait">
        <motion.div key={ri} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
          {round && !inOrder && <PickRound round={round} stage={config.stages[round.stage]!} sfx={sfx} onDone={advance} />}
          {inOrder && config.order && <OrderRound prompt={config.order.prompt} items={config.order.items} sfx={sfx} onDone={advance} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// แถบเส้นทาง: จานข้าวมันไก่ลอยไปอยู่ที่จุดของรอบนี้
function JourneyBar({ stages, at, done }: { stages: JourneyConfig['stages']; at: number; done: boolean }) {
  const n = stages.length
  const step = 100 / n
  return (
    <div className="relative rounded-3xl bg-gradient-to-r from-amber-50 to-sky-50 px-2 pb-2 pt-10 ring-1 ring-amber-100">
      <div className="absolute top-[3.6rem] h-1.5 rounded-full bg-amber-100" style={{ left: `${step / 2}%`, right: `${step / 2}%` }} aria-hidden>
        <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-action" animate={{ width: `${n > 1 ? (at / (n - 1)) * 100 : 0}%` }} transition={{ duration: 0.8 }} />
      </div>
      <motion.span
        className="absolute top-1 -ml-4 text-3xl"
        animate={{ left: `${step / 2 + at * step}%`, y: [0, -5, 0] }}
        transition={{ left: { duration: 0.8, ease: 'easeInOut' }, y: { duration: 0.7, repeat: Infinity } }}
        aria-hidden
      >
        {done ? '🏆' : '🍛'}
      </motion.span>
      <ol className="relative grid gap-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {stages.map((s, i) => (
          <li key={s.label} className="flex flex-col items-center gap-1">
            <span
              className={`grid size-10 place-items-center rounded-2xl text-xl sm:size-11 sm:text-2xl ${
                i === at ? 'scale-110 bg-white shadow-md ring-2 ring-action' : i < at || done ? 'bg-white ring-2 ring-amber-300' : 'bg-slate-100 opacity-60'
              }`}
              aria-hidden
            >
              {s.icon}
            </span>
            <span className="text-center font-display text-[11px] leading-tight text-ink sm:text-xs">{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function PickRound({
  round,
  stage,
  sfx,
  onDone,
}: {
  round: JourneyConfig['rounds'][number]
  stage: JourneyConfig['stages'][number]
  sfx: GameProps<JourneyConfig>['sfx']
  onDone: (ok: boolean, m: Mistake | null) => void
}) {
  const need = round.choices.filter((c) => c.ok).length
  const [picked, setPicked] = useState<boolean[]>(() => round.choices.map(() => false))
  const [checked, setChecked] = useState<boolean | null>(null)
  const count = picked.filter(Boolean).length

  const check = () => {
    const ok = gradeJourneyPick(round.choices, picked)
    if (ok) sfx.correct()
    else sfx.wrong()
    setChecked(ok)
  }
  const next = () => {
    const ok = !!checked
    onDone(
      ok,
      ok
        ? null
        : {
            prompt: `${stage.icon} ${stage.label}: ${round.problem}`,
            yours: round.choices.filter((_, i) => picked[i]).map((c) => c.text).join(' + ') || 'ไม่ได้เลือก',
            correct: round.choices.filter((c) => c.ok).map((c) => c.text).join(' + '),
            explain: round.choices.find((c) => c.ok)?.why,
          },
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="tq-banner relative overflow-hidden rounded-2xl p-4 text-white">
        <p className="text-sm font-semibold text-brand-100">
          {stage.icon} ปัญหาที่{stage.label} {round.trap && <span className="ml-1 rounded-full bg-sun-300 px-2 py-0.5 text-xs text-ink">⚠️ ระวังตัวหลอก</span>}
        </p>
        <p className="mt-1 text-lg font-semibold leading-snug sm:text-xl">{round.problem}</p>
      </div>
      <p className="font-display text-brand-800">
        เลือกเทคโนโลยีที่แก้ปัญหานี้ได้ {need > 1 ? `(ถูก ${need} ข้อ เลือกให้ครบ)` : '(1 ข้อ)'}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {round.choices.map((c, i) => {
          const on = picked[i]
          const reveal = checked !== null
          const tone = reveal
            ? c.ok
              ? 'bg-emerald-50 ring-mint-500'
              : on
                ? 'bg-rose-50 ring-rose-400'
                : 'bg-white ring-slate-200 opacity-70'
            : on
              ? 'bg-brand-600 text-white ring-brand-600'
              : 'bg-white ring-brand-100 hover:ring-brand-300'
          return (
            <li key={c.text}>
              <button
                type="button"
                disabled={reveal}
                aria-pressed={on}
                onClick={() => setPicked(picked.map((p, j) => (j === i ? !p : need === 1 ? false : p)))}
                className={`flex min-h-14 w-full flex-col gap-1 rounded-2xl p-3 text-left ring-2 transition ${tone}`}
              >
                <span className="font-display text-base">
                  {reveal ? (c.ok ? '✅ ' : on ? '❌ ' : '') : on ? '☑️ ' : ''}
                  {c.text}
                </span>
                {reveal && c.why && <span className="text-sm leading-relaxed text-slate-700">{c.why}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {checked === null ? (
        <Button disabled={count === 0} onClick={check}>
          ตรวจคำตอบ
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          <p role="status" className={`rounded-2xl px-4 py-2 text-center font-display ${checked ? 'bg-mint-400/25 text-emerald-900' : 'bg-rose-50 text-rose-800'}`}>
            {checked ? 'ถูกต้อง! จานข้าวมันไก่ไปต่อได้ 🎉' : 'ยังไม่ครบ/ไม่ตรง อ่านเหตุผลของแต่ละข้อแล้วไปต่อ'}
          </p>
          <Button onClick={next}>ไปจุดต่อไป →</Button>
        </div>
      )}
    </div>
  )
}

function OrderRound({ prompt, items, sfx, onDone }: { prompt: string; items: string[]; sfx: GameProps<JourneyConfig>['sfx']; onDone: (ok: boolean, m: Mistake | null) => void }) {
  const [deck] = useState(() => scrambled(items.length))
  const [order, setOrder] = useState<number[]>([])
  const [result, setResult] = useState<{ ok: boolean; inPlace: number } | null>(null)
  const full = order.length === items.length

  const check = () => {
    const r = gradeJourneyOrder(items.length, order)
    if (r.ok) sfx.correct()
    else sfx.wrong()
    setResult(r)
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="tq-banner rounded-2xl p-4 text-white">
        <p className="text-sm font-semibold text-brand-100">⭐ รอบท้าทาย</p>
        <p className="mt-1 text-lg font-semibold leading-snug sm:text-xl">{prompt}</p>
      </div>
      <ol className="flex flex-col gap-2">
        {items.map((_, pos) => {
          const v = order[pos]
          const ok = result && v === pos
          return (
            <li key={pos} className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-100 font-display text-brand-800">{pos + 1}</span>
              <button
                type="button"
                disabled={v == null || !!result}
                onClick={() => setOrder(order.slice(0, pos))}
                className={`min-h-11 flex-1 rounded-xl px-3 text-left font-display ${
                  v == null ? 'border-2 border-dashed border-brand-200 text-slate-400' : result ? (ok ? 'bg-emerald-50 ring-2 ring-mint-500' : 'bg-rose-50 ring-2 ring-rose-400') : 'bg-white ring-2 ring-brand-300'
                }`}
              >
                {v == null ? '…' : items[v]}
                {result && !ok && <span className="block text-sm font-normal text-slate-600">ที่ถูก: {items[pos]}</span>}
              </button>
            </li>
          )
        })}
      </ol>
      {!result && (
        <div className="flex flex-wrap gap-2">
          {deck
            .filter((d) => !order.includes(d))
            .map((d) => (
              <button key={d} type="button" onClick={() => setOrder([...order, d])} className="tq-press min-h-11 rounded-2xl bg-sun-300/60 px-4 font-display text-ink ring-2 ring-amber-300">
                {items[d]}
              </button>
            ))}
        </div>
      )}
      {!result ? (
        <div className="flex justify-between gap-2">
          <Button variant="ghost" disabled={!order.length} onClick={() => setOrder([])}>
            เริ่มใหม่
          </Button>
          <Button disabled={!full} onClick={check}>
            ตรวจลำดับ
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p role="status" className={`rounded-2xl px-4 py-2 text-center font-display ${result.ok ? 'bg-mint-400/25 text-emerald-900' : 'bg-rose-50 text-rose-800'}`}>
            {result.ok ? 'เรียงถูกทั้งหมด สุดยอด! 🏆' : `ถูกตำแหน่ง ${result.inPlace}/${items.length}`}
          </p>
          <Button
            onClick={() =>
              onDone(result.ok, result.ok ? null : { prompt, yours: order.map((v) => items[v]).join(' → '), correct: items.join(' → ') })
            }
          >
            ดูผลรวม →
          </Button>
        </div>
      )}
    </div>
  )
}
