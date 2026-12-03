import type { LucideIcon } from 'lucide-react'

// ภาพประจำการ์ด "เรียนต่อ" บนหน้าแรก: ป้ายคาบ + วงแหวนความคืบหน้าของคาบนั้น + ไอคอนหน่วย
//   เติมพื้นที่ด้านขวาของการ์ดให้มีภาพ ไม่โล่งเหมือนรูปหาย และบอกข้อมูลจริง (คาบที่เท่าไร ทำไปกี่ขั้น)
export function SessionBadge({ no, pct, done, total, icon: Icon }: { no: number; pct: number; done: number; total: number; icon?: LucideIcon }) {
  const p = Math.min(100, Math.max(0, pct))
  return (
    <div className="relative grid size-32 place-items-center rounded-[2rem] bg-gradient-to-br from-sky-100 via-white to-amber-50 shadow-[inset_0_1px_0_#fff,0_10px_24px_-14px_rgb(20_45_100/0.55)] ring-1 ring-line lg:size-36 dark:from-dq-800 dark:via-dq-900 dark:to-dq-800 dark:ring-dq-700">
      <svg viewBox="0 0 36 36" className="absolute inset-3 -rotate-90 lg:inset-4" aria-hidden>
        <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="2.6" className="stroke-white/90 dark:stroke-dq-700" />
        {p > 0 && (
          <circle
            cx="18"
            cy="18"
            r="15.9"
            fill="none"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeDasharray={`${p} 100`}
            className="stroke-mint-500 transition-[stroke-dasharray] duration-700"
          />
        )}
      </svg>
      <span className="relative text-center leading-none">
        <span className="block text-xs font-semibold text-ink-2 dark:text-dq-300">คาบที่</span>
        <span className="block font-display text-5xl tabular-nums text-action-strong dark:text-brand-300">{no}</span>
        <span className="mt-1 block text-xs font-semibold tabular-nums text-ink-2 dark:text-dq-300">
          {total > 0 ? `${done}/${total} ขั้น` : `${p}%`}
        </span>
      </span>
      {Icon && (
        <span className="absolute -right-2 -top-2 grid size-11 place-items-center rounded-2xl bg-white text-m3-700 shadow-md ring-1 ring-line dark:bg-dq-800 dark:text-db-200 dark:ring-dq-700">
          <Icon className="size-6" aria-hidden />
        </span>
      )}
    </div>
  )
}
