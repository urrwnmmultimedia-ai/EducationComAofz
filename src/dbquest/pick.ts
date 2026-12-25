// ตรรกะเกม Model Pick (คาบ 6 ม.5): อ่านสถานการณ์ แล้วเลือกโมเดลฐานข้อมูลที่เหมาะที่สุดทีละข้อ
// เลือกผิด = หักคะแนน แต่ต้องเลือกให้ถูกจึงไปข้อถัดไป (เหมือน BST Quest)

export type ModelId = 'table' | 'tree' | 'network' | 'graph' | 'doc'

export const MODELS: Record<ModelId, { icon: string; label: string }> = {
  table: { icon: '📋', label: 'ตาราง' },
  tree: { icon: '🌲', label: 'ต้นไม้' },
  network: { icon: '🕸️', label: 'เครือข่าย' },
  graph: { icon: '🔗', label: 'กราฟ' },
  doc: { icon: '📄', label: 'เอกสาร' },
}

export interface PickCase {
  text: string
  model: ModelId
  // เหตุผลสั้น ๆ แสดงตอนเลือกถูก/ผิด (ผิดแล้วบอกว่าคำใบ้อยู่ตรงไหน)
  why: string
}

export interface PickRound {
  title: string
  story: string
  // ตัวเลือกของด่านนี้
  models: ModelId[]
  cases: PickCase[]
}

export interface PickState {
  round: number
  idx: number
  mistakes: number
  correct: number
  done: boolean
  last: { text: string; model: ModelId; why: string } | null
}

export function startPick(): PickState {
  return { round: 0, idx: 0, mistakes: 0, correct: 0, done: false, last: null }
}

export const totalCases = (rounds: readonly PickRound[]) => rounds.reduce((n, r) => n + r.cases.length, 0)
export const casesDone = (rounds: readonly PickRound[], s: PickState) => rounds.slice(0, s.round).reduce((n, r) => n + r.cases.length, 0) + s.idx

export function currentCase(rounds: readonly PickRound[], s: PickState): PickCase | null {
  return s.done ? null : (rounds[s.round]?.cases[s.idx] ?? null)
}

// เลือกโมเดล: ถูก = ไปข้อถัดไป (จบด่านแล้วไปด่านถัดไป) · ผิด = นับพลาดและอยู่ที่ข้อเดิม
export function pickModel(rounds: readonly PickRound[], s: PickState, model: ModelId): { ok: boolean; state: PickState } {
  const c = currentCase(rounds, s)
  if (!c) return { ok: false, state: s }
  if (c.model !== model) return { ok: false, state: { ...s, mistakes: s.mistakes + 1 } }
  const last = { text: c.text, model: c.model, why: c.why }
  let { round, idx } = s
  idx += 1
  if (idx >= rounds[round]!.cases.length) {
    round += 1
    idx = 0
  }
  return { ok: true, state: { round, idx, mistakes: s.mistakes, correct: s.correct + 1, done: round >= rounds.length, last } }
}

// คะแนน 0–100: จบเกมได้ 100 แล้วหักครั้งละ 5 ที่เลือกผิด (ต่ำสุด 40) · ยังไม่จบ = 0 (เกณฑ์เดียวกับ BST Quest)
export function pickScore(s: PickState): number {
  return s.done ? Math.max(40, 100 - 5 * s.mistakes) : 0
}

export function validatePick(rounds: readonly PickRound[]): string[] {
  const errs: string[] = []
  rounds.forEach((r, i) => {
    if (r.models.length < 2) errs.push(`ด่าน ${i + 1}: ต้องมีตัวเลือกอย่างน้อย 2 แบบ`)
    r.cases.forEach((c, j) => {
      if (!r.models.includes(c.model)) errs.push(`ด่าน ${i + 1} ข้อ ${j + 1}: คำตอบไม่อยู่ในตัวเลือกของด่าน`)
    })
    // ทุกตัวเลือกควรมีข้อที่ใช้จริง ไม่งั้นเลือกตัดทิ้งได้
    for (const m of r.models) if (!r.cases.some((c) => c.model === m)) errs.push(`ด่าน ${i + 1}: ไม่มีข้อที่ตอบ ${m}`)
  })
  return errs
}
