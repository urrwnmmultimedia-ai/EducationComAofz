import { Link } from 'react-router'
import { Eye } from 'lucide-react'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { UnlockBoard } from '@/components/unlock/UnlockBoard'
import { unlockAction } from '@/components/unlock/unlockStyles'
import { course, findUnit } from '@/content/course'
import { useAsync } from '@/lib/useAsync'
import { useLive } from '@/lib/useLive'
import { useRooms } from './adminUi'
import { fetchOverview, setUnlock } from './dbqAdminApi'

// เปิดคาบให้ห้อง — คาบเปิดเฉพาะที่ครูเปิดตรงนี้เท่านั้น (ไม่มีเปิดเองอัตโนมัติ)
export function DbqAdminUnlock() {
  const rooms = useRooms()
  // จำนวนคนเข้าเรียนรายคาบจากภาพรวม (รวมทุกห้อง จึงใช้เป็นรายห้องได้เมื่อมีห้องเดียว)
  const overview = useAsync(fetchOverview, [])
  useLive(() => {
    rooms.reload()
    overview.reload()
  }, 'teacher')

  if (rooms.status === 'loading') return <LoadingBlock />
  if (rooms.status === 'error') return <ErrorBlock message={rooms.error} onRetry={rooms.reload} />
  const started = overview.status === 'success' && rooms.data.length === 1 ? new Map(overview.data.sessions.map((s) => [s.session_no, s.started])) : null
  const open = new Set(rooms.data.flatMap((r) => r.unlocked.map((no) => `${no}:${r.classroom_id}`)))

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl text-ink">บทเรียน / เปิดคาบ</h1>
        <p className="text-sm text-ink-2">นักเรียนเข้าได้เฉพาะคาบที่ครูเปิดให้ห้องตรงนี้</p>
      </div>
      {rooms.data.length === 0 && <p className="rounded-2xl bg-white p-4 text-ink-2 ring-1 ring-line">ยังไม่มีห้อง ม.5</p>}
      <UnlockBoard
        rooms={rooms.data.map((r) => ({ id: r.classroom_id, name: r.name, students: r.students }))}
        sessions={course.sessions.map((s) => {
          const u = findUnit(s.unit)
          return { no: s.no, title: s.title, group: u ? `หน่วย ${u.no} · ${u.title}` : 'นอกหน่วย', alwaysOpen: s.no === 1 }
        })}
        isOpen={(no, room) => open.has(`${no}:${room}`)}
        attended={started ? (no) => started.get(no) ?? 0 : undefined}
        onSet={async (no, on, room) => {
          await setUnlock(no, on, room)
          rooms.reload()
        }}
        actions={(s) => (
          <Link to={`/db/lesson/${s.no}`} className={unlockAction} aria-label={`ดูตัวอย่างคาบ ${s.no}`} title="ดูตัวอย่างแบบนักเรียน">
            <Eye className="size-4" aria-hidden />
          </Link>
        )}
      />
    </div>
  )
}
