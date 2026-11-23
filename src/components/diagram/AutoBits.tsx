import type { ReactNode } from 'react'
import { motion } from 'framer-motion'

// ชิ้นส่วนร่วมของสื่อที่เล่นเอง (ม.3 + ม.5): ป้ายหัวกล่อง แถบเวลา จุดบอกขั้น — ไม่มีปุ่มเล่น/หยุด

// กรอบสื่อ: ป้ายบอกชนิดภาพ + ไฟ "กำลังเล่น" กะพริบ + หัวข้อ
export function AutoFrame({ badge, title, live, children }: { badge: string; title?: ReactNode; live: boolean; children: ReactNode }) {
  return (
    <section className="tq-raised my-5 overflow-hidden bg-gradient-to-b from-sky-50/80 via-white to-white p-4 sm:p-6 dark:from-dq-900 dark:via-dq-950 dark:to-dq-950">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-display text-sm text-brand-800 shadow-sm ring-1 ring-sky-200 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700">
          {badge}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-dq-300" aria-hidden>
          <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-mint-500' : 'bg-slate-300 dark:bg-dq-600'}`} />
          {live ? 'กำลังเล่นอัตโนมัติ' : 'เล่นต่อเมื่อเลื่อนกลับมา'}
        </span>
      </div>
      {title && <div className="mb-4 text-lg font-semibold leading-relaxed text-ink dark:text-white">{title}</div>}
      {children}
    </section>
  )
}

// แถบเวลาของขั้นปัจจุบัน + จุดบอกว่าอยู่ขั้นไหน (แตะจุดเพื่อกระโดดได้)
export function AutoTimeline({
  n,
  active,
  tick,
  wait,
  live,
  onJump,
  labelOf,
}: {
  n: number
  active: number
  tick: number
  wait: number
  live: boolean
  onJump: (i: number) => void
  labelOf: (i: number) => string
}) {
  return (
    <div className="mt-4 flex items-center gap-3">
      <div className="flex shrink-0 gap-1.5">
        {Array.from({ length: n }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onJump(i)}
            aria-label={`ไปที่ ${labelOf(i)}`}
            aria-current={i === active ? 'step' : undefined}
            className={`h-2.5 rounded-full transition-all duration-300 ${i === active ? 'w-7 bg-action' : i < active ? 'w-2.5 bg-brand-300 dark:bg-dq-500' : 'w-2.5 bg-sky-200 dark:bg-dq-700'}`}
          />
        ))}
      </div>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sky-100 dark:bg-dq-800" aria-hidden>
        {live && (
          <motion.div
            key={tick}
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-action"
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: wait / 1000, ease: 'linear' }}
          />
        )}
      </div>
      <span className="shrink-0 font-display text-sm tabular-nums text-slate-500 dark:text-dq-300">
        {active + 1}/{n}
      </span>
    </div>
  )
}
