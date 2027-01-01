import { useLive } from '@/lib/useLive'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { reportEvo } from '@/components/evolution/evoRace'
import { ArrowRight, Bell, BookOpen, ChevronDown, ChevronRight, CircleCheck, ClipboardList, FileCheck, Flag, Gamepad2, PencilLine, Target } from 'lucide-react'
import { useAuth } from '@/app/AuthContext'
import { SubjectEmblem } from '@/components/illustrations/SubjectEmblem'
import { SessionBadge } from '@/components/home/SessionBadge'
import { LessonsButton } from '@/components/home/LessonsButton'
import { ErrorBlock, LoadingBlock, ProgressBar } from '@/components/StatusViews'
import { course } from '@/content/course'
import { useAsync } from '@/lib/useAsync'
import { fetchMap, type MapItem } from '../lesson/dbqLessonApi'
import { StepPreview } from '@/components/StepJourney'
import { EvolutionSlot } from '@/components/evolution/ScoreEvolutionCard'
import { EvolutionCard } from '../EvolutionCard'
import { unitIcon } from '../unitIcons'
import { countMedals } from '@/components/medals/Medals'
import { CATEGORIES, CATEGORY_LABEL, evoScore } from '../admin/dbqAdminApi'
import { gradeOf } from '../admin/gradebookModel'
import { CoursePath, type PathItem } from '@/components/home/CoursePath'
import { ScoreSummaryCard } from '@/components/home/ScoreSummaryCard'
import { fetchMyScores } from './dbqStudentApi'

// คาบปัจจุบัน = คาบที่ครูปลดล็อกให้ห้องของนักเรียนล่าสุด (เหมือนหน้าแรก ม.3)
// ไม่มีเวลาปลดล็อก (ครูดูตัวอย่าง / ฐานข้อมูลเก่า): คาบเนื้อหาที่เปิดแล้วแต่ยังไม่ครบตัวแรก ถ้าครบหมด = คาบเปิดเลขสูงสุด
export function nextSession(map: MapItem[]): MapItem | undefined {
  const latest = map
    .filter((m) => m.open && m.unlocked_at)
    .sort((a, b) => Date.parse(b.unlocked_at!) - Date.parse(a.unlocked_at!) || b.session_no - a.session_no)[0]
  return latest ?? map.find((m) => m.open && m.kind === 'lesson' && (m.pct ?? 0) < 100) ?? [...map].reverse().find((m) => m.open)
}

// ความคืบหน้าทั้งวิชา (0–100): เฉลี่ยทุกคาบเนื้อหา รวมคาบที่ยังไม่เปิด (นับเป็น 0)
function courseProgress(map: MapItem[]): number {
  const lessons = map.filter((m) => m.kind === 'lesson')
  return lessons.length ? Math.round(lessons.reduce((s, m) => s + (m.pct ?? 0), 0) / lessons.length) : 0
}

// จุดบนเส้นทาง 20 คาบ: ครบ 100% = done · ทำไปบ้าง = doing · เปิดแล้วยังไม่เริ่ม = open · คาบสอบ/โครงงาน = ดาว
function pathItems(map: MapItem[]): PathItem[] {
  return [...map]
    .sort((a, b) => a.session_no - b.session_no)
    .map((m) => ({
      no: m.session_no,
      title: m.title,
      state: !m.open ? 'locked' : (m.pct ?? 0) >= 100 ? 'done' : (m.pct ?? 0) > 0 ? 'doing' : 'open',
      special: m.kind !== 'lesson',
      pct: m.pct ?? undefined,
      to: `/db/lesson/${m.session_no}`,
    }))
}

// 7 ขั้นในทุกคาบ (แสดงในการ์ดเรียนต่อ) — ตรงกับ steps ใน course.json
const DBQ_STEPS = [
  { label: 'เปิดคาบ', icon: Bell },
  { label: 'บทเรียน', icon: BookOpen },
  { label: 'ฝึก', icon: PencilLine },
  { label: 'เกม', icon: Gamepad2 },
  { label: 'ใบงาน', icon: ClipboardList },
  { label: 'สอบท้ายคาบ', icon: FileCheck },
  { label: 'ปิดคาบ', icon: Flag },
]

const row = 'tq-press flex items-center gap-3 rounded-2xl px-3 py-3 transition hover:bg-surface/70 dark:hover:bg-dq-800'
const card = 'tq-card dark:bg-dq-900 dark:ring-dq-800'

// หน้าหลัก DB Quest — ไวยากรณ์เดียวกับหน้าหลัก ม.3: การ์ดเรียนต่อ + เลเวล แล้วตามด้วยแถวงานค้าง/หน่วย
export function DbqHomePage() {
  const { identity } = useAuth()
  const res = useAsync(() => Promise.all([fetchMap(), fetchMyScores()]), [])
  useLive(res.reload, identity.role === 'student' ? (identity.student?.id ?? null) : null)
  // เก็บคะแนนวิวัฒนาการไว้ให้เพื่อนในห้องเทียบ (แข่งวิวัฒนาการ · ไม่ระบุชื่อ)
  const sid = identity.role === 'student' ? (identity.student?.id ?? null) : null
  const evo = res.status === 'success' && !res.data[1].preview ? evoScore(res.data[1].scores) : null
  useEffect(() => {
    if (sid && evo != null) void reportEvo(sid, evo)
  }, [sid, evo])

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">หน้าหลัก</h1>
      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      {res.status === 'success' && <Home map={res.data[0]} scores={res.data[1]} />}
    </div>
  )
}

function Home({ map, scores }: { map: MapItem[]; scores: Awaited<ReturnType<typeof fetchMyScores>> }) {
  const next = nextSession(map)
  // งานค้าง: ใบงานที่ครูส่งคืนให้แก้ขึ้นก่อน แล้วตามด้วยใบงานที่ยังไม่ส่ง
  const pending = scores.preview
    ? []
    : [...scores.assignments.filter((a) => a.open && a.status === 'returned'), ...scores.assignments.filter((a) => a.open && a.status === 'missing')]
  const byNo = new Map(map.map((m) => [m.session_no, m]))
  const nextUnit = next ? course.units.find((u) => u.no === next.unit_no) : undefined

  return (
    <>
      {/* minmax(0, …): คอลัมน์ไม่ถูกข้อความบรรทัดเดียวในการ์ดวิวัฒนาการดันจนล้นขวา */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {next ? (
          <div className="tq-stack mb-4 mt-1 flex min-w-0 flex-col lg:mb-6 lg:mt-2">
            <section className={`${card} tq-arrive relative flex flex-1 flex-col p-5 sm:p-7`}>
              {/* องค์ประกอบเดียวกับการ์ดเรียนต่อ ม.3: ตรา+หน่วย · ชื่อคาบ · แถบความคืบหน้า · ป้ายคาบ · ขั้น · ปุ่ม */}
              <div className="flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-3 flex items-center gap-3">
                    <SubjectEmblem course="db" className="size-12 shrink-0 sm:size-14" />
                    {nextUnit && (
                      <p className="min-w-0 text-sm font-semibold text-db-700 dark:text-db-200">
                        หน่วยที่ {nextUnit.no} · {nextUnit.title}
                      </p>
                    )}
                  </div>
                  <h2 className="text-[1.6rem] leading-[1.25] text-ink sm:text-[2rem] lg:text-[2.25rem] dark:text-white">{next.title}</h2>
                  <p className="mt-2 text-ink-2 dark:text-dq-300">
                    คาบที่ {next.session_no} · {next.pct ? 'เรียนต่อจากที่ค้างไว้' : 'ยังไม่ได้เริ่ม'}
                  </p>
                  <div className="mt-3 flex max-w-sm items-center gap-3">
                    <ProgressBar value={next.pct ?? 0} className="flex-1" />
                    <span className="text-sm font-semibold tabular-nums text-ink-2 dark:text-dq-300">{next.pct ?? 0}%</span>
                  </div>
                </div>
                <div className="hidden shrink-0 sm:block">
                  {/* แผนที่ ม.5 มีแค่ % ไม่มีจำนวนขั้นที่ทำแล้ว ป้ายจึงแสดง % */}
                  <SessionBadge no={next.session_no} pct={next.pct ?? 0} done={0} total={0} />
                </div>
              </div>
              <div className="mt-4">
                <StepPreview steps={DBQ_STEPS} />
              </div>
              <div className="mt-auto flex flex-wrap gap-3 pt-5">
                <Link
                  to={`/db/lesson/${next.session_no}`}
                  className="tq-press inline-flex min-h-12 items-center gap-2 rounded-2xl bg-action px-6 text-base font-semibold text-white shadow-action hover:-translate-y-px hover:bg-brand-600"
                >
                  เข้าห้องเรียน
                  <ArrowRight className="size-5" aria-hidden />
                </Link>
                <LessonsButton to="/db/map" />
              </div>
            </section>
          </div>
        ) : (
          <section className={`${card} p-6`}>
            <h2 className="text-2xl text-ink dark:text-white">ยังไม่มีคาบที่เปิด</h2>
            <p className="mt-2 text-ink-2 dark:text-dq-300">รอครูปลดล็อกในชั่วโมงเรียน</p>
          </section>
        )}

        <EvolutionSlot fit={!!next}>
          <EvolutionCard
            score={scores.preview ? 0 : evoScore(scores.scores)}
            compact
            info={{
              medals: countMedals(scores.preview ? [] : scores.medals),
              pending: pending.length,
              progressPct: courseProgress(map),
              nextDue: pending[0]
                ? { title: pending[0].title, to: '/db/assignments', when: pending[0].session_no ? `คาบ ${pending[0].session_no}` : 'ส่งได้เลย' }
                : null,
            }}
          />
        </EvolutionSlot>
      </div>

      <CoursePath items={pathItems(map)} current={next?.session_no} medals={scores.preview ? [] : scores.medals} dark />

      {/* items-start: การ์ดสูงเท่าเนื้อหาของตัวเอง ไม่ถูกยืดจนโล่ง */}
      {/* จอกว้าง: หน่วยอยู่ซ้าย งานค้าง+คะแนนซ้อนกันทางขวา · มือถือ/แท็บเล็ต: งานค้างมาก่อนหน่วย */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 md:grid-cols-2 lg:order-last lg:grid-cols-1">
          <section className={`${card} p-5 sm:p-6`}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg text-ink dark:text-white">งานค้าง</h2>
              <Link to="/db/assignments" className="text-sm font-semibold text-action-strong hover:underline dark:text-brand-300">
                ดูทั้งหมด
              </Link>
            </div>
            {pending.length === 0 ? (
              <p className="flex items-center gap-2 py-3 text-ink-2 dark:text-dq-300">
                <CircleCheck className="size-5 text-mint-500" aria-hidden /> ไม่มีงานค้าง เยี่ยมมาก
              </p>
            ) : (
              <ul className="-mx-3">
                {pending.slice(0, 5).map((a) => (
                  <li key={a.item_id}>
                    <Link to={`/db/lesson/${a.session_no}`} className={row}>
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-ink-2 dark:bg-dq-800 dark:text-dq-200">
                        <ClipboardList className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-semibold text-ink dark:text-white">{a.title}</span>
                        <span className="text-sm text-ink-2 dark:text-dq-300">
                          คาบ {a.session_no} ·{' '}
                          {a.status === 'returned' ? <span className="font-semibold text-orange-700 dark:text-orange-300">ครูส่งคืนให้แก้</span> : 'ยังไม่ส่ง'}
                        </span>
                      </span>
                      <ChevronRight className="size-5 text-slate-400" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ScoreSummaryCard
            dark
            total={scores.preview ? 0 : scores.scores.total}
            grade={scores.preview ? '–' : gradeOf(scores.scores)}
            note={scores.preview ? 'โหมดครู: ตัวอย่างหน้าตา ไม่มีคะแนนจริง' : `คิดจากคะแนนที่ได้ทั้งเทอม (ที่ยังไม่ทำ = 0)`}
            cats={CATEGORIES.map((c) => ({
              key: c,
              label: CATEGORY_LABEL[c],
              points: scores.preview ? null : (scores.scores.categories[c]?.points ?? null),
              weight: scores.preview ? 0 : (scores.scores.categories[c]?.weight ?? 0),
            }))}
            to="/db/me"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className={`${card} @container p-5 sm:p-6`}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg text-ink dark:text-white">หน่วยการเรียนรู้</h2>
              <Link to="/db/map" className="text-sm font-semibold text-action-strong hover:underline dark:text-brand-300">
                ดูทั้งหมด
              </Link>
            </div>
            <ul className="-mx-3 grid grid-cols-1 gap-x-4 @xl:grid-cols-2">
              {course.units.map((u) => {
                const lessons = course.sessions.filter((s) => s.unit === u.no && s.kind === 'lesson')
                const pct = Math.round(lessons.reduce((sum, s) => sum + (byNo.get(s.no)?.pct ?? 0), 0) / Math.max(1, lessons.length))
                const open = lessons.some((s) => byNo.get(s.no)?.open)
                const Icon = unitIcon(u.no)
                const first = lessons[0]
                const body = (
                  <>
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-xl ${open ? 'bg-db-50 text-db-700 dark:bg-db-700/30 dark:text-db-100' : 'bg-surface text-slate-400 dark:bg-dq-800'}`}
                    >
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-ink-2 dark:text-dq-300">หน่วย {u.no}</span>
                      <span className={`block font-semibold leading-snug ${open ? 'text-ink dark:text-white' : 'text-slate-500'}`}>
                        {u.title}
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <ProgressBar value={pct} className="h-1.5 flex-1" />
                        <span className="w-10 text-right text-xs tabular-nums text-ink-2 dark:text-dq-300">{pct}%</span>
                      </span>
                    </span>
                  </>
                )
                return (
                  <li key={u.no}>
                    {open && first ? (
                      <Link to={`/db/lesson/${first.no}`} className={row}>
                        {body}
                        <ChevronRight className="size-5 text-slate-400" aria-hidden />
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-3 py-3">{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>

        <details className={`${card} group p-5 sm:p-6`}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 text-lg font-semibold text-ink dark:text-white [&::-webkit-details-marker]:hidden">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-db-50 text-db-700 dark:bg-db-700/30 dark:text-db-100">
              <Target className="size-5" aria-hidden />
            </span>
            <span className="flex-1">เรียนจบแล้วเราจะทำอะไรได้</span>
            <span className="text-sm font-normal text-ink-2 dark:text-dq-300">{course.objectives.length} ข้อ</span>
            <ChevronDown className="size-5 shrink-0 text-ink-2 transition group-open:rotate-180 dark:text-dq-300" aria-hidden />
          </summary>
          <ol className="mt-4 space-y-2">
            {course.objectives.map((o) => (
              <li key={o.no} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-db-50 text-sm font-bold text-db-700 dark:bg-db-700/30 dark:text-db-100">
                  {o.no}
                </span>
                <span className="text-base leading-relaxed">{o.text}</span>
              </li>
            ))}
          </ol>
        </details>
        </div>
      </div>
    </>
  )
}
