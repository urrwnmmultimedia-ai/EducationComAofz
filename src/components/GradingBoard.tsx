import { Link } from 'react-router'
import type { Board, BoardCell } from '@/lib/gradingBoard'

// ตารางสถานะการตรวจ งาน × ห้อง (ใช้ทั้ง ม.3 และ ม.5)
// กดช่อง = ไปตรวจงานชิ้นนั้นของห้องนั้น (linkTo คืนลิงก์ หรือ onPick สำหรับหน้าที่กรองในหน้าเดียวกัน)
export function GradingBoard({
  board,
  linkTo,
  onPick,
}: {
  board: Board
  linkTo?: (assignmentId: string, roomId: string, cell: BoardCell) => string
  onPick?: (assignmentId: string, roomId: string, cell: BoardCell) => void
}) {
  if (board.rows.length === 0) return <p className="rounded-2xl bg-white p-4 text-sm text-slate-500 ring-1 ring-slate-200">ยังไม่มีงานที่นักเรียนส่งมา</p>
  const todo = board.rooms.filter((r) => (board.roomPending[r.id] ?? 0) > 0)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {todo.length === 0 ? (
          <span className="rounded-full bg-emerald-100 px-3 py-1 font-display text-emerald-800">✓ ตรวจครบทุกห้องแล้ว</span>
        ) : (
          <>
            <span className="font-display text-slate-700">ห้องที่ยังตรวจไม่ครบ:</span>
            {todo.map((r) => (
              <span key={r.id} className="rounded-full bg-sky-600 px-3 py-1 font-display text-white">
                {r.name} · รอตรวจ {board.roomPending[r.id]}
              </span>
            ))}
          </>
        )}
        {board.totalReturned > 0 && (
          <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-900">↩ ส่งคืนรอนักเรียนแก้ {board.totalReturned}</span>
        )}
      </div>
      <div className="overflow-x-auto rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
        {/* table-fixed: ทุกห้องกว้างเท่ากัน มีขั้นต่ำต่อห้อง เกินจอแล้วเลื่อนแนวนอน ชื่องานค้างซ้าย */}
        <table className="w-full table-fixed text-sm" style={{ minWidth: `${9 + board.rooms.length * 4.75}rem` }}>
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="sticky left-0 z-10 w-32 bg-slate-50 px-2 py-2 text-left font-medium sm:w-48">งาน</th>
              {board.rooms.map((r) => (
                <th key={r.id} className="px-1 py-2 text-center text-xs font-medium sm:text-sm">
                  {r.name}
                  {(board.roomPending[r.id] ?? 0) === 0 && <span className="ml-1 text-emerald-600" aria-label="ตรวจครบ">✓</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {board.rows.map((row) => (
              <tr key={row.assignment.id} className="border-t border-slate-100">
                <th scope="row" className="sticky left-0 z-10 bg-white px-2 py-2 text-left text-xs font-normal sm:text-sm">
                  {row.assignment.session_no != null && <span className="block font-display text-slate-500">คาบ {row.assignment.session_no}</span>}
                  <span className="line-clamp-2">{row.assignment.title}</span>
                </th>
                {board.rooms.map((r) => {
                  const c = row.cells[r.id]!
                  const label = `${row.assignment.title} ห้อง ${r.name}: ${cellText(c)}`
                  const body = <CellBody c={c} />
                  return (
                    <td key={r.id} className="px-0.5 py-1 text-center sm:px-1">
                      {c.state === 'empty' ? (
                        body
                      ) : linkTo ? (
                        <Link to={linkTo(row.assignment.id, r.id, c)} aria-label={label} className="block rounded-xl transition hover:-translate-y-px hover:shadow">
                          {body}
                        </Link>
                      ) : (
                        <button type="button" aria-label={label} className="block w-full rounded-xl transition hover:-translate-y-px hover:shadow" onClick={() => onPick?.(row.assignment.id, r.id, c)}>
                          {body}
                        </button>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        🔵 รอตรวจ = นักเรียนส่งแล้วยังไม่ได้ตรวจ · 🟠 รอนักเรียนแก้ = ส่งคืนแล้ว · 🟢 ตรวจครบ = ทุกชิ้นที่ส่งมาตรวจแล้ว · ตัวเลขล่าง = ส่งแล้ว/นักเรียนในห้อง · กดช่องเพื่อไปตรวจ
      </p>
    </div>
  )
}

export function cellText(c: BoardCell): string {
  if (c.state === 'pending') return `รอตรวจ ${c.pending}`
  if (c.state === 'returned') return `รอนักเรียนแก้ ${c.returned}`
  if (c.state === 'done') return 'ตรวจครบ'
  return 'ยังไม่มีใครส่ง'
}

const TONE: Record<BoardCell['state'], string> = {
  pending: 'bg-sky-600 text-white',
  returned: 'bg-orange-100 text-orange-900 ring-1 ring-orange-300',
  done: 'bg-emerald-100 text-emerald-800',
  empty: 'bg-slate-50 text-slate-400',
}

function CellBody({ c }: { c: BoardCell }) {
  return (
    <span className={`block rounded-xl px-1 py-1.5 ${TONE[c.state]}`}>
      <span className="block font-display text-xs leading-tight sm:text-sm">
        {c.state === 'done' ? '✓ ' : c.state === 'returned' ? '↩ ' : ''}
        {cellText(c)}
      </span>
      <span className="block text-[11px] leading-tight opacity-80">
        ส่ง {c.submitted}/{c.students}
        {c.state === 'pending' && c.returned > 0 ? ` · คืน ${c.returned}` : ''}
      </span>
    </span>
  )
}
