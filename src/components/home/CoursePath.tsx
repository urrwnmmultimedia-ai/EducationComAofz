import { Link } from 'react-router'
import { Check, Lock, Star } from 'lucide-react'
import type { Medal } from '@/components/medals/Medals'
import { TIER_INFO } from '@/components/medals/Medals'

// เส้นทางทั้งเทอม (ใช้ทั้งหน้าแรก ม.3 และ ม.5): ทุกคาบเป็นจุดบนเส้นเดียว เห็นทันทีว่าเรียนถึงไหน
//   ครบ = เขียว ✓ (มีเหรียญ = ไอคอนเหรียญ) · กำลังเรียน = ฟ้าเต้น · เปิดแล้วยังไม่เริ่ม = ขอบฟ้า · ยังไม่เปิด = เทา 🔒
//   คาบสอบ/คาบพิเศษ = ดาว

export type PathState = 'done' | 'doing' | 'open' | 'locked'

export interface PathItem {
  no: number
  title: string
  state: PathState
  special?: boolean // คาบสอบ/โครงงาน
  pct?: number
  to?: string
}

export function CoursePath({ items, current, medals = [], dark = false }: { items: PathItem[]; current?: number; medals?: Medal[]; dark?: boolean }) {
  const medalOf = new Map(medals.filter((m) => m.tier).map((m) => [m.session_no, m.tier!]))
  const done = items.filter((i) => i.state === 'done').length
  const open = items.filter((i) => i.state !== 'locked').length
  return (
    <section className={`tq-card p-5 sm:p-6 ${dark ? 'dark:bg-dq-900 dark:ring-dq-800' : ''}`} aria-label="เส้นทางการเรียนทั้งเทอม">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg text-ink dark:text-white">เส้นทาง {items.length} คาบ</h2>
        <p className="text-sm text-ink-2 dark:text-dq-300">
          เรียนครบ <b className="tabular-nums text-mint-500">{done}</b> · เปิดแล้ว <b className="tabular-nums">{open}</b> / {items.length} คาบ
        </p>
      </div>
      {/* 10 คอลัมน์ (2 แถว) บนจอเล็ก · แถวเดียวบนจอใหญ่ */}
      <ol className="relative grid grid-cols-10 gap-y-4 lg:grid-flow-col lg:grid-cols-none lg:auto-cols-fr">
        {items.map((it, i) => {
          const tier = medalOf.get(it.no)
          const isCurrent = it.no === current
          const dot = <Dot item={it} tier={tier} current={isCurrent} />
          const label = `คาบ ${it.no} ${it.title}: ${STATE_TEXT[it.state]}${tier ? ` · เหรียญ${TIER_INFO[tier].name}` : ''}`
          return (
            <li key={it.no} className="relative flex flex-col items-center">
              {/* เส้นเชื่อมไปคาบถัดไป */}
              <span
                aria-hidden
                className={`absolute left-1/2 top-[18px] h-1 w-full ${it.state === 'done' ? 'bg-mint-500/60' : 'bg-slate-200 dark:bg-dq-800'} ${i === items.length - 1 ? 'hidden' : i % 10 === 9 ? 'max-lg:hidden' : ''}`}
              />
              {it.to && it.state !== 'locked' ? (
                <Link to={it.to} aria-label={label} title={label} className="relative rounded-full focus-visible:outline-2">
                  {dot}
                </Link>
              ) : (
                <span aria-label={label} title={label} className="relative">
                  {dot}
                </span>
              )}
              <span
                className={`mt-1 text-[11px] tabular-nums ${isCurrent ? 'font-bold text-action-strong dark:text-brand-300' : 'text-ink-2 dark:text-dq-300'}`}
              >
                {it.no}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2 dark:text-dq-300">
        <Legend cls="bg-mint-500 text-white">✓</Legend>
        <Legend cls="bg-action text-white" label="กำลังเรียน">
          •
        </Legend>
        <Legend cls="border border-dashed border-sky-400 bg-sky-50 text-sky-600" label="เปิดแล้ว ยังไม่เริ่ม">
          {''}
        </Legend>
        <Legend cls="bg-slate-100 text-slate-400" label="ยังไม่เปิด">
          <Lock className="size-2.5" aria-hidden />
        </Legend>
        <span className="inline-flex items-center gap-1">
          <Star className="size-3.5" aria-hidden /> คาบสอบ/โครงงาน · กดจุดเพื่อเข้าคาบ
        </span>
      </p>
    </section>
  )
}

const STATE_TEXT: Record<PathState, string> = {
  done: 'เรียนครบแล้ว',
  doing: 'กำลังเรียน',
  open: 'เปิดแล้ว ยังไม่เริ่ม',
  locked: 'ยังไม่เปิด',
}

function Legend({ cls, label = 'เรียนครบ', children }: { cls: string; label?: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-grid size-4 place-items-center rounded-full text-[10px] leading-none ${cls}`}>{children}</span>
      {label}
    </span>
  )
}

function Dot({ item, tier, current }: { item: PathItem; tier?: keyof typeof TIER_INFO; current: boolean }) {
  const ring = current ? 'ring-4 ring-action/30 dark:ring-brand-400/40' : ''
  const base = `grid size-9 place-items-center rounded-full text-sm font-bold transition hover:scale-110 ${ring}`
  if (item.state === 'done')
    return (
      <span className={`${base} bg-mint-500 text-white shadow-[0_3px_0_#0f6e47]`}>
        {tier ? (
          <span className="text-base leading-none">{TIER_INFO[tier].icon}</span>
        ) : item.special ? (
          <Star className="size-4" aria-hidden />
        ) : (
          <Check className="size-4" aria-hidden />
        )}
      </span>
    )
  if (item.state === 'doing')
    return (
      <span className={`${base} relative bg-action text-white shadow-action`}>
        {current && <span className="absolute inset-0 animate-ping rounded-full bg-action/40 motion-reduce:hidden" aria-hidden />}
        <span className="relative text-[11px] tabular-nums">{item.pct != null ? `${item.pct}%` : item.no}</span>
      </span>
    )
  if (item.state === 'open')
    return (
      <span className={`${base} border-2 border-dashed border-sky-400 bg-sky-50 text-sky-600 dark:bg-sky-950/40`}>
        {item.special ? <Star className="size-4" aria-hidden /> : <span className="text-xs">{item.no}</span>}
      </span>
    )
  return (
    <span className={`${base} bg-slate-100 text-slate-400 dark:bg-dq-800 dark:text-dq-400`}>
      {item.special ? <Star className="size-4" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
    </span>
  )
}
