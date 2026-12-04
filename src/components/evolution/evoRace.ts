import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { scoreEvolutionOf, type ScoreStage } from './scoreEvolution'

// แข่งวิวัฒนาการในห้อง: คะแนนเพื่อนมาแบบไม่มีชื่อ (migration 032) — เห็นแค่ว่าเพื่อนอยู่ขั้นไหนกี่คน
const raceSchema = z.object({
  enabled: z.boolean(),
  me: z.coerce.number().nullable(),
  others: z.array(z.coerce.number()),
})
export type EvoRace = z.infer<typeof raceSchema>

// null = ปิดอยู่ / ฐานข้อมูลยังไม่มีฟังก์ชัน / ครูดูตัวอย่าง — หน้าเว็บแค่ไม่แสดงส่วนแข่ง
export async function fetchEvoRace(): Promise<EvoRace | null> {
  try {
    const { data, error } = await supabase.rpc('evo_race')
    if (error) return null
    const race = raceSchema.parse(data)
    return race.enabled ? race : null
  } catch {
    return null
  }
}

// เก็บคะแนนวิวัฒนาการของตัวเองไว้ให้เพื่อนเทียบ (ไม่สำเร็จก็ไม่เป็นไร ไม่รบกวนการเรียน)
const lastReported = new Map<string, number>()
export async function reportEvo(studentId: string, score: number): Promise<void> {
  const s = Math.round(Math.max(0, Math.min(100, score)) * 100) / 100
  if (lastReported.get(studentId) === s) return
  lastReported.set(studentId, s)
  try {
    await supabase.rpc('report_evo', { p_score: s })
  } catch {
    lastReported.delete(studentId)
  }
}

export interface RaceSummary {
  total: number // คนในห้องที่มีคะแนน (รวมฉัน)
  rank: number // อันดับของฉัน (คะแนนเท่ากัน = อันดับเดียวกัน)
  ahead: number // เพื่อนที่คะแนนมากกว่าฉัน
  gapToNext: number | null // ห่างเพื่อนคนถัดไปที่นำอยู่กี่คะแนน (null = นำห้องอยู่)
  counts: number[] // จำนวนเพื่อน (ไม่รวมฉัน) ในแต่ละขั้น ตามลำดับ stages
  myIndex: number
  leaderIndex: number // ขั้นของคนที่นำห้อง (รวมฉัน)
}

export function raceSummary(myScore: number, others: number[], stages: ScoreStage[]): RaceSummary {
  const me = Math.max(0, Math.min(100, myScore))
  const counts = stages.map(() => 0)
  for (const o of others) counts[scoreEvolutionOf(o, stages).index]!++
  const above = others.filter((o) => o > me)
  const nearest = above.length ? Math.min(...above) : null
  const myIndex = scoreEvolutionOf(me, stages).index
  return {
    total: others.length + 1,
    rank: above.length + 1,
    ahead: above.length,
    gapToNext: nearest == null ? null : Math.round((nearest - me) * 100) / 100,
    counts,
    myIndex,
    leaderIndex: Math.max(myIndex, ...others.map((o) => scoreEvolutionOf(o, stages).index)),
  }
}
