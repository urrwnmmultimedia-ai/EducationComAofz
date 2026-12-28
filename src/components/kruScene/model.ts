import type { SceneStatus } from './engine'

export type WorkStatus = 'missing' | 'submitted' | 'returned' | 'graded'

export interface SceneWork {
  title: string
  status: WorkStatus
  score: number | null
  max: number
  feedback: string | null
}

export interface SceneData {
  works: SceneWork[] // ใบงาน/งานของคาบ (ไม่รวมสอบ)
  total: number // คะแนนสะสมวิวัฒนาการ 0–100
}

// ไม่มีงานให้ครูตรวจในคาบ = ไม่ต้องมีฉาก · ส่งคืนมาก่อน → ยังไม่ส่ง → รอตรวจ → ตรวจครบ
export function sceneStatus(works: SceneWork[]): SceneStatus | null {
  if (!works.length) return null
  if (works.some((w) => w.status === 'returned')) return 'back'
  if (works.some((w) => w.status === 'missing')) return 'zero'
  if (works.some((w) => w.status === 'submitted')) return 'wait'
  return 'done'
}

export interface SceneRow {
  label: string
  value: string
  tone: 'ok' | 'wait' | 'back' | 'none'
  pop: string
}

const fmt = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

export function sceneRows(activities: string[], works: SceneWork[]): SceneRow[] {
  return [
    ...activities.map((label): SceneRow => ({ label, value: 'ทำแล้ว ✓', tone: 'ok', pop: '✓' })),
    ...works.map((w): SceneRow => {
      const label = w.title
      if (w.status === 'returned') return { label, value: 'แก้ไข ↩', tone: 'back', pop: '' }
      if (w.status === 'submitted') return { label, value: 'รอตรวจ', tone: 'wait', pop: '' }
      if (w.status === 'missing') return { label, value: 'ยังไม่ส่ง', tone: 'none', pop: '' }
      const score = w.score ?? 0
      return { label, value: `${fmt(score)} / ${fmt(w.max)}`, tone: 'ok', pop: `+${fmt(score)}` }
    }),
  ]
}

export function workScore(works: SceneWork[]): { score: number; max: number } {
  const graded = works.filter((w) => w.status === 'graded')
  return { score: graded.reduce((s, w) => s + (w.score ?? 0), 0), max: works.reduce((s, w) => s + w.max, 0) }
}

// สถานะที่นักเรียนเห็นล่าสุด + คะแนนสะสมตอนนั้น (ใช้รู้ว่าเปลี่ยนหรือยัง และคะแนนขึ้นจากเท่าไร)
export interface Seen {
  status: SceneStatus
  total: number
}

export function readSeen(key: string): Seen | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Seen | null
    return v && typeof v.total === 'number' ? v : null
  } catch {
    return null
  }
}

export function writeSeen(key: string, seen: Seen): void {
  try {
    localStorage.setItem(key, JSON.stringify(seen))
  } catch {
    // ที่เก็บเต็ม/ปิดไว้: ฉากแค่เด้งซ้ำได้
  }
}

// เด้งฉากเองเมื่อ: จบคาบแล้ว (หรือเคยเห็นฉากของคาบนี้) และสถานะไม่เหมือนที่เห็นล่าสุด
export function shouldOpen(status: SceneStatus, seen: Seen | null, finished: boolean): boolean {
  if (seen) return seen.status !== status
  return finished
}
