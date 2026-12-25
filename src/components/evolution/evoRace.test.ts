import { describe, expect, it } from 'vitest'
import { M3_STAGES } from '@/features/student/evolutionM3'
import { EVO_STAGES } from '@/dbquest/evolution'
import { raceSummary } from './evoRace'
import { buddyLine } from './buddyLines'
import { groupByUnit } from '@/components/home/UnitSections'

describe('raceSummary', () => {
  it('ranks me against anonymous classmates, ties share a rank', () => {
    const r = raceSummary(42, [60, 42, 30, 55.5], M3_STAGES)
    expect(r.total).toBe(5)
    expect(r.rank).toBe(3) // 60 และ 55.5 นำอยู่ · 42 เสมอฉัน
    expect(r.ahead).toBe(2)
    expect(r.gapToNext).toBe(13.5)
  })
  it('leader has no gap and leads the track', () => {
    const r = raceSummary(81, [10, 50], EVO_STAGES)
    expect(r.rank).toBe(1)
    expect(r.gapToNext).toBeNull()
    expect(r.leaderIndex).toBe(r.myIndex)
  })
  it('counts classmates per stage (12 stages incl. minor steps)', () => {
    const r = raceSummary(0, [0, 5, 10, 50, 80], M3_STAGES)
    expect(r.counts).toHaveLength(M3_STAGES.length)
    expect(r.counts.reduce((a, b) => a + b, 0)).toBe(5)
    expect(r.counts[0]).toBe(2) // 0 และ 5 อยู่ขั้นแรก
    expect(r.counts[M3_STAGES.length - 1]).toBe(1) // 80 = ขั้นสุดท้าย
    expect(r.leaderIndex).toBe(M3_STAGES.length - 1)
  })
})

describe('buddyLine', () => {
  it('uses the session-5 line and the step score category', () => {
    const m3 = buddyLine('m3', 5, 'work')
    expect(m3.text).toContain('นักสืบจานโปรด')
    expect(m3.feeds).toBe('งาน/ใบกิจกรรม')
    const db = buddyLine('db', 5, 'quiz')
    expect(db.feeds).toBe('ทดสอบท้ายหน่วย')
  })
  it('uses the session-6 db lines tied to the lesson (Model Pick game, worksheet)', () => {
    expect(buddyLine('db', 6, 'game').text).toContain('Model Pick')
    expect(buddyLine('db', 6, 'worksheet').text).toContain('กราฟ')
    expect(buddyLine('db', 6, 'quiz').feeds).toBe('ทดสอบท้ายหน่วย')
  })
  it('uses the session-6 m3 lines tied to the unit review (factor game, quest worksheet)', () => {
    expect(buddyLine('m3', 6, 'game').text).toContain('นักล่าปัจจัย')
    expect(buddyLine('m3', 6, 'work').text).toContain('4 ภารกิจ')
    expect(buddyLine('m3', 6, 'work').feeds).toBe('งาน/ใบกิจกรรม')
    expect(buddyLine('m3', 6, 'warmup').text).not.toBe(buddyLine('m3', 7, 'warmup').text)
  })
  it('falls back to the generic line for other sessions', () => {
    expect(buddyLine('db', 7, 'game').text).toBe(buddyLine('db', 8, 'game').text)
    expect(buddyLine('m3', 9, 'nope').feeds).toBeNull()
  })
})

describe('groupByUnit', () => {
  it('groups consecutive sessions of the same unit', () => {
    const g = groupByUnit([{ u: null }, { u: 1 }, { u: 1 }, { u: null }, { u: 2 }], (x) => x.u)
    expect(g.map((x) => [x.key, x.items.length])).toEqual([
      [null, 1],
      [1, 2],
      [null, 1],
      [2, 1],
    ])
  })
})
