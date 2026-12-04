import { Link } from 'react-router'
import { ArrowRight, CircleCheck, Lock } from 'lucide-react'
import { ErrorBlock, LoadingBlock, ProgressBar } from '@/components/StatusViews'
import { course, type CourseSession } from '@/content/course'
import { useAsync } from '@/lib/useAsync'
import { fetchMap, type MapItem } from '../lesson/dbqLessonApi'
import { sessionIcon } from '../unitIcons'
import { nextSession } from './DbqHomePage'
import { groupByUnit, RowMedal, UnitSection } from '@/components/home/UnitSections'
import type { Medal } from '@/components/medals/Medals'
import { fetchMyScores } from './dbqStudentApi'

// ครูปลดล็อกแล้ว = มีปุ่มเริ่ม/เรียนต่อทุกคาบ · ล็อก = ไม่มีปุ่ม กดไม่ได้
function Status({ item }: { item?: MapItem }) {
  if (!item || !item.open)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-sm text-slate-500 dark:text-dq-300">
        <Lock className="size-5" aria-hidden /> ครูยังไม่เปิด
      </span>
    )
  if (item.pct === 100)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-mint-500">
        <CircleCheck className="size-5" aria-hidden /> ครบแล้ว
      </span>
    )
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-action px-3 py-1 text-sm font-semibold text-white shadow-action">
      {item.pct ? 'เรียนต่อ' : 'เริ่ม'} <ArrowRight className="size-4" aria-hidden />
    </span>
  )
}

function Row({ s, item, medal, isNext }: { s: CourseSession; item?: MapItem; medal?: Medal; isNext: boolean }) {
  const open = !!item?.open
  const Icon = sessionIcon(s)
  const body = (
    <>
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-2xl text-lg font-bold tabular-nums ${
          !open ? 'bg-surface text-slate-400 dark:bg-dq-800' : isNext ? 'bg-action-soft text-action-strong' : 'bg-db-50 text-db-700 dark:bg-db-700/30 dark:text-db-100'
        }`}
      >
        {s.no}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold leading-snug ${open ? 'text-ink dark:text-white' : 'text-slate-500'}`}>{s.title}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-2 dark:text-dq-300">
          <Icon className="size-4 shrink-0" aria-hidden />
          {s.kind === 'midterm' ? 'สอบกลางภาค' : s.kind === 'final' ? 'สอบปลายภาค' : s.kind === 'project' ? 'โครงงาน' : !open ? 'ครูยังไม่เปิด' : isNext ? 'เรียนต่อคาบนี้' : item?.pct === 100 ? 'เรียนครบทุกขั้น' : `ทำไปแล้ว ${item?.pct ?? 0}%`}
        </span>
        {open && item?.pct != null && item.pct > 0 && item.pct < 100 && <ProgressBar value={item.pct} className="mt-2 h-1.5 max-w-48" />}
      </span>
      <RowMedal medal={medal} />
      <Status item={item} />
    </>
  )
  return open ? (
    <Link to={`/db/lesson/${s.no}`} className="tq-press flex items-center gap-3 px-4 py-3.5 hover:bg-surface/60 sm:px-5 dark:hover:bg-dq-800">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-3 px-4 py-3.5 opacity-75 sm:px-5" aria-disabled="true">
      {body}
    </div>
  )
}

// หน้าบทเรียน 20 คาบ: การ์ดเดียว แถวเรียงต่อกัน สีส้มอยู่ที่คาบที่ควรเรียนต่อเท่านั้น
export function DbqMapPage() {
  const map = useAsync(async () => {
    const [items, scores] = await Promise.all([fetchMap(), fetchMyScores().catch(() => null)])
    const medals = scores && !scores.preview ? scores.medals : []
    return { items, medals: new Map(medals.map((m) => [m.session_no, m])) }
  }, [])
  const byNo = new Map(map.data?.items.map((m) => [m.session_no, m]))
  const next = map.data ? nextSession(map.data.items) : undefined

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[1.45rem] leading-tight text-ink sm:text-[2.1rem] dark:text-white">บทเรียน</h1>
        <p className="mt-1 text-ink-2 dark:text-dq-300">20 คาบ · 7 หน่วย</p>
      </header>
      {map.status === 'loading' && <LoadingBlock />}
      {map.status === 'error' && <ErrorBlock message={map.error} onRetry={map.reload} />}
      {map.status === 'success' && (
        <div className="space-y-6">
          {groupByUnit(course.sessions, (s) => s.unit).map((g) => {
            const unit = course.units.find((u) => u.no === g.key)
            return (
              <UnitSection
                key={`${g.key}-${g.items[0]?.no}`}
                label={unit ? `หน่วยที่ ${unit.no}` : 'คาบพิเศษ'}
                title={unit?.title}
                done={g.items.filter((s) => byNo.get(s.no)?.pct === 100).length}
                total={g.items.length}
              >
                {g.items.map((s) => (
                  <li key={s.no}>
                    <Row s={s} item={byNo.get(s.no)} medal={map.data.medals.get(s.no)} isNext={next?.session_no === s.no} />
                  </li>
                ))}
              </UnitSection>
            )
          })}
        </div>
      )}
    </div>
  )
}
