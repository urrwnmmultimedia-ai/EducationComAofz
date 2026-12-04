import { useAuth } from '@/app/AuthContext'
import { EvoBuddy, EvoRaceTrack, useEvoState } from '@/components/evolution/EvoBuddy'
import { buddyLine } from '@/components/evolution/buddyLines'
import { evoScore } from './admin/dbqAdminApi'
import { EVO_STAGES } from './evolution'
import { EvolutionArt } from './EvolutionArt'
import { fetchMyScores } from './pages/dbqStudentApi'

// คะแนนวิวัฒนาการ ม.5 (= คะแนนรวมในสมุดคะแนน) · ครูดูตัวอย่าง = 0 ไม่รายงาน ไม่แข่ง
function useDbEvo(refreshKey: unknown) {
  const { identity } = useAuth()
  const sid = identity.role === 'student' ? (identity.student?.id ?? null) : null
  return useEvoState(
    async () => {
      if (!sid) return 0
      const s = await fetchMyScores()
      return s.preview ? 0 : evoScore(s.scores)
    },
    sid,
    EVO_STAGES,
    refreshKey,
  )
}

// ทุยคู่หูในคาบ (คาบ 5 ขึ้นไป): ขั้นปิดคาบแสดงเส้นทางแข่งของห้องด้วย
export function EvoBuddyDb({ sessionNo, step, refreshKey }: { sessionNo: number; step: string; refreshKey: unknown }) {
  const { identity } = useAuth()
  const evo = useDbEvo(refreshKey)
  if (!evo) return null
  const line = buddyLine('db', sessionNo, step)
  return (
    <div className="flex flex-col gap-3">
      <EvoBuddy
        art={EvolutionArt}
        stages={EVO_STAGES}
        score={evo.score}
        race={evo.race}
        text={line.text}
        feeds={line.feeds}
        preview={identity.role === 'admin'}
      />
      {step === 'wrapup' && evo.race && evo.race.total > 1 && (
        <EvoRaceTrack art={EvolutionArt} stages={EVO_STAGES} score={evo.score} race={evo.race} title="ทุยในห้องเราไปถึงไหนกันแล้ว" />
      )}
    </div>
  )
}

// เส้นทางแข่งของห้อง (หน้าอันดับ)
export function EvoRaceDb() {
  const evo = useDbEvo(0)
  if (!evo?.race || evo.race.total < 2) return null
  return <EvoRaceTrack art={EvolutionArt} stages={EVO_STAGES} score={evo.score} race={evo.race} title="แข่งวิวัฒนาการ: ทุยสู่คน" />
}
