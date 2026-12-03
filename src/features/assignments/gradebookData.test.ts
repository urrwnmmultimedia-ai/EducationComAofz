import { describe, expect, it } from 'vitest'
import type { AssignmentRow, StudentRow, SubmissionRow } from '@/lib/database.types'
import { DEFAULT_GRADE_SCALE } from '@/lib/grade'
import { DEFAULT_WEIGHTS } from '@/lib/scoring'
import { activityDone, activityStepsOf } from './gameScores'
import { buildExportSheets, buildGradebook, entriesFor, sortAssignments } from './gradebookData'

const student = (id: string, number: number): StudentRow => ({
  id,
  student_code: `1000${number}`,
  prefix: 'เด็กชาย',
  first_name: `ชื่อ${number}`,
  last_name: 'สกุล',
  nickname: '',
  classroom_id: 'r1',
  number,
  avatar: 'non',
  is_active: true,
  bound_auth_uid: null,
  bound_device_key: null,
  created_at: '',
})

const assignment = (id: string, category: AssignmentRow['category'], max: number, session: number): AssignmentRow => ({
  id,
  session_no: session,
  unit_id: null,
  title: id,
  instructions_md: '',
  type: 'text',
  max_score: max,
  rubric: [],
  config: {},
  due_at: null,
  category,
  sort_order: 1,
  created_at: '',
})

const sub = (student_id: string, assignment_id: string, score: number | null, status: SubmissionRow['status']): SubmissionRow => ({
  id: `${student_id}-${assignment_id}`,
  assignment_id,
  student_id,
  content: {},
  file_paths: [],
  submitted_at: null,
  score,
  feedback: null,
  status,
  updated_at: '',
})

const policy = { weights: { ...DEFAULT_WEIGHTS, work: 30, game: 0, activity: 0, project: 15 }, gradeScale: [...DEFAULT_GRADE_SCALE], latePenaltyEnabled: false, latePenaltyPct: 0, affectiveFullXp: 1000 }

describe('gradebook', () => {
  const assignments = sortAssignments([assignment('final', 'final', 20, 20), assignment('w', 'work', 10, 2), assignment('mid', 'midterm', 20, 10)])

  it('เรียงตามหมวด', () => {
    expect(assignments.map((a) => a.id)).toEqual(['w', 'mid', 'final'])
  })

  it('งานที่ส่งคืนให้แก้ยังไม่นับคะแนน', () => {
    const e = entriesFor('s1', [sub('s1', 'w', 8, 'returned')])
    expect(e.get('w')?.score).toBeNull()
  })

  it('สร้างตาราง ปพ.5 และรายละเอียด', () => {
    const subs = [sub('s1', 'w', 10, 'graded'), sub('s1', 'mid', 20, 'graded'), sub('s1', 'final', 10, 'graded')]
    const rows = buildGradebook([student('s1', 1)], assignments, subs, policy)
    // work 30 (หมวดอื่นไม่มีรายการ = 0) + mid 20 + final 10 = 60
    expect(rows[0]?.score.total).toBe(60)
    const { pp5, detail } = buildExportSheets(rows, assignments, subs, { classroom: 'ม.3/1', term: 1, year: 2569, school: 'รร.' })
    expect(pp5[2]).toEqual([1, '10001', 'เด็กชายชื่อ1 สกุล', 50, 10, 60, '2'])
    expect(detail[1]?.slice(3, 6)).toEqual(['คาบ 2 w (10)', 'คาบ 10 mid (20)', 'คาบ 20 final (20)'])
    expect(detail[2]?.slice(3, 6)).toEqual([10, 20, 10])
  })

  it('รวมเกมประจำคาบในคะแนนรวม (งาน 20 + เกม 10)', () => {
    const p2 = { ...policy, weights: { ...DEFAULT_WEIGHTS, work: 20, activity: 0, project: 15 } }
    const games = { sessions: [{ sessionNo: 2, maxScore: 100 }], best: [{ studentId: 's1', sessionNo: 2, best: 50 }, { studentId: 's2', sessionNo: 2, best: 100 }] }
    const rows = buildGradebook([student('s1', 1)], assignments, [sub('s1', 'w', 10, 'graded')], p2, new Map(), games)
    // งานเต็ม = 20 · เกมได้ครึ่ง = 5 (คะแนนของ s2 ไม่ปนมา)
    expect(rows[0]?.score.total).toBe(25)
  })

  it('กิจกรรมในคาบ: นับขั้นอุ่นเครื่อง/เนื้อหา/Exit/สรุป ที่ทำครบ (ไม่นับเกมกับงานซ้ำ)', () => {
    const stepsOf = new Map([[1, activityStepsOf([{ key: 'warmup', label: 'a', minutes: 1 }, { key: 'game', label: 'b', minutes: 1 }, { key: 'exit', label: 'c', minutes: 1 }])]])
    expect(stepsOf.get(1)).toEqual(['warmup', 'exit'])
    const done = activityDone([{ student_id: 's1', session_no: 1, completed_steps: ['warmup', 'game'] }], stepsOf)
    expect(done).toEqual([{ studentId: 's1', sessionNo: 1, done: 1 }])
    const p3 = { ...policy, weights: { ...DEFAULT_WEIGHTS } }
    const games = { sessions: [], best: [], activity: [{ sessionNo: 1, maxScore: 2 }, { sessionNo: 2, maxScore: 4 }], done }
    const rows = buildGradebook([student('s1', 1)], assignments, [], p3, new Map(), games)
    // (1/2 + 0) / 2 คาบ × 10 = 2.5
    expect(rows[0]?.score.categories.find((c) => c.category === 'activity')?.scaled).toBe(2.5)
  })
})
