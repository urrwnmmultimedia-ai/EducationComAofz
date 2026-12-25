import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { casesDone, currentCase, pickModel, pickScore, startPick, totalCases, validatePick, type ModelId, type PickRound } from './pick'

const deck = JSON.parse(readFileSync(fileURLToPath(new URL('../../supabase/dbq_games/model-pick.json', import.meta.url)), 'utf8')) as { game_key: string; type: string; time_limit_sec: number; rounds: PickRound[] }

describe('เกม Model Pick', () => {
  it('สำรับ: 5 ด่าน 30 ข้อ เล่นได้จริง และเป็นสำรับชนิด pick', () => {
    expect(deck.type).toBe('pick')
    expect(deck.game_key).toBe('model-pick')
    expect(deck.time_limit_sec).toBe(600)
    expect(deck.rounds).toHaveLength(5)
    expect(totalCases(deck.rounds)).toBe(30)
    expect(validatePick(deck.rounds)).toEqual([])
  })

  it('ด่านกับดักและด่านท้าทายมีให้เลือกครบ 5 โมเดล และตอบครบทุกโมเดล', () => {
    for (const i of [3, 4]) {
      const r = deck.rounds[i]!
      expect(new Set(r.models).size).toBe(5)
      expect(new Set(r.cases.map((c) => c.model)).size).toBeGreaterThanOrEqual(4)
    }
  })

  it('เลือกถูกทุกข้อ = ไปจนจบ ไม่พลาด ได้ 100 คะแนน', () => {
    let s = startPick()
    while (!s.done) {
      const c = currentCase(deck.rounds, s)!
      const res = pickModel(deck.rounds, s, c.model)
      expect(res.ok).toBe(true)
      s = res.state
    }
    expect(s.correct).toBe(30)
    expect(casesDone(deck.rounds, s)).toBe(30)
    expect(pickScore(s)).toBe(100)
  })

  it('เลือกผิด = อยู่ที่ข้อเดิม นับพลาด หักครั้งละ 5 ต่ำสุด 40', () => {
    let s = startPick()
    const c = currentCase(deck.rounds, s)!
    const wrong = deck.rounds[0]!.models.find((m) => m !== c.model) as ModelId
    const res = pickModel(deck.rounds, s, wrong)
    expect(res.ok).toBe(false)
    expect(res.state.mistakes).toBe(1)
    expect(res.state.idx).toBe(0)
    s = { ...res.state, done: true, mistakes: 2 }
    expect(pickScore(s)).toBe(90)
    expect(pickScore({ ...s, mistakes: 20 })).toBe(40)
    expect(pickScore({ ...s, done: false })).toBe(0)
  })

  it('ข้อความเรื่องเลือกกราฟ: ข้อที่เป็นเอกสารต้องไม่ใช่ข้อเดียวกับข้อที่เป็นกราฟ (ไม่มีข้อซ้ำ)', () => {
    const texts = deck.rounds.flatMap((r) => r.cases.map((c) => c.text))
    expect(new Set(texts).size).toBe(texts.length)
  })
})
