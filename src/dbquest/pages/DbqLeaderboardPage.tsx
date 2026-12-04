import { useRef, useState } from 'react'
import { useAuth } from '@/app/AuthContext'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { LeaderboardList } from '@/components/leaderboard/LeaderboardList'
import { useAsync } from '@/lib/useAsync'
import { EvoRaceDb } from '../EvoBuddyDb'
import { fetchLeaderboard } from './dbqStudentApi'

// อันดับ ม.5: แบบเดียวกับหน้าอันดับ ม.3 (เหรียญรายคาบ) + แข่งวิวัฒนาการ ทุยสู่คน
// นักเรียน: ห้องของตัวเอง 10 อันดับแรก + ตัวเอง · ครู: เลือกห้องได้ (ทุกห้อง = เรียงรวมทุกห้อง ม.5) เห็นทุกคน
export function DbqLeaderboardPage() {
  const { identity } = useAuth()
  const isTeacher = identity.role === 'admin'
  const [room, setRoom] = useState<string | null>(null)
  const res = useAsync(() => fetchLeaderboard(room), [room])
  // จำรายชื่อห้องไว้ ตัวเลือกห้องไม่หายระหว่างโหลดห้องใหม่
  const rooms = useRef<{ id: string; name: string }[]>([])
  if (res.data?.rooms.length) rooms.current = res.data.rooms

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <header>
          <h1 className="text-2xl text-ink dark:text-white">🏆 อันดับ</h1>
          <p className="text-sm text-ink-2 dark:text-dq-300">
            อันดับตามเหรียญรายคาบ (ทอง → เงิน → ทองแดง) ·{' '}
            {isTeacher ? 'ครูเห็นนักเรียนทุกคน' : 'แสดง 10 อันดับแรกในห้องและอันดับของฉัน'}
          </p>
        </header>
        {isTeacher && rooms.current.length > 0 && (
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-2 dark:text-dq-300">
            ห้อง
            <select
              value={room ?? ''}
              onChange={(e) => setRoom(e.target.value || null)}
              className="min-h-11 rounded-xl bg-white px-3 text-base text-ink ring-1 ring-line dark:bg-dq-900 dark:text-white dark:ring-dq-700"
            >
              <option value="">ทุกห้อง ม.5</option>
              {rooms.current.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* แข่งวิวัฒนาการ: เพื่อนแต่ละคนอยู่ขั้นไหน (ไม่แสดงชื่อ) — เฉพาะนักเรียน */}
      <EvoRaceDb />

      {isTeacher && res.data && !res.data.enabled && (
        <p className="rounded-2xl bg-xp-300/40 px-4 py-2 text-base">โหมดครู: ตอนนี้ปิดการแสดงอันดับในตั้งค่าอยู่ นักเรียนจะไม่เห็นหน้านี้ แต่ครูยังดูได้</p>
      )}

      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      {res.status === 'success' &&
        (!isTeacher && !res.data.enabled ? (
          <EmptyBlock>ครูปิดการแสดงอันดับไว้</EmptyBlock>
        ) : res.data.rows.length === 0 ? (
          <EmptyBlock>ยังไม่มีนักเรียนในห้องนี้</EmptyBlock>
        ) : (
          <LeaderboardList rows={res.data.rows} showRoom={isTeacher && room == null} />
        ))}
    </div>
  )
}
