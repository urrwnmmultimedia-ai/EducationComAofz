import { Link } from 'react-router'
import { useAuth } from '@/app/AuthContext'
import { MidtermExam, type Character } from '@/features/midterm/MidtermExam'
import { evoScore } from './admin/dbqAdminApi'
import { EVO_STAGES } from './evolution'
import { EvolutionArt } from './EvolutionArt'
import { fetchMyScores } from './pages/dbqStudentApi'

const FULL = 10 // น้ำหนักกลางภาคตั้งต้นของ ม.5

const character: Character = {
  full: FULL,
  art: EvolutionArt,
  stages: EVO_STAGES,
  loadScore: async () => {
    const s = await fetchMyScores()
    if (s.preview) return { evo: 0, full: FULL }
    return { evo: evoScore(s.scores), full: s.scores.categories.midterm?.weight ?? FULL }
  },
}

// หน้าคาบ 7 ม.5: สอบกลางภาค ตัวละครรับพลังคือทุยขั้นปัจจุบันของนักเรียน
export function MidtermDb() {
  const { identity } = useAuth()
  const sid = identity.role === 'student' ? (identity.student?.id ?? null) : null
  return (
    <div className="space-y-6">
      <nav className="-mb-2 text-sm text-ink-2 dark:text-dq-300">
        <Link to="/db/map" className="inline-flex min-h-11 items-center font-semibold hover:text-ink dark:hover:text-white">
          ← บทเรียน
        </Link>{' '}
        / คาบที่ 7
      </nav>
      <header className="rounded-3xl bg-gradient-to-br from-db-600 to-db-700 p-5 text-white shadow-lg sm:p-6 dark:from-db-700 dark:to-db-900">
        <p className="text-sm text-db-100">คาบที่ 7</p>
        <h1 className="mt-1 text-2xl leading-tight sm:text-3xl">สอบกลางภาค</h1>
        <p className="mt-2 text-db-100">ความรู้คาบ 1–6 · 50 ข้อ 4 ตัวเลือก</p>
      </header>
      <MidtermExam course="dbquest_m5" studentId={sid} character={character} />
    </div>
  )
}
