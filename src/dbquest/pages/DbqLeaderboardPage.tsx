import { useLive } from '@/lib/useLive'
import { useRef, useState } from 'react'
import { useAuth } from '@/app/AuthContext'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { LeaderboardList } from '@/components/leaderboard/LeaderboardList'
import { useAsync } from '@/lib/useAsync'
import { EVO_STAGES } from '../evolution'
import { EvolutionArt } from '../EvolutionArt'
import { fetchLeaderboard } from './dbqStudentApi'

// อันดับ ม.5: แบบเดียวกับหน้าอันดับ ม.3 (คะแนนเก็บ) เป็นศึกชิงเจ้าทุ่งของเหล่าทุย
// นักเรียน: ห้องของตัวเอง 10 อันดับแรก + ตัวเอง · ครู: เลือกห้องได้ (ทุกห้อง = เรียงรวมทุกห้อง ม.5) เห็นทุกคน
export function DbqLeaderboardPage() {
  const { identity } = useAuth()
  const isTeacher = identity.role === 'admin'
  const [room, setRoom] = useState<string | null>(null)
  const res = useAsync(() => fetchLeaderboard(room), [room])
  useLive(res.reload, 'all')
  // จำรายชื่อห้องไว้ ตัวเลือกห้องไม่หายระหว่างโหลดห้องใหม่
  const rooms = useRef<{ id: string; name: string }[]>([])
  if (res.data?.rooms.length) rooms.current = res.data.rooms

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <header>
          <h1 className="text-xl text-ink sm:text-2xl dark:text-white">🏆 อันดับ ม.5</h1>
          <p className="hidden text-sm text-ink-2 sm:block dark:text-dq-300">
            อันดับตามคะแนนเก็บ 0–100 · แสดง 10 อันดับแรก · 🟢 อัปเดตสด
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

      {isTeacher && res.data && !res.data.enabled && (
        <p className="rounded-2xl bg-xp-300/40 px-4 py-2 text-base">โหมดครู: ตอนนี้ปิดการแสดงอันดับในตั้งค่าอยู่ นักเรียนจะไม่เห็นหน้านี้ แต่ครูยังดูได้</p>
      )}

      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      {res.status === 'success' &&
        (!isTeacher && !res.data.enabled ? (
          <EmptyBlock>ครูปิดการแสดงอันดับไว้</EmptyBlock>
        ) : res.data.rows.length === 0 && !isTeacher ? (
          <EmptyBlock>ยังไม่มีนักเรียนในห้องนี้</EmptyBlock>
        ) : (
          <LeaderboardList rows={res.data.rows} showRoom={isTeacher && room == null} world="field" art={EvolutionArt} stages={EVO_STAGES} />
        ))}
    </div>
  )
}
