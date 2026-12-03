import { supabase } from '@/lib/supabase'
import type { AssignmentRow, ClassSessionRow, ClassroomRow, StudentRow, SubmissionRow } from '@/lib/database.types'
import { fetchGameScores, type GameScores } from '@/features/assignments/gameScores'
import { M3, roomsOf, studentsIn } from './courseScope'
import { buildBoard, type Board, type WorkStatus } from '@/lib/gradingBoard'

export async function fetchAssignmentsAdmin(): Promise<{
  assignments: AssignmentRow[]
  sessions: ClassSessionRow[]
  pending: Map<string, number> // งานที่นักเรียนส่งแล้วรอตรวจ ต่อรายการ
}> {
  const [a, s, p] = await Promise.all([
    supabase.from('assignments').select('*').order('session_no').order('sort_order'),
    supabase.from('class_sessions').select('*').order('session_no'),
    supabase.from('submissions').select('assignment_id').eq('status', 'submitted'),
  ])
  if (a.error) throw a.error
  if (s.error) throw s.error
  if (p.error) throw p.error
  const pending = new Map<string, number>()
  for (const r of p.data) pending.set(r.assignment_id, (pending.get(r.assignment_id) ?? 0) + 1)
  return { assignments: a.data, sessions: s.data, pending }
}

// ตารางสถานะการตรวจ ม.3: ห้อง + นักเรียน + สถานะงานทุกชิ้น (ไม่รวมงานกรอกคะแนน/สอบ)
export async function fetchGradingBoardM3(assignments: AssignmentRow[]): Promise<Board> {
  const [c, st, sub] = await Promise.all([
    supabase.from('classrooms').select('*').order('sort_order').order('name'),
    supabase.from('students').select('*').eq('is_active', true),
    supabase.from('submissions').select('assignment_id, student_id, status'),
  ])
  if (c.error) throw c.error
  if (st.error) throw st.error
  if (sub.error) throw sub.error
  const rooms = roomsOf(c.data, M3)
  const work = new Map<string, Record<string, WorkStatus>>()
  for (const s of sub.data) {
    const w = work.get(s.student_id) ?? {}
    w[s.assignment_id] = s.status
    work.set(s.student_id, w)
  }
  return buildBoard({
    assignments: assignments.filter((a) => a.type !== 'score_only'),
    rooms: rooms.map((r) => ({ id: r.id, name: r.name })),
    students: studentsIn(st.data, rooms, M3).map((s) => ({ room_id: s.classroom_id, work: work.get(s.id) ?? {} })),
  })
}

export type AssignmentInput = Pick<
  AssignmentRow,
  'title' | 'session_no' | 'unit_id' | 'instructions_md' | 'type' | 'max_score' | 'rubric' | 'config' | 'due_at' | 'category' | 'sort_order'
>

export async function saveAssignment(id: string | null, input: AssignmentInput): Promise<AssignmentRow> {
  const q = id
    ? supabase.from('assignments').update(input).eq('id', id).select('*').single()
    : supabase.from('assignments').insert(input).select('*').single()
  const { data, error } = await q
  if (error) throw error
  return data
}

export async function deleteAssignment(id: string) {
  const { error } = await supabase.from('assignments').delete().eq('id', id)
  if (error) throw error
}

export interface GradingData {
  assignment: AssignmentRow
  classrooms: ClassroomRow[]
  students: StudentRow[]
  submissions: SubmissionRow[]
}

export async function fetchGradingData(assignmentId: string): Promise<GradingData | null> {
  const [a, c, st, sub] = await Promise.all([
    supabase.from('assignments').select('*').eq('id', assignmentId).maybeSingle(),
    supabase.from('classrooms').select('*').order('sort_order').order('name'),
    supabase.from('students').select('*').eq('is_active', true).order('number'),
    supabase.from('submissions').select('*').eq('assignment_id', assignmentId),
  ])
  if (a.error) throw a.error
  if (c.error) throw c.error
  if (st.error) throw st.error
  if (sub.error) throw sub.error
  if (!a.data) return null
  const rooms = roomsOf(c.data, M3)
  return { assignment: a.data, classrooms: rooms, students: studentsIn(st.data, rooms, M3), submissions: sub.data }
}

export async function gradeSubmission(submissionId: string, score: number | null, feedback: string, status: 'graded' | 'returned') {
  const { error } = await supabase.rpc('grade_submission', {
    p_submission_id: submissionId,
    p_score: score,
    p_feedback: feedback,
    p_status: status,
  })
  if (error) throw error
}

export async function setScore(assignmentId: string, studentId: string, score: number | null) {
  const { error } = await supabase.rpc('admin_set_score', { p_assignment_id: assignmentId, p_student_id: studentId, p_score: score })
  if (error) throw error
}

export interface GradebookSource {
  classrooms: ClassroomRow[]
  students: StudentRow[]
  assignments: AssignmentRow[]
  submissions: SubmissionRow[]
  xp: { student_id: string; xp: number }[]
  games: GameScores
}

export async function fetchGradebookSource(): Promise<GradebookSource> {
  const [c, st, a, sub, xp, games] = await Promise.all([
    supabase.from('classrooms').select('*').order('sort_order').order('name'),
    supabase.from('students').select('*').eq('is_active', true).order('number'),
    supabase.from('assignments').select('*'),
    supabase.from('submissions').select('*'),
    supabase.from('xp_events').select('student_id, xp'),
    fetchGameScores(),
  ])
  for (const r of [c, st, a, sub, xp]) if (r.error) throw r.error
  const rooms = roomsOf(c.data ?? [], M3)
  return {
    classrooms: rooms,
    students: studentsIn(st.data ?? [], rooms, M3),
    assignments: a.data ?? [],
    submissions: sub.data ?? [],
    xp: xp.data ?? [],
    games,
  }
}

// เฉลยใบงาน ม.3 (ตาราง assignment_keys · อ่านได้เฉพาะครู) — ยังไม่รันอัปเดต 031 = ไม่มีเฉลย (ไม่ error)
export interface AssignmentKey {
  sample: string | null
  sample_rows: string[][] | null
  look_for: string[]
}

export async function fetchAssignmentKey(title: string): Promise<AssignmentKey | null> {
  const { data, error } = await (supabase as unknown as import('@supabase/supabase-js').SupabaseClient)
    .from('assignment_keys')
    .select('sample, sample_rows, look_for')
    .eq('title', title)
    .maybeSingle()
  if (error || !data) return null
  const d = data as { sample: string | null; sample_rows: unknown; look_for: unknown }
  const rows = Array.isArray(d.sample_rows) ? d.sample_rows.filter(Array.isArray).map((r: unknown[]) => r.map(String)) : null
  const look = Array.isArray(d.look_for) ? d.look_for.map(String) : []
  return { sample: d.sample, sample_rows: rows, look_for: look }
}
