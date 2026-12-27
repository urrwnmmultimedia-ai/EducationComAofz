import { useLive } from '@/lib/useLive'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/app/AuthContext'
import { AVATARS, Avatar, type AvatarKey } from '@/components/characters/Characters'
import { PhotoSection } from '@/components/avatar/PhotoSection'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { useAsync } from '@/lib/useAsync'
import { setMyAvatar } from '@/features/games/gamesApi'
import { fetchSessionList } from '@/features/lessons/lessonsApi'
import { fetchMyMedals, fetchStudentStats } from './studentApi'
import { fetchMyScore } from './myScore'
import { countMedals } from '@/components/medals/Medals'
import { ProgressHero } from '@/components/progress/ProgressHero'
import { countProgress } from '@/components/progress/progress'
import { EvolutionArtM3 } from './EvolutionArtM3'
import { M3_STAGES } from './evolutionM3'
import { useViewer } from './viewer'

// หน้า "ฉัน": ฉากวิวัฒนาการ + ความก้าวหน้า · ?tab=avatar = หน้าเปลี่ยนรูป (เข้าจากรูปมุมขวาบน / แถบเตือนใส่รูป)
export function ProfilePage() {
  const { refresh } = useAuth()
  const { student, isPreview } = useViewer()
  const studentId = student?.id ?? ''
  const [params] = useSearchParams()
  const editingAvatar = params.get('tab') === 'avatar'
  const state = useAsync(async () => {
    const [medals, sessions, stats, mine] = await Promise.all([fetchMyMedals(), fetchSessionList(), fetchStudentStats(studentId), fetchMyScore(studentId)])
    return { medals, sessions, stats, mine }
  }, [studentId])
  useLive(state.reload, isPreview ? null : studentId || null)
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!student) return null
  if (state.status === 'loading') return <LoadingBlock />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  const { medals, sessions, stats, mine } = state.data
  const exam = (category: 'midterm' | 'final') => {
    const c = mine.score.categories.find((x) => x.category === category)
    return { points: c?.gradedPct == null ? null : c.scaled, weight: c?.weight ?? 0 }
  }

  const choose = async (key: AvatarKey) => {
    if (isPreview || saving || key === student.avatar) return
    setSaving(key)
    setError(null)
    try {
      await setMyAvatar(key)
      await refresh()
    } catch {
      setError('เปลี่ยนอวาตาร์ไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">{editingAvatar ? 'รูปประจำตัว' : 'ความก้าวหน้าของฉัน'}</h1>
      {editingAvatar ? (
        <Link to="/profile" className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-action-strong">
          <ArrowLeft className="size-4" aria-hidden /> กลับหน้าความก้าวหน้า
        </Link>
      ) : (
      <ProgressHero
        score={mine.score.total}
        stages={M3_STAGES}
        art={EvolutionArtM3}
        world="forest"
        pending={stats.pending.map((a) => ({ title: a.title, to: `/assignments/${a.id}` }))}
        progress={countProgress(sessions.map((s) => ({ unit: s.unit_id, done: s.total_steps > 0 && s.completed_steps.length >= s.total_steps })))}
        midterm={exam('midterm')}
        final={exam('final')}
        gradeScale={mine.policy.gradeScale}
        medals={countMedals(medals)}
        revealAll={isPreview}
      />
      )}

      {editingAvatar && <PhotoSection studentId={studentId} isPreview={isPreview} onChanged={refresh} />}

      {editingAvatar && (
        <section className="tq-card p-5">
          <h2 className="mb-3 text-lg text-brand-900">หรือเลือกตัวการ์ตูน</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {(Object.keys(AVATARS) as AvatarKey[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={student.avatar === k}
                disabled={saving !== null || isPreview}
                onClick={() => void choose(k)}
                data-state={student.avatar === k ? 'picked' : 'idle'}
                className="tq-choice flex flex-col items-center gap-1 p-2"
              >
                <Avatar name={k} className="size-16" />
                <span className="text-xs text-slate-600">{saving === k ? 'กำลังบันทึก…' : AVATARS[k].label}</span>
              </button>
            ))}
          </div>
          {isPreview && <p className="mt-2 text-sm text-amber-800">โหมดครู: นักเรียนเลือกอวาตาร์ได้ตรงนี้</p>}
          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
        </section>
      )}
    </div>
  )
}
