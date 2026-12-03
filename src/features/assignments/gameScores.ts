import { supabase } from '@/lib/supabase'
import type { ScoreEntry, ScoredItem } from '@/lib/scoring'
import { parseSteps } from '@/features/lessons/sessionSteps'

// เกมประจำคาบของ ม.3 ในสมุดคะแนน: คาบที่มีเกม = 1 ช่องในหมวด "เกม" (คาบละส่วนเท่ากัน)
//   คะแนนช่อง = คะแนนเกมดีที่สุดของนักเรียน / คะแนนเต็มของเกม · ยังไม่เล่น = 0
// กิจกรรมในคาบ: ทุกคาบที่มีขั้นกิจกรรม = 1 ช่องในหมวด "กิจกรรมในคาบ" (คาบละส่วนเท่ากัน)
//   คะแนนช่อง = ขั้นกิจกรรมที่ทำครบ / ขั้นกิจกรรมของคาบนั้น · ยังไม่ทำ = 0
//   ขั้นกิจกรรม = อุ่นเครื่อง เนื้อหา Exit ticket สรุป (เกมกับงานมีหมวดของตัวเองแล้ว ไม่นับซ้ำ)

export const ACTIVITY_STEPS = ['warmup', 'content', 'exit', 'summary'] as const

export interface GameSession {
  sessionNo: number
  maxScore: number
}

export interface GameBest {
  studentId: string
  sessionNo: number
  best: number
}

export interface ActivityDone {
  studentId: string
  sessionNo: number
  done: number
}

export interface GameScores {
  sessions: GameSession[]
  best: GameBest[]
  // กิจกรรมในคาบ: คาบ + จำนวนขั้นกิจกรรม (maxScore) · จำนวนขั้นที่นักเรียนทำครบ
  activity?: GameSession[]
  done?: ActivityDone[]
}

export const EMPTY_GAME_SCORES: GameScores = { sessions: [], best: [], activity: [], done: [] }

const gameItemId = (sessionNo: number) => `game:s${sessionNo}`
const activityItemId = (sessionNo: number) => `activity:s${sessionNo}`

// ช่องเกม + ช่องกิจกรรมในคาบ (ชื่อคงเดิมเพื่อให้ทุกที่ที่คิดคะแนนได้ทั้งสองหมวด)
export function gameItems(games: GameScores): ScoredItem[] {
  return [
    ...games.sessions.map((g) => ({ id: gameItemId(g.sessionNo), category: 'game' as const, maxScore: g.maxScore, dueAt: null, sessionNo: g.sessionNo })),
    ...(games.activity ?? []).map((a) => ({ id: activityItemId(a.sessionNo), category: 'activity' as const, maxScore: a.maxScore, dueAt: null, sessionNo: a.sessionNo })),
  ]
}

// ขั้นกิจกรรมของคาบ (จาก steps ของคาบ)
export function activityStepsOf(steps: Parameters<typeof parseSteps>[0]): string[] {
  const keys = new Set(parseSteps(steps).map((s) => s.key))
  return ACTIVITY_STEPS.filter((k) => keys.has(k))
}

// นับขั้นกิจกรรมที่ทำครบของแต่ละคน/คาบ
export function activityDone(
  progress: { student_id: string; session_no: number; completed_steps: string[] }[],
  stepsOf: Map<number, string[]>,
): ActivityDone[] {
  const out: ActivityDone[] = []
  for (const p of progress) {
    const steps = stepsOf.get(p.session_no)
    if (!steps?.length) continue
    const done = steps.filter((k) => p.completed_steps.includes(k)).length
    if (done > 0) out.push({ studentId: p.student_id, sessionNo: p.session_no, done })
  }
  return out
}

// เพิ่มคะแนนเกมของนักเรียนคนนี้ลงในรายการคะแนน (ไม่แก้ map เดิม)
export function withGameEntries(studentId: string, entries: Map<string, ScoreEntry>, games: GameScores): Map<string, ScoreEntry> {
  const out = new Map(entries)
  const inCourse = new Set(games.sessions.map((g) => g.sessionNo))
  for (const b of games.best) {
    if (b.studentId !== studentId || !inCourse.has(b.sessionNo)) continue
    out.set(gameItemId(b.sessionNo), { score: b.best, submittedAt: null })
  }
  const actSessions = new Set((games.activity ?? []).map((a) => a.sessionNo))
  for (const d of games.done ?? []) {
    if (d.studentId !== studentId || !actSessions.has(d.sessionNo)) continue
    out.set(activityItemId(d.sessionNo), { score: d.done, submittedAt: null })
  }
  return out
}

// คาบที่มีเกม (เกมที่เปิดใช้) + คะแนนดีที่สุดรายคาบ
//   นักเรียนได้เฉพาะของตัวเอง · ครูได้ทุกคน (RPC m3_game_best)
//   ยังไม่ได้รันอัปเดต SQL: นักเรียนอ่าน game_plays ของตัวเองแทน ครูได้ตามที่อ่านได้
export async function fetchGameScores(studentId?: string): Promise<GameScores> {
  const [cs, games, progress] = await Promise.all([
    supabase.from('class_sessions').select('session_no, game_slug, steps'),
    supabase.from('games').select('id, slug, max_score, is_active'),
    fetchProgress(studentId),
  ])
  if (cs.error) throw cs.error
  if (games.error) throw games.error
  const stepsOf = new Map(cs.data.map((s) => [s.session_no, activityStepsOf(s.steps)]))
  const activity = cs.data
    .map((s) => ({ sessionNo: s.session_no, maxScore: stepsOf.get(s.session_no)?.length ?? 0 }))
    .filter((a) => a.maxScore > 0)
    .sort((a, b) => a.sessionNo - b.sessionNo)
  const done = activityDone(progress, stepsOf)
  const withActivity = (g: { sessions: GameSession[]; best: GameBest[] }): GameScores => ({ ...g, activity, done })
  const bySlug = new Map(games.data.filter((g) => g.is_active).map((g) => [g.slug, g]))
  const sessionOfGame = new Map<string, number>()
  const sessions: GameSession[] = []
  for (const s of cs.data) {
    const g = s.game_slug ? bySlug.get(s.game_slug) : undefined
    if (!g) continue
    sessions.push({ sessionNo: s.session_no, maxScore: Number(g.max_score) })
    if (!sessionOfGame.has(g.id)) sessionOfGame.set(g.id, s.session_no)
  }
  sessions.sort((a, b) => a.sessionNo - b.sessionNo)

  const rpc = await supabase.rpc('m3_game_best')
  if (!rpc.error) {
    const best = rpc.data
      .filter((r) => !studentId || r.student_id === studentId)
      .map((r) => ({ studentId: r.student_id, sessionNo: r.session_no, best: Number(r.best) }))
    return withActivity({ sessions, best })
  }

  let q = supabase.from('game_plays').select('student_id, game_id, score')
  if (studentId) q = q.eq('student_id', studentId)
  const plays = await q
  if (plays.error) throw plays.error
  const top = new Map<string, GameBest>()
  for (const p of plays.data) {
    const sessionNo = sessionOfGame.get(p.game_id)
    if (sessionNo == null) continue
    const key = `${p.student_id}:${sessionNo}`
    const cur = top.get(key)
    if (!cur || p.score > cur.best) top.set(key, { studentId: p.student_id, sessionNo, best: p.score })
  }
  return withActivity({ sessions, best: [...top.values()] })
}

// ขั้นที่ทำเสร็จ: นักเรียนได้ของตัวเอง (RLS) · ครูได้ทุกคน (ดึงทีละ 1000 แถว)
async function fetchProgress(studentId?: string) {
  const out: { student_id: string; session_no: number; completed_steps: string[] }[] = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from('session_progress').select('student_id, session_no, completed_steps')
    if (studentId) q = q.eq('student_id', studentId)
    const { data, error } = await q.range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}
