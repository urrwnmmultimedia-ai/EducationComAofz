import { useEffect, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Eye, Lock, MapPin, X } from 'lucide-react'
import { MapIcon, MedalIcon, QuestIcon, TrophyIcon } from '@/components/illustrations/GameIcons'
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

// ฉากการเดินทางเต็มจอแบบหน้าเลือกตัวละครในเกม: ซ้าย = เวที (ลิง = ป่า · ควาย = ทุ่งนา แล้วเปลี่ยนตามวิวัฒนาการ)
// ขวา = หลอดพลังและตารางด่าน · แตะด่านหรือกดลูกศรเพื่อดูร่างนั้น ด่านที่ยังไม่ถึงเป็นเงาดำ
export function JourneyView({ score, stages, art: ArtC, world, info, revealAll = false, onClose }: JourneyProps & { onClose: () => void }) {
  const e = scoreEvolutionOf(score, stages)
  const [{ pick, dir }, setView] = useState({ pick: e.index, dir: 0 })
  const still = !!useReducedMotion()
  const stage = stages[pick] ?? e.stage
  const reached = pick <= e.index
  const visible = (i: number) => revealAll || i <= e.index
  const place = placeOf(world, stage.main)
  const go = (i: number) => setView({ pick: i, dir: Math.sign(i - pick) })
  const [StatusIcon, status] =
    pick === e.index
      ? [MapPin, 'อยู่ตรงนี้']
      : reached
        ? [Check, 'ผ่านมาแล้ว']
        : revealAll
          ? [Eye, 'โหมดครู: ดูร่างล่วงหน้า']
          : [Lock, `อีก ${fmt(Math.round((stage.minScore - score) * 100) / 100)} คะแนน`]
  const stats = info
    ? ([
        [<MapIcon key="i" className="size-8" />, `${info.progressPct}%`, 'เรียนแล้ว'],
        [<QuestIcon key="i" className="size-8" />, String(info.pending), 'งานค้าง'],
        [<MedalIcon key="i" rank="gold" className="size-8" />, String(info.medals.gold), 'ทอง'],
        [<MedalIcon key="i" rank="silver" className="size-8" />, String(info.medals.silver), 'เงิน'],
        [<MedalIcon key="i" rank="bronze" className="size-8" />, String(info.medals.bronze), 'ทองแดง'],
      ] as const)
    : []

  return (
    <div role="dialog" aria-modal="true" aria-label="การเดินทางวิวัฒนาการ" className="tq-journey fixed inset-0 z-[100] overflow-y-auto bg-ground text-ink lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:overflow-hidden">
      <div className="relative h-[60dvh] min-h-80 overflow-hidden lg:h-dvh">
        <Scenery world={world} main={stage.main} sun={stages.length > 1 ? pick / (stages.length - 1) : 1} still={still} />
        <div className="tq-journey-pad" aria-hidden />
        <motion.div
          key={pick}
          className="absolute bottom-[23%] left-1/2 lg:bottom-[14%]"
          initial={still ? false : { opacity: 0, x: dir < 0 ? '-110%' : '10%', scale: 0.8 }}
          animate={{ opacity: 1, x: '-50%', scale: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 18 }}
        >
          <motion.div
            animate={still || !visible(pick) ? undefined : { y: [0, -10, 0, -10, 0], rotate: [-2.5, 0, 2.5, 0, -2.5] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ArtC stage={stage.art} title={stage.name} className={`size-[min(30dvh,62vw)] drop-shadow-xl lg:size-[min(46dvh,28vw)] ${visible(pick) ? '' : 'opacity-60 brightness-0'}`} />
          </motion.div>
        </motion.div>

        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="tq-journey-plate min-w-0 px-4 py-2.5">
            <h2 className="text-2xl leading-tight sm:text-3xl">{stage.name}</h2>
            <p className="text-sm text-ink-2">{stage.tagline}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-action-strong">
              <MapPin className="size-4 shrink-0" aria-hidden /> {place}
            </p>
          </div>
          <button type="button" onClick={onClose} className="tq-journey-btn flex min-h-11 shrink-0 items-center gap-1 px-3">
            <X className="size-5" aria-hidden /> ปิด
          </button>
        </div>

        {(
          [
            [-1, ChevronLeft, 'left-3', 'ร่างก่อนหน้า'],
            [1, ChevronRight, 'right-3', 'ร่างถัดไป'],
          ] as const
        ).map(([step, Arrow, side, label]) => (
          <button
            key={step}
            type="button"
            onClick={() => go(pick + step)}
            disabled={!stages[pick + step]}
            aria-label={label}
            className={`tq-journey-btn absolute top-1/2 grid size-12 place-items-center disabled:opacity-40 ${side}`}
          >
            <Arrow className="size-7" aria-hidden />
          </button>
        ))}

        <p className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="tq-journey-chip flex items-center gap-1.5">
            <StatusIcon className="size-4" aria-hidden /> {status}
          </span>
          <span className="tq-journey-chip">ต้องได้ {stage.minScore} คะแนนขึ้นไป</span>
          <span className="tq-journey-chip">เกรด {stage.grade} {stage.gradeLabel}</span>
        </p>
      </div>

      <div className="space-y-4 p-4 lg:h-dvh lg:overflow-y-auto lg:p-6">
        <section className="tq-card p-4">
          <div className="flex items-center gap-3">
            <TrophyIcon className="size-12 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-lg">ความพยายามของฉัน</h3>
              <p className="text-sm text-ink-2">ผ่านมาแล้ว {e.index + 1}/{stages.length} ขั้น</p>
            </div>
            <p className="ml-auto whitespace-nowrap tabular-nums">
              <span className="font-display text-3xl font-bold text-action-strong">{fmt(score)}</span>/100
            </p>
          </div>
          <div className="tq-journey-bar mt-3" aria-hidden>
            <div style={{ transform: `scaleX(${Math.max(0, Math.min(100, score)) / 100})` }} />
          </div>
          <p className="mt-2 text-sm">{e.next ? `อีก ${fmt(e.toNext)} คะแนน จะเป็น “${e.next.name}”` : 'เดินทางครบทุกขั้นแล้ว สุดยอดมาก!'}</p>
          {stats.length > 0 && (
            <dl className="mt-3 grid grid-cols-5 gap-1.5 text-center">
              {stats.map(([icon, value, label]) => (
                <div key={label} className="flex flex-col-reverse items-center rounded-2xl bg-surface px-1 py-2 ring-1 ring-line">
                  <dt className="break-words text-xs text-ink-2">{label}</dt>
                  <dd className="tabular-nums">
                    <span className="grid h-9 place-items-center text-2xl" aria-hidden>{icon}</span>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <ol className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 pb-4 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4" aria-label="ขั้นวิวัฒนาการทั้งหมด">
          {stages.map((st, i) => (
            <li key={st.name} className="min-w-0">
              <button
                type="button"
                onClick={(ev) => {
                  go(i)
                  ev.currentTarget.closest('[role="dialog"]')?.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' })
                }}
                aria-pressed={i === pick}
                className={`tq-level flex h-full w-full flex-col items-center gap-1 px-1.5 pb-2 pt-2.5 text-center ${i <= e.index ? 'tq-level--done' : ''}`}
              >
                <ArtC stage={st.art} className={`size-16 ${visible(i) ? '' : 'opacity-25 brightness-0'}`} />
                <span className="text-sm leading-tight">{st.name}</span>
                <span className="text-xs text-ink-2">{st.minScore} คะแนน</span>
                <span className="tq-level-mark" aria-label={i <= e.index ? 'ถึงแล้ว' : revealAll ? 'ดูล่วงหน้า' : 'ยังไม่ถึง'}>
                  {i === e.index ? <MapPin className="size-4" aria-hidden /> : i < e.index ? <Check className="size-4" aria-hidden /> : revealAll ? <Eye className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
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
