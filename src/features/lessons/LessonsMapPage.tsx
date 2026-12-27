import { useViewer } from '@/features/student/viewer'
import { useLive } from '@/lib/useLive'
import { groupByUnit, SessionCard, UnitSection } from '@/components/home/UnitSections'
import { fetchMyMedals } from '@/features/student/studentApi'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import type { SessionListItem, UnitRow } from '@/lib/database.types'
import { useAsync } from '@/lib/useAsync'
import { fetchSessionList, fetchUnits } from './lessonsApi'

const pctOf = (s: SessionListItem) => (s.total_steps ? Math.round((Math.min(s.completed_steps.length, s.total_steps) / s.total_steps) * 100) : 0)

// คาบที่ควรเรียนต่อ: คาบแรกที่เปิดแล้วแต่ยังไม่ครบ
function nextSession(list: SessionListItem[]): SessionListItem | undefined {
  return list.find((s) => s.is_unlocked && pctOf(s) < 100)
}

// หน้าบทเรียนทุกคาบของ ม.3 (แบบเดียวกับ DB Quest): แยกหน่วย คาบเรียงจากบนลงล่าง ปุ่มน้ำเงินเข้มอยู่ที่คาบที่ควรเรียนต่อ
export function LessonsMapPage() {
  const state = useAsync(async () => {
    const [units, sessions, medals] = await Promise.all([fetchUnits(), fetchSessionList(), fetchMyMedals()])
    return { units, sessions: [...sessions].sort((a, b) => a.session_no - b.session_no), medals: new Map(medals.map((m) => [m.session_no, m])) }
  }, [])
  const { student, isPreview } = useViewer()
  useLive(state.reload, isPreview ? null : (student?.id ?? null))
  const units = new Map(state.data?.units.map((u) => [u.id, u]))
  const next = state.data ? nextSession(state.data.sessions) : undefined

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <h1 className="text-[1.45rem] leading-tight text-ink sm:text-[2.1rem]">บทเรียน</h1>
      {state.status === 'loading' && <LoadingBlock />}
      {state.status === 'error' && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.status === 'success' && (
        <div className="space-y-8">
          {groupByUnit(state.data.sessions, (s) => s.unit_id).map((g) => {
            const unit: UnitRow | undefined = g.key ? units.get(String(g.key)) : undefined
            return (
              <UnitSection
                key={`${g.key}-${g.items[0]?.session_no}`}
                label={unit ? `หน่วยที่ ${unit.no}` : 'คาบพิเศษ'}
                title={unit?.title}
                done={g.items.filter((s) => pctOf(s) === 100).length}
                total={g.items.length}
              >
                {g.items.map((s) => {
                  const pct = pctOf(s)
                  const isNext = next?.session_no === s.session_no
                  return (
                    <SessionCard
                      key={s.session_no}
                      no={s.session_no}
                      title={s.title}
                      to={s.is_unlocked ? `/sessions/${s.session_no}` : null}
                      pct={pct}
                      isNext={isNext}
                      medal={state.data.medals.get(s.session_no)}
                      tone="bg-m3-50 text-m3-700"
                      meta={
                        !s.is_unlocked ? 'รอครูเปิดในชั่วโมงเรียน' : pct === 100 ? 'เรียนครบทุกขั้น' : `${isNext ? 'เรียนต่อคาบนี้ · ' : ''}ทำแล้ว ${Math.min(s.completed_steps.length, s.total_steps)}/${s.total_steps} ขั้น`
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
