import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowDownWideNarrow, Search, TrendingUp, Trophy, Users } from 'lucide-react'

// ชิ้นส่วนสมุดคะแนน (ใช้ทั้ง ม.3 และ ม.5)
//   ภาพรวมห้อง (เฉลี่ย · แนวโน้ม · กลุ่มเสี่ยง · การกระจายเกรด) + ตารางสรุปรายคน (แถบรายหมวด · รวม · เกรด · แนวโน้ม)
//   "แนวโน้ม" = ถ้าทำได้แบบนี้ต่อไปทั้งเทอม (คิดจากส่วนที่มีคะแนนแล้ว) — ต้นเทอมคะแนนรวมยังน้อย เกรดตอนนี้จึงต่ำ ดูแนวโน้มจะตรงกว่า

export interface SummaryCat {
  key: string
  label: string
  points: number | null
  weight: number
}

export interface SummaryRow {
  id: string
  number: number | null
  name: string
  sub?: string
  to?: string
  cats: SummaryCat[]
  bonus?: number // คะแนนพิเศษรูปประจำตัว (รวมใน total แล้ว)
  total: number
  grade: string
  trend: number | null // 0–100
  trendGrade: string | null
  pending?: number
}

// ช่องคะแนนพิเศษ: ได้แล้ว = +3 สีทอง · ยังไม่ได้ = –
export function BonusCell({ bonus }: { bonus?: number }) {
  return bonus ? (
    <span className="rounded-full bg-gold-300/50 px-1.5 py-0.5 font-semibold text-amber-900" title="ได้คะแนนพิเศษรูปประจำตัวแล้ว">
      +{bonus}
    </span>
  ) : (
    <span className="text-slate-300" title="ยังไม่มีรูปประจำตัวที่ครูอนุมัติ">
      –
    </span>
  )
}

export const RISK_PCT = 50

const GRADE_TONE: Record<string, string> = {
  '4': 'bg-emerald-500 text-white',
  '3.5': 'bg-emerald-100 text-emerald-800',
  '3': 'bg-sky-100 text-sky-800',
  '2.5': 'bg-sky-50 text-sky-700',
  '2': 'bg-amber-100 text-amber-800',
  '1.5': 'bg-orange-100 text-orange-800',
  '1': 'bg-orange-200 text-orange-900',
  '0': 'bg-rose-100 text-rose-700',
}

export function GradePill({ grade, faint = false }: { grade: string | null; faint?: boolean }) {
  if (grade == null) return <span className="text-slate-300">–</span>
  return (
    <span
      className={`inline-grid min-w-9 place-items-center rounded-full px-2 py-0.5 font-display text-sm ${GRADE_TONE[grade] ?? 'bg-slate-100 text-slate-700'} ${faint ? 'opacity-80' : ''}`}
    >
      {grade}
    </span>
  )
}

export function ViewTabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { id: T; label: string }[] }) {
  return (
    <div role="tablist" className="inline-flex rounded-2xl bg-slate-100 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-xl px-3.5 py-1.5 text-sm font-semibold transition ${value === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function RoomChips({
  rooms,
  value,
  onChange,
  allLabel,
}: {
  rooms: { id: string; name: string; count?: number }[]
  value: string | null
  onChange: (id: string | null) => void
  allLabel?: string
}) {
  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${active ? 'bg-slate-900 text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="เลือกห้อง">
      {allLabel && (
        <button type="button" className={chip(value == null)} onClick={() => onChange(null)} aria-pressed={value == null}>
          {allLabel}
        </button>
      )}
      {rooms.map((r) => (
        <button key={r.id} type="button" className={chip(value === r.id)} onClick={() => onChange(r.id)} aria-pressed={value === r.id}>
          {r.name}
          {r.count != null && <span className="ml-1 text-xs opacity-70">{r.count}</span>}
        </button>
      ))}
    </div>
  )
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)
const GRADE_ORDER = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0']

// ภาพรวมห้อง: 4 การ์ด + แถบการกระจายเกรดตามแนวโน้ม
export function ClassSummary({ rows }: { rows: SummaryRow[] }) {
  const totals = rows.map((r) => r.total)
  const trends = rows.map((r) => r.trend).filter((x): x is number => x != null)
  const risk = rows.filter((r) => r.trend != null && r.trend < RISK_PCT).length
  const top = [...rows].sort((a, b) => b.total - a.total)[0]
  const dist = GRADE_ORDER.map((g) => ({ g, n: rows.filter((r) => (r.trendGrade ?? r.grade) === g).length })).filter((d) => d.n > 0)
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-2 gap-3">
        <Mini icon={Users} tone="bg-sky-50 text-sky-700" label="คะแนนรวมเฉลี่ยตอนนี้" value={avg(totals) ?? '–'} hint={`${rows.length} คน · จาก 100`} />
        <Mini
          icon={TrendingUp}
          tone="bg-emerald-50 text-emerald-700"
          label="แนวโน้มเฉลี่ย"
          value={trends.length ? `${avg(trends)}%` : '–'}
          hint="ถ้าทำแบบนี้ทั้งเทอม"
        />
        <Mini icon={Trophy} tone="bg-amber-50 text-amber-700" label="คะแนนสูงสุด" value={top ? top.total : '–'} hint={top?.name} />
        <Mini
          icon={AlertTriangle}
          tone={risk > 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-50 text-slate-500'}
          label="กลุ่มเสี่ยง"
          value={risk}
          hint={`แนวโน้มต่ำกว่า ${RISK_PCT}%`}
          alert={risk > 0}
        />
      </div>
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <p className="text-sm text-slate-500">การกระจายเกรด (ตามแนวโน้ม)</p>
        {dist.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">ยังไม่มีคะแนน</p>
        ) : (
          <>
            <div className="mt-3 flex h-8 overflow-hidden rounded-xl" role="img" aria-label={dist.map((d) => `เกรด ${d.g} ${d.n} คน`).join(', ')}>
              {dist.map((d) => (
                <span
                  key={d.g}
                  className={`grid place-items-center text-xs font-bold ${GRADE_TONE[d.g]}`}
                  style={{ width: `${(100 * d.n) / rows.length}%` }}
                  title={`เกรด ${d.g}: ${d.n} คน`}
                >
                  {(100 * d.n) / rows.length >= 7 ? d.g : ''}
                </span>
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
              {dist.map((d) => (
                <li key={d.g} className="inline-flex items-center gap-1">
                  <GradePill grade={d.g} /> {d.n} คน
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

function Mini({
  icon: Icon,
  tone,
  label,
  value,
  hint,
  alert,
}: {
  icon: typeof Users
  tone: string
  label: string
  value: ReactNode
  hint?: string
  alert?: boolean
}) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ${alert ? 'ring-rose-200' : 'ring-slate-200'}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-slate-500">{label}</span>
        <span className={`block font-display text-2xl tabular-nums ${alert ? 'text-rose-600' : 'text-slate-900'}`}>{value}</span>
        {hint && <span className="block break-words text-[11px] text-slate-500">{hint}</span>}
      </span>
    </div>
  )
}

type SortKey = 'number' | 'total' | 'trend'

const CAT_BAR = ['bg-sky-500', 'bg-emerald-500', 'bg-amber-400', 'bg-violet-500', 'bg-teal-500', 'bg-rose-400', 'bg-orange-400', 'bg-indigo-500']

// ตารางสรุปรายคน: ค้นหาชื่อ · เรียง (เลขที่/คะแนน/แนวโน้ม) · เฉพาะกลุ่มเสี่ยง
export function SummaryTable({ rows, cats, footnote }: { rows: SummaryRow[]; cats: { key: string; label: string; weight: number }[]; footnote?: ReactNode }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('number')
  const [riskOnly, setRiskOnly] = useState(false)
  const shown = useMemo(() => {
    const t = q.trim()
    const list = rows.filter((r) => (!t || r.name.includes(t) || String(r.number ?? '') === t) && (!riskOnly || (r.trend != null && r.trend < RISK_PCT)))
    const by: Record<SortKey, (a: SummaryRow, b: SummaryRow) => number> = {
      number: (a, b) => (a.sub ?? '').localeCompare(b.sub ?? '', 'th', { numeric: true }) || (a.number ?? 999) - (b.number ?? 999),
      total: (a, b) => b.total - a.total,
      trend: (a, b) => (a.trend ?? 101) - (b.trend ?? 101),
    }
    return [...list].sort(by[sort])
  }, [rows, q, sort, riskOnly])

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <label className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหาชื่อ หรือเลขที่"
            aria-label="ค้นหานักเรียน"
            className="min-h-10 w-full rounded-xl border-2 border-slate-100 bg-slate-50 pl-9 pr-3 outline-none focus:border-sky-400 focus:bg-white"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-sm text-slate-600">
          <ArrowDownWideNarrow className="size-4" aria-hidden />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="min-h-10 rounded-xl border-2 border-slate-100 bg-white px-2"
            aria-label="เรียงตาม"
          >
            <option value="number">เรียงตามเลขที่</option>
            <option value="total">คะแนนมาก → น้อย</option>
            <option value="trend">แนวโน้มน้อย → มาก</option>
          </select>
        </label>
        <button
          type="button"
          aria-pressed={riskOnly}
          onClick={() => setRiskOnly(!riskOnly)}
          className={`min-h-10 rounded-xl px-3 text-sm font-semibold transition ${riskOnly ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'}`}
        >
          ⚠ เฉพาะกลุ่มเสี่ยง
        </button>
        <span className="ml-auto text-xs text-slate-500">
          แสดง {shown.length}/{rows.length} คน
        </span>
      </div>
      <table className="w-full table-fixed text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left font-medium lg:w-52">นักเรียน</th>
            {cats.map((c, i) => (
              <th key={c.key} className="px-1.5 py-2 text-left font-medium max-lg:hidden" title={`${c.label} (น้ำหนัก ${c.weight})`}>
                <span className="flex items-center gap-1">
                  <span className={`size-2 shrink-0 rounded-full ${CAT_BAR[i % CAT_BAR.length]}`} aria-hidden />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{c.label}</span>
                </span>
                <span className="block text-[10px] text-slate-400">เต็ม {c.weight}</span>
              </th>
            ))}
            <th className="w-14 px-1 py-2 text-center font-medium max-lg:hidden" title="คะแนนพิเศษ: รูปประจำตัวที่ครูอนุมัติ (+3) รวมในคะแนนรวมแล้ว">
              พิเศษ
              <span className="block text-[10px] font-normal text-slate-400">รูป +3</span>
            </th>
            <th className="w-16 px-1 py-2 text-center font-medium">รวม</th>
            <th className="w-14 px-1 py-2 text-center font-medium">เกรด</th>
            <th className="w-20 px-1 py-2 text-center font-medium sm:w-24">แนวโน้ม</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const risk = r.trend != null && r.trend < RISK_PCT
            return (
              <tr key={r.id} className={`border-t border-slate-100 even:bg-slate-50/40 hover:bg-sky-50/50 ${risk ? 'shadow-[inset_3px_0_0_#f43f5e]' : ''}`}>
                <td className="px-3 py-2">
                  {r.to ? (
                    <Link to={r.to} className="block break-words font-medium text-slate-800 hover:text-sky-700 hover:underline" title={r.name}>
                      <span className="text-slate-400">{r.number ?? '-'}.</span> {r.name}
                    </Link>
                  ) : (
                    <span className="block break-words font-medium text-slate-800" title={r.name}>
                      <span className="text-slate-400">{r.number ?? '-'}.</span> {r.name}
                    </span>
                  )}
                  <span className="block text-[11px] text-slate-400">
                    {r.sub}
                    {r.pending ? <span className="ml-1 rounded bg-sky-100 px-1 text-sky-700">รอตรวจ {r.pending}</span> : null}
                  </span>
                </td>
                {cats.map((c, i) => {
                  const cell = r.cats.find((x) => x.key === c.key)
                  const pts = cell?.points ?? null
                  const pct = pts == null || c.weight <= 0 ? 0 : Math.min(100, (100 * pts) / c.weight)
                  return (
                    <td key={c.key} className="px-1.5 py-2 max-lg:hidden" title={`${c.label}: ${pts ?? '–'}/${c.weight}`}>
                      <span className="block text-xs tabular-nums text-slate-700">{pts == null ? <span className="text-slate-300">–</span> : pts}</span>
                      <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                        <span className={`block h-full rounded-full ${CAT_BAR[i % CAT_BAR.length]}`} style={{ width: `${pct}%` }} />
                      </span>
                    </td>
                  )
                })}
                <td className="px-1 py-2 text-center text-xs tabular-nums max-lg:hidden">
                  <BonusCell bonus={r.bonus} />
                </td>
                <td className="px-1 py-2 text-center font-display text-base tabular-nums text-slate-900">{r.total}</td>
                <td className="px-1 py-2 text-center">
                  <GradePill grade={r.grade} />
                </td>
                <td className="px-1 py-2 text-center">
                  {r.trend == null ? (
                    <span className="text-slate-300">–</span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <span className={`text-xs tabular-nums ${risk ? 'font-semibold text-rose-600' : 'text-slate-600'}`}>{Math.round(r.trend)}%</span>
                      <GradePill grade={r.trendGrade} faint />
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
          {shown.length === 0 && (
            <tr>
              <td colSpan={cats.length + 5} className="px-3 py-8 text-center text-slate-500">
                ไม่พบนักเรียนที่ตรงกับเงื่อนไข
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {footnote && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">{footnote}</p>}
    </div>
  )
}
