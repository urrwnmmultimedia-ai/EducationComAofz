import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Eye, LogOut, Menu, X } from 'lucide-react'
import { BRAND, type CourseKey } from '@/app/brand'
import { useAuth } from '@/app/AuthContext'
import { PageStage } from '@/components/shell/PageStage'
import { Backdrop, CrestMedallion, type NavItem } from './Shell'
import { TeacherInbox } from './TeacherInbox'

const TABS: Record<CourseKey, [string, string][]> = {
  m3: [['/admin', 'ภาพรวม'], ['/admin/assignments', 'ตรวจงาน'], ['/admin/gradebook', 'คะแนน'], ['/admin/progress', 'นักเรียน']],
  db: [['/db/admin', 'ภาพรวม'], ['/db/admin/grading', 'ตรวจงาน'], ['/db/admin/gradebook', 'คะแนน'], ['/db/admin/students', 'นักเรียน']],
}

// กรอบหน้าครูที่ใช้ร่วมกันทั้งสองวิชา: แบรนด์ · สลับวิชา · เมนู · ดูหน้านักเรียน · ออก
export function AdminShell({ course, nav, previewTo, title }: { course: CourseKey; nav: NavItem[]; previewTo: string; title: string }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  // แถบล่างบนมือถือ: เมนูที่ใช้บ่อยระหว่างสอน ที่เหลืออยู่ใน "เมนู"
  const tabs = TABS[course].flatMap(([to, label]) => {
    const item = nav.find((n) => n.to === to)
    return item ? [{ ...item, label }] : []
  })

  // หน้าครูไม่โชว์แถบเลื่อน
  useEffect(() => {
    document.documentElement.classList.add('tq-no-scrollbar')
    return () => document.documentElement.classList.remove('tq-no-scrollbar')
  }, [])
  // เปลี่ยนหน้าแล้วปิดแผ่นเมนู
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => (e.key === 'Escape' ? setOpen(false) : undefined)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    const prev = document.title
    document.title = title
    return () => {
      document.title = prev
    }
  }, [title])

  const onLogout = async () => {
    setLeaving(true)
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
      <Backdrop variant="faint" />
      <aside className="tq-hide-scrollbar sticky top-0 z-30 border-b border-line bg-white md:bg-gradient-to-b md:from-white md:to-surface/60 shadow-[8px_0_30px_-22px_rgb(20_45_100/0.45)] md:h-dvh md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex items-center gap-2.5 px-4 py-2 md:pb-3 md:pt-4">
          <CrestMedallion className="size-10" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-bold tracking-tight text-ink">{BRAND.name}</p>
            <p className="text-xs text-ink-2">หน้าครู</p>
          </div>
          <div className="w-32 shrink-0 md:hidden">
            <CourseSwitch current={course} />
          </div>
        </div>

        <div className="hidden md:mx-3 md:mb-3 md:block">
          <CourseSwitch current={course} />
        </div>

        <nav className="hidden flex-col gap-1 px-3 md:flex" aria-label="เมนูครู">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `tq-press flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold ${
                  isActive
                    ? 'bg-white text-action-strong shadow-[inset_0_1px_0_rgb(255_255_255),0_1px_2px_rgb(20_45_100/0.1),0_6px_14px_-8px_rgb(20_45_100/0.4)] ring-1 ring-line [&>svg]:text-gold-500'
                    : 'text-ink-2 hover:bg-white/70 hover:text-ink'
                }`
              }
            >
              <Icon className="size-[18px] shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden flex-col gap-1 border-t border-line px-3 py-4 md:mt-4 md:flex">
          <Link to={previewTo} className="tq-press flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink-2 hover:bg-surface hover:text-ink">
            <Eye className="size-[18px]" aria-hidden /> ดูหน้านักเรียน
          </Link>
          <button
            type="button"
            onClick={() => void onLogout()}
            disabled={leaving}
            className="tq-press flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
          >
            <LogOut className="size-[18px]" aria-hidden /> {leaving ? 'กำลังออก…' : 'ออกจากระบบ'}
          </button>
        </div>
      </aside>
      {/* หน้าครูใช้ความกว้างเต็มจอ (px ไม่ใช่ rem เพราะรากฟอนต์เปลี่ยนตามจอ) ตารางจะได้พอดีไม่ต้องเลื่อน */}
      <main className="mx-auto w-full min-w-0 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 md:px-8 md:pb-20 md:pt-8">
        <PageStage calm>
          <Outlet />
        </PageStage>
      </main>
      <TeacherInbox course={course} />

      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="เมนูทั้งหมด">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="ปิดเมนู" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold text-ink">เมนูทั้งหมด</p>
              <button type="button" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface" aria-label="ปิด">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <nav className="grid grid-cols-3 gap-2" aria-label="เมนูครู">
              {nav.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `tq-press flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl p-2 text-center text-xs font-semibold ring-1 ${
                      isActive ? 'bg-action-soft text-action-strong ring-action/40' : 'bg-surface/60 text-ink ring-line'
                    }`
                  }
                >
                  <Icon className="size-6 shrink-0" aria-hidden />
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link to={previewTo} className="tq-press flex min-h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-ink ring-1 ring-line">
                <Eye className="size-4" aria-hidden /> ดูหน้านักเรียน
              </Link>
              <button
                type="button"
                onClick={() => void onLogout()}
                disabled={leaving}
                className="tq-press flex min-h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-rose-700 ring-1 ring-rose-200 disabled:opacity-50"
              >
                <LogOut className="size-4" aria-hidden /> {leaving ? 'กำลังออก…' : 'ออกจากระบบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="เมนูด่วน">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-action-strong' : 'text-ink-2'}`}
          >
            <span className="relative">
              <Icon className="size-6" aria-hidden />
              {label === 'ตรวจงาน' && <span id="tq-inbox-slot" className="absolute -right-4 -top-1.5" />}
            </span>
            {label}
          </NavLink>
        ))}
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-ink-2">
          <Menu className="size-6" aria-hidden />
          เมนู
        </button>
      </nav>
    </div>
  )
}

function CourseSwitch({ current }: { current: CourseKey }) {
  const item = (key: CourseKey, to: string, dot: string): ReactNode => (
    <Link
      to={to}
      aria-current={current === key ? 'page' : undefined}
      className={`tq-press flex flex-1 items-center justify-center gap-1.5 rounded-[14px] px-2 py-2 text-xs font-semibold ${
        current === key ? 'bg-white text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
      }`}
    >
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />
      {key === 'm3' ? 'ม.3' : 'ม.5'}
    </Link>
  )
  return (
    <div className="flex gap-1 rounded-2xl bg-surface p-1 ring-1 ring-line" role="group" aria-label="สลับวิชา">
      {item('m3', '/admin', 'bg-m3-500')}
      {item('db', '/db/admin', 'bg-db-500')}
    </div>
  )
}
