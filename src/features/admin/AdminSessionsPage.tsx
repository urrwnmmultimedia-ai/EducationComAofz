import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { useAsync } from '@/lib/useAsync'
import { fetchAdminSessions, setSessionUnlock, swapSessions } from './adminLessonsApi'

const ALL = '__all__'

export function AdminSessionsPage() {
  const state = useAsync(fetchAdminSessions, [])
  const [roomId, setRoomId] = useState<string>(ALL)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (state.status === 'loading') return <LoadingBlock />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  const { sessions, classrooms, unlocks, units, attended, roomSize } = state.data

  const isUnlocked = (sessionNo: number, classroomId: string) =>
    unlocks.some((u) => u.session_no === sessionNo && u.classroom_id === classroomId && u.is_unlocked)

  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return
    setBusy(key)
    setError(null)
    try {
      await fn()
      state.reload()
    } catch {
      setError('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setBusy(null)
    }
  }

  const all = roomId === ALL
  const rooms = all ? classrooms : classrooms.filter((c) => c.id === roomId)
  const openCount = (sessionNo: number) => classrooms.filter((c) => isUnlocked(sessionNo, c.id)).length
  // คาบที่เปิดล่าสุดของแต่ละห้อง (บอกที่หัวคอลัมน์ว่าห้องนั้นเรียนถึงไหน)
  const reached = (rid: string) => Math.max(0, ...sessions.filter((s) => isUnlocked(s.session_no, rid)).map((s) => s.session_no))
  const unitOf = new Map(units.map((u) => [u.id, u]))
  // จำนวนคอลัมน์จริง (colSpan เกินจริงทำให้ table-fixed แบ่งความกว้างให้คอลัมน์ผี จนคอลัมน์ห้องแคบเหลือไม่กี่ px)
  const colCount = 3 + rooms.length + (all && classrooms.length > 1 ? 1 : 0)

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl text-brand-900">บทเรียน / คาบเรียน</h1>
        <p className="text-sm text-slate-500">ปลดล็อกคาบให้แต่ละห้อง สลับลำดับ และแก้ไขเนื้อหา</p>
      </div>

      {/* เลือกห้อง: ปุ่มแบบแถบ เห็นทุกห้องในแถวเดียว */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="เลือกห้องเรียน">
        {[{ id: ALL, name: 'ทุกห้อง' }, ...classrooms].map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={roomId === c.id}
            onClick={() => setRoomId(c.id)}
            className={`tq-press rounded-full px-4 py-1.5 font-display text-sm transition ${
              roomId === c.id ? 'bg-brand-600 text-white shadow' : 'bg-white text-brand-800 ring-1 ring-brand-100 hover:bg-brand-50'
            }`}
          >
            {c.name}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <span className="grid size-5 place-items-center rounded-full bg-mint-500 text-[10px] text-white">✓</span> เปิดแล้ว มีนักเรียนเข้าเรียน
          </span>
          <span className="flex items-center gap-1">
            <span className="grid size-5 place-items-center rounded-full border-2 border-dashed border-sky-400 bg-sky-50 text-[10px] text-sky-600">⏳</span> เปิดแล้ว ยังไม่มีใครเข้า
          </span>
          <span className="flex items-center gap-1">
            <span className="grid size-5 place-items-center rounded-full bg-slate-100 text-[10px]">🔒</span> ยังปิด
          </span>
        </span>
      </div>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-rose-700">{error}</p>}
      {classrooms.length === 0 && (
        <EmptyBlock>
          ยังไม่มีห้องเรียน — <Link to="/admin/classrooms" className="underline">เพิ่มห้องเรียน</Link>
        </EmptyBlock>
      )}

      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-brand-100">
        {/* table-fixed: คอลัมน์ห้องกว้างเท่ากัน เรื่องได้ที่เหลือ พอดีกรอบไม่ต้องเลื่อน */}
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-brand-50 text-slate-600">
            <tr>
              <th className="w-12 px-2 py-2 text-center font-medium">คาบ</th>
              {/* เรื่องกว้างตายตัวเป็นสัดส่วน ไม่ถูกคอลัมน์ห้องบีบจนหาย */}
              <th className={`${all ? 'w-[30%]' : 'w-[45%]'} px-2 py-2 font-medium`}>เรื่อง</th>
              {rooms.map((r) => (
                <th key={r.id} className="px-0.5 py-2 text-center text-xs font-medium sm:text-sm">
                  <span className="block font-display text-brand-800">{r.name}</span>
                  <span className="block text-[10px] font-normal text-slate-500">{reached(r.id) ? `ถึงคาบ ${reached(r.id)}` : 'ยังไม่เปิด'}</span>
                </th>
              ))}
              {all && classrooms.length > 1 && <th className="w-[10%] px-1 py-2 text-center font-medium">ทุกห้อง</th>}
              <th className="w-[12%] px-1 py-2 text-center font-medium">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s, i) => {
              const prev = sessions[i - 1]
              const next = sessions[i + 1]
              const n = openCount(s.session_no)
              const allOpen = classrooms.length > 0 && n === classrooms.length
              const unit = s.unit_id ? unitOf.get(s.unit_id) : undefined
              const newUnit = s.unit_id !== prev?.unit_id
              return (
                <Fragment key={s.id}>
                  {newUnit && (
                    <tr className="border-t-2 border-brand-100 bg-brand-50/60">
                      <td colSpan={colCount} className="px-3 py-1.5 font-display text-brand-800">
                        {unit ? `📘 หน่วย ${unit.no} · ${unit.title}` : '📎 นอกหน่วย'}
                      </td>
                    </tr>
                  )}
                  <tr className="border-t border-brand-50 hover:bg-brand-50/30">
                    <td className="px-2 py-2 text-center">
                      <span className="inline-grid size-8 place-items-center rounded-full bg-brand-100 font-display text-brand-700">{s.session_no}</span>
                    </td>
                    <td className="px-2 py-2">
                      <span className="line-clamp-2 leading-snug text-slate-800">{s.title}</span>
                                    </td>
                    {rooms.map((r) => {
                      const open = isUnlocked(s.session_no, r.id)
                      const key = `${s.session_no}:${r.id}`
                      const toggle = () => void run(key, () => setSessionUnlock(s.session_no, !open, r.id))
                      return (
                        <td key={r.id} className="px-1 py-2 text-center">
                          {all ? (
                            <DotToggle
                              open={open}
                              came={attended.get(key) ?? 0}
                              size={roomSize.get(r.id) ?? 0}
                              loading={busy === key}
                              disabled={busy !== null}
                              label={`${r.name} คาบ ${s.session_no}`}
                              onToggle={toggle}
                            />
                          ) : (
                            <>
                              <UnlockToggle open={open} loading={busy === key} disabled={busy !== null} onToggle={toggle} />
                              {open && (
                                <span className={`mt-0.5 block text-xs ${(attended.get(key) ?? 0) > 0 ? 'text-mint-500' : 'text-sky-600'}`}>
                                  {(attended.get(key) ?? 0) > 0 ? `✓ เข้าเรียนแล้ว ${attended.get(key)}/${roomSize.get(r.id) ?? 0} คน` : '⏳ ยังไม่มีนักเรียนเข้า'}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                      )
                    })}
                    {all && classrooms.length > 1 && (
                      <td className="px-1 py-2 text-center">
                        <span className={`block text-xs ${allOpen ? 'font-semibold text-mint-500' : 'text-slate-500'}`}>
                          เปิด {n}/{classrooms.length}
                        </span>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void run(`${s.session_no}:all`, () => setSessionUnlock(s.session_no, !allOpen, null))}
                          className="mt-0.5 rounded-lg px-2 py-0.5 text-xs font-display text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 disabled:opacity-40"
                        >
                          {busy === `${s.session_no}:all` ? '…' : allOpen ? 'ปิดทุกห้อง' : 'เปิดทุกห้อง'}
                        </button>
                      </td>
                    )}
                    <td className="px-1 py-2">
                      <div className="flex flex-wrap items-center justify-center gap-0.5">
                        <IconButton
                          label="เลื่อนขึ้น"
                          disabled={!prev || busy !== null}
                          onClick={() => prev && void run(`swap:${s.session_no}`, () => swapSessions(prev.session_no, s.session_no))}
                        >
                          ↑
                        </IconButton>
                        <IconButton
                          label="เลื่อนลง"
                          disabled={!next || busy !== null}
                          onClick={() => next && void run(`swap:${s.session_no}`, () => swapSessions(s.session_no, next.session_no))}
                        >
                          ↓
                        </IconButton>
                        <Link
                          to={`/admin/sessions/${s.session_no}`}
                          title="แก้ไขเนื้อหา"
                          aria-label={`แก้ไขคาบ ${s.session_no}`}
                          className="grid size-8 place-items-center rounded-lg hover:bg-brand-100"
                        >
                          ✏️
                        </Link>
                        <Link
                          to={`/sessions/${s.session_no}`}
                          title="ดูตัวอย่างแบบนักเรียน"
                          aria-label={`ดูตัวอย่างคาบ ${s.session_no}`}
                          className="grid size-8 place-items-center rounded-lg hover:bg-brand-100"
                        >
                          👁️
                        </Link>
                      </div>
                    </td>
                  </tr>
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">กดวงกลมเพื่อเปิด/ปิดคาบให้ห้องนั้น · ↑ ↓ สลับลำดับคาบ · ✏️ แก้ไขเนื้อหา · 👁️ ดูตัวอย่างแบบนักเรียน</p>
    </div>
  )
}

// โหมดทุกห้อง: วงกลมเล็ก กดสลับเปิด/ปิด
//   เปิด + มีนักเรียนเข้าเรียนแล้ว = เขียว ✓ (ใต้วงกลมบอกจำนวนคนที่เข้า)
//   เปิด + ยังไม่มีใครเข้า       = ขอบประฟ้า ⏳ "รอเข้า"
//   ปิด                          = เทา 🔒
function DotToggle({
  open,
  came,
  size,
  loading,
  disabled,
  label,
  onToggle,
}: {
  open: boolean
  came: number
  size: number
  loading: boolean
  disabled: boolean
  label: string
  onToggle: () => void
}) {
  const state = !open ? 'closed' : came > 0 ? 'active' : 'waiting'
  const desc = state === 'active' ? `เปิดแล้ว เข้าเรียน ${came}/${size} คน` : state === 'waiting' ? 'เปิดแล้ว ยังไม่มีนักเรียนเข้า' : 'ปิดอยู่'
  return (
    <span className="inline-flex flex-col items-center">
      <button
        type="button"
        aria-pressed={open}
        aria-label={`${label}: ${desc} กดเพื่อ${open ? 'ปิด' : 'เปิด'}`}
        title={`${desc} (กดเพื่อ${open ? 'ปิด' : 'เปิด'})`}
        disabled={disabled}
        onClick={onToggle}
        className={`tq-press inline-grid size-9 place-items-center rounded-full text-sm transition disabled:opacity-60 ${
          state === 'active'
            ? 'bg-mint-500 text-white shadow-[0_3px_0_#0f6e47] hover:brightness-105'
            : state === 'waiting'
              ? 'border-2 border-dashed border-sky-400 bg-sky-50 text-sky-600 hover:bg-sky-100'
              : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
        }`}
      >
        {loading ? '…' : state === 'active' ? '✓' : state === 'waiting' ? '⏳' : '🔒'}
      </button>
      {state !== 'closed' && (
        <span className={`mt-0.5 text-[10px] leading-none ${state === 'active' ? 'text-mint-500' : 'text-sky-600'}`}>
          {state === 'active' ? `${came}/${size}` : 'รอเข้า'}
        </span>
      )}
    </span>
  )
}

function UnlockToggle({ open, loading, disabled, onToggle }: { open: boolean; loading: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <Button
      variant={open ? 'primary' : 'secondary'}
      className="mx-auto min-h-9 w-full max-w-40 px-2 py-1 text-sm"
      loading={loading}
      loadingText="…"
      disabled={disabled}
      onClick={onToggle}
      aria-pressed={open}
    >
      {open ? '🔓 เปิดอยู่' : '🔒 ปิด'}
    </Button>
  )
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-brand-100 disabled:opacity-30"
    >
      {children}
    </button>
  )
}
