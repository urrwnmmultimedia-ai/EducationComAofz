import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CircleCheck, Lock } from 'lucide-react'
import { ProgressBar } from '@/components/StatusViews'
import { TIER_INFO, type Medal } from '@/components/medals/Medals'

// แบ่งรายการคาบเป็นกลุ่มตามหน่วย (คาบติดกันที่อยู่หน่วยเดียวกัน = กลุ่มเดียว · คาบพิเศษ/สอบแยกกลุ่มของตัวเอง)
export function groupByUnit<T>(items: T[], unitKey: (item: T) => string | number | null): { key: string | number | null; items: T[] }[] {
  const groups: { key: string | number | null; items: T[] }[] = []
  for (const it of items) {
    const k = unitKey(it)
    const last = groups[groups.length - 1]
    if (last && last.key === k) last.items.push(it)
    else groups.push({ key: k, items: [it] })
  }
  return groups
}

// หนึ่งหน่วย = ป้ายหน่วย (จอกว้างอยู่ซ้าย เลื่อนตามขณะอ่าน) + คาบเรียงจากบนลงล่างตามเลขคาบ
export function UnitSection({
  label,
  title,
  done,
  total,
  children,
}: {
  label: string // เช่น "หน่วย 2" หรือ "คาบพิเศษ"
  title?: string
  done: number
  total: number
  children: ReactNode
}) {
  const complete = total > 0 && done >= total
  return (
    <section className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:gap-6">
      <div className="px-1 lg:sticky lg:top-24 lg:self-start lg:pt-3 lg:text-right">
        <p className="text-sm font-semibold text-action dark:text-dq-300">{label}</p>
        {title && <h2 className="text-lg leading-snug text-ink dark:text-white">{title}</h2>}
        <span
          className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ${
            complete
              ? 'bg-mint-500/10 text-mint-500 ring-mint-500/30'
              : 'bg-surface text-ink-2 ring-line dark:bg-dq-800 dark:text-dq-300 dark:ring-dq-700'
          }`}
        >
          ครบ {done}/{total} คาบ
        </span>
      </div>
      <ol className="flex min-w-0 flex-col">{children}</ol>
    </section>
  )
}

// เหรียญของคาบในแถว (ยังไม่ได้เหรียญ = ไม่แสดง)
export function RowMedal({ medal }: { medal?: Medal }) {
  if (!medal?.tier) return null
  const t = TIER_INFO[medal.tier]
  return (
    <span className="shrink-0 text-xl" title={`เหรียญ${t.name}ของคาบนี้`} aria-label={`เหรียญ${t.name}`}>
      {t.icon}
    </span>
  )
}

// คาบหนึ่งแถว: จุดเลขคาบบนเส้นทาง + การ์ด (ชื่อคาบ · ความคืบหน้า · เหรียญ · ปุ่ม)
export function SessionCard({
  no,
  title,
  meta,
  to,
  pct,
  isNext,
  medal,
  tone,
}: {
  no: number
  title: string
  meta: ReactNode
  to: string | null // null = ครูยังไม่เปิด
  pct: number
  isNext: boolean
  medal?: Medal
  tone: string // สีจุดเลขคาบของวิชา
}) {
  const open = to != null
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold leading-snug [overflow-wrap:anywhere] ${open ? 'text-ink dark:text-white' : 'text-slate-500'}`}>{title}</span>
        <span className="mt-1 flex items-center gap-1.5 text-sm text-ink-2 dark:text-dq-300">{meta}</span>
        {open && pct > 0 && pct < 100 && <ProgressBar value={pct} className="mt-2 h-1.5 max-w-64" />}
      </span>
      <RowMedal medal={medal} />
      {!open ? (
        <span className="shrink-0 text-slate-400 dark:text-dq-300" title="ครูยังไม่เปิด">
          <Lock className="size-5" aria-hidden />
          <span className="sr-only">ครูยังไม่เปิด</span>
        </span>
      ) : pct === 100 ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-mint-500">
          <CircleCheck className="size-5" aria-hidden /> ครบแล้ว
        </span>
      ) : (
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold ${
            isNext ? 'bg-action text-white shadow-action' : 'bg-action-soft text-action-strong'
          }`}
        >
          {pct ? 'เรียนต่อ' : 'เริ่ม'} <ArrowRight className="size-4" aria-hidden />
        </span>
      )}
    </>
  )
  const box = `tq-card flex min-h-20 min-w-0 flex-1 items-center gap-3 px-4 py-3 sm:px-5 dark:bg-dq-900 dark:ring-dq-800 ${isNext ? '!ring-2 !ring-action' : ''}`
  return (
    <li className="group flex gap-3 sm:gap-4">
      {/* ราง: เส้นต่อระหว่างคาบในหน่วยเดียวกัน */}
      <div className="relative flex w-11 shrink-0 items-center justify-center" aria-hidden>
        <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-line group-first:top-1/2 group-last:bottom-1/2 dark:bg-dq-800" />
        <span
          className={`relative grid size-11 place-items-center rounded-full text-lg font-bold tabular-nums ring-4 ring-ground dark:ring-dq-950 ${
            !open ? 'bg-surface text-slate-400 dark:bg-dq-800' : isNext ? 'bg-action text-white shadow-action' : pct === 100 ? 'bg-mint-500 text-white' : tone
          }`}
        >
          {no}
        </span>
      </div>
      <span className="sr-only">คาบที่ {no}</span>
      <div className="flex min-w-0 flex-1 py-1.5">
        {open ? (
          <Link to={to} className={`tq-press ${box} hover:-translate-y-0.5`}>
            {body}
          </Link>
        ) : (
          <div className={`${box} opacity-70`} aria-disabled="true">
            {body}
          </div>
        )}
      </div>
    </li>
  )
}
