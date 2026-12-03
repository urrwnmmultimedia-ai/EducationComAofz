import { supabase } from '@/lib/supabase'
import type {
  CourseKey,
  ClassSessionRow,
  ClassroomRow,
  ClassroomSessionUnlockRow,
  LessonRow,
  UnitRow,
} from '@/lib/database.types'
import { parseSteps, type SessionStep } from '@/features/lessons/sessionSteps'
import { M3, roomsOf, studentsIn } from './courseScope'

export interface AdminSessionsData {
  sessions: ClassSessionRow[]
  classrooms: ClassroomRow[]
  unlocks: ClassroomSessionUnlockRow[]
  units: UnitRow[]
  // จำนวนนักเรียนในห้องที่เข้าเรียนคาบนั้นแล้ว (มีความคืบหน้าอย่างน้อย 1 ขั้น) key = `${session_no}:${classroom_id}`
  attended: Map<string, number>
  // จำนวนนักเรียนที่ทำครบทุกขั้นของคาบนั้น (key เดียวกับ attended)
  finished: Map<string, number>
  roomSize: Map<string, number>
}

export async function fetchAdminSessions(): Promise<AdminSessionsData> {
  const [sessions, classrooms, unlocks, units, students, progress] = await Promise.all([
    supabase.from('class_sessions').select('*').order('session_no'),
    supabase.from('classrooms').select('*').order('sort_order').order('name'),
    supabase.from('classroom_session_unlocks').select('*'),
    supabase.from('units').select('*').order('no'),
    supabase.from('students').select('id, classroom_id').eq('is_active', true),
    allProgress(),
  ])
  if (sessions.error) throw sessions.error
  if (classrooms.error) throw classrooms.error
  if (unlocks.error) throw unlocks.error
  if (units.error) throw units.error
  if (students.error) throw students.error
  const rooms = roomsOf(classrooms.data, M3)
  const roomOf = new Map(studentsIn(students.data, rooms, M3).map((s) => [s.id, s.classroom_id]))
  const roomSize = new Map<string, number>()
  for (const rid of roomOf.values()) if (rid) roomSize.set(rid, (roomSize.get(rid) ?? 0) + 1)
  const attended = new Map<string, number>()
  const finished = new Map<string, number>()
  const stepsOf = new Map(sessions.data.map((s) => [s.session_no, parseSteps(s.steps).map((x) => x.key as string)]))
  for (const p of progress) {
    const rid = roomOf.get(p.student_id)
    if (!rid || p.completed_steps.length === 0) continue
    const key = `${p.session_no}:${rid}`
    attended.set(key, (attended.get(key) ?? 0) + 1)
    const steps = stepsOf.get(p.session_no) ?? []
    if (steps.length > 0 && steps.every((k) => p.completed_steps.includes(k))) finished.set(key, (finished.get(key) ?? 0) + 1)
  }
  return { sessions: sessions.data, classrooms: rooms, unlocks: unlocks.data, units: units.data, attended, finished, roomSize }
}

// ความคืบหน้าทุกแถว (เกิน 1000 แถวได้ จึงดึงทีละหน้า)
async function allProgress(): Promise<{ student_id: string; session_no: number; completed_steps: string[] }[]> {
  const out: { student_id: string; session_no: number; completed_steps: string[] }[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('session_progress').select('student_id, session_no, completed_steps').range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

export async function setSessionUnlock(sessionNo: number, unlocked: boolean, classroomId: string | null) {
  const { error } = await supabase.rpc('admin_set_session_unlock', {
    p_session_no: sessionNo,
    p_unlocked: unlocked,
    p_classroom_id: classroomId,
  })
  if (error) throw error
}

export async function swapSessions(a: number, b: number) {
  const { error } = await supabase.rpc('admin_swap_sessions', { p_a: a, p_b: b })
  if (error) throw error
}

export interface SessionEditData {
  session: ClassSessionRow
  lessons: LessonRow[]
  units: UnitRow[]
}

export async function fetchSessionForEdit(no: number): Promise<SessionEditData | null> {
  const [session, lessons, units] = await Promise.all([
    supabase.from('class_sessions').select('*').eq('session_no', no).maybeSingle(),
    supabase.from('lessons').select('*').eq('session_no', no).order('sort_order'),
    supabase.from('units').select('*').order('no'),
  ])
  if (session.error) throw session.error
  if (lessons.error) throw lessons.error
  if (units.error) throw units.error
  if (!session.data) return null
  return { session: session.data, lessons: lessons.data, units: units.data }
}

export interface SessionPatch {
  title: string
  summary: string
  work_label: string
  game_slug: string | null
  unit_id: string | null
  steps: SessionStep[]
}

export async function saveSession(id: string, patch: SessionPatch) {
  const { error } = await supabase.from('class_sessions').update(patch).eq('id', id)
  if (error) throw error
}

export async function saveLesson(lesson: Pick<LessonRow, 'id' | 'title' | 'content_md'>) {
  const { error } = await supabase
    .from('lessons')
    .update({ title: lesson.title, content_md: lesson.content_md })
    .eq('id', lesson.id)
  if (error) throw error
}

export async function createLesson(sessionNo: number, unitId: string | null, sortOrder: number): Promise<LessonRow> {
  const { data, error } = await supabase
    .from('lessons')
    .insert({ session_no: sessionNo, unit_id: unitId, title: 'บทเรียนใหม่', content_md: '## หัวข้อแรก\nเนื้อหา…', sort_order: sortOrder })
    .select('*')
    .single()
  if (error) throw error
  return data
}

export async function deleteLesson(id: string) {
  const { error } = await supabase.from('lessons').delete().eq('id', id)
  if (error) throw error
}

export async function fetchClassrooms(course: CourseKey = M3): Promise<ClassroomRow[]> {
  const { data, error } = await supabase.from('classrooms').select('*').order('sort_order').order('name')
  if (error) throw error
  return roomsOf(data, course)
}

export async function upsertClassroom(room: { id?: string; name: string; sort_order: number; course: CourseKey }) {
  const row = { name: room.name, sort_order: room.sort_order, course: room.course }
  const { error } = room.id
    ? await supabase.from('classrooms').update(row).eq('id', room.id)
    : await supabase.from('classrooms').insert(row)
  if (error) throw error
}
