import { useLive } from '@/lib/useLive'
import { Link } from 'react-router'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { CATEGORIES, CATEGORY_LABELS, parseWeights } from '@/lib/scoring'
import { useAsync } from '@/lib/useAsync'
import { fetchSettings } from '@/features/assignments/gradebookData'
import { GradingBoard } from '@/components/GradingBoard'
import { fetchAssignmentsAdmin, fetchGradingBoardM3 } from './adminAssignmentsApi'

const TYPE_LABEL = { text: 'ข้อความ', table: 'ตาราง', file: 'อัปโหลดไฟล์', link: 'ลิงก์', score_only: 'กรอกคะแนน/สอบ' } as const

export function AdminAssignmentsPage() {
  const state = useAsync(async () => {
    const [data, settings] = await Promise.all([fetchAssignmentsAdmin(), fetchSettings()])
    const board = await fetchGradingBoardM3(data.assignments)
    return { ...data, board, weights: parseWeights(settings.score_weights) }
  }, [])

  useLive(state.reload, 'teacher')
  if (state.status === 'loading') return <LoadingBlock />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  const { assignments, sessions, weights, pending, board } = state.data
  const sessionTitle = new Map(sessions.map((s) => [s.session_no, s.title]))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl text-brand-900">งาน / รายการคะแนน</h1>
          <p className="text-sm text-slate-500">สร้างงาน ตั้งคะแนนเต็ม กำหนดส่ง และตรวจงาน</p>
        </div>
        <Link to="/admin/assignments/new" className="rounded-2xl bg-brand-600 px-5 py-2.5 font-display text-white">
          + สร้างงาน
        </Link>
      </div>

      {/* ตารางสถานะการตรวจ งาน × ห้อง: กดช่องแล้วเข้าหน้าตรวจของห้องนั้นเลย */}
      <section className="space-y-2">
        <h2 className="text-lg text-brand-900">
          สถานะการตรวจรายห้อง {board.totalPending > 0 ? <span className="ml-1 rounded-full bg-sky-600 px-2.5 py-0.5 text-sm text-white">รอตรวจ {board.totalPending}</span> : null}
        </h2>
        <GradingBoard
          board={board}
          linkTo={(id, room, c) => `/admin/assignments/${id}/grade?room=${room}&show=${c.state === 'returned' ? 'returned' : c.state === 'pending' ? 'pending' : 'all'}`}
        />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {CATEGORIES.map((c) => {
          const sum = assignments.filter((a) => a.category === c).reduce((s, a) => s + Number(a.max_score), 0)
          return (
            <div key={c} className="rounded-2xl bg-white p-3 text-sm ring-1 ring-brand-100">
              <p className="text-slate-500">{CATEGORY_LABELS[c]}</p>
              <p className="font-display text-lg text-brand-700">
                เต็ม {sum} → {weights[c]}
              </p>
            </div>
          )
        })}
      </section>
      <p className="-mt-2 text-xs text-slate-500">ระบบแปลงผลรวมคะแนนเต็มของแต่ละประเภทเป็นสัดส่วนในตั้งค่าอัตโนมัติ เพิ่ม/ลดงานได้ไม่ต้องคิดเลขเอง</p>

      <div className="overflow-x-auto rounded-3xl bg-white shadow-sm ring-1 ring-brand-100">
        <table className="w-full text-left text-sm max-md:[&_tr>*:nth-child(3)]:hidden max-md:[&_tr>*:nth-child(4)]:hidden max-md:[&_tr>*:nth-child(6)]:hidden max-md:[&_tr>*:last-child]:whitespace-nowrap">
          <thead className="bg-brand-50 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-medium">คาบ</th>
              <th className="px-3 py-2 font-medium">ชื่องาน</th>
              <th className="px-3 py-2 font-medium">ประเภท</th>
              <th className="px-3 py-2 font-medium">หมวด</th>
              <th className="px-3 py-2 font-medium">เต็ม</th>
              <th className="px-3 py-2 font-medium">กำหนดส่ง</th>
              <th className="px-3 py-2 font-medium">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {assignments.map((a) => (
              <tr key={a.id} className="border-t border-brand-50">
                <td className="px-3 py-2 font-display text-brand-700" title={a.session_no ? sessionTitle.get(a.session_no) : ''}>
                  {a.session_no ?? '–'}
                </td>
                <td className="px-3 py-2">{a.title}</td>
                <td className="px-3 py-2">{TYPE_LABEL[a.type]}</td>
                <td className="px-3 py-2">{CATEGORY_LABELS[a.category]}</td>
                <td className="px-3 py-2">{Number(a.max_score)}</td>
                <td className="px-3 py-2 text-slate-500">
                  {a.due_at ? new Date(a.due_at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '–'}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-1">
                    <Link to={`/admin/assignments/${a.id}/grade`} className="rounded-lg px-2 py-1 font-display text-brand-700 hover:bg-brand-100">
                      ตรวจ
                      {(pending.get(a.id) ?? 0) > 0 && <span className="ml-1 rounded-full bg-sky-600 px-1.5 text-xs text-white">{pending.get(a.id)}</span>}
                    </Link>
                    <Link to={`/admin/assignments/${a.id}`} className="rounded-lg px-2 py-1 text-slate-600 hover:bg-brand-100">
                      แก้ไข
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
