import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { guidedProgress, normalizeRows, type SubmissionContent, type TableConfig } from './assignmentModel'

// ใบงานแบบภารกิจ (config.layout = "quest") — ทำทีละหน้า ไม่ต้องเห็นตารางยาวทั้งแผ่น
//   หน้า 0  เลือกเรื่อง (topic) เป็นการ์ดใหญ่ให้แตะ หรือพิมพ์เอง
//   หน้า 1…n ภารกิจละ 1 แถว: เรื่องเล่า + 2 ช่อง (ชื่อช่อง/ตัวอย่าง/คำให้แตะ ของภารกิจนั้นจาก config.missions)
//            กรอกครบ = ได้ตราประทับ ✓ ไปภารกิจต่อไป · แตะตราบนแผนที่ย้อนกลับไปแก้ได้
//   หน้าสุดท้าย บัตรสรุป + ระดับนักสืบ (นับเทคโนโลยีที่พบในช่องแรกของภารกิจที่ countRows กำหนด)
// คำตอบเก็บรูปแบบเดิม (content.rows / content.text) ครูตรวจในตารางเหมือนใบงานอื่น

const FIELD =
  'w-full resize-y rounded-xl border-2 bg-white px-3 py-2 text-base shadow-[inset_0_2px_4px_rgb(15_31_61/0.08)] outline-none placeholder:text-slate-400 focus:border-brand-500 disabled:bg-slate-50'

// นับรายการที่คั่นด้วย , · + / หรือขึ้นบรรทัดใหม่ เช่น "รถเกี่ยวข้าว, โดรน" = 2
export function countItems(text: string): number {
  return text
    .split(/[,،·+/\n]|และ/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2).length
}

export const DETECTIVE_RANKS = [
  { min: 0, icon: '🔎', name: 'นักสืบฝึกหัด' },
  { min: 4, icon: '🕵️', name: 'นักสืบตัวจริง' },
  { min: 8, icon: '🏅', name: 'ยอดนักสืบเทคโนโลยี' },
]

export function detectiveRank(found: number) {
  return [...DETECTIVE_RANKS].reverse().find((r) => found >= r.min) ?? DETECTIVE_RANKS[0]!
}

export function QuestWorksheet({
  config,
  content,
  locked,
  onChange,
  countRows = 4,
}: {
  config: TableConfig
  content: SubmissionContent
  locked: boolean
  onChange: (patch: Partial<SubmissionContent>) => void
  countRows?: number
}) {
  const rows = normalizeRows(content.rows, config).slice(0, config.rows)
  const hasTopic = !!config.topic
  const pages = (hasTopic ? 1 : 0) + rows.length + 1 // เรื่อง + ภารกิจ + บัตรสรุป
  const missionPage = (r: number) => (hasTopic ? 1 : 0) + r
  const lastPage = pages - 1
  const [page, setPage] = useState(() => (locked ? lastPage : 0))
  const [showExample, setShowExample] = useState(false)
  const { filled, total } = guidedProgress(config, content)
  const topicDone = !hasTopic || !!content.text?.trim()
  const rowDone = (r: number) => (rows[r] ?? []).every((cell, c) => c === 0 || !!cell.trim())
  const found = rows.slice(0, countRows).reduce((n, row) => n + countItems(row[1] ?? ''), 0)
  const rank = detectiveRank(found)

  const setCell = (r: number, c: number, v: string) =>
    onChange({ rows: normalizeRows(content.rows, config).map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? v : cell)) : row)) })
  const addChip = (r: number, c: number, word: string) => {
    const cur = rows[r]?.[c] ?? ''
    if (cur.includes(word)) return
    setCell(r, c, cur.trim() ? `${cur.trim()}, ${word}` : word)
  }
  // ไปหน้าถัดไปได้เมื่อหน้าก่อนหน้าครบ (ครูดู/ส่งแล้ว = ไปได้ทุกหน้า)
  const pageDone = (p: number) => (hasTopic && p === 0 ? topicDone : p < lastPage ? rowDone(p - (hasTopic ? 1 : 0)) : true)
  const reachable = (p: number) => locked || Array.from({ length: p }, (_, i) => i).every(pageDone)
  const go = (p: number) => {
    if (p < 0 || p > lastPage || !reachable(p)) return
    setPage(p)
  }

  const r = page - (hasTopic ? 1 : 0)
  const isMission = page < lastPage && r >= 0
  const mission = isMission ? config.missions?.[r] : undefined

  return (
    <div className="flex flex-col gap-4">
      {/* แผนที่ภารกิจ: ตราประทับของแต่ละหน้า */}
      <nav aria-label="แผนที่ภารกิจ" className="tq-raised flex flex-wrap items-center gap-1.5 p-3">
        {Array.from({ length: pages }, (_, p) => {
          const mr = p - (hasTopic ? 1 : 0)
          const done = p === lastPage ? filled === total : pageDone(p)
          const icon = hasTopic && p === 0 ? '🍽️' : p === lastPage ? '🪪' : (config.missions?.[mr]?.icon ?? `${mr + 1}`)
          return (
            <button
              key={p}
              type="button"
              onClick={() => go(p)}
              disabled={!reachable(p)}
              aria-current={p === page ? 'step' : undefined}
              aria-label={hasTopic && p === 0 ? 'เลือกเรื่อง' : p === lastPage ? 'บัตรสรุป' : `ภารกิจ ${mr + 1}`}
              className={`relative grid size-11 place-items-center rounded-2xl text-xl transition disabled:opacity-40 sm:size-12 ${
                p === page ? 'scale-110 bg-white shadow-md ring-2 ring-action' : done ? 'bg-emerald-50 ring-2 ring-mint-400' : 'bg-white ring-1 ring-brand-100'
              }`}
            >
              <span aria-hidden>{icon}</span>
              {done && p !== page && (
                <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-mint-500 text-[10px] text-white" aria-hidden>
                  ✓
                </span>
              )}
            </button>
          )
        })}
        <span className="ml-auto font-display text-sm text-slate-600">
          {rank.icon} พบเทคโนโลยี {found} อย่าง · กรอกแล้ว {filled}/{total}
        </span>
      </nav>

      <AnimatePresence mode="wait">
        <motion.section
          key={page}
          initial={{ opacity: 0, x: 30, rotateY: -8 }}
          animate={{ opacity: 1, x: 0, rotateY: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.28 }}
          style={{ transformPerspective: 1000 }}
          className="tq-raised flex flex-col gap-4 p-4 sm:p-6"
        >
          {hasTopic && page === 0 && config.topic && (
            <>
              <div className="tq-banner rounded-2xl p-4 text-white sm:p-5">
                <p className="text-sm text-brand-100">เริ่มภารกิจ</p>
                <p className="mt-1 text-xl font-semibold leading-snug sm:text-2xl">{config.topic.label}</p>
              </div>
              {config.steps && config.steps.length > 0 && (
                <ol className="grid gap-2 sm:grid-cols-3">
                  {config.steps.map((s, i) => (
                    <li key={s} className="flex items-start gap-2 rounded-2xl bg-brand-50 p-3 text-sm leading-snug">
                      <span className="tq-orb grid size-7 shrink-0 place-items-center rounded-full font-display text-xs" aria-hidden>
                        {i + 1}
                      </span>
                      {s}
                    </li>
                  ))}
                </ol>
              )}
              {config.topic.choices && !locked && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {config.topic.choices.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={content.text === t}
                      onClick={() => onChange({ text: t })}
                      className={`tq-press min-h-16 rounded-2xl px-3 font-display text-lg ring-2 transition ${
                        content.text === t ? 'bg-sun-300 text-ink shadow-lg ring-amber-500' : 'bg-white text-brand-900 ring-brand-200 hover:-translate-y-px'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              <label className="block">
                <span className="text-sm text-slate-600">หรือพิมพ์อาหารจานโปรดของเราเอง</span>
                <input
                  className={`${FIELD} mt-1 text-lg ${content.text?.trim() ? 'border-mint-400' : 'border-brand-200'}`}
                  disabled={locked}
                  maxLength={120}
                  value={content.text ?? ''}
                  placeholder={config.topic.hint ?? ''}
                  onChange={(e) => onChange({ text: e.target.value })}
                />
              </label>
            </>
          )}

          {isMission && (
            <>
              <div className="flex items-start gap-3">
                <span className="tq-orb grid size-14 shrink-0 place-items-center rounded-2xl text-3xl" aria-hidden>
                  {mission?.icon ?? '🔍'}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-action">
                    ภารกิจ {r + 1} / {rows.length}
                    {content.text?.trim() ? ` · ${content.text.trim()}` : ''}
                  </p>
                  <p className="font-display text-xl text-brand-900">{rows[r]?.[0]}</p>
                  {mission?.story && <p className="mt-1 text-base leading-relaxed text-slate-700 sm:text-lg">{mission.story}</p>}
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {[1, 2].filter((c) => c < config.columns.length).map((c) => {
                  const v = rows[r]?.[c] ?? ''
                  const label = mission?.fields?.[c - 1] ?? config.columns[c] ?? ''
                  const chips = mission?.chips?.[c - 1] ?? config.chips?.[c]
                  return (
                    <label key={c} className="flex flex-col gap-1.5">
                      <span className="self-start rounded-lg bg-brand-100 px-2.5 py-1 font-display text-sm text-brand-900">{label}</span>
                      <textarea
                        rows={3}
                        disabled={locked}
                        aria-label={`${label} ภารกิจ ${r + 1}`}
                        className={`${FIELD} ${v.trim() ? 'border-mint-400' : 'border-brand-200'}`}
                        placeholder={mission?.hints?.[c - 1] ?? config.hints?.[c] ?? ''}
                        value={v}
                        onChange={(e) => setCell(r, c, e.target.value)}
                      />
                      {chips && chips.length > 0 && !locked && (
                        <span className="flex flex-wrap gap-1">
                          {chips.map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() => addChip(r, c, w)}
                              className={`rounded-full px-2 py-0.5 text-xs ring-1 transition ${
                                v.includes(w) ? 'bg-action text-white ring-action' : 'bg-white text-brand-700 ring-brand-200 hover:bg-brand-50'
                              }`}
                            >
                              {v.includes(w) ? '✓ ' : '+ '}
                              {w}
                            </button>
                          ))}
                        </span>
                      )}
                    </label>
                  )
                })}
              </div>
              <AnimatePresence>
                {rowDone(r) && (
                  <motion.p
                    initial={{ opacity: 0, scale: 1.6, rotate: -12 }}
                    animate={{ opacity: 1, scale: 1, rotate: -4 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                    className="self-end rounded-xl border-4 border-double border-emerald-600 px-3 py-1 font-display text-lg text-emerald-700"
                    role="status"
                  >
                    ✓ ภารกิจ {r + 1} ผ่าน
                  </motion.p>
                )}
              </AnimatePresence>
            </>
          )}

          {page === lastPage && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-4 rounded-3xl bg-gradient-to-br from-sun-300/60 to-mint-400/30 p-4 ring-2 ring-amber-300">
                <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }} className="text-5xl" aria-hidden>
                  {rank.icon}
                </motion.span>
                <div>
                  <p className="text-sm text-amber-900">บัตรนักสืบ · {content.text?.trim() || 'ยังไม่ได้เลือกเรื่อง'}</p>
                  <p className="font-display text-2xl text-brand-900">{rank.name}</p>
                  <p className="text-sm text-slate-700">พบเทคโนโลยี {found} อย่างในภารกิจ 1–{Math.min(countRows, rows.length)}</p>
                </div>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {rows.map((row, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => go(missionPage(i))}
                      className={`w-full rounded-2xl p-3 text-left ring-1 ${rowDone(i) ? 'bg-white ring-mint-400' : 'bg-rose-50 ring-rose-300'}`}
                    >
                      <span className="font-display text-brand-900">
                        {config.missions?.[i]?.icon ?? '🔍'} {row[0]}
                      </span>
                      <span className="mt-1 block text-sm leading-relaxed text-slate-700">
                        {row.slice(1).filter((x) => x.trim()).join(' → ') || 'ยังไม่ได้ทำ — แตะเพื่อกลับไปทำ'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className={`text-center font-display ${filled === total ? 'text-mint-500' : 'text-amber-700'}`}>
                {filled === total ? '✓ ครบทุกภารกิจ กดส่งงานด้านล่างได้เลย' : `ยังขาดอีก ${total - filled} ช่อง แตะการ์ดสีแดงเพื่อกลับไปทำ`}
              </p>
            </div>
          )}

          {config.example && page > 0 && page < lastPage && (
            <div>
              <button type="button" aria-expanded={showExample} onClick={() => setShowExample(!showExample)} className="rounded-xl bg-white px-3 py-1.5 font-display text-sm text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50">
                {showExample ? 'ซ่อนตัวอย่าง' : '👀 ดูตัวอย่างภารกิจนี้'}
              </button>
              {showExample && config.example.rows[r] && (
                <p className="mt-2 rounded-2xl bg-sun-300/30 p-3 text-sm leading-relaxed text-slate-700 ring-1 ring-sun-400/60">
                  <b className="text-amber-900">{config.example.topic}</b>
                  <br />
                  {config.example.rows[r]!.slice(1).join(' → ')}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button type="button" disabled={page === 0} onClick={() => go(page - 1)} className="tq-press min-h-11 rounded-2xl px-4 font-display text-brand-700 ring-1 ring-brand-200 disabled:opacity-40">
              ← ย้อน
            </button>
            {page < lastPage && (
              <button
                type="button"
                disabled={!reachable(page + 1)}
                onClick={() => go(page + 1)}
                className="tq-press min-h-11 rounded-2xl bg-action px-5 font-semibold text-white shadow-action hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {page + 1 === lastPage ? 'ดูบัตรนักสืบ 🪪' : 'ภารกิจต่อไป →'}
              </button>
            )}
          </div>
          {page < lastPage && !reachable(page + 1) && <p className="text-right text-sm text-slate-500">กรอกให้ครบหน้านี้ก่อน จึงไปต่อได้</p>}
        </motion.section>
      </AnimatePresence>
    </div>
  )
}
