import { useEffect, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { scoreEvolutionOf, type ScoreStage } from './scoreEvolution'
import { Scenery, type World, placeOf } from './journeyScenery'

type Art = ComponentType<{ stage: number; className?: string; title?: string }>

export interface JourneyInfo {
  medals: { gold: number; silver: number; bronze: number }
  pending: number
  progressPct: number
}

export interface JourneyProps {
  score: number
  stages: ScoreStage[]
  art: Art
  world: World
  info?: JourneyInfo
  // ครูดูตัวอย่าง: เปิดให้เห็นทุกร่าง ไม่เป็นเงาดำ
  revealAll?: boolean
}

const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

// ฉากการเดินทางเต็มจอ: ตัวละครเดินในโลกของขั้นนั้น (ลิง = ป่า · ควาย = ทุ่งนา แล้วเปลี่ยนตามวิวัฒนาการ)
// แตะขั้นไหนก็ได้เพื่อดูฉากและข้อมูลของขั้นนั้น ขั้นที่ยังไม่ถึงเป็นเงาดำ
export function JourneyView({ score, stages, art: ArtC, world, info, revealAll = false, onClose }: JourneyProps & { onClose: () => void }) {
  const e = scoreEvolutionOf(score, stages)
  const [pick, setPick] = useState(e.index)
  const still = !!useReducedMotion()
  const stage = stages[pick] ?? e.stage
  const reached = pick <= e.index
  const visible = (i: number) => revealAll || i <= e.index
  const place = placeOf(world, stage.main)
  const status = pick === e.index ? '📍 อยู่ตรงนี้' : reached ? '✓ ผ่านมาแล้ว' : revealAll ? '👩‍🏫 โหมดครู: ดูร่างล่วงหน้า' : `🔒 อีก ${fmt(Math.round((stage.minScore - score) * 100) / 100)} คะแนน`
  const stats = info
    ? [
        ['📚', `${info.progressPct}%`, 'เรียนแล้ว'],
        ['📝', String(info.pending), 'งานค้าง'],
        ['🥇', String(info.medals.gold), 'ทอง'],
        ['🥈', String(info.medals.silver), 'เงิน'],
        ['🥉', String(info.medals.bronze), 'ทองแดง'],
      ]
    : []

  return (
    <div role="dialog" aria-modal="true" aria-label="การเดินทางวิวัฒนาการ" className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-slate-950 text-white">
      <div className="relative h-[56dvh] min-h-72 shrink-0 overflow-hidden">
        <Scenery world={world} main={stage.main} sun={stages.length > 1 ? pick / (stages.length - 1) : 1} still={still} />
        <motion.div
          key={pick}
          className="absolute bottom-[7%] left-1/2"
          initial={still ? false : { opacity: 0, x: '-90%' }}
          animate={{ opacity: 1, x: '-50%' }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        >
          <motion.div
            animate={still || !visible(pick) ? undefined : { y: [0, -10, 0, -10, 0], rotate: [-2.5, 0, 2.5, 0, -2.5] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ArtC stage={stage.art} title={stage.name} className={`size-[24dvh] drop-shadow-[0_10px_8px_rgb(0_0_0/0.4)] ${visible(pick) ? '' : 'opacity-60 brightness-0'}`} />
          </motion.div>
        </motion.div>
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-4 pb-10">
          <div className="min-w-0">
            <p className="text-sm text-white/80">🗺️ {place}</p>
            <p className="font-display text-2xl leading-tight sm:text-3xl">{stage.name}</p>
            <p className="text-sm text-white/85">{stage.tagline}</p>
          </div>
          <button type="button" onClick={onClose} className="tq-press min-h-11 shrink-0 rounded-2xl bg-white/20 px-4 font-semibold ring-1 ring-white/40">
            ✕ ปิด
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl space-y-4 p-4">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-white/10 px-3 py-1 font-semibold">{status}</span>
          <span className="rounded-full bg-white/10 px-3 py-1">ต้องได้ {stage.minScore} คะแนนขึ้นไป</span>
          <span className="rounded-full bg-white/10 px-3 py-1">
            เกรด {stage.grade} · {stage.gradeLabel}
          </span>
        </p>

        <section className="rounded-3xl bg-white/5 p-4 ring-1 ring-white/10">
          <p className="font-semibold">
            ความพยายามของฉัน: <span className="font-display tabular-nums">{fmt(score)}</span>/100 · ผ่านมาแล้ว {e.index + 1}/{stages.length} ขั้น
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300" style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
          </div>
          <p className="mt-2 text-sm text-white/80">{e.next ? `อีก ${fmt(e.toNext)} คะแนน จะเป็น “${e.next.name}”` : '🏆 เดินทางครบทุกขั้นแล้ว สุดยอดมาก!'}</p>
          {stats.length > 0 && (
            <dl className="mt-3 grid grid-cols-5 gap-1.5 text-center">
              {stats.map(([icon, value, label]) => (
                <div key={label} className="flex flex-col-reverse rounded-2xl bg-white/10 px-1 py-2">
                  <dt className="break-words text-xs text-white/70">{label}</dt>
                  <dd className="whitespace-nowrap font-display text-sm tabular-nums sm:text-base">
                    <span aria-hidden>{icon}</span> {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <ol className="grid gap-2 sm:grid-cols-2" aria-label="ขั้นวิวัฒนาการทั้งหมด">
          {stages.map((s, i) => (
            <li key={s.name}>
              <button
                type="button"
                onClick={(ev) => {
                  setPick(i)
                  ev.currentTarget.closest('[role="dialog"]')?.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' })
                }}
                aria-pressed={i === pick}
                className={`tq-press flex w-full items-center gap-3 rounded-2xl p-2 text-left ring-1 ${i === pick ? 'bg-white/15 ring-amber-300' : 'bg-white/5 ring-white/10'}`}
              >
                <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-white/90">
                  <ArtC stage={s.art} className={`size-12 ${visible(i) ? '' : 'opacity-25 brightness-0'}`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {s.name}
                    {i === e.index && ' 📍'}
                  </span>
                  <span className="block text-xs text-white/70">{s.tagline}</span>
                  <span className="block text-xs text-white/60">
                    {s.minScore} คะแนน · เกรด {s.grade} · {placeOf(world, s.main)}
                  </span>
                </span>
                <span className="shrink-0" aria-label={i <= e.index ? 'ถึงแล้ว' : revealAll ? 'ดูล่วงหน้า' : 'ยังไม่ถึง'}>
                  {i <= e.index ? '✅' : revealAll ? '👁️' : '🔒'}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

export function JourneyScene(props: JourneyProps & { onClose: () => void }) {
  const { onClose } = props
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return createPortal(<JourneyView {...props} />, document.body)
}
