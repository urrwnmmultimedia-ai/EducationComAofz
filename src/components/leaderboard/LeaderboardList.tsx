import { useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Avatar } from '@/components/characters/Characters'
import type { World } from '@/components/evolution/journeyScenery'
import { scoreEvolutionOf, type ScoreStage } from '@/components/evolution/scoreEvolution'
import { ArenaScene, MoundStand, TreeStand } from './arenaArt'

export interface BoardRow {
  rank: number
  nickname: string
  avatar: string
  is_me: boolean
  classroom_name?: string | null
  number?: number | null
  score?: number // คะแนนเก็บ 0–100 (migration 040) · ฐานข้อมูลเก่าไม่มี
  female?: boolean // เพศของตัวละคร (migration 043) · ฐานข้อมูลเก่าไม่มี
}

type Art = ComponentType<{ stage: number; className?: string; title?: string; female?: boolean }>

// ข้อมูลเล็กใต้ชื่อ: ห้อง · เลขที่ (ฐานข้อมูลก่อน 036 ไม่มีเลขที่)
export const rowMeta = (r: BoardRow) => [r.classroom_name, r.number != null ? `เลขที่ ${r.number}` : null].filter(Boolean).join(' · ')

const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

// สนามแข่งของแต่ละชั้น: ม.3 ลิงชิงกล้วยทองในป่า · ม.5 ควายชิงรวงข้าวทองในทุ่งนา
const ARENA = {
  forest: { title: 'ศึกชิงเจ้าป่า', prize: '🍌' },
  field: { title: 'ศึกชิงเจ้าทุ่ง', prize: '🌾' },
} as const

const TOP = 10 // จำนวนคนที่ติดอันดับ = จำนวนขั้นบันได

// แท่นและตัวละครของอันดับ 1, 2, 3
// ระดับเท้าของตัวละครแต่ละขั้น (% จากขอบบนของภาพ) ใช้วางให้เหยียบแท่นพอดี
const FEET: Record<World, number[]> = {
  forest: [92, 92, 92, 92, 93, 92, 93, 93, 93, 93, 93, 93],
  field: [84, 84, 84, 84, 79, 88, 88, 88, 89, 89, 89, 92],
}

// ตำแหน่งยอดหัวของตัวละครแต่ละขั้น [ซ้าย %, บน %] — มงกุฎจะวางตรงนั้น (ทุยสี่ขาหัวอยู่ด้านซ้าย)
const HEAD: Record<World, [number, number][]> = {
  forest: [[51, 37], [45, 37], [50, 37], [47, 37], [50, 27], [49, 35], [50, 26], [46, 23], [50, 23], [50, 26], [50, 26], [50, 26]],
  field: [[31, 38], [31, 39], [31, 39], [31, 39], [33, 27], [50, 30], [50, 34], [50, 34], [50, 23], [50, 23], [50, 23], [50, 15]],
}

function Crown({ at: [x, y] }: { at: [number, number] }) {
  return (
    <svg data-crown aria-label="ที่ 1" viewBox="0 0 100 70" className="absolute w-[36%] -translate-x-1/2 -translate-y-[82%] drop-shadow-[0_2px_2px_rgb(0_0_0/0.45)]" style={{ left: `${x}%`, top: `${y}%` }}>
      <path d="M8 62 L4 18 L28 36 L50 6 L72 36 L96 18 L92 62 Z" fill="#fbbf24" stroke="#92400e" strokeWidth="4" strokeLinejoin="round" />
      <path d="M9 52 H91" stroke="#92400e" strokeWidth="3" />
      <circle cx="4" cy="16" r="5" fill="#fde68a" />
      <circle cx="50" cy="6" r="6" fill="#fde68a" />
      <circle cx="96" cy="16" r="5" fill="#fde68a" />
      <circle cx="50" cy="42" r="6" fill="#dc2626" />
    </svg>
  )
}

// ความกว้างและความสูงที่เหลือของจอ สนามแข่งจึงเต็มจอพอดี ไม่ต้องเลื่อน
function useFreeSpace() {
  const ref = useRef<HTMLElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current
      if (!el) return
      // ระยะใต้สนาม = ขอบล่างของกรอบหน้า (เผื่อที่ให้แถบเมนูมือถือ)
      let reserved = 4
      for (let p = el.parentElement; p; p = p.parentElement) reserved += parseFloat(getComputedStyle(p).paddingBottom) || 0
      const nav = document.querySelector<HTMLElement>('[data-bottom-nav]')
      if (nav?.offsetHeight) reserved = Math.max(reserved, window.innerHeight - nav.getBoundingClientRect().top + 8)
      const width = el.clientWidth
      const height = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - reserved
      setBox((b) => (b.width === width && b.height === height ? b : { width, height }))
    }
    measure()
    // แถบเตือนใส่รูป ฯลฯ โผล่ทีหลังแล้วดันสนามลง → วัดใหม่
    const watch = new ResizeObserver(measure)
    watch.observe(document.body)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  })
  return [ref, box] as const
}

// อันดับตามคะแนนเก็บ ใช้ทั้ง ม.3 และ ม.5
// - 10 อันดับแรกยืนเป็นขั้นบันได ซ้ายสูงสุด (1) ไล่ลงไปขวา (10) · จอแคบแบ่งเป็น 2 ช่วง ช่วงละ 5
// - ตัวละครตามขั้นวิวัฒนาการของตัวเอง + รูปของตัวเอง
// - ฉันยังไม่ติดอันดับ: ตัวละครของฉันอยู่มุมขวาบน บอกว่าอีกกี่คะแนนจะติด
export function LeaderboardList({
  rows,
  showRoom = false,
  world = 'forest',
  art: ArtC,
  stages,
}: {
  rows: BoardRow[]
  showRoom?: boolean
  world?: World
  art: Art
  stages: ScoreStage[]
}) {
  const [arenaRef, box] = useFreeSpace()
  const still = useReducedMotion() ?? false
  const arena = ARENA[world]
  const ready = rows.every((r) => r.score !== undefined)
  const me = rows.find((r) => r.is_me)
  const top = rows.filter((r) => r.rank <= TOP && (r.score ?? 0) > 0)
  // คะแนนเท่ากัน: ฉันได้อยู่ก่อน จะได้ไม่หลุดจากจอ
  const shown = [...top].sort((a, b) => a.rank - b.rank || Number(b.is_me) - Number(a.is_me)).slice(0, TOP)
  const outside = me && !top.includes(me) ? me : null
  // คนที่คะแนนน้อยสุดในกลุ่ม = เส้นติดอันดับ (ยังมีไม่ถึง 10 คน = มีคะแนนก็ติด)
  const need = outside && top.length >= TOP ? Math.round((Math.min(...top.map((r) => r.score ?? 0)) - (outside.score ?? 0)) * 100) / 100 : null

  // ตัวละครตามขั้นของคะแนน + รูปของตัวเองประกอบ
  const hero = (r: BoardRow, size: number, ring = 'ring-2', crowned = false) => {
    const stage = scoreEvolutionOf(r.score ?? 0, stages).stage
    return (
      <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
        <ArtC stage={stage.art} className={`size-full drop-shadow-[0_8px_6px_rgb(0_0_0/0.45)]`} title={stage.name} female={r.female ?? (r.is_me ? undefined : false)} />
        {crowned && <Crown at={HEAD[world][stage.art] ?? [50, 25]} />}
        <span className={`absolute bottom-[14%] -right-[10%] block w-[40%] overflow-hidden rounded-full bg-white shadow-lg ring-gold-300 ${ring}`}>
          <Avatar name={r.avatar} className="aspect-square h-auto w-full rounded-full object-cover" />
        </span>
      </span>
    )
  }

  // ขนาดของขั้นบันไดคิดจากพื้นที่จริง
  const width = box.width || 1200
  const height = box.height || 480
  const perFlight = width >= 760 ? TOP : TOP / 2
  const flights = TOP / perFlight
  const colW = (width - 16) / perFlight - 4
  // จอกว้าง การ์ดของฉันลอยมุมขวาบนเหนือขั้นล่าง ๆ ได้ · จอแคบต้องกันที่ไว้
  const wide = perFlight === TOP
  const flightH = Math.max(150, (height - 44 - (outside && !wide ? 56 : 0)) / flights)
  const fullMeta = colW >= 96 && flightH >= 260
  const showMeta = fullMeta || showRoom // อันดับรวมต้องเห็นว่าแต่ละคนอยู่ห้องไหน
  const labelH = showMeta ? 46 : 32
  const charSize = Math.round(Math.max(38, Math.min(colW * 0.92, flightH * 0.3, 150)))
  // เหลือจากตัวละคร ป้ายชื่อ ยอดแท่น และที่ว่างเหนือหัวอันดับ 1 = ความสูงของแท่นสูงสุด
  const maxStep = Math.max(48, flightH - charSize * 0.9 - labelH - 30)
  const minStep = Math.max(34, maxStep * 0.22)

  const feet = (r: BoardRow) => FEET[world][scoreEvolutionOf(r.score ?? 0, stages).stage.art] ?? 90

  return (
    <section
      ref={arenaRef}
      className="relative isolate flex flex-col justify-end gap-1 overflow-hidden rounded-3xl p-2 text-white shadow-card"
      style={{ minHeight: box.height > 0 ? box.height : undefined }}
    >
      <div className="absolute inset-0 -z-10">
        <ArenaScene world={world} />
        {/* หรี่ฉากหลัง ให้แท่นและตัวละครเด่นกว่า */}
        <div className={`absolute inset-0 ${world === 'forest' ? 'bg-teal-950/45' : 'bg-indigo-950/35'}`} />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-b from-transparent to-black/55" />
      </div>

      {/* หัวสนาม: ชื่อศึกซ้าย · การ์ดของฉัน (ยังไม่ติดอันดับ) มุมขวาบน */}
      <div className="absolute left-2 top-2 z-30 sm:left-3 sm:top-3">
        <h2 className="rounded-full bg-black/50 px-3 py-0.5 text-base font-semibold sm:text-lg">
          {arena.prize} {arena.title}
        </h2>
      </div>
      {ready && outside && (
        <aside className="absolute right-2 top-2 z-30 flex max-w-[62%] items-center gap-2 rounded-2xl bg-sun-300 py-1 pl-1.5 pr-2.5 text-ink shadow-lg ring-2 ring-white sm:right-3 sm:top-3 sm:gap-3" aria-label="อันดับของฉัน">
          {hero(outside, wide ? 56 : 40, 'ring-1')}
          <span className="min-w-0 pl-1 leading-tight">
            <span className="block truncate text-[0.7rem] font-semibold sm:text-xs">
              {outside.nickname} (ฉัน) · {fmt(outside.score ?? 0)} คะแนน
            </span>
            <span className="block font-display text-xs font-bold text-action-strong sm:text-base">
              {need != null ? `อีก ${fmt(need)} คะแนนติด Top 10` : 'ได้คะแนนแรกก็ติด Top 10'}
            </span>
          </span>
        </aside>
      )}

      {!ready ? (
        <p className="m-auto rounded-2xl bg-black/55 px-4 py-2 text-center">อันดับกำลังปรับปรุง เดี๋ยวกลับมาดูใหม่นะ</p>
      ) : shown.length === 0 ? (
        <p className="m-auto rounded-2xl bg-black/55 px-4 py-3 text-center">
          <span className="block text-5xl" aria-hidden>
            {arena.prize}
          </span>
          บัลลังก์ยังว่าง ใครเก็บคะแนนได้ก่อนขึ้นครองเลย
        </p>
      ) : (
        Array.from({ length: flights }, (_, f) => (
          <ol key={f} className="grid items-end gap-1" style={{ gridTemplateColumns: `repeat(${perFlight}, minmax(0, 1fr))` }} aria-label={`บันไดอันดับ ${f * perFlight + 1} ถึง ${(f + 1) * perFlight}`}>
            {Array.from({ length: perFlight }, (_, i) => {
              const at = f * perFlight + i
              const r = shown[at]
              const rank = r?.rank ?? at + 1
              // ความสูงแท่นตามอันดับในช่วงบันไดของตัวเอง
              const level = Math.max(0, Math.min(1, ((f + 1) * perFlight - rank) / (perFlight - 1)))
              const step = Math.round(minStep + (maxStep - minStep) * level)
              return (
                <li key={at} className="flex min-w-0 flex-col items-center text-center" title={r ? `${r.nickname} ${rowMeta(r)}` : undefined}>
                  {r && rank === 1 && (
                    <span className="text-xl leading-none sm:text-3xl" aria-hidden>
                      {arena.prize}
                    </span>
                  )}
                  {r && (
                    // ดึงลงเท่าช่องว่างใต้เท้าในภาพ เท้าจึงเหยียบยอดแท่นพอดี · ขยับแบบหายใจ เท้าไม่ลอย
                    <motion.div
                      className="relative z-20"
                      style={{ marginBottom: -Math.round(charSize * (1 - feet(r) / 100)) - (world === 'forest' ? Math.round(colW * 0.07) : 2), originY: feet(r) / 100 }}
                      animate={still ? undefined : { scaleY: [1, rank === 1 ? 1.08 : 1.035, 1] }}
                      transition={{ duration: rank === 1 ? 1.4 : 2.2, repeat: Infinity, delay: (at % 5) * 0.25 }}
                    >
                      {hero(r, charSize, 'ring-2', rank === 1)}
                    </motion.div>
                  )}
                  <span className={`relative block w-full [filter:drop-shadow(0_0_2px_rgb(255_236_160))_drop-shadow(0_5px_7px_rgb(0_0_0/0.65))] ${r ? '' : 'opacity-60'}`}>
                    {world === 'forest' ? <TreeStand height={step} width={colW} seed={at * 13 + 3} /> : <MoundStand height={step} seed={at * 13 + 3} />}
                    {/* จอแคบ: เลขอันดับไปอยู่หน้าชื่อ จะได้เห็นลำต้น/เนินเต็ม ๆ (ขั้นว่างยังแสดงเลขบนแท่น) */}
                    {(wide || !r) && (
                      <span className="absolute bottom-1 left-1/2 z-10 grid h-6 min-w-6 -translate-x-1/2 place-items-center rounded-full bg-black/60 px-1 font-display text-sm font-bold tabular-nums ring-2 ring-gold-300 sm:h-8 sm:min-w-8 sm:text-lg">
                        {rank}
                      </span>
                    )}
                  </span>
                  <span
                    className={`block w-full overflow-hidden rounded-lg px-0.5 leading-tight ${!r ? 'bg-black/35' : r.is_me ? 'bg-sun-300 text-ink' : 'bg-white/95 text-ink'}`}
                    style={{ height: labelH }}
                  >
                    {r && (
                      <>
                        <span className="block truncate text-xs font-semibold sm:text-sm">
                          {!wide && <b className="mr-0.5 text-amber-700">{rank}.</b>}
                          {r.nickname}
                          {r.is_me && ' (ฉัน)'}
                        </span>
                        {showMeta && <span className="block truncate text-[0.65rem]">{fullMeta ? rowMeta(r) : r.classroom_name}</span>}
                        <span className="block truncate text-[0.7rem] font-bold tabular-nums text-action-strong sm:text-xs">{fmt(r.score ?? 0)} คะแนน</span>
                      </>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        ))
      )}

      {ready && top.length > shown.length && <p className="text-center text-sm">และอีก {top.length - shown.length} คน คะแนนติดอันดับเท่ากัน</p>}
    </section>
  )
}
