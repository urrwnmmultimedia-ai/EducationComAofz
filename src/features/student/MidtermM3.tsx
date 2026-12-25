import { Link } from 'react-router'
import { MidtermExam, type Character } from '@/features/midterm/MidtermExam'
import { EvolutionArtM3 } from './EvolutionArtM3'
import { M3_STAGES } from './evolutionM3'
import { fetchMyScore } from './myScore'

const FULL = 20 // น้ำหนักกลางภาคตั้งต้นของ ม.3
import { useViewer } from './viewer'

// หน้าคาบ 7 ม.3: สอบกลางภาค ตัวละครรับพลังคือลิงขั้นปัจจุบันของนักเรียน
export function MidtermM3() {
  const { student, isPreview } = useViewer()
  const sid = !isPreview && student ? student.id : null
  const character: Character = {
    art: EvolutionArtM3,
    stages: M3_STAGES,
    full: FULL,
    loadScore: async () => {
      if (!sid) return { evo: 0, full: FULL }
      const { score, policy } = await fetchMyScore(sid)
      return { evo: score.total, full: policy.weights.midterm }
    },
  }
  return (
    <div className="flex flex-col gap-5">
      <nav className="text-sm text-slate-500">
        <Link to="/lessons" className="hover:text-brand-700">
          บทเรียน
        </Link>
        {' / '}คาบที่ 7
      </nav>
      <header className="rounded-3xl bg-gradient-to-br from-brand-600 to-brand-700 p-5 text-white shadow-lg sm:p-6">
        <p className="text-sm text-brand-100">คาบที่ 7</p>
        <h1 className="mt-1 text-2xl sm:text-3xl">สอบกลางภาค</h1>
        <p className="mt-2 text-brand-100">ความรู้คาบ 1–6 · 50 ข้อ 4 ตัวเลือก</p>
      </header>
      <MidtermExam course="design_m3" studentId={sid} character={character} />
    </div>
  )
}
