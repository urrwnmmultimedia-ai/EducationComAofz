import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pointsOf, powerOf, shownPaper } from './midtermModel'

describe('สอบกลางภาค (คาบ 7)', () => {
  it('คะแนนมากพลังมาก คะแนนน้อยพลังน้อย', () => {
    const all = [0, 10, 25, 32, 40, 50].map((s) => powerOf(s, 50))
    for (const [i, p] of all.entries()) {
      if (i === 0) continue
      const prev = all[i - 1]!
      for (const k of ['orbs', 'rings', 'beam', 'aura', 'bolts', 'level'] as const) expect(p[k]).toBeGreaterThanOrEqual(prev[k])
    }
    expect(powerOf(14, 30).passed).toBe(false) // ฉากทุ่งแห้ง
    expect(powerOf(15, 30).passed).toBe(true) // ครึ่งหนึ่ง = ผ่าน ฉากทุ่งหญ้า
    expect(powerOf(0, 50)).toMatchObject({ level: 0, bolts: 0, shake: false })
    expect(powerOf(50, 50)).toMatchObject({ level: 4, percent: 100, shake: true })
  })

  it('พลังที่มอบ = คะแนนจริงตามน้ำหนักกลางภาค', () => {
    expect(pointsOf(40, 50, 20)).toBe(16) // ม.3
    expect(pointsOf(40, 50, 10)).toBe(8) // ม.5
    expect(pointsOf(33, 50, 10)).toBe(6.6)
    expect(pointsOf(0, 50, 20)).toBe(0)
  })

  it('สลับข้อและตัวเลือกต่างกันรายคน แต่คนเดิมได้ลำดับเดิม และยังส่งตำแหน่งตัวเลือกเดิม', () => {
    const qs = Array.from({ length: 50 }, (_, i) => ({ id: `q${i}`, prompt: `p${i}`, choices: ['a', 'b', 'c', 'd'] }))
    const mine = shownPaper(qs, 'student-1')
    expect(mine).toEqual(shownPaper(qs, 'student-1'))
    expect(mine.map((q) => q.id)).not.toEqual(shownPaper(qs, 'student-2').map((q) => q.id))
    expect(new Set(mine.map((q) => q.id)).size).toBe(50)
    for (const q of mine) for (const c of q.choices) expect(c.text).toBe('abcd'[c.index])
  })

  // ไฟล์ข้อสอบมีเฉลย เก็บในเครื่องครูเท่านั้น (ไม่อยู่ใน git) · เครื่องที่ไม่มีไฟล์ข้ามข้อนี้
  it.skipIf(!existsSync('supabase/midterm/m3.txt')).each(['m3', 'm5'])('ข้อสอบ %s: 30 ข้อ (คาบละ 5) 4 ตัวเลือกไม่ซ้ำ ครอบคลุมคาบ 1–6', (f) => {
    const rows = readFileSync(`supabase/midterm/${f}.txt`, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('|'))
    expect(rows).toHaveLength(30)
    for (const s of ['1', '2', '3', '4', '5', '6']) expect(rows.filter((r) => r[0] === s)).toHaveLength(5)
    for (const r of rows) expect(new Set(r.slice(2)).size).toBe(4)
    expect(new Set(rows.map((r) => r[0]))).toEqual(new Set(['1', '2', '3', '4', '5', '6']))
    expect(new Set(rows.map((r) => r[1])).size).toBe(30)
  })
})
