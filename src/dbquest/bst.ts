// ต้นไม้ค้นหาแบบทวิภาค (Binary Search Tree) — ตรรกะล้วน ไม่มี UI
// ใช้ร่วมกัน: ภาพเคลื่อนไหวในบทเรียนคาบ 5, ห้องทดลอง bst-lab, ใบงาน (วาดต้นไม้จากคีย์ของนักเรียน) และเกม BST Quest
//
// เก็บต้นไม้แบบ "ช่องตามลำดับฮีป": ราก = ช่อง 1 · ลูกซ้ายของช่อง i = 2i · ลูกขวา = 2i + 1
// ตำแหน่งบนจอจึงคงที่ ใส่ข้อมูลเพิ่มแล้วโหนดเดิมไม่ขยับ (ภาพเคลื่อนไหวไม่กระโดด)

export type Bst = ReadonlyMap<number, number> // ช่อง -> คีย์
export type Move = 'L' | 'R'

export const MAX_DEPTH = 5 // ราก = ชั้น 0 · ลึกสุดชั้น 5 (เกินนี้วาดไม่สวย)

export const left = (slot: number) => slot * 2
export const right = (slot: number) => slot * 2 + 1
export const parentOf = (slot: number) => Math.floor(slot / 2)
export const depthOf = (slot: number) => Math.floor(Math.log2(slot))

// เดินจากรากตามกฎ น้อยกว่า = ซ้าย · มากกว่า = ขวา
// path = ช่องที่มีข้อมูลซึ่งต้องเทียบ · end = ช่องที่จบ (เจอ = ช่องของคีย์นั้น, ไม่เจอ = ช่องว่างที่ควรใส่)
export function walk(tree: Bst, key: number): { path: number[]; moves: Move[]; found: boolean; end: number } {
  const path: number[] = []
  const moves: Move[] = []
  let slot = 1
  while (tree.has(slot)) {
    path.push(slot)
    const here = tree.get(slot)!
    if (key === here) return { path, moves, found: true, end: slot }
    const m: Move = key < here ? 'L' : 'R'
    moves.push(m)
    slot = m === 'L' ? left(slot) : right(slot)
  }
  return { path, moves, found: false, end: slot }
}

// ใส่ข้อมูล: คีย์ซ้ำ = ไม่ใส่ (ต้นไม้ค้นหาเก็บคีย์ไม่ซ้ำ เหมือนคีย์หลัก) · ลึกเกิน MAX_DEPTH = ไม่ใส่
export function insert(tree: Bst, key: number): { tree: Bst; slot: number | null; path: number[]; moves: Move[]; duplicate: boolean } {
  const w = walk(tree, key)
  if (w.found) return { tree, slot: null, path: w.path, moves: w.moves, duplicate: true }
  if (depthOf(w.end) > MAX_DEPTH) return { tree, slot: null, path: w.path, moves: w.moves, duplicate: false }
  const next = new Map(tree)
  next.set(w.end, key)
  return { tree: next, slot: w.end, path: w.path, moves: w.moves, duplicate: false }
}

export function build(keys: readonly number[]): Bst {
  let t: Bst = new Map()
  for (const k of keys) t = insert(t, k).tree
  return t
}

// ลำดับคีย์จากน้อยไปมาก (เดินซ้าย → ตัวเอง → ขวา) — ต้นไม้ค้นหาเรียงข้อมูลให้เอง
export function inOrder(tree: Bst, slot = 1): number[] {
  if (!tree.has(slot)) return []
  return [...inOrder(tree, left(slot)), tree.get(slot)!, ...inOrder(tree, right(slot))]
}

export function height(tree: Bst): number {
  let h = -1
  for (const s of tree.keys()) h = Math.max(h, depthOf(s))
  return h
}

// ตำแหน่งกึ่งกลางของช่องบนผืนกว้าง 1 (x) และชั้น (y = ลำดับชั้น)
export function slotX(slot: number): number {
  const d = depthOf(slot)
  const i = slot - 2 ** d
  return (i + 0.5) / 2 ** d
}

// แปลงข้อความที่นักเรียนพิมพ์ (คั่นด้วยจุลภาค/ช่องว่าง) เป็นคีย์ตัวเลข 0–999 ไม่ซ้ำ ตามลำดับที่พิมพ์
export function parseKeys(text: string): number[] {
  const out: number[] = []
  for (const part of text.split(/[\s,，、/]+/)) {
    if (!/^\d{1,3}$/.test(part)) continue
    const n = Number(part)
    if (!out.includes(n)) out.push(n)
  }
  return out
}

// ---------- เกม BST Quest ----------
// แต่ละด่านเริ่มจากต้นไม้ (start = คีย์ที่ใส่ไว้แล้วตามลำดับ) แล้วทำภารกิจทีละข้อ:
//   insert = ใส่ข้อมูล: เลือกซ้าย/ขวาจากรากไปจนเจอช่องว่าง (ช่องว่างนั้นคือที่อยู่ใหม่)
//   search = ดึงข้อมูลออกมา: เลือกซ้าย/ขวา และกด "เจอแล้ว" เมื่อถึงโหนดที่ตรงกัน · ถ้าเดินไปเจอช่องว่าง = ไม่มีข้อมูลนี้
export type BstOp = { op: 'insert' | 'search'; key: number }
export type BstRound = { title: string; story: string; start: number[]; ops: BstOp[] }

export type Choice = Move | 'found'

export interface BstGameState {
  round: number
  op: number
  tree: Bst
  cursor: number // ช่องที่กำลังยืนอยู่
  compares: number // จำนวนครั้งที่เทียบทั้งเกม
  mistakes: number
  // ผลของภารกิจล่าสุดที่เพิ่งจบ (ให้ UI แสดงสั้น ๆ): placed = ใส่ที่ช่องนี้ · found / missing = ผลการค้นหา
  last: { op: BstOp; result: 'placed' | 'found' | 'missing'; slot: number; compares: number } | null
  opCompares: number
  done: boolean
}

export function startGame(rounds: readonly BstRound[]): BstGameState {
  return {
    round: 0,
    op: 0,
    tree: build(rounds[0]?.start ?? []),
    cursor: 1,
    compares: 0,
    mistakes: 0,
    last: null,
    opCompares: 0,
    done: rounds.length === 0,
  }
}

export function currentOp(rounds: readonly BstRound[], s: BstGameState): BstOp | null {
  return s.done ? null : (rounds[s.round]?.ops[s.op] ?? null)
}

// ทางเลือกที่ถูกต้องตอนนี้
export function rightChoice(tree: Bst, cursor: number, key: number): Choice {
  const here = tree.get(cursor)
  if (here === undefined || here === key) return 'found'
  return key < here ? 'L' : 'R'
}

// ไปภารกิจถัดไป (หมดด่าน = ด่านถัดไป ต้นไม้ใหม่ตาม start)
function advance(rounds: readonly BstRound[], s: BstGameState): BstGameState {
  const ops = rounds[s.round]?.ops ?? []
  if (s.op + 1 < ops.length) return { ...s, op: s.op + 1, cursor: 1, opCompares: 0 }
  if (s.round + 1 < rounds.length) {
    return { ...s, round: s.round + 1, op: 0, tree: build(rounds[s.round + 1]!.start), cursor: 1, opCompares: 0 }
  }
  return { ...s, cursor: 1, opCompares: 0, done: true }
}

// ผู้เล่นเลือก: ผิด = นับพลาด อยู่ที่เดิม · ถูก = เดินต่อ และจบภารกิจเมื่อถึงช่องว่าง/เจอข้อมูล
export function choose(rounds: readonly BstRound[], s: BstGameState, c: Choice): { state: BstGameState; ok: boolean } {
  const op = currentOp(rounds, s)
  if (!op) return { state: s, ok: false }
  const want = rightChoice(s.tree, s.cursor, op.key)
  if (c !== want) return { state: { ...s, mistakes: s.mistakes + 1 }, ok: false }
  const compares = s.compares + 1
  const opCompares = s.opCompares + 1
  if (c === 'found') {
    // ถึงโหนดที่ตรงกัน (ใส่ข้อมูลไม่มีกรณีนี้ เพราะภารกิจใส่ใช้คีย์ใหม่เสมอ)
    const last = { op, result: 'found' as const, slot: s.cursor, compares: opCompares }
    return { state: advance(rounds, { ...s, compares, last }), ok: true }
  }
  const next = c === 'L' ? left(s.cursor) : right(s.cursor)
  if (s.tree.has(next)) return { state: { ...s, cursor: next, compares, opCompares }, ok: true }
  // ถึงช่องว่าง: ใส่ข้อมูลที่นี่ หรือรู้ว่าค้นไม่เจอ
  if (op.op === 'insert') {
    const tree = new Map(s.tree)
    tree.set(next, op.key)
    const last = { op, result: 'placed' as const, slot: next, compares: opCompares }
    return { state: advance(rounds, { ...s, tree, compares, last }), ok: true }
  }
  const last = { op, result: 'missing' as const, slot: next, compares: opCompares }
  return { state: advance(rounds, { ...s, compares, last }), ok: true }
}

export function totalOps(rounds: readonly BstRound[]): number {
  return rounds.reduce((n, r) => n + r.ops.length, 0)
}

export function opsDone(rounds: readonly BstRound[], s: BstGameState): number {
  if (s.done) return totalOps(rounds)
  return rounds.slice(0, s.round).reduce((n, r) => n + r.ops.length, 0) + s.op
}

// คะแนน 0–100 จากความแม่น: จบเกมได้ 100 แล้วหักครั้งละ 5 ที่เลือกผิด (ต่ำสุด 40) · ยังไม่จบ = 0
// เกณฑ์ดาวเดียวกับ Memory Match (>= 90 = 3 ดาว → พลาดได้ไม่เกิน 2 ครั้ง)
export function bstScore(s: BstGameState): number {
  return s.done ? Math.max(40, 100 - 5 * s.mistakes) : 0
}

// ภารกิจต้องเล่นได้จริง: ใส่ = คีย์ใหม่ที่ไม่ลึกเกิน · ค้นหาเจอ/ไม่เจอก็ได้
export function validateRounds(rounds: readonly BstRound[]): string[] {
  const errs: string[] = []
  rounds.forEach((r, ri) => {
    let t = build(r.start)
    if (t.size !== r.start.length) errs.push(`ด่าน ${ri + 1}: start มีคีย์ซ้ำหรือลึกเกิน`)
    for (const o of r.ops) {
      if (o.op === 'insert') {
        const res = insert(t, o.key)
        if (res.slot == null) errs.push(`ด่าน ${ri + 1}: ใส่ ${o.key} ไม่ได้`)
        t = res.tree
      }
    }
  })
  return errs
}
