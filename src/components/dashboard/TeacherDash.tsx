import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight, type LucideIcon } from 'lucide-react'

// ชิ้นส่วนแดชบอร์ดครู (ใช้ทั้ง ม.3 และ ม.5): หัวหน้า + ทางลัด · การ์ดตัวเลข · การ์ดรายห้อง · ความคืบหน้ารายคาบ

const today = () => new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export interface QuickAction {
  to: string
  label: string
  icon: LucideIcon
  badge?: number
}

export function DashHero({ title, subtitle, actions, tone = 'brand' }: { title: string; subtitle: string; actions: QuickAction[]; tone?: 'brand' | 'dq' }) {
  const grad = tone === 'dq' ? 'from-dq-700 via-dq-600 to-sky-500' : 'from-brand-800 via-brand-600 to-sky-500'
  return (
    <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${grad} p-5 text-white shadow-lg sm:p-7`}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 right-24 size-44 rounded-full bg-white/10" />
      <p className="relative text-sm text-white/80">{today()}</p>
      <h1 className="relative mt-1 text-2xl text-white sm:text-3xl">{title}</h1>
      <p className="relative mt-1 text-white/85">{subtitle}</p>
      <div className="relative mt-5 flex flex-wrap gap-2">
        {actions.map(({ to, label, icon: Icon, badge }) => (
          <Link
            key={to}
            to={to}
            className="tq-press inline-flex min-h-10 items-center gap-2 rounded-2xl bg-white/15 px-3.5 text-sm font-semibold text-white ring-1 ring-white/30 backdrop-blur hover:bg-white/25"
          >
            <Icon className="size-4" aria-hidden />
            {label}
            {badge != null && badge > 0 && <span className="rounded-full bg-amber-400 px-2 text-xs font-bold text-amber-950">{badge}</span>}
          </Link>
        ))}
      </div>
    </section>
  )
}

const KPI_TONE = {
  blue: 'bg-sky-50 text-sky-700',
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  violet: 'bg-violet-50 text-violet-700',
  rose: 'bg-rose-50 text-rose-700',
}

export function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'blue',
  to,
  alert = false,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  hint?: string
  tone?: keyof typeof KPI_TONE
  to?: string
  alert?: boolean
}) {
  const body = (
    <>
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${KPI_TONE[tone]}`}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-slate-500">{label}</span>
        <span className={`block font-display text-2xl tabular-nums sm:text-3xl ${alert ? 'text-rose-600' : 'text-slate-900'}`}>{value}</span>
        {hint && <span className="block break-words text-xs text-slate-500">{hint}</span>}
      </span>
    </>
  )
  const cls = `flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ${alert ? 'ring-rose-200' : 'ring-slate-200'}`
  return to ? (
    <Link to={to} className={`${cls} transition hover:-translate-y-px hover:shadow`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function Panel({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg text-slate-900">{title}</h2>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export interface RoomSummary {
  id: string
  name: string
  students: number
  reached: number | null // คาบล่าสุดที่เปิดให้ห้องนี้
  came: number | null // เข้าเรียนคาบล่าสุดแล้วกี่คน (null = ไม่มีข้อมูลรายห้อง)
  finished: number | null // ทำครบทุกขั้นของคาบล่าสุดกี่คน
  note?: string // ข้อมูลเสริม เช่น เข้าเรียนใน 7 วัน
  average: number | null // คะแนนรวมเฉลี่ย
  pending: number // งานรอตรวจ
  to: string
  gradeTo: string
}

// การ์ดรายห้อง: ถึงคาบไหน · เข้าเรียนคาบล่าสุดกี่คน · คะแนนเฉลี่ย · งานรอตรวจ
export function RoomCard({ r }: { r: RoomSummary }) {
  const pct = r.students > 0 && r.came != null ? Math.round((100 * r.came) / r.students) : 0
  const fin = r.students > 0 && r.finished != null ? Math.round((100 * r.finished) / r.students) : 0
  return (
    <article className="flex flex-col rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl text-slate-900">{r.name}</h3>
          <p className="text-xs text-slate-500">
            {r.students} คน{r.note ? ` · ${r.note}` : ''}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.reached ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-500'}`}>
          {r.reached ? `ถึงคาบ ${r.reached}` : 'ยังไม่เปิดคาบ'}
        </span>
      </div>
      {r.reached != null && r.came != null && (
        <div className="mt-3">
          <div className="flex justify-between text-xs text-slate-600">
            <span>คาบ {r.reached}: เข้าแล้ว {r.came}/{r.students}</span>
            <span className="text-emerald-700">ครบ {r.finished}</span>
          </div>
          {/* แถบซ้อน: เขียวเข้ม = ทำครบ · เขียวอ่อน = เข้าแล้วยังไม่ครบ */}
          <span className="relative mt-1 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
            <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-200" style={{ width: `${pct}%` }} />
            <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-500" style={{ width: `${fin}%` }} />
          </span>
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-slate-50 py-2">
          <p className="text-[11px] text-slate-500">คะแนนเฉลี่ย</p>
          <p className="font-display text-lg tabular-nums text-slate-900">{r.average ?? '–'}</p>
        </div>
        <Link to={r.gradeTo} className={`rounded-xl py-2 transition hover:brightness-95 ${r.pending > 0 ? 'bg-sky-600 text-white' : 'bg-emerald-50 text-emerald-800'}`}>
          <p className={`text-[11px] ${r.pending > 0 ? 'text-white/85' : 'text-emerald-700'}`}>รอตรวจ</p>
          <p className="font-display text-lg tabular-nums">{r.pending > 0 ? r.pending : '✓'}</p>
        </Link>
      </div>
      <Link to={r.to} className="mt-3 inline-flex items-center justify-end text-sm font-semibold text-sky-700 hover:underline">
        ดูรายชื่อ <ChevronRight className="size-4" aria-hidden />
      </Link>
    </article>
  )
}

export interface SessionRow {
  no: number
  title: string
  group?: string // หัวหน่วย
  openRooms: number
  totalRooms: number
  started: number
  finished: number
  students: number
  special?: boolean
}

// ความคืบหน้ารายคาบ (ทุกห้องรวมกัน): เปิดแล้วกี่ห้อง · เข้าเรียน/ทำครบกี่คน
export function SessionProgress({ rows }: { rows: SessionRow[] }) {
  let last: string | undefined
  return (
    <ol className="space-y-1">
      {rows.map((s) => {
        const head = s.group && s.group !== last ? s.group : undefined
        last = s.group
        const started = s.students > 0 ? Math.round((100 * s.started) / s.students) : 0
        const fin = s.students > 0 ? Math.round((100 * s.finished) / s.students) : 0
        const open = s.openRooms > 0
        return (
          <li key={s.no}>
            {head && <p className="mb-1 mt-3 text-xs font-semibold text-slate-500 first:mt-0">{head}</p>}
            <div className={`grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl px-2 py-1.5 text-sm sm:grid-cols-[2.25rem_minmax(0,1fr)_10rem_6.5rem] ${open ? '' : 'opacity-60'}`}>
              <span className={`grid size-8 place-items-center rounded-lg font-display ${open ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-400'}`}>{s.no}</span>
              <span className="break-words" title={s.title}>
                {s.special && '★ '}
                {s.title}
              </span>
              <span className="relative hidden h-2 overflow-hidden rounded-full bg-slate-100 sm:block" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-200" style={{ width: `${started}%` }} />
                <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-500" style={{ width: `${fin}%` }} />
              </span>
              <span className="text-right text-xs tabular-nums text-slate-500">
                {!open ? `ยังไม่เปิด` : s.special ? `เปิด ${s.openRooms}/${s.totalRooms} ห้อง` : `ครบ ${s.finished} · เข้า ${s.started}`}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
