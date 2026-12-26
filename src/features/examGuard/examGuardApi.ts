import { z } from 'zod'
import { supabase } from '@/lib/supabase'

async function rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.rpc(fn as 'midterm_state', args as never)
  if (error) throw new Error(error.message)
  return data
}

// คืนจำนวนครั้งสะสมที่เซิร์ฟเวอร์นับได้ · (false, 0) = อ่านอย่างเดียว
export async function reportLeave(key: string, leave: boolean, awaySec: number): Promise<number> {
  return z.object({ leaves: z.number() }).parse(await rpc('exam_leave', { p_key: key, p_leave: leave, p_away: awaySec })).leaves
}

const rowSchema = z.object({
  student_id: z.string(),
  name: z.string(),
  room: z.string(),
  number: z.number().nullable(),
  leaves: z.number(),
  away_seconds: z.number(),
})
export type LeaveRow = z.infer<typeof rowSchema>

export async function fetchLeaves(key: string, course: string): Promise<LeaveRow[]> {
  return z.array(rowSchema).parse(await rpc('exam_leaves_list', { p_key: key, p_course: course }))
}

export async function clearLeaves(studentId: string, key: string): Promise<void> {
  await rpc('exam_leaves_clear', { p_student_id: studentId, p_key: key })
}
