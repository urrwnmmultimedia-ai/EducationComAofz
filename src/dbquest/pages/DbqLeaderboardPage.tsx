import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { LeaderboardList } from '@/components/leaderboard/LeaderboardList'
import { useAsync } from '@/lib/useAsync'
import { EvoRaceDb } from '../EvoBuddyDb'
import { fetchLeaderboard } from './dbqStudentApi'

// อันดับ ม.5: แบบเดียวกับหน้าอันดับ ม.3 (เหรียญรายคาบ ในห้องของฉัน) + แข่งวิวัฒนาการ ทุยสู่คน
export function DbqLeaderboardPage() {
  const res = useAsync(() => fetchLeaderboard(), [])
  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl text-ink dark:text-white">🏆 อันดับ</h1>
        <p className="text-sm text-ink-2 dark:text-dq-300">อันดับในห้องตามเหรียญรายคาบ (ทอง → เงิน → ทองแดง) · แสดง 10 อันดับแรกและอันดับของฉัน</p>
      </header>

      {/* แข่งวิวัฒนาการ: เพื่อนแต่ละคนอยู่ขั้นไหน (ไม่แสดงชื่อ) */}
      <EvoRaceDb />

      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      {res.status === 'success' &&
        (!res.data.enabled || res.data.rows.length === 0 ? (
          <EmptyBlock>ครูปิดการแสดงอันดับไว้ หรือยังไม่มีนักเรียนในห้อง</EmptyBlock>
        ) : (
          <LeaderboardList rows={res.data.rows} />
        ))}
    </div>
  )
}
