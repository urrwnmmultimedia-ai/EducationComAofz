import { useState } from 'react'
import { useAsync } from '@/lib/useAsync'
import { clearLeaves, fetchLeaves } from './examGuardApi'

// ครู: ใครออกจากหน้าสอบกี่ครั้ง นานเท่าไร · ล้างจำนวนครั้งได้ (เช่น มีสายเข้า)
export function LeaveReport({ examKey, course }: { examKey: string; course: string }) {
  const res = useAsync(() => fetchLeaves(examKey, course), [examKey, course])
  const [error, setError] = useState<string | null>(null)

  const clear = async (id: string) => {
    setError(null)
    try {
      await clearLeaves(id, examKey)
      res.reload()
    } catch {
      setError('ล้างไม่สำเร็จ ลองใหม่อีกครั้ง')
    }
  }

  return (
    <details className="rounded-3xl bg-white p-5 ring-1 ring-brand-100 dark:bg-slate-900 dark:ring-slate-700">
      <summary className="cursor-pointer font-semibold text-ink dark:text-white">
        โหมดครู: การออกจากหน้าสอบ{res.status === 'success' && ` (${res.data.length} คน)`}
      </summary>
      {res.status === 'error' && <p className="mt-3 text-ink-2 dark:text-slate-300">โหลดไม่ได้ (ฐานข้อมูลอาจยังไม่ได้รันอัปเดต exam_guard.sql)</p>}
      {res.status === 'success' &&
        (res.data.length === 0 ? (
          <p className="mt-3 text-ink-2 dark:text-slate-300">ยังไม่มีใครออกจากหน้าสอบ</p>
        ) : (
          <ul className="mt-3 divide-y divide-brand-100 dark:divide-slate-700">
            {res.data.map((r) => (
              <li key={r.student_id} className="flex flex-wrap items-center gap-2 py-2 text-ink dark:text-white">
                <span className="min-w-0 flex-1">
                  {r.room}
                  {r.number != null && ` เลขที่ ${r.number}`} · {r.name}
                </span>
                <span className="font-semibold tabular-nums">
                  {r.leaves} ครั้ง · {r.away_seconds} วินาที
                </span>
                <button type="button" className="min-h-10 rounded-xl px-3 text-sm ring-1 ring-brand-200 dark:ring-slate-700" onClick={() => void clear(r.student_id)}>
                  ล้าง
                </button>
              </li>
            ))}
          </ul>
        ))}
      <button type="button" className="mt-2 min-h-10 text-sm font-semibold text-action-strong" onClick={res.reload}>
        ↻ โหลดใหม่
      </button>
      {error && <p className="text-rose-600">{error}</p>}
    </details>
  )
}
