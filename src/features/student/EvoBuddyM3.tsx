import { EvoBuddy, EvoRaceTrack, useEvoState } from '@/components/evolution/EvoBuddy'
import { buddyLine } from '@/components/evolution/buddyLines'
import { EvolutionArtM3 } from './EvolutionArtM3'
import { M3_STAGES } from './evolutionM3'
import { fetchMyScore } from './myScore'
import { useViewer } from './viewer'

// คะแนนวิวัฒนาการ ม.3 (= คะแนนรวมในสมุดคะแนน) · ครูดูตัวอย่าง = 0 ไม่รายงาน ไม่แข่ง
function useM3Evo(refreshKey: unknown) {
  const { student, isPreview } = useViewer()
  const sid = !isPreview && student ? student.id : null
  return useEvoState(async () => (sid ? (await fetchMyScore(sid)).score.total : 0), sid, M3_STAGES, refreshKey)
}

// ลิงคู่หูในคาบ (คาบ 5 ขึ้นไป): ขั้นปิดคาบแสดงเส้นทางแข่งของห้องด้วย
export function EvoBuddyM3({ sessionNo, step, refreshKey }: { sessionNo: number; step: string; refreshKey: unknown }) {
  const { isPreview } = useViewer()
  const evo = useM3Evo(refreshKey)
  if (!evo) return null
  const line = buddyLine('m3', sessionNo, step)
  return (
    <div className="flex flex-col gap-3">
      <EvoBuddy art={EvolutionArtM3} stages={M3_STAGES} score={evo.score} race={evo.race} text={line.text} feeds={line.feeds} preview={isPreview} />
      {step === 'summary' && evo.race && evo.race.total > 1 && (
        <EvoRaceTrack art={EvolutionArtM3} stages={M3_STAGES} score={evo.score} race={evo.race} title="ลิงในห้องเราไปถึงไหนกันแล้ว" />
      )}
    </div>
  )
}

// เส้นทางแข่งของห้อง (หน้าอันดับ)
export function EvoRaceM3() {
  const evo = useM3Evo(0)
  if (!evo?.race || evo.race.total < 2) return null
  return <EvoRaceTrack art={EvolutionArtM3} stages={M3_STAGES} score={evo.score} race={evo.race} title="แข่งวิวัฒนาการ: ลิงสู่คน" />
}
