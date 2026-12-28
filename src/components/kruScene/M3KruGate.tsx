import { EvolutionArtM3 } from '@/features/student/EvolutionArtM3'
import { M3_STAGES } from '@/features/student/evolutionM3'
import { useViewer } from '@/features/student/viewer'
import { KruSceneGate } from './KruSceneGate'
import { loadM3Scene } from './loaders'

export function M3KruGate({ sessionNo, title, finished, activities = [], refreshKey }: { sessionNo: number; title: string; finished: boolean; activities?: string[]; refreshKey?: unknown }) {
  const { student, isPreview } = useViewer()
  const studentId = !isPreview && student ? student.id : null
  return (
    <KruSceneGate
      course="m3"
      art={EvolutionArtM3}
      stages={M3_STAGES}
      title={title}
      activities={activities}
      sessionNo={sessionNo}
      studentId={studentId}
      finished={finished}
      refreshKey={refreshKey}
      load={() => loadM3Scene(sessionNo, studentId ?? '')}
    />
  )
}
