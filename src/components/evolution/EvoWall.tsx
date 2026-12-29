import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link } from 'react-router'
import { scoreEvolutionOf, type ScoreStage } from './scoreEvolution'

export interface EvoWallRow {
  id: string
  name: string
  room: string
  number: number | null
  score: number
  grade: string
  to: string
  female: boolean
}

type Art = ComponentType<{ stage: number; className?: string; title?: string; female?: boolean }>

const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

// การ์ดวิวัฒนาการของนักเรียนทุกคน (หน้าครู) · คะแนนเปลี่ยนแล้วการ์ดเด้งบอกว่าเพิ่ม/ลดเท่าไร
export function EvoWall({ rows, stages, art }: { rows: EvoWallRow[]; stages: ScoreStage[]; art: Art }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'number' | 'high' | 'low'>('number')
  const [gender, setGender] = useState<'all' | 'male' | 'female'>('all')
  const q = query.trim().toLowerCase()
  const shown = rows.filter((r) => (gender === 'all' || r.female === (gender === 'female')) && (!q || r.name.toLowerCase().includes(q) || String(r.number ?? '') === q))
  // "number" = ลำดับเดิมที่ส่งเข้ามา (ห้อง → เลขที่)
  if (sort !== 'number') shown.sort((a, b) => (sort === 'high' ? b.score - a.score : a.score - b.score))
  if (rows.length === 0)
    return (
      <div className="space-y-3">
        <StageGallery stages={stages} art={art} />
        <p className="rounded-3xl bg-white p-5 text-slate-500 ring-1 ring-line">ยังไม่มีนักเรียนในห้องนี้</p>
      </div>
    )
  return (
    <div className="space-y-3">
      <StageGallery stages={stages} art={art} />
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหาชื่อ หรือเลขที่"
          aria-label="ค้นหานักเรียน"
          className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-line bg-white px-3 sm:max-w-xs"
        />
        <select value={gender} onChange={(e) => setGender(e.target.value as typeof gender)} aria-label="เพศ" className="min-h-11 rounded-xl border-2 border-line bg-white px-3">
          <option value="all">ทุกเพศ</option>
          <option value="male">ชาย</option>
          <option value="female">หญิง</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="เรียงลำดับ" className="min-h-11 rounded-xl border-2 border-line bg-white px-3">
          <option value="number">ตามเลขที่</option>
          <option value="high">คะแนนมากก่อน</option>
          <option value="low">คะแนนน้อยก่อน</option>
        </select>
      </div>
      {shown.length === 0 && <p className="text-slate-500">ไม่พบนักเรียนที่ค้นหา</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {shown.map((r) => (
          <EvoWallCard key={r.id} row={r} stages={stages} art={art} />
        ))}
      </ul>
    </div>
  )
}

// ครูดูร่างทุกขั้นของทั้งชายและหญิง (ไม่ต้องรอให้มีนักเรียนถึงขั้นนั้น)
function StageGallery({ stages, art: ArtC }: { stages: ScoreStage[]; art: Art }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-3xl bg-white p-3 ring-1 ring-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 w-full text-left font-semibold text-ink">
        {open ? '▾' : '▸'} ดูร่างวิวัฒนาการทุกขั้น (ชายและหญิง)
      </button>
      {open &&
        [false, true].map((female) => (
          <section key={String(female)} className="mt-2">
            <h3 className="font-semibold text-ink">{female ? '👧 ร่างหญิง' : '👦 ร่างชาย'}</h3>
            <ul className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {stages.map((s) => (
                <li key={s.art} className="flex flex-col items-center rounded-2xl bg-surface p-2 text-center">
                  <ArtC stage={s.art} className="size-20" title={`${s.name} (${female ? 'หญิง' : 'ชาย'})`} female={female} />
                  <span className="break-words text-xs font-semibold text-ink">{s.name}</span>
                  <span className="text-xs text-ink-2">{s.minScore}+ คะแนน</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  )
}

function EvoWallCard({ row, stages, art: ArtC }: { row: EvoWallRow; stages: ScoreStage[]; art: Art }) {
  const e = scoreEvolutionOf(row.score, stages)
  const prev = useRef(row.score)
  const [delta, setDelta] = useState(0)

  useEffect(() => {
    const d = Math.round((row.score - prev.current) * 100) / 100
    prev.current = row.score
    if (d !== 0) setDelta(d)
  }, [row.score])
  useEffect(() => {
    if (!delta) return
    const t = setTimeout(() => setDelta(0), 15_000)
    return () => clearTimeout(t)
  }, [delta, row.score])

  return (
    <li>
      <Link
        to={row.to}
        className={`tq-press relative flex h-full flex-col items-center rounded-3xl bg-white p-3 text-center shadow-sm ring-1 transition hover:-translate-y-px ${
          delta > 0 ? 'ring-4 ring-gold-400' : delta < 0 ? 'ring-4 ring-rose-300' : 'ring-line'
        }`}
      >
        {delta !== 0 && (
          <span
            role="status"
            className={`absolute -top-2 right-2 rounded-full px-2 py-0.5 text-xs font-bold text-white shadow ${delta > 0 ? 'bg-emerald-600' : 'bg-rose-600'}`}
          >
            {delta > 0 ? '▲ +' : '▼ −'}
            {fmt(Math.abs(delta))}
          </span>
        )}
        <ArtC stage={e.index} className="size-20" title={e.stage.name} female={row.female} />
        <span className="mt-1 w-full break-words text-sm font-semibold text-ink">{row.name}</span>
        <span className="text-xs text-ink-2">
          {row.room} · เลขที่ {row.number ?? '-'}
        </span>
        <span className="mt-1 w-full break-words text-xs font-semibold text-action-strong">{e.stage.name}</span>
        <span className="font-display tabular-nums text-ink">
          {fmt(row.score)}
          <span className="text-xs text-ink-2">/100 · เกรด {row.grade}</span>
        </span>
        <span className="mt-auto block h-2 w-full overflow-hidden rounded-full bg-surface" aria-hidden>
          <span className="block h-full rounded-full bg-gradient-to-r from-action to-gold-400 transition-[width] duration-700" style={{ width: `${Math.max(e.progress * 100, 3)}%` }} />
        </span>
      </Link>
    </li>
  )
}
