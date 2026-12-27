import { useCallback, useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router'
import { motion, useReducedMotion } from 'framer-motion'
import { JourneyScene } from '@/components/evolution/JourneyScene'
import { placeOf, Scenery, type World } from '@/components/evolution/journeyScenery'
import { scoreEvolutionOf, type ScoreStage } from '@/components/evolution/scoreEvolution'
import { ProgressBar } from '@/components/StatusViews'
import { computeGrade, formatGrade, type GradeStep } from '@/lib/grade'
import type { countProgress } from './progress'

export interface ExamScore {
  points: number | null // null = ยังไม่มีคะแนน
  weight: number // คะแนนเต็มของส่วนนี้
}

const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

function Stat({ icon, label, children, tone }: { icon: string; label: string; children: ReactNode; tone: string }) {
  return (
    <section className={`min-w-0 rounded-3xl p-4 shadow-card ring-1 ${tone} dark:bg-dq-900 dark:ring-dq-800`}>
      <h2 className="text-sm font-semibold text-ink-2 dark:text-dq-300">
        <span aria-hidden>{icon}</span> {label}
      </h2>
      {children}
    </section>
  )
}

function Exam({ icon, label, exam }: { icon: string; label: string; exam: ExamScore }) {
  return (
    <Stat icon={icon} label={label} tone="bg-violet-50 ring-violet-200">
      {exam.points == null ? (
        <>
          <p className="mt-1 font-display text-xl text-ink dark:text-white">ยังไม่มีคะแนน</p>
          <p className="text-sm text-ink-2 dark:text-dq-300">เต็ม {fmt(exam.weight)} คะแนน</p>
        </>
      ) : (
        <>
          <p className="mt-1 font-display text-3xl tabular-nums text-ink dark:text-white">
            {fmt(exam.points)} / {fmt(exam.weight)}
          </p>
          <ProgressBar value={exam.weight ? (exam.points / exam.weight) * 100 : 0} className="mt-2" />
        </>
      )}
    </Stat>
  )
}

// หัวหน้า "ฉัน": ฉากวิวัฒนาการของฉัน + ความก้าวหน้าทั้งหมด (งานค้าง · บทเรียน · กลางภาค · ปลายภาค · คะแนนรวม)
export function ProgressHero({
  score,
  stages,
  art: ArtC,
  world,
  pending,
  progress,
  midterm,
  final,
  gradeScale,
  medals = { gold: 0, silver: 0, bronze: 0 },
  revealAll = false,
  lessonNote,
}: {
  score: number
  stages: ScoreStage[]
  art: ComponentType<{ stage: number; className?: string; title?: string }>
  world: World
  pending: { title: string; to: string }[]
  progress: ReturnType<typeof countProgress>
  midterm: ExamScore
  final: ExamScore
  gradeScale?: readonly GradeStep[]
  medals?: { gold: number; silver: number; bronze: number }
  revealAll?: boolean
  lessonNote?: string
}) {
  const e = scoreEvolutionOf(score, stages)
  const still = !!useReducedMotion()
  const [journey, setJourney] = useState(false)
  const close = useCallback(() => setJourney(false), [])
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-3xl bg-slate-900 text-white shadow-card" aria-label="วิวัฒนาการของฉัน">
        <div className="relative h-64 sm:h-80">
          <Scenery world={world} main={e.stage.main} sun={stages.length > 1 ? e.index / (stages.length - 1) : 1} still={still} />
          <motion.div
            className="absolute bottom-[6%] left-1/2 -translate-x-1/2"
            animate={still ? undefined : { y: [0, -8, 0], rotate: [-2, 2, -2] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ArtC stage={e.stage.art} title={e.stage.name} className="size-32 drop-shadow-[0_10px_8px_rgb(0_0_0/0.4)] sm:size-44" />
          </motion.div>
          <div className="absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent p-3 pb-8 sm:p-4 sm:pb-10">
            <div className="min-w-0">
              <p className="text-sm text-white/85">🗺️ {placeOf(world, e.stage.main)}</p>
              <p className="font-display text-2xl leading-tight sm:text-3xl">{e.stage.name}</p>
              <p className="text-sm text-white/85">{e.stage.tagline}</p>
            </div>
            <button type="button" onClick={() => setJourney(true)} className="tq-press min-h-11 rounded-2xl bg-white/25 px-4 text-sm font-semibold ring-1 ring-white/50">
              ดูการเดินทางเต็มจอ →
            </button>
          </div>
        </div>

        <div className="space-y-2 p-3 sm:p-4">
          <p className="text-sm">
            {e.next ? (
              <>
                อีก <b className="tabular-nums text-amber-300">{fmt(e.toNext)}</b> คะแนน จะเป็น “{e.next.name}”
              </>
            ) : (
              '🏆 เดินทางครบทุกขั้นแล้ว สุดยอดมาก!'
            )}
          </p>
          {/* เส้นทางทุกขั้น: ถึงแล้วเป็นสี ยังไม่ถึงเป็นเงา */}
          <ol className="grid grid-cols-6 gap-1 sm:grid-cols-12" aria-label="ขั้นวิวัฒนาการทั้งหมด">
            {stages.map((s, i) => (
              <li
                key={s.name}
                className={`flex min-w-0 flex-col items-center rounded-xl py-1 ${i === e.index ? 'bg-amber-300 text-ink' : 'bg-white/10'}`}
                title={`${s.name} · ${s.minScore} คะแนน`}
              >
                <span className="grid size-10 place-items-center rounded-full bg-white/90">
                  <ArtC stage={s.art} className={`size-9 ${revealAll || i <= e.index ? '' : 'opacity-25 brightness-0'}`} />
                </span>
                <span className="text-[0.65rem] font-semibold tabular-nums">{i === e.index ? 'ฉัน' : s.minScore}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat icon="📝" label="งานค้าง" tone={pending.length ? 'bg-rose-50 ring-rose-200' : 'bg-emerald-50 ring-emerald-200'}>
          <p className="mt-1 font-display text-3xl tabular-nums text-ink dark:text-white">{pending.length} ชิ้น</p>
          {pending.length === 0 ? (
            <p className="text-sm text-ink-2 dark:text-dq-300">ส่งครบแล้ว เยี่ยมมาก</p>
          ) : (
            <ul className="mt-1 space-y-0.5 text-sm">
              {pending.slice(0, 3).map((a, i) => (
                <li key={`${a.to}-${i}`}>
                  <Link to={a.to} className="break-words text-action-strong hover:underline dark:text-brand-300">
                    {a.title}
                  </Link>
                </li>
              ))}
              {pending.length > 3 && <li className="text-ink-2 dark:text-dq-300">และอีก {pending.length - 3} ชิ้น</li>}
            </ul>
          )}
        </Stat>

        <Stat icon="📚" label="บทเรียน" tone="bg-sky-50 ring-sky-200">
          <p className="mt-1 font-display text-3xl tabular-nums text-ink dark:text-white">ผ่าน {progress.done} คาบ</p>
          <p className="text-sm font-semibold text-ink-2 dark:text-dq-300">
            เหลืออีก {progress.left} คาบ จาก {progress.total}
          </p>
          <ProgressBar value={pct} className="mt-2" />
          <p className="mt-1 text-sm text-ink-2 dark:text-dq-300">
            ครบ {progress.unitsDone} จาก {progress.unitsTotal} หน่วย
          </p>
          {lessonNote && <p className="text-xs text-ink-2 dark:text-dq-300">{lessonNote}</p>}
        </Stat>

        <Exam icon="✏️" label="สอบกลางภาค" exam={midterm} />
        <Exam icon="🎓" label="สอบปลายภาค" exam={final} />

        <Stat icon="⭐" label="คะแนนรวม" tone="col-span-2 bg-amber-50 ring-amber-200 md:col-span-2 xl:col-span-1">
          <p className="mt-1 font-display text-3xl tabular-nums text-ink dark:text-white">{fmt(score)} / 100</p>
          <p className="text-sm font-semibold text-ink-2 dark:text-dq-300">เกรดตอนนี้ {formatGrade(computeGrade(score, gradeScale))}</p>
          <p className="mt-1 text-sm text-ink-2 dark:text-dq-300">
            🥇 {medals.gold} 🥈 {medals.silver} 🥉 {medals.bronze}
          </p>
        </Stat>
      </div>

      {journey && (
        <JourneyScene
          score={score}
          stages={stages}
          art={ArtC}
          world={world}
          info={{ medals, pending: pending.length, progressPct: pct }}
          revealAll={revealAll}
          onClose={close}
        />
      )}
    </div>
  )
}
