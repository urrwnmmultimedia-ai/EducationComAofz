import { useLive } from '@/lib/useLive'
import { Link } from 'react-router'
import { Activity, ClipboardCheck, KeyRound, LayoutGrid, NotebookPen, PenLine, Unlock, Users } from 'lucide-react'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { DashHero, KpiCard, Panel, RoomCard, SessionProgress, type RoomSummary, type SessionRow } from '@/components/dashboard/TeacherDash'
import { course } from '@/content/course'
import { useAsync } from '@/lib/useAsync'
import { CATEGORIES, CATEGORY_LABEL, fetchGradebook, fetchOverview, fetchUnlocks } from './dbqAdminApi'

// ภาพรวม DB Quest: หัวหน้า + ทางลัด · ตัวเลขสำคัญ · รายห้อง · ความคืบหน้ารายคาบ (ตามหน่วย) · คะแนนเฉลี่ยรายหมวด
export function DbqAdminHome() {
  const res = useAsync(() => Promise.all([fetchOverview(), fetchUnlocks(), fetchGradebook(null)]), [])
  useLive(res.reload, 'teacher')
  if (res.status === 'loading') return <LoadingBlock />
  if (res.status === 'error') return <ErrorBlock message={res.error} onRetry={res.reload} />
  const [o, unlocks, gb] = res.data
  const students = o.classrooms.reduce((s, c) => s + c.students, 0)
  const active = o.classrooms.reduce((s, c) => s + c.active_7d, 0)
  const single = o.classrooms.length === 1
  const bySession = new Map(o.sessions.map((s) => [s.session_no, s]))

  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)
  const rooms: RoomSummary[] = o.classrooms.map((c) => {
    const opened = unlocks.find((u) => u.classroom_id === c.id)?.unlocked ?? []
    const reached = opened.length ? Math.max(...opened) : null
    // ข้อมูลรายคาบของ overview รวมทุกห้อง: ใช้ได้ตรงเมื่อมีห้องเดียว
    const s = reached != null && single ? bySession.get(reached) : undefined
    return {
      id: c.id,
      name: c.name,
      students: c.students,
      reached,
      came: s ? s.started : null,
      finished: s ? s.completed : null,
      note: `เข้าเรียน 7 วัน ${c.active_7d} คน`,
      average: avg(gb.rows.filter((r) => r.classroom_id === c.id).map((r) => r.scores.total)),
      pending: c.pending_grading,
      to: `/db/admin/students?room=${c.id}`,
      gradeTo: '/db/admin/grading',
    }
  })
  const reachedMax = Math.max(0, ...rooms.map((r) => r.reached ?? 0))

  const unitTitle = new Map(course.units.map((u) => [u.no, `หน่วย ${u.no} · ${u.title}`]))
  const unitOf = new Map(course.sessions.map((s) => [s.no, s.unit]))
  const sessionRows: SessionRow[] = o.sessions.map((s) => {
    const u = unitOf.get(s.session_no)
    return {
      no: s.session_no,
      title: s.title,
      group: u != null ? unitTitle.get(u) : 'คาบพิเศษ',
      openRooms: unlocks.filter((r) => r.unlocked.includes(s.session_no)).length,
      totalRooms: unlocks.length,
      started: s.started,
      finished: s.completed,
      students,
      special: s.kind !== 'lesson',
    }
  })

  // คะแนนเฉลี่ยรายหมวด (ทุกห้อง): ได้เฉลี่ย / น้ำหนักของหมวด
  const cats = CATEGORIES.filter((c) => Number(gb.weights[c] ?? 0) > 0).map((c) => {
    const pts = gb.rows.map((r) => r.scores.categories[c]?.points).filter((x): x is number => x != null)
    return { key: c, label: CATEGORY_LABEL[c], weight: Number(gb.weights[c] ?? 0), avg: avg(pts), entered: pts.length }
  })
  const totalAvg = avg(gb.rows.map((r) => r.scores.total))

  return (
    <div className="flex flex-col gap-5">
      <DashHero
        tone="dq"
        title="ภาพรวม ม.5"
        subtitle={`${o.classrooms.length} ห้อง · นักเรียน ${students} คน · เรียนถึงคาบ ${reachedMax || '–'} จาก ${o.sessions.length} คาบ`}
        actions={[
          { to: '/db/admin/unlock', label: 'ปลดล็อกคาบ', icon: Unlock },
          { to: '/db/admin/grading', label: 'ตรวจงาน', icon: ClipboardCheck, badge: o.pending_grading },
          { to: '/db/admin/exams', label: 'กรอกคะแนนสอบ', icon: PenLine },
          { to: '/db/admin/gradebook', label: 'สมุดคะแนน', icon: NotebookPen },
          { to: '/db/admin/answer-keys', label: 'เฉลย', icon: KeyRound },
        ]}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon={Users} label="นักเรียนทั้งหมด" value={students} hint={`${o.classrooms.length} ห้อง`} tone="blue" />
        <KpiCard icon={Activity} label="เข้าเรียนใน 7 วันล่าสุด" value={active} hint={students ? `${Math.round((100 * active) / students)}% ของทั้งหมด` : undefined} tone="green" />
        <KpiCard
          icon={ClipboardCheck}
          label="งานรอตรวจ"
          value={o.pending_grading}
          hint={o.pending_grading > 0 ? 'กดเพื่อไปตรวจ' : 'ตรวจครบแล้ว'}
          tone="amber"
          to="/db/admin/grading"
          alert={o.pending_grading > 0}
        />
        <KpiCard icon={LayoutGrid} label="คะแนนรวมเฉลี่ย" value={totalAvg ?? '–'} hint="จาก 100 (ที่ยังไม่ทำ = 0)" tone="violet" to="/db/admin/gradebook" />
      </div>

      {rooms.length === 0 ? (
        <Panel title="รายห้อง">
          <p className="text-slate-500">ยังไม่มีห้อง ม.5 — เพิ่มห้องที่เมนู "ห้องเรียน"</p>
        </Panel>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Panel title="รายห้อง" hint="ถึงคาบไหน · คาบล่าสุดเข้าเรียน/ทำครบ · คะแนนเฉลี่ย · งานรอตรวจ">
            <div className={`grid gap-3 ${rooms.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {rooms.map((r) => (
                <RoomCard key={r.id} r={r} />
              ))}
            </div>
          </Panel>
          <Panel
            title="คะแนนเฉลี่ยรายหมวด"
            hint="ทุกห้องรวมกัน · แถบ = ได้เฉลี่ยเทียบกับน้ำหนักของหมวด · หมวดที่ครูกรอกเองยังไม่มีคะแนน = –"
            action={
              <Link to="/db/admin/gradebook" className="text-sm font-semibold text-sky-700 hover:underline">
                สมุดคะแนน
              </Link>
            }
          >
            <ul className="space-y-2.5">
              {cats.map((c) => {
                const pct = c.avg == null || c.weight <= 0 ? 0 : Math.min(100, (100 * c.avg) / c.weight)
                return (
                  <li key={c.key} className="grid grid-cols-[minmax(0,8rem)_1fr_5rem] items-center gap-3 text-sm">
                    <span className="break-words text-slate-600">{c.label}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                      <span className="block h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="text-right tabular-nums">
                      <b className="font-display text-slate-900">{c.avg ?? '–'}</b>
                      <span className="text-slate-400">/{c.weight}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </Panel>
        </div>
      )}

      <Panel
        title={`ความคืบหน้ารายคาบ (${o.sessions.length} คาบ)`}
        hint="รวมทุกห้อง · เขียวเข้ม = ทำครบทุกขั้น · เขียวอ่อน = เริ่มแล้ว · ★ = คาบสอบ/โครงงาน · จาง = ยังไม่เปิดให้ห้องไหน"
        action={
          <Link to="/db/admin/unlock" className="text-sm font-semibold text-sky-700 hover:underline">
            ปลดล็อกคาบ
          </Link>
        }
      >
        <div className="grid gap-x-8 lg:grid-cols-2">
          <SessionProgress rows={sessionRows.slice(0, Math.ceil(sessionRows.length / 2))} />
          <SessionProgress rows={sessionRows.slice(Math.ceil(sessionRows.length / 2))} />
        </div>
      </Panel>
    </div>
  )
}
