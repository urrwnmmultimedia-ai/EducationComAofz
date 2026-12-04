import { useEffect, useRef, useState } from 'react'
import { LeaderboardList } from '@/components/leaderboard/LeaderboardList'
import { EvoRaceM3 } from '@/features/student/EvoBuddyM3'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { useAsync } from '@/lib/useAsync'
import { fetchLeaderboard, onLeaderboardChange } from '@/features/games/gamesApi'

export function LeaderboardPage() {
  const [scope, setScope] = useState<'class' | 'all'>('class')
  const state = useAsync(() => fetchLeaderboard(scope), [scope])
  const reloadRef = useRef(state.reload)
  reloadRef.current = state.reload
  const [live, setLive] = useState(false)

  // Realtime: ครูตรวจงาน/เหรียญใครเปลี่ยน → โหลดอันดับใหม่ (หน่วง 1.5 วินาทีกันโหลดถี่)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const stop = onLeaderboardChange(() => {
      setLive(true)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => reloadRef.current(), 1500)
    })
    return () => {
      if (timer) clearTimeout(timer)
      stop()
    }
  }, [])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl text-ink">🏆 อันดับ</h1>
          <p className="text-sm text-ink-2">อันดับตามเหรียญรายคาบ (ทอง → เงิน → ทองแดง) · {live ? '🟢 อัปเดตสด' : 'อัปเดตอัตโนมัติเมื่อครูตรวจงาน'}</p>
        </div>
        <div className="flex rounded-2xl bg-white p-1 ring-1 ring-brand-100" role="tablist">
          {(
            [
              ['class', 'ห้องฉัน'],
              ['all', 'ทุกห้อง'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={scope === k}
              onClick={() => setScope(k)}
              className={`rounded-xl px-4 py-1.5 font-display ${scope === k ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* แข่งวิวัฒนาการ: เพื่อนแต่ละคนอยู่ขั้นไหน (ไม่แสดงชื่อ) — ไว้บนสุด ไม่จมใต้รายชื่อยาว */}
      <EvoRaceM3 />

      {state.status === 'loading' && <LoadingBlock />}
      {state.status === 'error' && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.status === 'success' &&
        (state.data.length === 0 ? (
          <EmptyBlock>ครูปิดการแสดงลีดเดอร์บอร์ดไว้ หรือยังไม่มีนักเรียนในห้อง</EmptyBlock>
        ) : (
          <LeaderboardList rows={state.data} showRoom={scope === 'all'} />
        ))}
    </div>
  )
}
