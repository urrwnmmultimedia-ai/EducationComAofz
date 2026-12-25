// สอบกลางภาค (คาบ 7 ทั้ง ม.3 และ ม.5): ส่วนคำนวณล้วน ๆ (ทดสอบได้)

export const MIDTERM_SESSION = 7

export type MidtermCourse = 'design_m3' | 'dbquest_m5'

export type MidtermQuestion = { id: string; prompt: string; choices: string[] }

// ตัวเลือกที่แสดง: index = ตำแหน่งเดิมในข้อสอบ (ส่งให้เซิร์ฟเวอร์ตรวจ)
export type ShownQuestion = { id: string; prompt: string; choices: { index: number; text: string }[] }

function rng(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(list: T[], next: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j] as T, out[i] as T]
  }
  return out
}

// สลับลำดับข้อและตัวเลือกต่างกันในแต่ละคน (คนเดิมได้ลำดับเดิมเสมอ) · seed ว่าง = ไม่สลับ (ครูดู)
export function shownPaper(questions: MidtermQuestion[], seed: string): ShownQuestion[] {
  const all = questions.map((q) => ({ id: q.id, prompt: q.prompt, choices: q.choices.map((text, index) => ({ index, text })) }))
  if (!seed) return all
  const next = rng(seed)
  return shuffled(all, next).map((q) => ({ ...q, choices: shuffled(q.choices, next) }))
}

export interface PowerTier {
  name: string
  line: string
  colors: [string, string] // สีหลัก, สีเรือง
}

export interface Power {
  ratio: number // 0–1
  percent: number // 0–100
  passed: boolean // ถูกตั้งแต่ครึ่งหนึ่ง = ผ่าน (ฉากทุ่งหญ้าเขียว)
  tier: PowerTier
  level: 0 | 1 | 2 | 3 | 4
  orbs: number // ลูกพลังที่พุ่งเข้าตัว
  rings: number // คลื่นกระแทก
  bolts: number // สายฟ้า (คะแนนสูงเท่านั้น)
  beam: number // ความกว้างลำแสง (% ของจอ)
  aura: number // ขนาดรัศมี (เท่าของตัวละคร)
  shake: boolean
}

export const POWER_TIERS: (PowerTier & { min: number })[] = [
  { min: 0, name: 'ประกายพลัง', line: 'ประกายแรกติดแล้ว ทบทวนอีกนิด พลังจะลุกโชนกว่านี้', colors: ['#94a3b8', '#e2e8f0'] },
  { min: 40, name: 'พลังตื่นรู้', line: 'พลังเริ่มตื่นแล้ว เก็บเรื่องที่ยังไม่แม่นอีกหน่อย', colors: ['#10b981', '#a7f3d0'] },
  { min: 60, name: 'พลังกล้าแกร่ง', line: 'พลังแน่นดี พื้นฐานใช้ได้จริง', colors: ['#0ea5e9', '#bae6fd'] },
  { min: 75, name: 'พลังมหาศาล', line: 'พลังพุ่งทะลุเพดาน เก่งมาก!', colors: ['#8b5cf6', '#ddd6fe'] },
  { min: 90, name: 'พลังระดับตำนาน', line: 'สุดยอด! พลังระดับตำนานตื่นขึ้นแล้ว', colors: ['#f59e0b', '#fef08a'] },
]

// คะแนนจริงที่ได้จากสอบ = สัดส่วนข้อที่ถูก × น้ำหนักกลางภาคในคะแนนรวม (ปัด 2 ตำแหน่ง)
export function pointsOf(score: number, max: number, full: number): number {
  return max > 0 ? Math.round((score / max) * full * 100) / 100 : 0
}

export function powerOf(score: number, max: number): Power {
  const ratio = max > 0 ? Math.max(0, Math.min(1, score / max)) : 0
  const percent = Math.round(ratio * 100)
  let level = 0
  POWER_TIERS.forEach((t, i) => {
    if (ratio * 100 >= t.min) level = i
  })
  return {
    ratio,
    percent,
    passed: ratio >= 0.5,
    tier: POWER_TIERS[level] as PowerTier,
    level: level as Power['level'],
    orbs: 4 + Math.round(ratio * 44),
    rings: 1 + Math.round(ratio * 4),
    bolts: ratio >= 0.6 ? Math.round((ratio - 0.6) * 20) + 2 : 0,
    beam: 4 + Math.round(ratio * 36),
    aura: 1.05 + ratio * 1.35,
    shake: ratio >= 0.75,
  }
}
