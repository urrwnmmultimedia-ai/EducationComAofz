import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Eye, Pencil } from 'lucide-react'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { UnlockBoard } from '@/components/unlock/UnlockBoard'
import { unlockAction } from '@/components/unlock/unlockStyles'
import { useAsync } from '@/lib/useAsync'
import { useLive } from '@/lib/useLive'
import { fetchAdminSessions, setSessionUnlock, swapSessions } from './adminLessonsApi'

export function AdminSessionsPage() {
  const state = useAsync(fetchAdminSessions, [])
  useLive(state.reload, 'teacher')

  if (state.status === 'loading') return <LoadingBlock />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  const { sessions, classrooms, unlocks, units, attended, roomSize } = state.data
  const unitOf = new Map(units.map((u) => [u.id, u]))
  const open = new Set(unlocks.filter((u) => u.is_unlocked).map((u) => `${u.session_no}:${u.classroom_id}`))
  const then = async (job: Promise<void>) => {
    await job
    state.reload()
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl text-ink">บทเรียน / เปิดคาบ</h1>
        <p className="text-sm text-ink-2">เปิดคาบให้แต่ละห้อง สลับลำดับ และแก้ไขเนื้อหา</p>
      </div>
      {classrooms.length === 0 && (
        <EmptyBlock>
          ยังไม่มีห้องเรียน — <Link to="/admin/classrooms" className="underline">เพิ่มห้องเรียน</Link>
        </EmptyBlock>
      )}
      <UnlockBoard
        rooms={classrooms.map((c) => ({ id: c.id, name: c.name, students: roomSize.get(c.id) ?? 0 }))}
        sessions={sessions.map((s) => {
          const u = s.unit_id ? unitOf.get(s.unit_id) : undefined
          return { no: s.session_no, title: s.title, group: u ? `หน่วย ${u.no} · ${u.title}` : 'นอกหน่วย' }
        })}
        isOpen={(no, room) => open.has(`${no}:${room}`)}
        attended={(no, room) => attended.get(`${no}:${room}`) ?? 0}
        onSet={(no, on, room) => then(setSessionUnlock(no, on, room))}
        actions={(s, i, run, busy) => {
          const prev = sessions[i - 1]
          const next = sessions[i + 1]
          return (
            <>
              <button type="button" className={unlockAction} aria-label="เลื่อนขึ้น" title="เลื่อนขึ้น" disabled={!prev || busy} onClick={() => prev && run(() => then(swapSessions(prev.session_no, s.no)))}>
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" className={unlockAction} aria-label="เลื่อนลง" title="เลื่อนลง" disabled={!next || busy} onClick={() => next && run(() => then(swapSessions(s.no, next.session_no)))}>
                <ArrowDown className="size-4" aria-hidden />
              </button>
              <Link to={`/admin/sessions/${s.no}`} className={unlockAction} aria-label={`แก้ไขคาบ ${s.no}`} title="แก้ไขเนื้อหา">
                <Pencil className="size-4" aria-hidden />
              </Link>
              <Link to={`/sessions/${s.no}`} className={unlockAction} aria-label={`ดูตัวอย่างคาบ ${s.no}`} title="ดูตัวอย่างแบบนักเรียน">
                <Eye className="size-4" aria-hidden />
              </Link>
            </>
          )
        }}
      />
    </div>
  )
}
