// ตารางสถานะการตรวจ (ม.3 และ ม.5): งาน × ห้อง บอกชัดว่าห้องไหนตรวจครบแล้ว ห้องไหนยังรอตรวจ

export type WorkStatus = 'missing' | 'draft' | 'submitted' | 'returned' | 'graded'

export interface BoardInput {
  assignments: { id: string; title: string; session_no: number | null }[]
  rooms: { id: string; name: string }[]
  // นักเรียนแต่ละคน: ห้อง + สถานะงานแต่ละชิ้น (ไม่มี = ยังไม่ส่ง)
  students: { room_id: string | null; work: Record<string, WorkStatus | undefined> }[]
}

export type CellState = 'pending' | 'returned' | 'done' | 'empty'

export interface BoardCell {
  students: number
  submitted: number // ส่งแล้ว (รอตรวจ + ส่งคืน + ตรวจแล้ว)
  pending: number
  returned: number
  graded: number
  state: CellState
}

export interface BoardRow {
  assignment: BoardInput['assignments'][number]
  cells: Record<string, BoardCell>
  pending: number
}

export interface Board {
  rooms: BoardInput['rooms']
  rows: BoardRow[]
  roomPending: Record<string, number>
  totalPending: number
  totalReturned: number
}

function cellState(c: Omit<BoardCell, 'state'>): CellState {
  if (c.pending > 0) return 'pending'
  if (c.returned > 0) return 'returned'
  if (c.graded > 0) return 'done'
  return 'empty'
}

// งานที่ยังไม่มีใครส่งเลยทุกห้องไม่แสดง (ยังไม่ถึงคาบนั้น) · เรียงตามคาบ
export function buildBoard({ assignments, rooms, students }: BoardInput): Board {
  const roomPending: Record<string, number> = Object.fromEntries(rooms.map((r) => [r.id, 0]))
  const rows: BoardRow[] = []
  for (const a of [...assignments].sort((x, y) => (x.session_no ?? 999) - (y.session_no ?? 999))) {
    const cells: Record<string, BoardCell> = {}
    let pending = 0
    let any = false
    for (const r of rooms) {
      const inRoom = students.filter((s) => s.room_id === r.id)
      const count = (st: WorkStatus) => inRoom.filter((s) => s.work[a.id] === st).length
      const base = { students: inRoom.length, pending: count('submitted'), returned: count('returned'), graded: count('graded') }
      const c = { ...base, submitted: base.pending + base.returned + base.graded }
      cells[r.id] = { ...c, state: cellState(c) }
      pending += c.pending
      roomPending[r.id] = (roomPending[r.id] ?? 0) + c.pending
      if (c.submitted > 0) any = true
    }
    if (any) rows.push({ assignment: a, cells, pending })
  }
  return {
    rooms,
    rows,
    roomPending,
    totalPending: rows.reduce((n, r) => n + r.pending, 0),
    totalReturned: rows.reduce((n, r) => n + Object.values(r.cells).reduce((m, c) => m + c.returned, 0), 0),
  }
}
