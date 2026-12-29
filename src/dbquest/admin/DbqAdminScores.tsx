import { useLive } from '@/lib/useLive'
import { useState } from 'react'
import { Link } from 'react-router'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { downloadWorkbook } from '@/features/admin/exportExcel'
import { useAsync } from '@/lib/useAsync'
import { btn, displayName, input, PageHeader, panel, RoomSelect, useRooms } from './adminUi'
import { BonusCell, ClassSummary, RoomChips, SummaryTable, ViewTabs, type SummaryRow } from '@/components/gradebook/GradebookKit'
import { computeGrade, formatGrade } from '@/lib/grade'
import {
  CATEGORIES,
  CATEGORY_LABEL,
  fetchGradebook,
  MANUAL_CATEGORIES,
  setManualScore,
  type Gradebook,
  type GradebookRow,
  type ManualCategory,
} from './dbqAdminApi'
import { buildGradebookSheet, gradeOf, manualMax, parseScoreInput } from './gradebookModel'

// สมุดคะแนน: งานทุกชิ้น + คะแนนทุกหมวดตามน้ำหนัก + เกรด + ส่งออก Excel
export function DbqAdminGradebook() {
  const [room, setRoom] = useState<string | null>(null)
  const res = useAsync(() => fetchGradebook(room), [room])
  useLive(res.reload, 'teacher')
  const [exporting, setExporting] = useState(false)
  const [view, setView] = useState<'summary' | 'detail'>('summary')
  const rooms = useRooms()

  const onExport = async (gb: Gradebook) => {
    setExporting(true)
    try {
      await downloadWorkbook(`DB-Quest-คะแนน-${new Date().toISOString().slice(0, 10)}.xlsx`, [
        { name: 'สมุดคะแนน', rows: buildGradebookSheet(gb), colWidths: [8, 6, 10, 26, 10] },
      ])
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="สมุดคะแนน ม.5">
        <Link to="/db/admin/exams" className={btn.secondary}>
          กรอกคะแนนสอบ/อื่น ๆ
        </Link>
        {res.status === 'success' && (
          <button type="button" className={btn.primary} disabled={exporting} onClick={() => void onExport(res.data)}>
            {exporting ? 'กำลังสร้างไฟล์…' : 'ส่งออก Excel'}
          </button>
        )}
      </PageHeader>
      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RoomChips
          allLabel="ทุกห้อง"
          rooms={(rooms.status === 'success' ? rooms.data : []).map((r) => ({ id: r.classroom_id, name: r.name, count: r.students }))}
          value={room}
          onChange={setRoom}
        />
        <ViewTabs
          value={view}
          onChange={setView}
          tabs={[
            { id: 'summary', label: '📊 สรุปรายคน' },
            { id: 'detail', label: '📋 คะแนนรายชิ้น' },
          ]}
        />
      </div>
      {res.status === 'success' && (view === 'summary' ? <SummaryView gb={res.data} /> : <GradebookTable gb={res.data} />)}
    </div>
  )
}

// มุมมองสรุป: ภาพรวมห้อง + รายคน (แถบรายหมวด · รวม · เกรด · แนวโน้ม)
function SummaryView({ gb }: { gb: Gradebook }) {
  const shownCats = CATEGORIES.filter((c) => Number(gb.weights[c] ?? 0) > 0)
  if (gb.rows.length === 0) return <p className={`${panel} text-slate-500`}>ยังไม่มีนักเรียน</p>
  // แนวโน้ม = so_far (เฉพาะคาบที่เปิดให้ห้องแล้ว · ตัวเดียวกับวิวัฒนาการ) ฐานข้อมูลเก่าไม่มี = current_pct
  const trendOf = (r: GradebookRow) => r.scores.so_far ?? r.scores.current_pct
  const rows: SummaryRow[] = gb.rows.map((r) => ({
    id: r.id,
    number: r.number,
    name: displayName(r),
    sub: r.classroom_name ?? undefined,
    to: `/db/admin/students/${r.id}`,
    cats: shownCats.map((c) => ({ key: c, label: CATEGORY_LABEL[c], points: r.scores.categories[c]?.points ?? null, weight: Number(gb.weights[c] ?? 0) })),
    bonus: r.scores.bonus,
    total: r.scores.total,
    grade: gradeOf(r.scores),
    trend: trendOf(r),
    trendGrade: trendOf(r) == null ? null : formatGrade(computeGrade(trendOf(r)!)),
    pending: Object.values(r.work).filter((w) => w.status === 'submitted').length,
  }))
  return (
    <div className="space-y-4">
      <ClassSummary rows={rows} />
      <SummaryTable
        rows={rows}
        cats={shownCats.map((c) => ({ key: c, label: CATEGORY_LABEL[c], weight: Number(gb.weights[c] ?? 0) }))}
        footnote={
          <>
            แถบ = คะแนนที่ได้เทียบกับเต็มของหมวด · แนวโน้ม = ทำได้กี่ % ของคาบที่เปิดแล้ว (ถ้าทำแบบนี้ทั้งเทอม) · ใบงาน เกม กิจกรรมในคาบ แบ่งคาบละส่วนเท่ากัน (ยังไม่ทำ = 0) ·
            หมวดที่ครูกรอกเองยังไม่กรอก = – (ยังไม่นับ)
          </>
        }
      />
    </div>
  )
}

function WorkCellView({ cell, max }: { cell: GradebookRow['work'][string] | undefined; max: number }) {
  if (!cell || cell.status === 'missing') return <span className="text-slate-300">–</span>
  if (cell.status === 'returned')
    return (
      <Link to="/db/admin/grading" className="rounded bg-orange-100 px-1.5 text-xs text-orange-900">
        ส่งคืนแก้
      </Link>
    )
  if (cell.status === 'submitted')
    return (
      <Link to="/db/admin/grading" className="rounded bg-amber-100 px-1.5 text-xs text-amber-900">
        รอตรวจ
      </Link>
    )
  return <span className={cell.score != null && cell.score < max / 2 ? 'text-rose-600' : ''}>{cell.score}</span>
}

function GradebookTable({ gb }: { gb: Gradebook }) {
  // หมวดที่น้ำหนัก 0 ไม่นับเกรด ไม่ต้องแสดง (เช่น เข้าเรียน หลังย้ายน้ำหนักไปกิจกรรมในคาบ)
  const shownCats = CATEGORIES.filter((c) => Number(gb.weights[c] ?? 0) > 0)
  if (gb.rows.length === 0) return <p className={`${panel} text-slate-500`}>ยังไม่มีนักเรียน</p>
  return (
    <div className={`${panel} overflow-x-auto p-0`}>
      {/* table-fixed + ความกว้างขั้นต่ำต่อคอลัมน์: เกินจอแล้วเลื่อนแนวนอน ชื่อค้างซ้าย */}
      <table
        style={{ minWidth: `${17 + (gb.assignments.length + gb.quizzes.length + shownCats.length) * 3.5}rem` }} className="w-full table-fixed text-left text-xs sm:text-sm">
        <colgroup>
          <col className="w-28 sm:w-40" />
          {gb.assignments.map((a) => (
            <col key={a.id} />
          ))}
          {gb.quizzes.map((q) => (
            <col key={`q${q.session_no}`} />
          ))}
          {shownCats.map((c) => (
            <col key={c} />
          ))}
          <col />
          <col />
        </colgroup>
        <thead className="bg-dq-50 text-slate-600">
          <tr className="text-[11px]">
            <th className="sticky left-0 z-10 bg-dq-50" />
            {gb.assignments.length > 0 && (
              <th colSpan={gb.assignments.length} className="border-x border-white bg-sky-100 px-1 py-1 text-center font-semibold text-sky-800">
                ใบงานรายคาบ (คะแนนดิบ)
              </th>
            )}
            {gb.quizzes.length > 0 && (
              <th colSpan={gb.quizzes.length} className="border-x border-white bg-amber-100 px-1 py-1 text-center font-semibold text-amber-800">
                สอบท้ายคาบ
              </th>
            )}
            <th colSpan={shownCats.length + 2} className="bg-dq-100 px-1 py-1 text-center font-semibold text-dq-900">
              สรุปตามน้ำหนัก
            </th>
          </tr>
          <tr>
            <th className="sticky left-0 z-10 bg-dq-50 px-2 py-2">นักเรียน</th>
            {gb.assignments.map((a) => (
              <th key={a.id} className="px-0.5 py-2 text-center font-normal" title={a.title}>
                คาบ {a.session_no}
                <span className="block text-xs text-slate-400">เต็ม {a.max_score}</span>
              </th>
            ))}
            {gb.quizzes.map((q) => (
              <th key={`q${q.session_no}`} className="px-0.5 py-2 text-center font-normal" title={`สอบท้ายคาบ ${q.session_no}`}>
                📝 สอบ {q.session_no}
                <span className="block text-xs text-slate-400">เต็ม {q.max_score}</span>
              </th>
            ))}
            {shownCats.map((c) => (
              <th key={c} className="border-l border-dq-100 px-0.5 py-2 text-center font-normal">
                {CATEGORY_LABEL[c]}
                <span className="block text-xs text-slate-400">{gb.weights[c] ?? 0}</span>
              </th>
            ))}
            <th className="border-l border-dq-100 px-0.5 py-2 text-center" title="คะแนนพิเศษรูปประจำตัว +3 (รวมในคะแนนรวมแล้ว)">
              พิเศษ
            </th>
            <th className="px-0.5 py-2 text-center">รวม</th>
            <th className="px-0.5 py-2 text-center">เกรด</th>
          </tr>
        </thead>
        <tbody>
          {gb.rows.map((r) => (
            <tr key={r.id} className="border-t border-dq-50 even:bg-slate-50/50 hover:bg-sky-50/40">
              <td className="sticky left-0 z-10 bg-white px-2 py-2">
                <Link to={`/db/admin/students/${r.id}`} className="text-dq-700 hover:underline">
                  {r.number ?? '-'}. {displayName(r)}
                </Link>
                <span className="block text-xs text-slate-400">{r.classroom_name}</span>
              </td>
              {gb.assignments.map((a) => (
                <td key={a.id} className="px-0.5 text-center">
                  <WorkCellView cell={r.work[a.id]} max={a.max_score} />
                </td>
              ))}
              {gb.quizzes.map((q) => {
                const res = r.quiz[String(q.session_no)]
                return (
                  <td key={`q${q.session_no}`} className="px-0.5 text-center">
                    {res ? (
                      <span className="font-display text-dq-900">{res.score}</span>
                    ) : (
                      <span className="text-slate-300" title="ยังไม่สอบ">
                        –
                      </span>
                    )}
                  </td>
                )
              })}
              {shownCats.map((c) => {
                const s = r.scores.categories[c]
                return (
                  <td key={c} className="border-l border-dq-50 px-0.5 text-center">
                    {s?.points == null ? <span className="text-slate-300">–</span> : s.points}
                  </td>
                )
              })}
              <td className="border-l border-dq-50 px-0.5 text-center text-xs">
                <BonusCell bonus={r.scores.bonus} />
              </td>
              <td className="px-0.5 text-center font-display text-dq-900">{r.scores.total}</td>
              <td className="px-0.5 text-center font-display">{gradeOf(r.scores)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-3 py-2 text-xs text-slate-500">
        ใบงาน เกม และกิจกรรมในคาบ (อุ่นเครื่อง/บทเรียน/ฝึก/ปิดคาบ ที่ทำครบ) แบ่งคะแนนเป็นรายคาบ (17 คาบเนื้อหา คาบละส่วนเท่ากัน) · ยังไม่ส่ง/ยังไม่เล่นคิดเป็น 0 · เกมใช้คะแนนดีที่สุด ·
        หมวดที่ยังไม่กรอก ("–") ยังไม่นับ
      </p>
    </div>
  )
}

// กรอกคะแนนหมวดที่ระบบเก็บเองไม่ได้: ทดสอบท้ายหน่วย โครงงาน เข้าเรียน กลางภาค ปลายภาค
export function DbqAdminManualScores() {
  const [room, setRoom] = useState<string | null>(null)
  const [category, setCategory] = useState<ManualCategory>('midterm')
  const res = useAsync(() => fetchGradebook(room), [room])

  return (
    <div className="space-y-4">
      <PageHeader title="กรอกคะแนนสอบ/อื่น ๆ">
        <select className={input} aria-label="หมวดคะแนน" value={category} onChange={(e) => setCategory(e.target.value as ManualCategory)}>
          {MANUAL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <RoomSelect value={room} onChange={setRoom} />
        <Link to="/db/admin/gradebook" className={btn.secondary}>
          ดูสมุดคะแนน
        </Link>
      </PageHeader>
      <p className="text-slate-600">กรอกคะแนนดิบตามคะแนนเต็มที่ตั้ง ระบบแปลงเป็นสัดส่วนตามน้ำหนักให้เอง ลบตัวเลขออก = ยังไม่มีคะแนน บันทึกทันทีเมื่อออกจากช่อง</p>
      {res.status === 'loading' && <LoadingBlock />}
      {res.status === 'error' && <ErrorBlock message={res.error} onRetry={res.reload} />}
      {res.status === 'success' && <ManualTable key={`${room}:${category}`} gb={res.data} category={category} onSaved={res.reload} />}
    </div>
  )
}

type CellState = 'saving' | 'saved' | 'error'

function ManualTable({ gb, category, onSaved }: { gb: Gradebook; category: ManualCategory; onSaved: () => void }) {
  const [max, setMax] = useState(String(manualMax(gb, category)))
  const [cells, setCells] = useState<Record<string, CellState>>({})
  const maxNum = Number(max)
  const maxOk = Number.isFinite(maxNum) && maxNum > 0

  const save = async (r: GradebookRow, text: string) => {
    const current = r.manual[category]
    const parsed = parseScoreInput(text, maxNum)
    if (!maxOk || !parsed.ok) {
      setCells((c) => ({ ...c, [r.id]: 'error' }))
      return
    }
    if (parsed.value === (current?.score ?? null) && (parsed.value == null || current?.max === maxNum)) return
    setCells((c) => ({ ...c, [r.id]: 'saving' }))
    try {
      await setManualScore(r.id, category, parsed.value, maxNum)
      setCells((c) => ({ ...c, [r.id]: 'saved' }))
    } catch {
      setCells((c) => ({ ...c, [r.id]: 'error' }))
    }
  }

  if (gb.rows.length === 0) return <p className={`${panel} text-slate-500`}>ยังไม่มีนักเรียน</p>
  return (
    <div className={`${panel} space-y-3`}>
      <label className="flex items-center gap-2 text-sm">
        <span>คะแนนเต็ม</span>
        <input className={`${input} w-24`} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} aria-invalid={!maxOk} />
        <span className="text-slate-500">→ คิดเป็น {gb.weights[category] ?? 0} คะแนนในวิชา</span>
      </label>
      <table className="w-full text-left text-sm">
        <thead className="text-slate-500">
          <tr>
            <th className="py-2">นักเรียน</th>
            <th className="w-32">คะแนน</th>
            <th className="w-24" />
          </tr>
        </thead>
        <tbody>
          {gb.rows.map((r) => {
            const st = cells[r.id]
            return (
              <tr key={r.id} className="border-t border-dq-50">
                <td className="py-1.5">
                  {r.classroom_name} · {r.number ?? '-'}. {displayName(r)}
                </td>
                <td>
                  <input
                    className={`${input} w-28 ${st === 'error' ? 'border-rose-400' : ''}`}
                    inputMode="decimal"
                    aria-label={`คะแนน ${r.name}`}
                    defaultValue={r.manual[category]?.score ?? ''}
                    onBlur={(e) => void save(r, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                </td>
                <td className="text-xs">
                  {st === 'saving' && <span className="text-slate-500">กำลังบันทึก…</span>}
                  {st === 'saved' && <span className="text-emerald-700">✓ บันทึกแล้ว</span>}
                  {st === 'error' && <span className="text-rose-600">0–{maxOk ? maxNum : '?'}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <button type="button" className={btn.secondary} onClick={onSaved}>
        โหลดคะแนนล่าสุด
      </button>
    </div>
  )
}
