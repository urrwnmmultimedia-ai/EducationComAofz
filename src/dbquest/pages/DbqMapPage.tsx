import { useAuth } from '@/app/AuthContext'
import { useLive } from '@/lib/useLive'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { course } from '@/content/course'
import { useAsync } from '@/lib/useAsync'
import { fetchMap } from '../lesson/dbqLessonApi'
import { sessionIcon } from '../unitIcons'
import { nextSession } from './DbqHomePage'
import { groupByUnit, SessionCard, UnitSection } from '@/components/home/UnitSections'
import { fetchMyScores } from './dbqStudentApi'

// หน้าบทเรียน 20 คาบ: แยกหน่วย คาบเรียงจากบนลงล่าง กรอบน้ำเงินอยู่ที่คาบที่ควรเรียนต่อ
export function DbqMapPage() {
  const map = useAsync(async () => {
    const [items, scores] = await Promise.all([fetchMap(), fetchMyScores().catch(() => null)])
    const medals = scores && !scores.preview ? scores.medals : []
    return { items, medals: new Map(medals.map((m) => [m.session_no, m])) }
  }, [])
  const { identity } = useAuth()
  useLive(map.reload, identity.role === 'student' ? (identity.student?.id ?? null) : null)
  const byNo = new Map(map.data?.items.map((m) => [m.session_no, m]))
  const next = map.data ? nextSession(map.data.items) : undefined

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <h1 className="text-[1.45rem] leading-tight text-ink sm:text-[2.1rem] dark:text-white">บทเรียน</h1>
      {map.status === 'loading' && <LoadingBlock />}
      {map.status === 'error' && <ErrorBlock message={map.error} onRetry={map.reload} />}
      {map.status === 'success' && (
        <div className="space-y-8">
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
                {g.items.map((s) => {
                  const item = byNo.get(s.no)
                  const open = !!item?.open
                  const pct = item?.pct ?? 0
                  const isNext = next?.session_no === s.no
                  const Icon = sessionIcon(s)
                  return (
                    <SessionCard
                      key={s.no}
                      no={s.no}
                      title={s.title}
                      to={open ? `/db/lesson/${s.no}` : null}
                      pct={pct}
                      isNext={isNext}
                      medal={map.data.medals.get(s.no)}
                      tone="bg-db-50 text-db-700 dark:bg-db-700/30 dark:text-db-100"
                      meta={
                        <>
                          <Icon className="size-4 shrink-0" aria-hidden />
                          {s.kind === 'midterm' ? 'สอบกลางภาค' : s.kind === 'final' ? 'สอบปลายภาค' : s.kind === 'project' ? 'โครงงาน' : !open ? 'รอครูเปิดในชั่วโมงเรียน' : pct === 100 ? 'เรียนครบทุกขั้น' : `${isNext ? 'เรียนต่อคาบนี้ · ' : ''}ทำไปแล้ว ${pct}%`}
                        </>
                      }
                    />
                  )
                })}
              </UnitSection>
            )
          })}
        </div>
      )}
    </div>
  )
}
