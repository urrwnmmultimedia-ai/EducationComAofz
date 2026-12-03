import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GradingBoard, cellText } from '@/components/GradingBoard'
import { buildBoard, type BoardInput } from './gradingBoard'

const input: BoardInput = {
  assignments: [
    { id: 'a2', title: 'ใบงาน 2', session_no: 2 },
    { id: 'a1', title: 'ใบงาน 1', session_no: 1 },
    { id: 'a3', title: 'ยังไม่มีใครส่ง', session_no: 3 },
  ],
  rooms: [
    { id: 'r1', name: 'ม.3/1' },
    { id: 'r2', name: 'ม.3/2' },
  ],
  students: [
    { room_id: 'r1', work: { a1: 'graded', a2: 'submitted' } },
    { room_id: 'r1', work: { a1: 'graded', a2: 'returned' } },
    { room_id: 'r1', work: { a1: 'draft' } },
    { room_id: 'r2', work: { a1: 'returned' } },
    { room_id: 'r2', work: {} },
  ],
}

describe('ตารางสถานะการตรวจ', () => {
  const b = buildBoard(input)

  it('ไม่แสดงงานที่ยังไม่มีใครส่ง และเรียงตามคาบ', () => {
    expect(b.rows.map((r) => r.assignment.id)).toEqual(['a1', 'a2'])
  })

  it('แต่ละช่องบอกสถานะห้องชัด: ตรวจครบ / รอตรวจ / รอนักเรียนแก้ / ยังไม่มีใครส่ง', () => {
    const [a1, a2] = b.rows
    expect(a1!.cells.r1).toMatchObject({ state: 'done', graded: 2, submitted: 2, students: 3 })
    expect(a1!.cells.r2).toMatchObject({ state: 'returned', returned: 1 })
    expect(a2!.cells.r1).toMatchObject({ state: 'pending', pending: 1, returned: 1, submitted: 2 })
    expect(a2!.cells.r2!.state).toBe('empty')
    expect(cellText(a2!.cells.r1!)).toBe('รอตรวจ 1')
  })

  it('สรุปห้องที่ยังตรวจไม่ครบ', () => {
    expect(b.roomPending).toEqual({ r1: 1, r2: 0 })
    expect(b.totalPending).toBe(1)
    expect(b.totalReturned).toBe(2)
  })

  it('เรนเดอร์: บอกห้องที่ยังตรวจไม่ครบ และตรวจครบทุกห้อง', () => {
    const html = renderToString(<GradingBoard board={b} onPick={() => {}} />).replace(/<!-- -->/g, '')
    expect(html).toContain('ห้องที่ยังตรวจไม่ครบ')
    expect(html).toContain('ม.3/1 · รอตรวจ 1')
    expect(html).toContain('ตรวจครบ')
    expect(html).toContain('รอนักเรียนแก้ 1')
    const done = buildBoard({ ...input, students: [{ room_id: 'r1', work: { a1: 'graded' } }] })
    expect(renderToString(<GradingBoard board={done} onPick={() => {}} />)).toContain('ตรวจครบทุกห้องแล้ว')
  })
})
