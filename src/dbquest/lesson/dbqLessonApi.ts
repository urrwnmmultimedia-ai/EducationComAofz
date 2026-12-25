import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import type { Json } from '@/lib/database.types'
import type { StepKey } from '@/content/course'

// เรียก RPC ของคาบเรียน DB Quest — เซิร์ฟเวอร์ตรวจคำตอบเอง หน้าเว็บไม่เคยเห็นเฉลย

const stepKey = z.enum(['warmup', 'lesson', 'practice', 'game', 'worksheet', 'quiz', 'wrapup'])

// ผลสอบท้ายคาบ: คะแนน + ถูก/ผิดรายข้อ (ไม่มีเฉลย)
const quizResultSchema = z.object({
  score: z.number(),
  max: z.number(),
  detail: z.record(z.string(), z.boolean()),
  responses: z.record(z.string(), z.unknown()).optional(),
  submitted_at: z.string().optional(),
})
export type QuizResult = z.infer<typeof quizResultSchema>

const mapSchema = z.array(
  z.object({
    session_no: z.number(),
    unit_no: z.number().nullable(),
    kind: z.string(),
    title: z.string(),
    open: z.boolean(),
    pct: z.number().nullable(),
    // เวลาที่ครูปลดล็อกให้ห้องนี้ (ฐานข้อมูลที่ยังไม่รันอัปเดต 021 = ไม่มี)
    unlocked_at: z.string().nullable().optional(),
  }),
)
export type MapItem = z.infer<typeof mapSchema>[number]

const submissionSchema = z.object({
  content: z.object({ text: z.string() }).partial(),
  score: z.number().nullable(),
  max_score: z.number(),
  feedback: z.string().nullable(),
  submitted_at: z.string(),
  graded_at: z.string().nullable(),
  // ครูส่งคืนให้แก้ (ฐานข้อมูลที่ยังไม่รันอัปเดต 028 = ไม่มี)
  returned_at: z.string().nullable().optional(),
})
export type Submission = z.infer<typeof submissionSchema>

const stateSchema = z.object({
  session_no: z.number(),
  steps: z.array(stepKey),
  done: z.record(z.string(), z.unknown()),
  solved: z.array(z.string()),
  attempted: z.array(z.string()),
  submissions: z.record(z.string(), submissionSchema),
  // ฐานข้อมูลที่ยังไม่รันอัปเดต 027 = ไม่มี
  quiz: quizResultSchema.nullable().optional(),
  pct: z.number().nullable(),
  preview: z.boolean(),
})
export type SessionState = z.infer<typeof stateSchema>

const checkSchema = z.object({ correct: z.boolean(), score: z.number(), hint: z.string().nullable(), xp: z.number() })
export type CheckResult = z.infer<typeof checkSchema>

const completeSchema = z.object({
  ok: z.boolean(),
  xp: z.number(),
  pct: z.number().nullable(),
  preview: z.boolean().optional(),
  badges: z.array(z.string()).optional(),
})
export type CompleteResult = z.infer<typeof completeSchema>

const worksheetSchema = z.object({ ok: z.boolean(), xp: z.number() })

// ข้อความ error จากเซิร์ฟเวอร์ -> ภาษาคน
const ERRORS: Record<string, string> = {
  locked: 'คาบนี้ยังล็อกอยู่ ทำคาบก่อนหน้าให้ครบก่อนนะ',
  incomplete: 'ยังทำขั้นนี้ไม่ครบ ลองดูอีกทีว่าเหลืออะไร',
  invalid_content: 'ยังไม่ได้พิมพ์คำตอบ',
  already_graded: 'ครูตรวจใบงานนี้แล้ว แก้ไม่ได้',
  not_found: 'ไม่พบข้อมูลนี้',
  forbidden: 'ไม่มีสิทธิ์ใช้งานส่วนนี้',
  game_not_found: 'ไม่พบเกมนี้',
  invalid_duration: 'เล่นเร็วเกินไป ระบบไม่บันทึกรอบนี้ ลองเล่นอย่างตั้งใจอีกครั้งนะ',
  too_fast: 'ส่งผลถี่เกินไป รอสักครู่แล้วเล่นใหม่',
  already_submitted: 'ส่งข้อสอบคาบนี้ไปแล้ว ทำได้ครั้งเดียว',
}

export class DbqError extends Error {
  constructor(public code: string) {
    super(ERRORS[code] ?? 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง')
  }
}

async function rpc(fn: string, args: Record<string, unknown> = {}): Promise<unknown> {
  // ชื่อฟังก์ชันมี type ใน database.types แต่รวมเป็นตัวเดียวเพื่อแปลง error ที่เดียว
  const { data, error } = await supabase.rpc(fn as 'dbq_me', args as never)
  if (error) throw new DbqError(error.message)
  return data
}

export async function fetchMap(): Promise<MapItem[]> {
  return mapSchema.parse(await rpc('dbq_my_map'))
}

export async function fetchSessionState(no: number): Promise<SessionState> {
  return stateSchema.parse(await rpc('dbq_session_state', { p_session: no }))
}

export async function checkAnswer(itemId: string, response: Json): Promise<CheckResult> {
  return checkSchema.parse(await rpc('dbq_check_answer', { p_item_id: itemId, p_response: response }))
}

export async function completeStep(no: number, step: StepKey, data: Json = {}): Promise<CompleteResult> {
  return completeSchema.parse(await rpc('dbq_complete_step', { p_session: no, p_step: step, p_data: data }))
}

const deckBase = z.object({
  game_key: z.string(),
  session_no: z.number(),
  title: z.string(),
  instructions: z.string(),
  time_limit_sec: z.number().int().positive(),
})
// สำรับ Memory Match (สำรับเดิมไม่มี type)
const memoryDeckSchema = deckBase.extend({
  type: z.literal('memory').optional(),
  pairs: z.array(z.object({ id: z.string(), term: z.string(), meaning: z.string() })).min(2),
})
// เกม BST Quest (คาบ 5): ด่านละต้นไม้เริ่มต้น + ภารกิจใส่/ค้นหาทีละข้อ (กติกาใน dbquest/bst.ts)
const bstDeckSchema = deckBase.extend({
  type: z.literal('bst'),
  rounds: z
    .array(
      z.object({
        title: z.string(),
        story: z.string(),
        start: z.array(z.number().int()),
        ops: z.array(z.object({ op: z.enum(['insert', 'search']), key: z.number().int() })).min(1),
      }),
    )
    .min(1),
})
// เกม Model Pick (คาบ 6): ด่านละหลายสถานการณ์ เลือกโมเดลที่เหมาะ (กติกาใน dbquest/pick.ts)
const modelId = z.enum(['table', 'tree', 'network', 'graph', 'doc'])
const pickDeckSchema = deckBase.extend({
  type: z.literal('pick'),
  rounds: z
    .array(
      z.object({
        title: z.string(),
        story: z.string(),
        models: z.array(modelId).min(2),
        cases: z.array(z.object({ text: z.string(), model: modelId, why: z.string() })).min(1),
      }),
    )
    .min(1),
})
const deckSchema = z.union([bstDeckSchema, pickDeckSchema, memoryDeckSchema])
export type MemoryDeck = z.infer<typeof memoryDeckSchema>
export type BstDeck = z.infer<typeof bstDeckSchema>
export type PickDeck = z.infer<typeof pickDeckSchema>
export type GameDeck = MemoryDeck | BstDeck | PickDeck

const gameResultSchema = z.object({
  ok: z.boolean(),
  preview: z.boolean().optional(),
  score: z.number(),
  stars: z.number(),
  xp: z.number(),
  best_score: z.number(),
  best_stars: z.number(),
  badges: z.array(z.string()),
})
export type GameResult = z.infer<typeof gameResultSchema>

export async function fetchGameDeck(gameKey: string): Promise<GameDeck> {
  return deckSchema.parse(await rpc('dbq_game_deck', { p_game_key: gameKey }))
}

export async function submitGameResult(gameKey: string, score: number, durationSec: number): Promise<GameResult> {
  return gameResultSchema.parse(
    await rpc('dbq_submit_game_result', { p_game_key: gameKey, p_score: score, p_duration_sec: durationSec }),
  )
}

const quizSubmitSchema = quizResultSchema.extend({ ok: z.boolean(), xp: z.number(), preview: z.boolean().optional() })
export type QuizSubmitResult = z.infer<typeof quizSubmitSchema>

// ส่งข้อสอบทั้งชุดครั้งเดียว { item_id: คำตอบ }
export async function submitQuiz(no: number, answers: Record<string, Json>): Promise<QuizSubmitResult> {
  return quizSubmitSchema.parse(await rpc('dbq_submit_quiz', { p_session: no, p_answers: answers }))
}

export async function submitWorksheet(itemId: string, text: string): Promise<{ ok: boolean; xp: number }> {
  return worksheetSchema.parse(await rpc('dbq_submit_worksheet', { p_item_id: itemId, p_content: { text } }))
}
