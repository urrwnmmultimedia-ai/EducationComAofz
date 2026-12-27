import { useLive } from '@/lib/useLive'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, Lock, MessageSquare } from 'lucide-react'
import { useAuth } from '@/app/AuthContext'
import { AVATARS, Avatar, type AvatarKey } from '@/components/characters/Characters'
import { NongDataSays } from '@/components/illustrations/NongData'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { countMedals } from '@/components/medals/Medals'
import { ProgressHero } from '@/components/progress/ProgressHero'
import { countProgress } from '@/components/progress/progress'
import { EVO_STAGES } from '../evolution'
import { EvolutionArt } from '../EvolutionArt'
import { PhotoSection } from '@/components/avatar/PhotoSection'
import { setMyAvatar } from '@/features/games/gamesApi'
import { useAsync } from '@/lib/useAsync'
import { CATEGORIES, evoScore, type Scores } from '../admin/dbqAdminApi'
import { fetchMap } from '../lesson/dbqLessonApi'
import { fetchMyScores, type MyScores } from './dbqStudentApi'

const card = 'rounded-3xl bg-white p-5 ring-1 ring-dq-100 dark:bg-dq-900 dark:ring-dq-800'

const STATUS: Record<'missing' | 'submitted' | 'returned' | 'graded', { label: string; cls: string }> = {
  missing: { label: 'ยังไม่ส่ง', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200' },
  submitted: { label: 'ส่งแล้ว รอตรวจ', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100' },
  returned: { label: 'ครูส่งคืนให้แก้', cls: 'bg-orange-100 text-orange-900 ring-2 ring-orange-300 dark:bg-orange-950 dark:text-orange-100' },
  graded: { label: 'ตรวจแล้ว', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
}

function Preview() {
  return <NongDataSays mood="think">โหมดครู: หน้านี้แสดงคะแนนของนักเรียนแต่ละคน ดูภาพรวมได้ที่หน้าครู → สมุดคะแนน</NongDataSays>
}

// งานของฉัน: ใบงานทุกคาบ สถานะ คะแนน และคอมเมนต์ครู
export function DbqAssignmentsPage() {
  const res = useAsync(fetchMyScores, [])
  const { identity } = useAuth()
  useLive(res.reload, identity.role === 'student' ? (identity.student?.id ?? null) : null)
  if (res.status === 'loading') return <LoadingBlock />
  if (res.status === 'error') return <ErrorBlock message={res.error} onRetry={res.reload} />
  if (res.data.preview) return <Preview />
  const list = res.data.assignments
  // งานค้าง = เปิดแล้วยังไม่ส่ง หรือครูส่งคืนให้แก้ (ขึ้นก่อน) · ส่งแล้ว = รอตรวจหรือตรวจแล้ว
  const pending = [...list.filter((a) => a.status === 'returned'), ...list.filter((a) => a.status === 'missing' && a.open)]
  const sent = list.filter((a) => a.status === 'submitted' || a.status === 'graded')

  const item = (a: (typeof list)[number]) => (
    <li key={a.item_id} className={`${card} space-y-2`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-base text-slate-500 dark:text-dq-300">คาบ {a.session_no}</p>
          <p className="font-display text-dq-900 dark:text-white">{a.title}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-base ${STATUS[a.status].cls}`}>
          {a.status === 'graded' ? `ตรวจแล้ว ${a.score} / ${a.max_score}` : STATUS[a.status].label}
        </span>
      </div>
      {a.feedback && <p className="rounded-2xl bg-dq-50 px-4 py-2 dark:bg-dq-950"><MessageSquare className="mr-1.5 inline size-5 align-[-0.2em]" aria-hidden />ครู: {a.feedback}</p>}
      {a.open ? (
        a.status !== 'graded' && (
          <Link to={`/db/lesson/${a.session_no}`} className="inline-block text-dq-700 underline-offset-2 hover:underline dark:text-dq-300">
            {a.status === 'missing' ? 'ไปทำใบงาน →' : 'แก้ไขแล้วส่งใหม่ →'}
          </Link>
        )
      ) : (
        <p className="flex items-center gap-1.5 text-base text-slate-500"><Lock className="inline size-4 shrink-0 align-[-0.2em]" aria-hidden /> คาบนี้ยังไม่เปิด</p>
      )}
    </li>
  )

  const group = (title: string, items: typeof list, empty: string) => (
    <section className="space-y-3" aria-label={title}>
      <h2 className="text-xl text-dq-900 dark:text-white">
        {title} ({items.length})
      </h2>
      {items.length === 0 ? <p className={card}>{empty}</p> : <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 min-[100rem]:grid-cols-3">{items.map(item)}</ul>}
    </section>
  )

  return (
    <div className="space-y-6">
      <h1 className="text-2xl text-dq-900 dark:text-white">งานของฉัน</h1>
      {group('⏳ งานค้าง', pending, 'ไม่มีงานค้าง เยี่ยมมาก')}
      {group('✅ งานที่ส่งแล้ว', sent, 'ยังไม่มีงานที่ส่ง')}
    </div>
  )
}

type MyScoresData = Extract<MyScores, { preview: false }>

// ครูดูตัวอย่าง: หน้าตาเหมือนนักเรียนที่ยังไม่มีคะแนน (เซิร์ฟเวอร์ไม่ส่งคะแนนของใครให้ครูในหน้านี้)
const EMPTY_SCORES: MyScoresData = {
  preview: false,
  scores: {
    categories: Object.fromEntries(
      CATEGORIES.map((c) => [c, { weight: c === 'midterm' || c === 'final' ? 15 : 0, earned: null, max: null, pct: null, points: null }]),
    ) as Scores['categories'],
    total: 0,
    bonus: 0,
    available: 0,
    current_pct: null,
  },
  medals: [],
  assignments: [],
  games: [],
}

// ฉัน: แบบเดียวกับหน้า "ฉัน" ของ ม.3 — ฉากวิวัฒนาการ + ความก้าวหน้า · ?tab=avatar = หน้าเปลี่ยนรูป
export function DbqMePage() {
  const { identity, refresh } = useAuth()
  const isPreview = identity.role === 'admin'
  const [params] = useSearchParams()
  const editingAvatar = params.get('tab') === 'avatar'
  const res = useAsync(() => Promise.all([fetchMyScores(), fetchMap()]), [])
  useLive(res.reload, isPreview ? null : (identity.student?.id ?? null))
  const [saving, setSaving] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)

  if (res.status === 'loading') return <LoadingBlock />
  if (res.status === 'error') return <ErrorBlock message={res.error} onRetry={res.reload} />
  const [rawScores, map] = res.data
  const scores = rawScores.preview ? EMPTY_SCORES : rawScores
  const avatar = identity.student?.avatar ?? 'doctor'
  const exam = (category: 'midterm' | 'final') => {
    const c = scores.scores.categories[category]
    return { points: c?.points ?? null, weight: c?.weight ?? 0 }
  }
  const pending = scores.assignments.filter((a) => a.open && (a.status === 'missing' || a.status === 'returned'))

  const choose = async (key: AvatarKey) => {
    if (isPreview || saving || key === avatar) return
    setSaving(key)
    setAvatarError(null)
    try {
      await setMyAvatar(key)
      await refresh()
    } catch {
      setAvatarError('เปลี่ยนอวาตาร์ไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="sr-only">{editingAvatar ? 'รูปประจำตัว' : 'ความก้าวหน้าของฉัน'}</h1>
      {editingAvatar ? (
        <Link to="/db/me" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-action-strong dark:text-brand-300">
          <ArrowLeft className="size-4" aria-hidden /> กลับหน้าความก้าวหน้า
        </Link>
      ) : (
      <ProgressHero
        score={evoScore(scores.scores)}
        stages={EVO_STAGES}
        art={EvolutionArt}
        world="field"
        pending={pending.map((a) => ({ title: a.title, to: '/db/assignments' }))}
        progress={countProgress(map.filter((m) => m.kind === 'lesson').map((m) => ({ unit: m.unit_no, done: (m.pct ?? 0) >= 100 })))}
        midterm={exam('midterm')}
        final={exam('final')}
        medals={countMedals(scores.medals)}
        revealAll={isPreview}
        lessonNote="ไม่นับคาบสอบและโครงงาน"
      />
      )}

      {editingAvatar && <PhotoSection studentId={identity.student?.id ?? ''} isPreview={isPreview} onChanged={refresh} />}

      {editingAvatar && (
        <section className={card}>
          <h2 className="mb-3 text-xl text-dq-900 dark:text-white">หรือเลือกตัวการ์ตูน</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {(Object.keys(AVATARS) as AvatarKey[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={avatar === k}
                disabled={saving !== null || isPreview}
                onClick={() => void choose(k)}
                data-state={avatar === k ? 'picked' : 'idle'}
                className="tq-choice flex flex-col items-center gap-1 p-2"
              >
                <Avatar name={k} className="size-16" />
                <span className="text-sm text-slate-600 dark:text-dq-300">{saving === k ? 'กำลังบันทึก…' : AVATARS[k].label}</span>
              </button>
            ))}
          </div>
          {isPreview && <p className="mt-2 text-base text-amber-800 dark:text-amber-200">โหมดครู: นักเรียนเลือกอวาตาร์ได้ตรงนี้</p>}
          {avatarError && <p className="mt-2 text-base text-rose-600 dark:text-rose-300">{avatarError}</p>}
        </section>
      )}
    </div>
  )
}
