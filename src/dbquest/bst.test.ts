import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bstScore, build, choose, currentOp, inOrder, insert, opsDone, parseKeys, rightChoice, slotX, startGame, totalOps, validateRounds, walk, type BstRound, type Choice } from './bst'

describe('ต้นไม้ค้นหาแบบทวิภาค', () => {
  const t = build([50, 30, 70, 20, 40, 60, 80])

  it('ใส่ตามกฎ น้อยกว่าซ้าย มากกว่าขวา และอ่านจากซ้ายไปขวาได้ข้อมูลเรียง', () => {
    expect(t.get(1)).toBe(50)
    expect(t.get(2)).toBe(30)
    expect(t.get(3)).toBe(70)
    expect(t.get(5)).toBe(40)
    expect(inOrder(t)).toEqual([20, 30, 40, 50, 60, 70, 80])
  })

  it('ค้นหา: เจอ / ไม่เจอ พร้อมเส้นทางและจำนวนครั้งที่เทียบ', () => {
    expect(walk(t, 60)).toMatchObject({ found: true, path: [1, 3, 6], moves: ['R', 'L'] })
    const miss = walk(t, 45)
    expect(miss.found).toBe(false)
    expect(miss.path.map((s) => t.get(s))).toEqual([50, 30, 40])
    expect(miss.end).toBe(11) // ลูกขวาของ 40
  })

  it('ไม่รับคีย์ซ้ำ และตำแหน่งบนจอคงที่', () => {
    expect(insert(t, 40).duplicate).toBe(true)
    expect(insert(t, 40).tree.size).toBe(7)
    expect(slotX(1)).toBe(0.5)
    expect(slotX(2)).toBe(0.25)
    expect(slotX(7)).toBe(0.875)
  })

  it('อ่านคีย์ที่นักเรียนพิมพ์ (ตัวเลขไม่ซ้ำ ตามลำดับ)', () => {
    expect(parseKeys('50, 30 70,30 / abc 1000 5')).toEqual([50, 30, 70, 5])
  })

  it('คำตอบในเนื้อหาคาบ 5 ตรงกับต้นไม้จริง', () => {
    // การ์ด 3: ใส่ 30 หลัง 45, 25, 70, 15, 35 → ลูกซ้ายของ 35
    const c3 = build([45, 25, 70, 15, 35])
    const w = walk(c3, 30)
    expect(c3.get(w.end >> 1)).toBe(35)
    expect(w.end % 2).toBe(0)
    // ฝึก 2: ค้นหา 40
    const p2 = build([55, 35, 80, 20, 45, 65, 90, 40])
    expect(walk(p2, 40).path.map((s) => p2.get(s))).toEqual([55, 35, 45, 40])
    // ฝึก 3: ค้นหา 50 ไม่เจอ เทียบ 3 ครั้ง
    expect(walk(build([55, 35, 80, 20, 45]), 50)).toMatchObject({ found: false })
    expect(walk(build([55, 35, 80, 20, 45]), 50).path).toHaveLength(3)
    // ปิดคาบ: ค้นหา 40 = 52 → 31 → 40 · ค้นหา 60 ไม่เจอ เทียบ 2 ครั้ง
    const lib = build([52, 31, 74, 18, 40])
    expect(walk(lib, 40).path.map((s) => lib.get(s))).toEqual([52, 31, 40])
    expect(walk(lib, 60)).toMatchObject({ found: false, path: [1, 3] })
    // การ์ด 4: ค้นหา 20 เทียบ 3 ครั้ง · ฝึก 4: ใส่เรียงกัน 101–106 → เอียง ค้นหา 106 เทียบ 6 ครั้ง
    expect(walk(build([30, 15, 45, 10, 20, 40, 50]), 20)).toMatchObject({ found: true })
    expect(walk(build([30, 15, 45, 10, 20, 40, 50]), 20).path).toHaveLength(3)
    expect(walk(build([101, 102, 103, 104, 105, 106]), 106).path).toHaveLength(6)
    // สื่อต้นไม้เอียง: ค้นหา 60 สมดุล 3 ครั้ง
    expect(walk(build([40, 20, 50, 10, 30, 60]), 60).path).toHaveLength(3)
    // สอบ 8 และ 9
    const q8 = build([60, 40, 80, 50])
    expect(walk(q8, 50).path.map((s) => q8.get(s))).toEqual([60, 40, 50])
    const q9 = insert(build([40, 20, 60]), 25)
    expect(q9.slot).toBe(5) // ลูกขวาของ 20
  })
})

const deck = JSON.parse(readFileSync(fileURLToPath(new URL('../../supabase/dbq_games/bst-quest.json', import.meta.url)), 'utf8')) as {
  type: string
  rounds: BstRound[]
}

// เล่นถูกทุกครั้ง (ใช้ทางเลือกที่ถูกจากกติกา)
function playPerfect(rounds: BstRound[]) {
  let s = startGame(rounds)
  let guard = 0
  while (!s.done && guard++ < 500) {
    const op = currentOp(rounds, s)!
    s = choose(rounds, s, rightChoice(s.tree, s.cursor, op.key)).state
  }
  return s
}

describe('เกม BST Quest', () => {
  it('สำรับเล่นได้จริงทุกด่าน', () => {
    expect(deck.type).toBe('bst')
    expect(validateRounds(deck.rounds)).toEqual([])
    expect(totalOps(deck.rounds)).toBe(32)
    expect(deck.rounds).toHaveLength(5)
  })

  it('เล่นถูกหมด = 100 คะแนน และใส่ข้อมูลครบทุกตัว', () => {
    const s = playPerfect(deck.rounds)
    expect(s.done).toBe(true)
    expect(s.mistakes).toBe(0)
    expect(bstScore(s)).toBe(100)
    expect(inOrder(s.tree)).toEqual([5, 12, 25, 30, 37, 50, 62, 70, 75, 88, 90])
  })

  it('เลือกผิดนับพลาด อยู่ที่เดิม และหักครั้งละ 5 (ต่ำสุด 40)', () => {
    const rounds = deck.rounds
    let s = startGame(rounds)
    const op = currentOp(rounds, s)!
    const want = rightChoice(s.tree, s.cursor, op.key)
    const bad: Choice = want === 'L' ? 'R' : 'L'
    const r = choose(rounds, s, bad)
    expect(r.ok).toBe(false)
    expect(r.state.cursor).toBe(s.cursor)
    s = r.state
    expect(s.mistakes).toBe(1)
    expect(bstScore({ ...playPerfect(rounds), mistakes: 3 })).toBe(85)
    expect(bstScore({ ...playPerfect(rounds), mistakes: 30 })).toBe(40)
    expect(bstScore(startGame(rounds))).toBe(0)
  })

  it('ค้นหาไม่เจอ = เดินถึงช่องว่างแล้วไปภารกิจถัดไป', () => {
    const rounds: BstRound[] = [{ title: 't', story: 's', start: [50, 30], ops: [{ op: 'search', key: 35 }] }]
    let s = startGame(rounds)
    s = choose(rounds, s, 'L').state // 35 < 50
    expect(s.cursor).toBe(2)
    const r = choose(rounds, s, 'R') // 35 > 30 → ช่องว่าง
    expect(r.ok).toBe(true)
    expect(r.state.last).toMatchObject({ result: 'missing', compares: 2 })
    expect(r.state.done).toBe(true)
    expect(opsDone(rounds, r.state)).toBe(1)
  })
})
