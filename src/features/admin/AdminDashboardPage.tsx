import { useLive } from '@/lib/useLive'
import { useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/useAsync'
import { buildGradebook, fetchSettings, policyFromSettings } from '@/features/assignments/gradebookData'
import { BookOpenCheck, ClipboardCheck, LayoutGrid, NotebookPen, PenLine, Unlock, Users, Wifi } from 'lucide-react'
import { DashHero, KpiCard, Panel, RoomCard, SessionProgress, type RoomSummary, type SessionRow } from '@/components/dashboard/TeacherDash'
import { fetchGradebookSource } from './adminAssignmentsApi'
import { fetchAdminSessions } from './adminLessonsApi'
import { averageByClassroom, mostMissed, type ClassroomAverage } from './dashboardData'

const ONLINE_WINDOW_MIN = 10
const BAR = '#7c3aed' // brand-600 (ผ่านการตรวจ contrast กับพื้นหลัง)

async function fetchDashboard() {
  const since = new Date(Date.now() - ONLINE_WINDOW_MIN * 60_000).toISOString()
  const [source, settings, online, attempts, questions, plan] = await Promise.all([
    fetchGradebookSource(),
    fetchSettings(),
    supabase.from('sessions').select('student_id').eq('role', 'student').gte('last_seen_at', since),
    supabase.from('exam_attempts').select('*').not('submitted_at', 'is', null),
    supabase.from('questions').select('*'),
    fetchAdminSessions(),
  ])
  if (online.error) throw online.error
  if (attempts.error) throw attempts.error
  if (questions.error) throw questions.error
  // นับเฉพาะนักเรียนวิชา ม.3 (source ถูกกรองตามวิชาแล้ว)
  const m3 = new Set(source.students.map((s) => s.id))
  const onlineCount = new Set(online.data.filter((s) => s.student_id && m3.has(s.student_id)).map((s) => s.student_id)).size
  return { source, settings, online: onlineCount, attempts: attempts.data, questions: questions.data, plan }
}

export function AdminDashboardPage() {
  const state = useAsync(fetchDashboard, [])
  useLive(state.reload, 'teacher')
  if (state.status === 'loading') return <LoadingBlock label="กำลังโหลดแดชบอร์ด…" />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  const { source, settings, online, attempts, questions, plan } = state.data

  const xp = new Map<string, number>()
  for (const e of source.xp) xp.set(e.student_id, (xp.get(e.student_id) ?? 0) + e.xp)
  const rows = buildGradebook(source.students, source.assignments, source.submissions, policyFromSettings(settings), xp, source.games)
  const averages = averageByClassroom(rows, new Map(source.classrooms.map((c) => [c.id, c.name])))
  const pendingWork = source.submissions.filter((s) => s.status === 'submitted').length
  const returned = source.submissions.filter((s) => s.status === 'returned').length
  const pendingShort = attempts.filter((a) => a.needs_review).length
  const missed = mostMissed(attempts, questions)

  // ห้อง: คาบล่าสุดที่เปิด + เข้าเรียน/ทำครบคาบนั้น + คะแนนเฉลี่ย + งานรอตรวจ
  const roomOfStudent = new Map(source.students.map((st) => [st.id, st.classroom_id]))
  const pendingByRoom = new Map<string, number>()
  for (const sub of source.submissions) {
    if (sub.status !== 'submitted') continue
    const rid = roomOfStudent.get(sub.student_id)
    if (rid) pendingByRoom.set(rid, (pendingByRoom.get(rid) ?? 0) + 1)
  }
  const avgByName = new Map(averages.map((a) => [a.classroom, a.average]))
  const isOpen = (no: number, rid: string) => plan.unlocks.some((u) => u.session_no === no && u.classroom_id === rid && u.is_unlocked)
  const rooms: RoomSummary[] = plan.classrooms.map((c) => {
    const reached = Math.max(0, ...plan.sessions.filter((s) => isOpen(s.session_no, c.id)).map((s) => s.session_no)) || null
    const key = `${reached}:${c.id}`
    return {
      id: c.id,
      name: c.name,
      students: plan.roomSize.get(c.id) ?? 0,
      reached,
      came: reached ? (plan.attended.get(key) ?? 0) : 0,
      finished: reached ? (plan.finished.get(key) ?? 0) : 0,
      average: avgByName.get(c.name) ?? null,
      pending: pendingByRoom.get(c.id) ?? 0,
      to: '/admin/progress',
      gradeTo: '/admin/assignments',
    }
  })
  const totalStudents = rooms.reduce((n, r) => n + r.students, 0)
  const unitName = new Map(plan.units.map((u) => [u.id, `หน่วยที่ ${u.no} · ${u.title}`]))
  const sessionRows: SessionRow[] = plan.sessions.map((s) => {
    const sum = (m: Map<string, number>) => plan.classrooms.reduce((n, c) => n + (m.get(`${s.session_no}:${c.id}`) ?? 0), 0)
    return {
      no: s.session_no,
      title: s.title,
      group: s.unit_id ? unitName.get(s.unit_id) : 'นอกหน่วย',
      openRooms: plan.classrooms.filter((c) => isOpen(s.session_no, c.id)).length,
      totalRooms: plan.classrooms.length,
      started: sum(plan.attended),
      finished: sum(plan.finished),
      students: totalStudents,
      special: /สอบกลางภาค|สอบปลายภาค/.test(s.title),
    }
  })
  const reachedMax = Math.max(0, ...rooms.map((r) => r.reached ?? 0))

  return (
    <div className="flex flex-col gap-5">
      <DashHero
        title="แดชบอร์ด ม.3"
        subtitle={`${rooms.length} ห้อง · นักเรียน ${source.students.length} คน · เรียนถึงคาบ ${reachedMax || '–'} จาก ${plan.sessions.length} คาบ`}
        actions={[
          { to: '/admin/sessions', label: 'เปิด/ปิดคาบ', icon: Unlock },
          { to: '/admin/assignments', label: 'ตรวจงาน', icon: ClipboardCheck, badge: pendingWork },
          { to: '/admin/exams', label: 'ชุดสอบ', icon: PenLine, badge: pendingShort },
          { to: '/admin/gradebook', label: 'สมุดคะแนน', icon: NotebookPen },
          { to: '/admin/progress', label: 'ความคืบหน้า', icon: LayoutGrid },
        ]}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon={Users} label="นักเรียน (ใช้งานอยู่)" value={source.students.length} hint={`${rooms.length} ห้อง`} tone="blue" />
        <KpiCard icon={Wifi} label={`ออนไลน์ ${ONLINE_WINDOW_MIN} นาทีล่าสุด`} value={online} tone="green" />
        <KpiCard
          icon={ClipboardCheck}
          label="งานรอตรวจ"
          value={pendingWork}
          hint={returned > 0 ? `ส่งคืนรอนักเรียนแก้ ${returned}` : 'ตรวจครบแล้ว'}
          tone="amber"
          to="/admin/assignments"
          alert={pendingWork > 0}
        />
        <KpiCard icon={BookOpenCheck} label="ข้อเขียนในข้อสอบรอตรวจ" value={pendingShort} tone="violet" to="/admin/exams" alert={pendingShort > 0} />
      </div>

      <Panel title="รายห้อง" hint="ถึงคาบไหน · คาบล่าสุดเข้าเรียน/ทำครบกี่คน · คะแนนรวมเฉลี่ย · งานรอตรวจ">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rooms.map((r) => (
            <RoomCard key={r.id} r={r} />
          ))}
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel
          title={`ความคืบหน้ารายคาบ (${plan.sessions.length} คาบ)`}
          hint="รวมทุกห้อง · เขียวเข้ม = ทำครบทุกขั้น · เขียวอ่อน = เข้าเรียนแล้ว · จาง = ยังไม่เปิดให้ห้องไหน"
          action={
            <Link to="/admin/sessions" className="text-sm font-semibold text-sky-700 hover:underline">
              จัดการคาบ
            </Link>
          }
        >
          <SessionProgress rows={sessionRows} />
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <AverageChart data={averages} />
          <Panel title="ข้อสอบที่นักเรียนตอบผิดมากที่สุด" hint="นับเฉพาะข้อที่มีคนตอบอย่างน้อย 3 คน — ควรทบทวนเนื้อหาหรือตรวจคำถาม/เฉลย">
            {missed.length === 0 ? (
              <EmptyBlock>ยังมีข้อมูลการสอบไม่พอ</EmptyBlock>
            ) : (
              <ol className="flex flex-col gap-2">
                {missed.map((m, i) => (
                  <li key={m.question.id} className="flex items-start gap-3 rounded-2xl bg-rose-50/60 p-3 text-sm">
                    <span className="font-display text-rose-700">{i + 1}.</span>
                    <span className="min-w-0 flex-1">{m.question.prompt}</span>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-slate-800">ถูก {Math.round(m.correctRate * 100)}%</span>
                      <span className="text-xs text-slate-500">ตอบ {m.answered} ครั้ง</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}

// คะแนนรวมเฉลี่ยรายห้อง: ชุดข้อมูลเดียว สีเดียว ไม่ต้องมีคำอธิบายสัญลักษณ์ (หัวข้อบอกแล้ว) + มุมมองตาราง
function AverageChart({ data }: { data: ClassroomAverage[] }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg text-brand-900">คะแนนรวมเฉลี่ยรายห้อง (จาก 100)</h2>
          <p className="text-xs text-slate-500">คิดจากทุกรายการคะแนนทั้งเทอม (รายการที่ยังไม่มีคะแนนนับเป็น 0)</p>
        </div>
        <button type="button" onClick={() => setAsTable(!asTable)} className="rounded-xl px-3 py-1 text-sm text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
          {asTable ? 'ดูเป็นกราฟ' : 'ดูเป็นตาราง'}
        </button>
      </div>
      {data.length === 0 ? (
        <EmptyBlock>ยังไม่มีนักเรียนในห้องเรียน</EmptyBlock>
      ) : asTable ? (
        <table className="w-full text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 font-medium">ห้อง</th>
              <th className="py-1 font-medium">นักเรียน</th>
              <th className="py-1 font-medium">คะแนนเฉลี่ย</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.classroom} className="border-t border-brand-50">
                <td className="py-1.5">{d.classroom}</td>
                <td className="py-1.5">{d.students}</td>
                <td className="py-1.5 font-display">{d.average}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-64" role="img" aria-label={`กราฟคะแนนเฉลี่ย: ${data.map((d) => `${d.classroom} ${d.average}`).join(', ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#ede9fe" />
              <XAxis dataKey="classroom" tickLine={false} axisLine={{ stroke: '#ddd6fe' }} tick={{ fill: '#475569', fontSize: 13 }} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: '#f5f3ff' }}
                content={({ active, payload }) => {
                  const d = active ? (payload?.[0]?.payload as ClassroomAverage | undefined) : undefined
                  return d ? (
                    <div className="rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-brand-100">
                      <p className="font-display text-slate-800">{d.classroom}</p>
                      <p className="text-slate-600">
                        เฉลี่ย {d.average} คะแนน · {d.students} คน
                      </p>
                    </div>
                  ) : null
                }}
              />
              <Bar dataKey="average" fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={48}>
                <LabelList dataKey="average" position="top" fill="#334155" fontSize={12} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}
