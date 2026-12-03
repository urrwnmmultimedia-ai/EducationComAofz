import { useState, type ReactNode } from 'react'
import { KeyRound } from 'lucide-react'

// เฉลยสำหรับครูตอนตรวจงาน (ม.3 และ ม.5): วางข้างงานนักเรียนให้เทียบก่อนให้คะแนน
//   เกณฑ์ (rubric) · คำตอบตัวอย่าง (ข้อความ หรือ ตาราง) · จุดที่ต้องดู/ที่มักผิด · ส่วนเสริม
//   ไม่มีอะไรเลย = บอกว่ายังไม่มีเฉลย ให้ตรวจตามคำชี้แจง

export interface KeyRubric {
  criterion: string
  points: number
}

export function AnswerKeyPanel({
  rubric,
  sampleText,
  sampleRows,
  columns,
  lookFor,
  note,
  extra,
}: {
  rubric?: KeyRubric[] | null
  sampleText?: string | null
  sampleRows?: string[][] | null
  columns?: string[]
  lookFor?: string[] | null
  note?: string | null
  extra?: ReactNode
}) {
  const [open, setOpen] = useState(true)
  const hasRubric = !!rubric?.length
  const hasSample = !!sampleText?.trim() || !!sampleRows?.length
  const hasLook = !!lookFor?.length
  const empty = !hasRubric && !hasSample && !hasLook && !note && !extra
  const total = rubric?.reduce((s, r) => s + r.points, 0) ?? 0

  return (
    <section className="rounded-2xl bg-amber-50/70 ring-1 ring-amber-200" aria-label="เฉลยสำหรับครู">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left"
      >
        <span className="inline-flex items-center gap-2 font-display text-amber-900">
          <span className="grid size-7 place-items-center rounded-lg bg-amber-400 text-amber-950">
            <KeyRound className="size-4" aria-hidden />
          </span>
          เฉลย / เกณฑ์ให้คะแนน
          <span className="rounded-full bg-white/80 px-2 text-[11px] font-normal text-amber-700">เห็นเฉพาะครู</span>
        </span>
        <span className="text-xs text-amber-700">{open ? 'ซ่อน' : 'แสดง'}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-amber-200 px-4 py-3 text-sm">
          {empty && <p className="text-amber-800">งานนี้ยังไม่มีเฉลย — ตรวจตามคำชี้แจงงาน</p>}

          {hasRubric && (
            <div>
              <p className="mb-1 text-xs font-semibold text-amber-800">เกณฑ์ (รวม {total} คะแนน)</p>
              <ol className="space-y-1">
                {rubric!.map((r, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 rounded-lg bg-white/80 px-2.5 py-1.5">
                    <span className="text-slate-800">
                      {i + 1}. {r.criterion}
                    </span>
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 font-display text-amber-900">{r.points}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {hasSample && (
            <div>
              <p className="mb-1 text-xs font-semibold text-amber-800">คำตอบตัวอย่าง</p>
              {sampleRows?.length ? (
                <div className="overflow-x-auto rounded-xl bg-white ring-1 ring-amber-200">
                  <table className="w-full text-left text-[13px]">
                    {columns?.length ? (
                      <thead className="bg-amber-100/70 text-amber-900">
                        <tr>
                          {columns.map((c) => (
                            <th key={c} className="px-2.5 py-1.5 font-medium">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                    ) : null}
                    <tbody>
                      {sampleRows.map((row, r) => (
                        <tr key={r} className="border-t border-amber-100 align-top">
                          {row.map((cell, c) => (
                            <td key={c} className={`whitespace-pre-wrap px-2.5 py-1.5 ${c === 0 ? 'font-medium text-slate-800' : 'text-slate-700'}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {sampleText?.trim() && (
                <p className={`whitespace-pre-wrap rounded-xl bg-white px-3 py-2 text-slate-700 ring-1 ring-amber-200 ${sampleRows?.length ? 'mt-2' : ''}`}>
                  {sampleText}
                </p>
              )}
            </div>
          )}

          {hasLook && (
            <div>
              <p className="mb-1 text-xs font-semibold text-amber-800">ดูตรงนี้ตอนตรวจ</p>
              <ul className="space-y-1">
                {lookFor!.map((t, i) => (
                  <li key={i} className="flex gap-2 text-slate-700">
                    <span aria-hidden className="text-amber-600">
                      ✓
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {note && <p className="whitespace-pre-wrap rounded-xl bg-white/70 px-3 py-2 text-slate-600">💡 {note}</p>}
          {extra}
        </div>
      )}
    </section>
  )
}
