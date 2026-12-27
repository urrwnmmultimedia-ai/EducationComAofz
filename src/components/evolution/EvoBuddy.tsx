import { useLive } from '@/lib/useLive'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Crown, TrendingUp, Trophy, Users } from 'lucide-react'
import { useAsync } from '@/lib/useAsync'
import { fetchEvoRace, raceSummary, reportEvo, type RaceSummary } from './evoRace'
import { scoreEvolutionOf, type ScoreStage } from './scoreEvolution'

type Art = ComponentType<{ stage: number; className?: string; title?: string }>

const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

// คะแนนวิวัฒนาการของฉัน + การแข่งในห้อง โหลดใหม่ทุกครั้งที่ refreshKey เปลี่ยน (เช่น เปลี่ยนขั้นในคาบ)
// studentId = null: ครูดูตัวอย่าง — ไม่รายงานคะแนน ไม่ดึงการแข่ง
export function useEvoState(loadScore: () => Promise<number>, studentId: string | null, stages: ScoreStage[], refreshKey: unknown = 0) {
  const res = useAsync(async () => {
    const score = await loadScore()
    if (studentId) await reportEvo(studentId, score)
    const race = studentId ? await fetchEvoRace() : null
    return { score, race: race ? raceSummary(score, race.others, stages) : null }
  }, [studentId, refreshKey])
  useLive(res.reload, studentId)
  // เก็บค่าล่าสุดไว้ระหว่างโหลดใหม่ ตัวละครไม่หายวูบ
  const last = useRef<{ score: number; race: RaceSummary | null } | null>(null)
  if (res.status === 'success') last.current = res.data
  return last.current
}

// คู่หูวิวัฒนาการในคาบ: ตัวละครขั้นปัจจุบันของนักเรียน + บทพูดของขั้นนั้น + ขั้นนี้เก็บคะแนนหมวดไหน + อันดับในห้อง
export function EvoBuddy({
  art: ArtC,
  stages,
  score,
  race,
  text,
  feeds,
  preview = false,
}: {
  art: Art
  stages: ScoreStage[]
  score: number
  race: RaceSummary | null
  text: string
  feeds: string | null
  preview?: boolean
}) {
  const e = scoreEvolutionOf(score, stages)
  // คะแนนขึ้นระหว่างคาบ: โชว์ +X สั้น ๆ ให้รู้ว่าที่ทำเมื่อกี้ช่วยให้วิวัฒนาการขึ้น
  const prev = useRef(score)
  const [gain, setGain] = useState<number | null>(null)
  useEffect(() => {
    const d = Math.round((score - prev.current) * 100) / 100
    prev.current = score
    if (d <= 0) return
    setGain(d)
    const t = setTimeout(() => setGain(null), 4000)
    return () => clearTimeout(t)
  }, [score])

  return (
    <aside
      className="relative flex items-start gap-3 rounded-[1.5rem] bg-white/90 p-3 shadow-card ring-1 ring-line backdrop-blur sm:gap-4 sm:p-4 dark:bg-dq-900/90 dark:ring-dq-800"
      aria-label={`คู่หู ${e.stage.name}`}
    >
      <div className="relative shrink-0 text-center">
        <div className="tq-evo-orb relative grid size-16 place-items-center rounded-full sm:size-20">
          <span className="tq-evo-float grid place-items-center">
            <ArtC stage={e.stage.art} className="size-12 sm:size-16" title={e.stage.name} />
          </span>
        </div>
        <AnimatePresence>
          {gain != null && (
            <motion.span
              initial={{ opacity: 0, y: 6, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute -right-2 -top-2 rounded-full bg-mint-500 px-2 py-0.5 font-display text-xs tabular-nums text-white shadow"
            >
              +{fmt(gain)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ink-2 dark:text-dq-300">
          {e.stage.name} · คะแนนรวม <span className="tabular-nums">{fmt(score)}</span>/100
        </p>
        {/* ลูกโป่งคำพูด หางชี้ไปที่ตัวละคร */}
        <p className="relative mt-1 rounded-2xl rounded-tl-md bg-surface px-3 py-2 text-base leading-relaxed text-ink dark:bg-dq-800 dark:text-dq-50">
          {text}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
          {feeds && (
            <span className="inline-flex items-center gap-1 rounded-full bg-db-50 px-2.5 py-1 text-db-700 ring-1 ring-db-100 dark:bg-db-700/30 dark:text-db-100 dark:ring-db-700/40">
              <TrendingUp className="size-3.5" aria-hidden /> ขั้นนี้เก็บคะแนน: {feeds}
            </span>
          )}
          {e.next && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gold-300/30 px-2.5 py-1 text-amber-900 ring-1 ring-gold-300/60 dark:text-amber-100">
              อีก {fmt(e.toNext)} คะแนน → {e.next.name}
            </span>
          )}
          {race && race.total > 1 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-ink-2 ring-1 ring-line dark:bg-dq-800 dark:text-dq-200 dark:ring-dq-700">
              <Trophy className="size-3.5" aria-hidden /> อันดับ {race.rank}/{race.total} ในห้อง
              {race.gapToNext != null ? ` · ห่างคนข้างหน้า ${fmt(race.gapToNext)}` : ' · นำห้องอยู่'}
            </span>
          )}
          {preview && <span className="rounded-full bg-xp-300/40 px-2.5 py-1 text-ink">โหมดครู: นักเรียนเห็นตัวละครของตัวเอง</span>}
        </div>
      </div>
    </aside>
  )
}

// เส้นทางแข่งวิวัฒนาการของห้อง: ทุกขั้นเรียงจากซ้ายไปขวา บอกว่ามีเพื่อนอยู่ขั้นละกี่คน (ไม่มีชื่อ) และฉันอยู่ตรงไหน
export function EvoRaceTrack({
  art: ArtC,
  stages,
  score,
  race,
  title = 'แข่งวิวัฒนาการในห้อง',
}: {
  art: Art
  stages: ScoreStage[]
  score: number
  race: RaceSummary
  title?: string
}) {
  const e = scoreEvolutionOf(score, stages)
  const leader = stages[race.leaderIndex]
  return (
    <section className="tq-card p-4 sm:p-5 dark:bg-dq-900 dark:ring-dq-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg text-ink dark:text-white">
          <Users className="size-5 text-action" aria-hidden /> {title}
        </h2>
        <p className="text-sm text-ink-2 dark:text-dq-300">
          ฉันอันดับ <b className="tabular-nums text-ink dark:text-white">{race.rank}</b> จาก {race.total} คน
          {race.gapToNext != null && <> · ห่างคนข้างหน้า {fmt(race.gapToNext)} คะแนน</>}
        </p>
      </div>
      {/* 12 ขั้น: จอเล็กแบ่ง 2 แถว (ไม่ต้องเลื่อนข้าง ตัวฉันไม่หลุดจอ) */}
      <ol className="mt-3 grid grid-cols-6 gap-1 sm:grid-cols-12" aria-label="จำนวนเพื่อนในแต่ละขั้น">
        {stages.map((st, i) => {
          const mine = i === e.index
          const n = race.counts[i] ?? 0
          const lead = i === race.leaderIndex
          return (
            <li
              key={st.name}
              className={`relative flex min-w-0 flex-col items-center rounded-2xl px-1 pb-1.5 pt-2 ${
                mine ? 'bg-gold-300/35 ring-2 ring-gold-400' : n > 0 ? 'bg-surface dark:bg-dq-800' : ''
              }`}
              title={`${st.name} (${st.minScore}+ คะแนน)${n ? ` · เพื่อน ${n} คน` : ''}`}
            >
              {lead && <Crown className="absolute -top-1.5 size-4 fill-gold-300 text-amber-600" aria-label="ผู้นำห้อง" />}
              <ArtC stage={st.art} className={`size-9 sm:size-10 ${n > 0 || mine ? '' : 'opacity-30 grayscale'}`} />
              <span className="mt-0.5 text-[0.65rem] tabular-nums text-ink-2 dark:text-dq-300">{st.minScore}</span>
              <span className={`text-xs font-semibold tabular-nums ${mine ? 'text-amber-900 dark:text-amber-100' : 'text-ink-2 dark:text-dq-300'}`}>
                {mine ? 'ฉัน' : n > 0 ? `${n} คน` : '–'}
              </span>
              {mine && n > 0 && <span className="text-[0.65rem] text-ink-2 dark:text-dq-300">+{n} คน</span>}
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-sm text-ink-2 dark:text-dq-300">
        {leader && race.leaderIndex > e.index
          ? `ผู้นำห้องเป็น "${leader.name}" แล้ว ทำงานและเกมให้ครบเพื่อไล่ให้ทัน`
          : 'ตอนนี้ฉันอยู่ขั้นสูงสุดของห้อง รักษาไว้ให้ได้'}{' '}
        · ไม่แสดงชื่อและคะแนนของเพื่อน
      </p>
    </section>
  )
}
