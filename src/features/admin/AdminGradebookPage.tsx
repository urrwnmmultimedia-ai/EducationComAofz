import { useLive } from '@/lib/useLive'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/Button'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import type { AppSettingsRow, AssignmentRow, StudentRow, SubmissionRow } from '@/lib/database.types'
import { formatGrade } from '@/lib/grade'
import { CATEGORY_LABELS } from '@/lib/scoring'
import { useAsync } from '@/lib/useAsync'
import { BonusCell, ClassSummary, RoomChips, SummaryTable, ViewTabs, type SummaryRow } from '@/components/gradebook/GradebookKit'
import { buildExportSheets, buildGradebook, fetchSettings, fullName, policyFromSettings, sortAssignments } from '@/features/assignments/gradebookData'
import { fetchGradebookSource, setScore, type GradebookSource } from './adminAssignmentsApi'
import { downloadWorkbook } from './exportExcel'

export function AdminGradebookPage() {
  const state = useAsync(async () => {
    const [source, settings] = await Promise.all([fetchGradebookSource(), fetchSettings()])
    return { source, settings }
  }, [])
  useLive(state.reload, 'teacher')
  if (state.status === 'loading') return <LoadingBlock label="กำลังโหลดสมุดคะแนน…" />
  if (state.status === 'error') return <ErrorBlock message={state.error} onRetry={state.reload} />
  return <Gradebook source={state.data.source} settings={state.data.settings} />
}

type CellState = 'saving' | 'saved' | 'error'

// หัวกลุ่มที่มีคอลัมน์เดียว (กลางภาค/ปลายภาค) ใช้ชื่อสั้น
const SHORT: Record<string, string> = { midterm: 'กลางภาค', final: 'ปลายภาค', unit_test: 'ทดสอบ' }

const GROUP_TONE: Record<string, string> = {
  work: 'bg-sky-100 text-sky-800',
  project: 'bg-violet-100 text-violet-800',
  unit_test: 'bg-amber-100 text-amber-800',
  midterm: 'bg-rose-100 text-rose-800',
  final: 'bg-rose-200 text-rose-900',
}

function Gradebook({ source, settings }: { source: GradebookSource; settings: AppSettingsRow }) {
  const [roomId, setRoomId] = useState(source.classrooms[0]?.id ?? '')
  const [subs, setSubs] = useState<SubmissionRow[]>(source.submissions)
  // โหลดใหม่แบบ realtime: อัปเดตคะแนนในตารางตามข้อมูลล่าสุด
  useEffect(() => setSubs(source.submissions), [source.submissions])
  const [cells, setCells] = useState<Record<string, CellState>>({})
  const [exporting, setExporting] = useState(false)
  const [view, setView] = useState<'summary' | 'detail'>('summary')

  const policy = policyFromSettings(settings)
  const assignments = useMemo(() => sortAssignments(source.assignments), [source.assignments])
  const students = source.students.filter((s) => s.classroom_id === roomId)
  const xpByStudent = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of source.xp) m.set(e.student_id, (m.get(e.student_id) ?? 0) + e.xp)
    return m
  }, [source.xp])
  const rows = buildGradebook(students, assignments, subs, policy, xpByStudent, source.games)
  const subMap = new Map(subs.map((s) => [`${s.student_id}:${s.assignment_id}`, s]))
  const room = source.classrooms.find((c) => c.id === roomId)

  const saveCell = async (student: StudentRow, a: AssignmentRow, text: string) => {
    const key = `${student.id}:${a.id}`
    const current = subMap.get(key)
    const currentScore = current?.status === 'graded' && current.score != null ? Number(current.score) : null
    const next = text.trim() === '' ? null : Number(text)
    if (next === currentScore) return
    if (next != null && (!Number.isFinite(next) || next < 0 || next > Number(a.max_score))) {
      setCells((c) => ({ ...c, [key]: 'error' }))
      return
    }
    setCells((c) => ({ ...c, [key]: 'saving' }))
    try {
      await setScore(a.id, student.id, next)
      setSubs((list) => {
        const exists = list.some((s) => s.student_id === student.id && s.assignment_id === a.id)
        const patch: Partial<SubmissionRow> =
          next == null ? { score: null, status: current?.submitted_at ? 'submitted' : 'draft' } : { score: next, status: 'graded' }
        if (exists) return list.map((s) => (s.student_id === student.id && s.assignment_id === a.id ? { ...s, ...patch } : s))
        return [
          ...list,
          {
            id: key,
            assignment_id: a.id,
            student_id: student.id,
            content: {},
            file_paths: [],
            submitted_at: null,
            score: next,
            feedback: null,
            status: 'graded',
            updated_at: '',
          },
        ]
      })
      setCells((c) => ({ ...c, [key]: 'saved' }))
    } catch {
      setCells((c) => ({ ...c, [key]: 'error' }))
    }
  }

  const exportXlsx = async () => {
    if (!room || exporting) return
    setExporting(true)
    try {
      const { pp5, detail } = buildExportSheets(rows, assignments, subs, {
        classroom: room.name,
        term: settings.term,
        year: settings.year,
        school: settings.school_name,
      })
      await downloadWorkbook(`คะแนน-เทคโนโลยี-${room.name.replace('/', '-')}-${settings.term}-${settings.year}.xlsx`, [
        { name: 'ปพ.5', rows: pp5, colWidths: [7, 12, 30, 18, 18, 10, 10] },
        { name: 'รายละเอียดคะแนน', rows: detail, colWidths: [7, 12, 30] },
      ])
    } finally {
      setExporting(false)
    }
  }

  const savingAny = Object.values(cells).includes('saving')

  const summaryRows: SummaryRow[] = rows.map(({ student, score }) => ({
    id: student.id,
    number: student.number,
    name: fullName(student),
    to: `/admin/progress/${student.id}`,
    cats: score.categories.map((c) => ({ key: c.category, label: CATEGORY_LABELS[c.category], points: c.scaled, weight: c.weight })),
    bonus: score.bonus,
    total: score.total,
    grade: formatGrade(score.grade),
    trend: score.predictedTotal,
    trendGrade: score.predictedGrade == null ? null : formatGrade(score.predictedGrade),
    pending: subs.filter((x) => x.student_id === student.id && x.status === 'submitted').length,
  }))

  // หัวกลุ่มของตารางรายชิ้น: งานที่หมวดเดียวกันติดกันรวมเป็นกลุ่มเดียว
  const groups: { cat: string; n: number }[] = []
  for (const a of assignments) {
    const last = groups[groups.length - 1]
    if (last && last.cat === a.category) last.n++
    else groups.push({ cat: a.category, n: 1 })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl text-brand-900">สมุดคะแนน ม.3</h1>
          <p className="text-sm text-slate-500">
            {room?.name} · {students.length} คน · ภาคเรียนที่ {settings.term}/{settings.year}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500" role="status">
            {savingAny ? 'กำลังบันทึก…' : Object.values(cells).includes('saved') ? 'บันทึกแล้ว ✓' : ''}
          </span>
          <Button
            variant="secondary"
            loading={exporting}
            loadingText="กำลังสร้างไฟล์…"
            disabled={!room || students.length === 0}
            onClick={() => void exportXlsx()}
          >
            ⬇ ส่งออก Excel (ปพ.5)
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <RoomChips
          rooms={source.classrooms.map((c) => ({ id: c.id, name: c.name, count: source.students.filter((s) => s.classroom_id === c.id).length }))}
          value={roomId}
          onChange={(id) => id && setRoomId(id)}
        />
        <ViewTabs
          value={view}
          onChange={setView}
          tabs={[
            { id: 'summary', label: '📊 สรุปรายคน' },
            { id: 'detail', label: '✏️ คะแนนรายชิ้น (กรอกได้)' },
          ]}
        />
      </div>

      {students.length > 0 && view === 'summary' && <ClassSummary rows={summaryRows} />}

      {students.length === 0 ? (
        <EmptyBlock>ห้องนี้ยังไม่มีนักเรียน</EmptyBlock>
      ) : view === 'summary' ? (
        <SummaryTable
          rows={summaryRows}
          cats={(rows[0]?.score.categories ?? []).map((c) => ({ key: c.category, label: CATEGORY_LABELS[c.category], weight: c.weight }))}
          footnote={
            <>
              แถบ = คะแนนที่ได้เทียบกับเต็มของหมวด · แนวโน้ม = ถ้าทำได้แบบนี้ทั้งเทอม (คิดจากงานที่ตรวจแล้ว) · แถบแดงซ้าย = กลุ่มเสี่ยง · กดชื่อเพื่อดูความคืบหน้ารายคน · แก้คะแนนที่แท็บ
              "คะแนนรายชิ้น"
            </>
          }
        />
      ) : (
        <div className="max-h-[75vh] overflow-y-auto overflow-x-auto rounded-3xl bg-white shadow-sm ring-1 ring-brand-100">
          {/* table-fixed + หัวคอลัมน์ตะแคง · แต่ละช่องมีความกว้างขั้นต่ำ เกินจอแล้วเลื่อนแนวนอน โดยชื่อค้างซ้าย (ชื่องานเต็มอยู่ใน tooltip) */}
          <table
            className="w-full table-fixed border-separate border-spacing-0 text-xs sm:text-sm"
            style={{ minWidth: `${17 + assignments.length * 3.25 + (rows[0]?.score.categories.length ?? 0) * 3}rem` }}
          >
            {/* table-fixed อ่านความกว้างจาก colgroup (แถวแรกเป็นหัวกลุ่มแบบ colSpan) */}
            <colgroup>
              <col className="w-32 sm:w-44" />
              {assignments.map((a) => (
                <col key={a.id} />
              ))}
              {rows[0]?.score.categories.map((c) => (
                <col key={c.category} />
              ))}
              <col className="w-10 sm:w-14" />
              <col className="w-10 sm:w-12" />
            </colgroup>
            <thead className="sticky top-0 z-20 bg-brand-50">
              <tr className="text-[11px]">
                <th className="sticky left-0 z-10 bg-brand-50" />
                {groups.map((g, i) => (
                  <th
                    key={`${g.cat}${i}`}
                    colSpan={g.n}
                    className={`border-x border-white px-1 py-1 font-semibold ${GROUP_TONE[g.cat] ?? 'bg-slate-100 text-slate-700'}`}
                  >
                    <span className="block truncate" title={CATEGORY_LABELS[g.cat as keyof typeof CATEGORY_LABELS]}>
                      {g.n === 1
                        ? (SHORT[g.cat] ?? CATEGORY_LABELS[g.cat as keyof typeof CATEGORY_LABELS])
                        : CATEGORY_LABELS[g.cat as keyof typeof CATEGORY_LABELS]}
                    </span>
                  </th>
                ))}
                <th colSpan={(rows[0]?.score.categories.length ?? 0) + 2} className="bg-brand-200 px-1 py-1 font-semibold text-brand-900">
                  สรุปตามน้ำหนัก
                </th>
              </tr>
              <tr>
                <th className="sticky left-0 z-10 w-32 bg-brand-50 px-2 py-2 text-left align-bottom font-medium sm:w-44">นักเรียน</th>
                {assignments.map((a) => (
                  <th
                    key={a.id}
                    className="px-0 py-2 align-bottom text-xs font-medium"
                    title={`${CATEGORY_LABELS[a.category]} · ${a.title} (เต็ม ${Number(a.max_score)})`}
                  >
                    <span className="mx-auto block max-h-36 overflow-hidden text-ellipsis whitespace-nowrap [writing-mode:vertical-rl] rotate-180 text-left leading-tight">
                      {a.title}
                    </span>
                    <span className="mt-1 block text-center text-[10px] text-slate-400">/{Number(a.max_score)}</span>
                  </th>
                ))}
                {rows[0]?.score.categories.map((c) => (
                  <th key={c.category} className="bg-brand-100 px-0 py-2 align-bottom text-xs font-medium" title={CATEGORY_LABELS[c.category]}>
                    <span className="mx-auto block max-h-36 overflow-hidden text-ellipsis whitespace-nowrap [writing-mode:vertical-rl] rotate-180 text-left leading-tight">
                      {CATEGORY_LABELS[c.category]}
                    </span>
                    <span className="mt-1 block text-center text-[10px] text-slate-500">/{c.weight}</span>
                  </th>
                ))}
                <th className="w-10 bg-brand-100 px-0 py-2 text-center align-bottom text-xs font-medium sm:w-12" title="คะแนนพิเศษรูปประจำตัว +3 (รวมในคะแนนรวมแล้ว)">
                  พิเศษ
                </th>
                <th className="w-10 bg-brand-100 px-0 py-2 text-center align-bottom font-medium sm:w-14">รวม</th>
                <th className="w-10 bg-brand-100 px-0 py-2 text-center align-bottom font-medium sm:w-12">เกรด</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ student, score }) => (
                <tr key={student.id} className="even:bg-slate-50/50 hover:bg-sky-50/40">
                  <td className="sticky left-0 z-10 border-t border-brand-50 bg-white px-2 py-1.5">
                    <span className="text-slate-400">{student.number ?? '-'}.</span> {fullName(student)}
                  </td>
                  {assignments.map((a) => {
                    const key = `${student.id}:${a.id}`
                    const s = subMap.get(key)
                    const value = s?.status === 'graded' && s.score != null ? String(Number(s.score)) : ''
                    const st = cells[key]
                    return (
                      <td key={a.id} className="border-t border-brand-50 px-0 py-1 text-center">
                        <input
                          key={value}
                          defaultValue={value}
                          inputMode="decimal"
                          aria-label={`${fullName(student)} ${a.title}`}
                          placeholder={s?.status === 'submitted' ? 'รอ' : ''}
                          className={`w-full min-w-0 rounded-lg border-2 px-0 py-1 text-center outline-none ${
                            st === 'error'
                              ? 'border-rose-400 bg-rose-50'
                              : st === 'saving'
                                ? 'border-sky-300'
                                : 'border-transparent hover:border-brand-100 focus:border-brand-500'
                          } ${s?.status === 'submitted' ? 'bg-sky-50 placeholder:text-sky-600' : ''}`}
                          onBlur={(e) => void saveCell(student, a, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur()
                          }}
                        />
                      </td>
                    )
                  })}
                  {score.categories.map((c) => (
                    <td key={c.category} className="border-t border-brand-50 bg-brand-50/50 px-0 py-1.5 text-center">
                      {c.scaled}
                    </td>
                  ))}
                  <td className="border-t border-brand-50 bg-brand-50/50 px-0 py-1.5 text-center text-xs">
                    <BonusCell bonus={score.bonus} />
                  </td>
                  <td className="border-t border-brand-50 bg-brand-50/50 px-0 py-1.5 text-center font-display text-brand-800">{score.total}</td>
                  <td className="border-t border-brand-50 bg-brand-50/50 px-0 py-1.5 text-center font-display text-brand-800">{formatGrade(score.grade)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-500">
        ช่องสีฟ้า = นักเรียนส่งแล้วรอตรวจ · ส่งช้าจะถูกหัก {policy.latePenaltyEnabled ? `${policy.latePenaltyPct}%` : '0% (ปิดอยู่)'} อัตโนมัติในคะแนนรวม
      </p>
    </div>
  )
}
