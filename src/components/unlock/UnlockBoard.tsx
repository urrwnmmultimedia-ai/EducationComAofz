import { Fragment, useState, type ReactNode } from 'react'
import { Lock, LockOpen } from 'lucide-react'


export interface UnlockRoomInfo {
  id: string
  name: string
  students: number
}

export interface UnlockSession {
  no: number
  title: string
  group: string // หัวหน่วย
  alwaysOpen?: boolean // เปิดตลอด กดปิดไม่ได้
}

const ALL = '__all__'

// สถานะคาบของห้อง: ปิด · เปิดแล้วรอเข้า (ยังไม่มีใครเข้าเรียน) · เปิดแล้วมีคนเข้า
type State = 'closed' | 'waiting' | 'active'
const WAITING = 'border-2 border-dashed border-sky-400 bg-sky-50 text-sky-800'

// หน้า "บทเรียน / เปิดคาบ" ชุดเดียวของครูทั้งสองวิชา: เลือกห้อง → หนึ่งคาบต่อหนึ่งการ์ด กดเปิด/ปิดได้ทันที
export function UnlockBoard({
  rooms,
  sessions,
  isOpen,
  attended,
  onSet,
  actions,
}: {
  rooms: UnlockRoomInfo[]
  sessions: UnlockSession[]
  isOpen: (sessionNo: number, roomId: string) => boolean
  // จำนวนนักเรียนในห้องที่เข้าเรียนคาบนั้นแล้ว (ไม่มีข้อมูล = ไม่แสดง)
  attended?: (sessionNo: number, roomId: string) => number
  onSet: (sessionNo: number, open: boolean, roomId: string | null) => Promise<void>
  actions?: (session: UnlockSession, index: number, run: (job: () => Promise<void>) => void, busy: boolean) => ReactNode
}) {
  const [picked, setPicked] = useState(ALL)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // มีห้องเดียว: ไม่ต้องมีตัวเลือก "ทุกห้อง"
  const one = rooms.length === 1 ? rooms[0] : rooms.find((r) => r.id === picked)
  const open = (s: UnlockSession, roomId: string) => !!s.alwaysOpen || isOpen(s.no, roomId)
  // ไม่มีข้อมูลคนเข้าเรียน = ถือว่าเปิดเฉย ๆ (ไม่เดาว่ารอเข้า)
  const stateOf = (s: UnlockSession, roomId: string): State => (!open(s, roomId) ? 'closed' : attended && attended(s.no, roomId) === 0 ? 'waiting' : 'active')
  const reached = (roomId: string) => Math.max(0, ...sessions.filter((s) => open(s, roomId)).map((s) => s.no))

  const run = async (key: string, job: () => Promise<void>) => {
    if (busy) return
    setBusy(key)
    setError(null)
    try {
      await job()
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setBusy(null)
    }
  }
  const set = (s: UnlockSession, on: boolean, roomId: string | null) => void run(`${s.no}:${roomId ?? 'all'}`, () => onSet(s.no, on, roomId))

  return (
    <div className="flex flex-col gap-3">
      {rooms.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="เลือกห้องเรียน">
          {[{ id: ALL, name: 'ทุกห้อง' }, ...rooms].map((r) => {
            const on = (one?.id ?? ALL) === r.id
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(r.id)}
                className={`tq-press min-h-11 rounded-2xl px-3.5 text-sm font-semibold ${on ? 'bg-action text-white shadow' : 'bg-white text-ink ring-1 ring-line'}`}
              >
                {r.name}
              </button>
            )
          })}
        </div>
      )}
      {one && (
        <p className="text-sm text-ink-2">
          {one.name} · {one.students} คน · {reached(one.id) ? `เปิดถึงคาบ ${reached(one.id)}` : 'ยังไม่เปิดคาบ'}
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
        <span>
          <span className="mr-1 inline-block size-3 rounded bg-emerald-500 align-middle" aria-hidden />
          เปิดแล้ว มีคนเข้าเรียน
        </span>
        {attended && (
          <span>
            <span className="mr-1 inline-block size-3 rounded border-2 border-dashed border-sky-400 bg-sky-50 align-middle" aria-hidden />
            เปิดแล้ว ยังไม่มีคนเข้า
          </span>
        )}
        <span>
          <span className="mr-1 inline-block size-3 rounded bg-surface align-middle ring-1 ring-line" aria-hidden />
          ปิดอยู่
        </span>
      </p>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-rose-700">{error}</p>}

      <ul className="flex flex-col gap-2">
        {sessions.map((s, i) => {
          const n = rooms.filter((r) => open(s, r.id)).length
          const isOn = one ? open(s, one.id) : n > 0
          const everyRoom = rooms.length > 0 && n === rooms.length
          const filled = one ? isOn : everyRoom
          const came = one && attended ? attended(s.no, one.id) : null
          const waitingRooms = rooms.filter((r) => stateOf(s, r.id) === 'waiting').length
          // ทุกห้องที่เปิดยังไม่มีใครเข้าเลย = การ์ดแสดงสถานะรอเข้า
          const waiting = one ? stateOf(s, one.id) === 'waiting' : n > 0 && waitingRooms === n
          return (
            <Fragment key={s.no}>
              {s.group !== sessions[i - 1]?.group && <li className="pt-2 text-sm font-bold text-ink">{s.group}</li>}
              <li className={`rounded-2xl bg-white p-3 shadow-sm ring-1 ${waiting ? 'ring-sky-300' : isOn ? 'ring-action/40' : 'ring-line'}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl font-display ${waiting ? WAITING : isOn ? 'bg-action text-white' : 'bg-surface text-ink-2'}`}>{s.no}</span>
                  <div className="min-w-40 flex-1">
                    <p className="break-words font-semibold leading-snug text-ink">{s.title}</p>
                    <p className={`text-xs ${waiting || (!one && waitingRooms > 0) ? 'font-semibold text-sky-700' : 'text-ink-2'}`}>
                      {s.alwaysOpen && 'คาบแรกเปิดตลอด · '}
                      {one
                        ? !isOn
                          ? 'ยังปิดอยู่'
                          : came == null
                            ? 'เปิดอยู่'
                            : came > 0
                              ? `เข้าเรียนแล้ว ${came}/${one.students} คน`
                              : '⏳ เปิดแล้ว ยังไม่มีคนเข้าเรียน'
                        : `เปิด ${n}/${rooms.length} ห้อง${waitingRooms > 0 ? ` · ⏳ ยังไม่มีคนเข้า ${waitingRooms} ห้อง` : ''}`}
                    </p>
                  </div>
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
                    {actions?.(s, i, (job) => void run(`${s.no}:act`, job), busy !== null)}
                    {!s.alwaysOpen && (
                      <button
                        type="button"
                        disabled={busy !== null || rooms.length === 0}
                        onClick={() => set(s, !filled, one?.id ?? null)}
                        className={`tq-press inline-flex min-h-11 min-w-32 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold disabled:opacity-50 ${
                          one && waiting ? WAITING : filled ? 'bg-emerald-600 text-white' : 'bg-white text-action-strong ring-2 ring-line'
                        }`}
                      >
                        {filled ? <LockOpen className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                        {busy === `${s.no}:${one?.id ?? 'all'}` ? 'กำลังบันทึก…' : one ? (waiting ? 'เปิดอยู่ · รอเข้า' : isOn ? 'เปิดอยู่' : 'เปิดคาบ') : everyRoom ? 'ปิดทุกห้อง' : 'เปิดทุกห้อง'}
                      </button>
                    )}
                  </div>
                </div>
                {/* ทุกห้อง: แตะชื่อห้องเพื่อเปิด/ปิดเฉพาะห้องนั้น */}
                {!one && !s.alwaysOpen && (
                  <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1.5">
                    {rooms.map((r) => {
                      const on = open(s, r.id)
                      const count = attended?.(s.no, r.id)
                      const state = stateOf(s, r.id)
                      return (
                        <li key={r.id}>
                          <button
                            type="button"
                            disabled={busy !== null}
                            aria-pressed={on}
                            aria-label={`${r.name} คาบ ${s.no}: ${state === 'waiting' ? 'เปิดแล้ว ยังไม่มีคนเข้า กดเพื่อปิด' : on ? 'เปิดอยู่ กดเพื่อปิด' : 'ปิดอยู่ กดเพื่อเปิด'}`}
                            onClick={() => set(s, !on, r.id)}
                            className={`tq-press flex min-h-11 w-full flex-col items-center justify-center rounded-xl text-xs font-semibold leading-tight disabled:opacity-60 ${
                              state === 'waiting' ? WAITING : on ? 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-400' : 'bg-surface text-ink-2'
                            }`}
                          >
                            <span>
                              {state === 'waiting' ? '⏳ ' : on ? '✓ ' : ''}
                              {r.name}
                            </span>
                            {on && count != null && (
                              <span className="text-[10px] font-normal">
                                {state === 'waiting' ? 'รอเข้า' : `เข้า ${count}/${r.students}`}
                              </span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            </Fragment>
          )
        })}
      </ul>
    </div>
  )
}
