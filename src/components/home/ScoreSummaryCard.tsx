import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'

// การ์ด "คะแนนของฉัน" บนหน้าแรก (ม.3 และ ม.5): คะแนนรวม + เกรด + แถบรายหมวด (ได้/เต็มของหมวด)
//   ตัวเลขเดียวกับสมุดคะแนน · หมวดที่ยังไม่มีคะแนน = แถบว่าง

export interface ScoreCat {
  key: string
  label: string
  points: number | null
  weight: number
}

const TONES = ['bg-action', 'bg-mint-500', 'bg-amber-400', 'bg-sky-500', 'bg-violet-500', 'bg-rose-400', 'bg-teal-500', 'bg-orange-400']

export function ScoreSummaryCard({
  total,
  grade,
  cats,
  to,
  note,
  dark = false,
}: {
  total: number
  grade: string
  cats: ScoreCat[]
  to: string
  note?: string
  dark?: boolean
}) {
  const shown = cats.filter((c) => c.weight > 0)
  return (
    <section className={`tq-card p-5 sm:p-6 ${dark ? 'dark:bg-dq-900 dark:ring-dq-800' : ''}`}>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg text-ink dark:text-white">คะแนนของฉัน</h2>
        <Link to={to} className="inline-flex items-center text-sm font-semibold text-action-strong hover:underline dark:text-brand-300">
          ดูละเอียด <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="flex items-center gap-4">
        <div className="relative grid size-24 shrink-0 place-items-center">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.2" className="stroke-slate-100 dark:stroke-dq-800" />
            {total > 0 && (
              <circle
                cx="18"
                cy="18"
                r="15.9"
                fill="none"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray={`${Math.min(100, Math.max(0, total))} 100`}
                className="stroke-mint-500 transition-[stroke-dasharray] duration-700"
              />
            )}
          </svg>
          <span className="text-center leading-tight">
            <span className="block font-display text-2xl tabular-nums text-ink dark:text-white">{total}</span>
            <span className="text-[11px] text-ink-2 dark:text-dq-300">จาก 100</span>
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-sm text-ink-2 dark:text-dq-300">เกรดตอนนี้</p>
          <p className="font-display text-4xl text-action-strong dark:text-brand-300">{grade}</p>
          {note && <p className="mt-1 text-xs text-ink-2 dark:text-dq-300">{note}</p>}
        </div>
      </div>
      {/* แถบรวม: แต่ละหมวดยาวตามน้ำหนัก ส่วนทึบ = คะแนนที่ได้ */}
      <ul className="mt-4 space-y-2">
        {shown.map((c, i) => {
          const pct = c.points == null || c.weight <= 0 ? 0 : Math.min(100, (100 * c.points) / c.weight)
          return (
            <li key={c.key} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2 text-sm">
              <span className="break-words text-ink-2 dark:text-dq-300" title={c.label}>
                {c.label}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-dq-800" aria-hidden>
                <span className={`block h-full rounded-full ${TONES[i % TONES.length]}`} style={{ width: `${pct}%` }} />
              </span>
              <span className="w-16 text-right tabular-nums text-ink dark:text-white">
                {c.points == null ? '–' : c.points}
                <span className="text-ink-2 dark:text-dq-300">/{c.weight}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
