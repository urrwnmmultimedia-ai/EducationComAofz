import { useLive } from '@/lib/useLive'
import { useState } from 'react'
import { FeedbackChips, ScoreQuickPicks } from '@/components/QuickGrade'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { course } from '@/content/course'
import { useAsync } from '@/lib/useAsync'
import { btn, displayName, formatDateTime, input, PageHeader, panel, RoomSelect } from './adminUi'
import { GradingBoard } from '@/components/GradingBoard'
import { buildBoard, type Board } from '@/lib/gradingBoard'
import { AnswerKeyPanel } from '@/components/AnswerKeyPanel'
import { fetchAnswerKeys, fetchGradebook, fetchSubmissions, gradeSubmission, returnSubmission, type Gradebook, type Submission } from './dbqAdminApi'
import { parseScoreInput } from './gradebookModel'
import { TableWorksheetView } from '../lesson/TableWorksheet'
import { parseSheet } from '../lesson/tableSheetModel'

type Status = 'pending' | 'graded' | 'returned' | 'all'

// เฉลยรายคาบ (จุดที่มักผิด/คำอธิบาย) โหลดครั้งเดียวต่อคาบ ใช้ร่วมทุกการ์ด
const keyCache = new Map<number, ReturnType<typeof fetchAnswerKeys>>()
const keysOf = (n: number) => {
  let p = keyCache.get(n)
  if (!p) {
    p = fetchAnswerKeys(n).catch(() => [])
    keyCache.set(n, p)
  }
  return p
}

// ตรวจใบงาน: เห็นเกณฑ์ (rubric) + คำตอบตัวอย่าง ให้คะแนน + คอมเมนต์ ยกเลิกการตรวจได้
// ส่งคืนให้แก้: ต้องเขียนคอมเมนต์ นักเรียนแก้แล้วส่งใหม่ = กลับมาอยู่ใน "รอตรวจ"
export function DbqAdminGrading() {
  const [status, setStatus] = useState<Status>('pending')
  const [room, setRoom] = useState<string | null>(null)
  const [session, setSession] = useState<number | null>(null)
  const res = useAsync(
    () => fetchSubmissions({ status, ...(room ? { classroom_id: room } : {}), ...(session ? { session_no: session } : {}) }),
    [status, room, session],
  )
  // ตารางสถานะการตรวจ งาน × ห้อง: กดช่อง = กรองรายการด้านล่างเป็นห้อง/คาบนั้น
  const boardRes = useAsync(() => fetchGradebook(null).then(boardOf), [])
  const reloadAll = () => {
    res.reload()
    boardRes.reload()
  }
  useLive(reloadAll, 'teacher')

  return (
    <div className="space-y-4">
      <PageHeader title="ตรวจงาน">
        <select className={input} aria-label="สถานะ" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          <option value="pending">รอตรวจ</option>
          <option value="graded">ตรวจแล้ว</option>
          <option value="returned">ส่งคืนแล้ว (รอนักเรียนแก้)</option>
          <option value="all">ทั้งหมด</option>
        </select>
        <RoomSelect value={room} onChange={setRoom} />
        <select className={input} aria-label="คาบ" value={session ?? ''} onChange={(e) => setSession(e.target.value ? Number(e.target.value) : null)}>
          <option value="">ทุกคาบ</option>
          {course.sessions.map((s) => (
            <option key={s.no} value={s.no}>
              คาบ {s.no}
            </option>
          ))}
        </select>
      </PageHeader>
      {boardRes.status === 'success' && (
        <section className="space-y-2">
          <h2 className="font-display text-lg text-dq-900">สถานะการตรวจรายห้อง</h2>
          <GradingBoard
            board={boardRes.data}
            onPick={(id, roomId, c) => {
              const a = boardRes.data.rows.find((r) => r.assignment.id === id)?.assignment
              setRoom(roomId)
              setSession(a?.session_no ?? null)
              setStatus(c.state === 'returned' ? 'returned' : c.state === 'pending' ? 'pending' : 'all')
            }}
          />
        </section>
      )}
      {boardRes.status === 'error' && <ErrorBlock message={boardRes.error} onRetry={boardRes.reload} />}
      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      {res.status === 'success' && status === 'pending' && res.data.length > 0 && (
        <p className="text-sm text-slate-600">
          รอตรวจ <span className="font-display text-dq-700">{res.data.length}</span> ชิ้น · กดคะแนนลัดหรือพิมพ์คะแนนแล้วกด Enter ชิ้นที่ตรวจแล้วจะหายจากรายการ
        </p>
      )}
      {res.status === 'success' &&
        (res.data.length === 0 ? (
          <p className={`${panel} text-slate-500`}>
            {status === 'pending' ? 'ไม่มีงานรอตรวจ' : status === 'returned' ? 'ไม่มีงานที่ส่งคืนแล้วรอนักเรียนแก้' : 'ไม่มีงานตามเงื่อนไขนี้'}
          </p>
        ) : (
          <ul className="space-y-3">
            {res.data.map((s) => (
              <li key={s.id}>
                <GradeCard sub={s} onSaved={reloadAll} />
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}

// สมุดคะแนน → ตารางสถานะ (นักเรียนที่ยังเรียนอยู่เท่านั้น ห้องเรียงตามสมุดคะแนน)
export function boardOf(gb: Gradebook): Board {
  const active = gb.rows.filter((r) => r.is_active)
  const rooms = new Map<string, string>()
  for (const r of active) if (r.classroom_id && !rooms.has(r.classroom_id)) rooms.set(r.classroom_id, r.classroom_name ?? '-')
  return buildBoard({
    assignments: gb.assignments,
    rooms: [...rooms].map(([id, name]) => ({ id, name })),
    students: active.map((r) => ({ room_id: r.classroom_id, work: Object.fromEntries(Object.entries(r.work).map(([k, w]) => [k, w.status])) })),
  })
}

function GradeCard({ sub, onSaved }: { sub: Submission; onSaved: () => void }) {
  const [score, setScore] = useState(sub.score == null ? '' : String(sub.score))
  const [feedback, setFeedback] = useState(sub.feedback ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sessionNo = sub.assignment.session_no
  const keys = useAsync(() => (sessionNo ? keysOf(sessionNo) : Promise.resolve([])), [sessionNo])
  const keyItem = keys.status === 'success' ? keys.data.find((k) => k.item_id === sub.assignment.item_id) : undefined
  const max = sub.assignment.max_score
  // ใบงานแบบตาราง (เช่น คาบ 2) ส่งมาเป็น JSON — แสดงเป็นตาราง
  const sheet = parseSheet(sub.content.text)

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await job()
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }
  const save = (value: number | null) => run(() => gradeSubmission(sub.id, value, feedback))
  const onReturn = () => {
    if (!feedback.trim()) {
      setError('เขียนคอมเมนต์บอกนักเรียนก่อนว่าต้องแก้ตรงไหน แล้วกดส่งคืนอีกครั้ง')
      return
    }
    void run(() => returnSubmission(sub.id, feedback))
  }
  const onSave = (text: string = score) => {
    const parsed = parseScoreInput(text, max)
    if (!parsed.ok || parsed.value == null) {
      setError(`กรอกคะแนน 0–${max}`)
      return
    }
    void save(parsed.value)
  }

  return (
    <article className={`${panel} space-y-3`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-display text-dq-900">
            {displayName(sub.student)} <span className="text-sm text-slate-500">· {sub.student.classroom_name} เลขที่ {sub.student.number ?? '-'}</span>
          </p>
          <p className="text-sm text-slate-500">
            คาบ {sub.assignment.session_no} · {sub.assignment.title} · ส่ง {formatDateTime(sub.submitted_at)}
          </p>
        </div>
        {sub.graded_at && <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-800">ตรวจแล้ว {sub.score}/{max}</span>}
        {sub.returned_at && (
          <span className="rounded-full bg-orange-100 px-3 py-1 text-sm text-orange-900">↩ ส่งคืนแล้ว {formatDateTime(sub.returned_at)} · รอนักเรียนแก้</span>
        )}
      </header>
      {/* งานนักเรียน (ซ้าย) เทียบกับเฉลย (ขวา) ก่อนให้คะแนน */}
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-slate-500">งานของนักเรียน</p>
          <div className="whitespace-pre-wrap rounded-xl bg-dq-50 p-3">
            {sheet ? <TableWorksheetView sheet={sheet} /> : sub.content.text || <span className="text-slate-400">(ไม่มีข้อความ)</span>}
          </div>
        </div>
        <div className="min-w-0">
          <AnswerKeyPanel
            rubric={sub.rubric}
            sampleText={sub.sample}
            note={[keyItem?.explanation, keyItem?.teacher_notes].filter(Boolean).join(' · ') || null}
          />
        </div>
      </div>

      <div className="space-y-2">
        <ScoreQuickPicks max={max} value={score} disabled={busy} onPick={(v) => setScore(String(v))} />
        <FeedbackChips value={feedback} disabled={busy} onChange={setFeedback} />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="block text-slate-500">คะแนน (เต็ม {max})</span>
          <input
            className={`${input} w-24`}
            inputMode="decimal"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onSave()
              }
            }}
          />
        </label>
        <label className="min-w-48 flex-1 text-sm">
          <span className="block text-slate-500">คอมเมนต์ถึงนักเรียน (ส่งคืนต้องเขียนว่าแก้ตรงไหน)</span>
          <input className={`${input} w-full`} maxLength={2000} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        </label>
        <button type="button" className={btn.primary} disabled={busy} onClick={() => onSave()}>
          {busy ? 'กำลังบันทึก…' : sub.graded_at ? 'แก้คะแนน' : 'บันทึกคะแนน'}
        </button>
        {!sub.graded_at && (
          <button type="button" className={btn.secondary} disabled={busy} onClick={() => onSave(String(max))}>
            ✓ ให้เต็ม {max}
          </button>
        )}
        {!sub.returned_at && (
          <button type="button" className={btn.secondary} disabled={busy} onClick={onReturn} title="ล้างคะแนน นักเรียนเห็นคอมเมนต์แล้วแก้ส่งใหม่ได้">
            ↩ ส่งคืนให้แก้
          </button>
        )}
        {sub.graded_at && (
          <button type="button" className={btn.danger} disabled={busy} onClick={() => void save(null)} title="นักเรียนจะแก้แล้วส่งใหม่ได้">
            ยกเลิกการตรวจ
          </button>
        )}
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
    </article>
  )
}
