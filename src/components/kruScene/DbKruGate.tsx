import { useAuth } from '@/app/AuthContext'
import { EVO_STAGES } from '@/dbquest/evolution'
import { EvolutionArt } from '@/dbquest/EvolutionArt'
import { KruSceneGate } from './KruSceneGate'
import { loadDbScene } from './loaders'

export function DbKruGate({ sessionNo, title, finished, activities, refreshKey }: { sessionNo: number; title: string; finished: boolean; activities: string[]; refreshKey?: unknown }) {
  const { identity } = useAuth()
  const studentId = identity.role === 'student' ? (identity.student?.id ?? null) : null
  return (
    <KruSceneGate
      course="db"
      art={EvolutionArt}
      stages={EVO_STAGES}
      title={title}
      activities={activities}
      sessionNo={sessionNo}
      studentId={studentId}
      finished={finished}
      refreshKey={refreshKey}
      load={() => loadDbScene(sessionNo)}
    />
  )
}
