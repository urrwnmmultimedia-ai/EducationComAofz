import { Link } from 'react-router'
import { BookOpen } from 'lucide-react'

// ปุ่มรอง "บทเรียน" ในการ์ดเรียนต่อ (ม.3 และ ม.5): ปุ่มขาวนูน → หน้ารายการคาบทั้งหมด
export function LessonsButton({ to }: { to: string }) {
  return (
    <Link
      to={to}
      className="tq-press inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-b from-white to-surface px-5 text-base font-semibold text-action-strong shadow-[inset_0_1px_0_#fff,0_4px_0_#c9d8f2,0_12px_20px_-12px_rgb(20_45_100/0.5)] ring-1 ring-line hover:-translate-y-px dark:from-dq-800 dark:to-dq-800 dark:text-white dark:shadow-none dark:ring-dq-700"
    >
      <BookOpen className="size-5" aria-hidden />
      บทเรียน
    </Link>
  )
}
