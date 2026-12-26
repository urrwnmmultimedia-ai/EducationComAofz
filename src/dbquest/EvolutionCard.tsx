import { useAuth } from '@/app/AuthContext'
import { ScoreEvolutionCard, type EvoInfo } from '@/components/evolution/ScoreEvolutionCard'
import { EVO_STAGES } from './evolution'
import { EvolutionArt } from './EvolutionArt'

// วิวัฒนาการของ DB Quest: ควาย → คน ตามคะแนนสะสม 0–100 (ขึ้นขั้นใหม่มีหน้าต่างแสดงความยินดี — เฉพาะนักเรียน)
export function EvolutionCard(props: { score: number; info?: EvoInfo; compact?: boolean; className?: string }) {
  const { identity } = useAuth()
  const st = identity.role === 'student' ? identity.student : null
  const sid = st?.id ?? null
  return (
    <ScoreEvolutionCard
      {...props}
      stages={EVO_STAGES}
      art={EvolutionArt}
      pathLabel="ควายสู่คน"
      world="field"
      revealAll={identity.role === 'admin'}
      room={st?.classroom_name}
      celebrateKey={sid ? `tq-evo12-dbq-${sid}` : null}
    />
  )
}
