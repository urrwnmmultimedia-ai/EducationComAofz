import type { ReactNode } from 'react'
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

// หัวกลุ่มหน่วย + การ์ดของแถวคาบในหน่วยนั้น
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
    <section className="space-y-2">
      <div className="flex items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-action dark:text-dq-300">{label}</p>
          {title && <h2 className="text-lg leading-snug text-ink dark:text-white">{title}</h2>}
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ${
            complete
              ? 'bg-mint-500/10 text-mint-500 ring-mint-500/30'
              : 'bg-surface text-ink-2 ring-line dark:bg-dq-800 dark:text-dq-300 dark:ring-dq-700'
          }`}
        >
          ครบ {done}/{total} คาบ
        </span>
      </div>
      <ol className="tq-card divide-y divide-line overflow-hidden dark:divide-dq-800 dark:bg-dq-900 dark:ring-dq-800">{children}</ol>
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
