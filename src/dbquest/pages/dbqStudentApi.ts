import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { medalSchema } from '@/components/medals/Medals'
import { scoresSchema } from '../admin/dbqAdminApi'

// คะแนน/งาน/อันดับของนักเรียนเอง (เซิร์ฟเวอร์คำนวณ)

const num = z.coerce.number()

const myScoresSchema = z.discriminatedUnion('preview', [
  z.object({ preview: z.literal(true) }),
  z.object({
    preview: z.literal(false),
    scores: scoresSchema,
    // เหรียญรายคาบ (ฐานข้อมูลที่ยังไม่รันอัปเดต 023 = ไม่มี)
    medals: z.array(medalSchema).default([]),
    assignments: z.array(
      z.object({
        item_id: z.string(),
        title: z.string(),
        session_no: z.number().nullable(),
        max_score: num,
        open: z.boolean(),
        status: z.enum(['missing', 'submitted', 'returned', 'graded']),
        score: num.nullable(),
        feedback: z.string().nullable(),
        submitted_at: z.string().nullable(),
        graded_at: z.string().nullable(),
      }),
    ),
    games: z.array(
      z.object({ game_key: z.string(), session_no: z.number(), best_score: num.nullable(), best_stars: num.nullable(), plays: num }),
    ),
  }),
])
export type MyScores = z.infer<typeof myScoresSchema>

const meSchema = z.object({
  xp: num,
  badges: z.array(z.object({ key: z.string(), name: z.string(), icon: z.string(), earned_at: z.string() })),
})

const leaderboardSchema = z.object({
  enabled: z.boolean(),
  rows: z.array(
    z.object({
      rank: num,
      nickname: z.string(),
      avatar: z.string(),
      classroom_name: z.string().nullable().optional(),
      number: z.number().nullable().optional(), // 036
      is_me: z.boolean().catch(false),
      score: num.optional(), // 040: คะแนนเก็บ 0–100
      female: z.boolean().optional(), // 043
    }),
  ),
  // ห้อง ม.5 ให้ครูเลือก (นักเรียนได้รายการว่าง · ฐานข้อมูลก่อน 033 ไม่มี)
  rooms: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
})
export type Leaderboard = z.infer<typeof leaderboardSchema>

async function rpc(fn: 'dbq_my_scores' | 'dbq_me' | 'dbq_leaderboard'): Promise<unknown> {
  const { data, error } = await supabase.rpc(fn)
  if (error) throw new Error(error.message)
  return data
}

export const fetchMyScores = async () => myScoresSchema.parse(await rpc('dbq_my_scores'))
export const fetchMe = async () => meSchema.parse(await rpc('dbq_me'))
// ครู: เลือกห้องได้ (null = ทุกห้อง ม.5) · นักเรียน: ห้องตัวเองเสมอ
export async function fetchLeaderboard(classroomId: string | null = null): Promise<Leaderboard> {
  const { data, error } = await supabase.rpc('dbq_leaderboard', { p_classroom_id: classroomId })
  if (error) throw new Error(error.message)
  return leaderboardSchema.parse(data)
}
