import { fetchMyScores } from '@/dbquest/pages/dbqStudentApi'
import { evoScore } from '@/dbquest/admin/dbqAdminApi'
import { fetchMyScore } from '@/features/student/myScore'
import { supabase } from '@/lib/supabase'
import type { SceneData, WorkStatus } from './model'

export async function loadM3Scene(sessionNo: number, studentId: string): Promise<SceneData> {
  const tasks = await supabase.from('assignments').select('id,title,max_score,type').eq('session_no', sessionNo).order('sort_order')
  if (tasks.error) throw new Error(tasks.error.message)
  const list = (tasks.data ?? []).filter((a) => a.type !== 'score_only')
  if (!list.length) return { works: [], total: 0 }
  const [subs, mine] = await Promise.all([
    supabase.from('submissions').select('assignment_id,status,score,feedback').eq('student_id', studentId).in('assignment_id', list.map((a) => a.id)),
    fetchMyScore(studentId),
  ])
  if (subs.error) throw new Error(subs.error.message)
  return {
    works: list.map((a) => {
      const s = subs.data?.find((x) => x.assignment_id === a.id)
      const status: WorkStatus = !s || s.status === 'draft' ? 'missing' : s.status
      return { title: a.title, status, score: s?.score == null ? null : Number(s.score), max: Number(a.max_score), feedback: s?.feedback ?? null }
    }),
    total: mine.score.total,
  }
}

export async function loadDbScene(sessionNo: number): Promise<SceneData> {
  const s = await fetchMyScores()
  if (s.preview) return { works: [], total: 0 }
  return {
    works: s.assignments
      .filter((a) => a.session_no === sessionNo)
      .map((a) => ({ title: a.title, status: a.status, score: a.score, max: a.max_score, feedback: a.feedback })),
    total: evoScore(s.scores),
  }
}
