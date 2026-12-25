import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import type { MidtermCourse } from './midtermModel'

// สอบกลางภาค: เซิร์ฟเวอร์ตรวจเอง หน้าเว็บไม่เคยได้เฉลย

const scoreSchema = z.object({ score: z.number(), max: z.number() })
export type MidtermScore = z.infer<typeof scoreSchema>

const stateSchema = z.object({
  preview: z.boolean(),
  title: z.string(),
  questions: z.array(z.object({ id: z.string(), prompt: z.string(), choices: z.array(z.string()) })),
  result: scoreSchema.nullable(),
  // ครูเท่านั้น: เฉลย (ข้อ → ตำแหน่งตัวเลือกที่ถูก) · ฐานข้อมูลที่ยังไม่รันอัปเดต = ไม่มี
  answers: z.record(z.string(), z.number()).optional(),
  // ครูเท่านั้น: ผลสอบของนักเรียน
  results: z
    .array(
      z.object({
        student_id: z.string(),
        name: z.string(),
        room: z.string(),
        number: z.number().nullable(),
        score: z.number(),
        max: z.number(),
      }),
    )
    .optional(),
})
export type MidtermState = z.infer<typeof stateSchema>

const ERRORS: Record<string, string> = {
  locked: 'ข้อสอบยังล็อกอยู่ รอครูเปิดคาบก่อนนะ',
  forbidden: 'ไม่มีสิทธิ์ทำข้อสอบชุดนี้',
  not_found: 'ยังไม่มีข้อสอบชุดนี้ในระบบ',
  already_submitted: 'ส่งข้อสอบไปแล้ว ทำได้ครั้งเดียว',
}

export class MidtermError extends Error {
  constructor(public code: string) {
    super(ERRORS[code] ?? 'ติดต่อระบบสอบไม่สำเร็จ ลองใหม่อีกครั้ง')
  }
}

async function rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.rpc(fn as 'midterm_state', args as never)
  if (error) throw new MidtermError(error.message)
  return data
}

export async function fetchMidterm(course: MidtermCourse): Promise<MidtermState> {
  return stateSchema.parse(await rpc('midterm_state', { p_course: course }))
}

export async function submitMidterm(course: MidtermCourse, answers: Record<string, number>): Promise<MidtermScore> {
  return scoreSchema.parse(await rpc('midterm_submit', { p_course: course, p_answers: answers }))
}

export async function resetMidterm(studentId: string): Promise<void> {
  await rpc('midterm_admin_reset', { p_student_id: studentId })
}
