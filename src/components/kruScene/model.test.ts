import { describe, expect, it } from 'vitest'
import { sceneRows, sceneStatus, shouldOpen, workScore, type SceneWork, type WorkStatus } from './model'

const w = (status: WorkStatus, score: number | null = null): SceneWork => ({ title: 'ใบงาน', status, score, max: 10, feedback: null })

describe('sceneStatus', () => {
  it('ไม่มีงานในคาบ = ไม่มีฉาก', () => expect(sceneStatus([])).toBeNull())
  it('เรียงความสำคัญ: ส่งคืน → ยังไม่ส่ง → รอตรวจ → ตรวจครบ', () => {
    expect(sceneStatus([w('returned'), w('missing')])).toBe('back')
    expect(sceneStatus([w('missing'), w('graded', 8)])).toBe('zero')
    expect(sceneStatus([w('submitted'), w('graded', 8)])).toBe('wait')
    expect(sceneStatus([w('graded', 8), w('graded', 9)])).toBe('done')
  })
})

describe('sceneRows / workScore', () => {
  it('แสดงคะแนนจริงของงานที่ตรวจแล้ว', () => {
    const rows = sceneRows(['บทเรียน'], [w('graded', 8)])
    expect(rows.map((r) => r.value)).toEqual(['ทำแล้ว ✓', '8 / 10'])
    expect(rows[1]!.pop).toBe('+8')
    expect(workScore([w('graded', 8), w('submitted')])).toEqual({ score: 8, max: 20 })
  })
})

describe('shouldOpen', () => {
  it('ครั้งแรกเด้งเมื่อจบคาบ · ครั้งต่อไปเด้งเมื่อสถานะเปลี่ยน', () => {
    expect(shouldOpen('wait', null, false)).toBe(false)
    expect(shouldOpen('wait', null, true)).toBe(true)
    expect(shouldOpen('wait', { status: 'wait', total: 30 }, true)).toBe(false)
    expect(shouldOpen('done', { status: 'wait', total: 30 }, false)).toBe(true)
    expect(shouldOpen('wait', { status: 'back', total: 30 }, false)).toBe(true)
  })
})
