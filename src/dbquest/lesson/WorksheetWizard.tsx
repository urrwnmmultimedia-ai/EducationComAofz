import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, KeyRound, Plus, X } from 'lucide-react'
import { build, inOrder, parseKeys } from '../bst'
import { BstTreeView } from '../BstTreeView'
import { graphOfLinks, MIN_DOC_FIELDS, MIN_LINKS, parseDoc, parseLinks } from '../graph'
import { circlePos, GraphView } from './graphWidgets'
import { addField, BST_MIN_KEYS, missingParts, pageMissing, pickedValue, pkHasDuplicates, removeField, sheetPages, type TableSheet, type TableSheetConfig } from './tableSheetModel'

// ใบงานตารางแบบทีละหน้า (คาบแบบใหม่): เลือกระบบ → ตาราง/เขตข้อมูล → ระเบียน → คีย์หลัก → สืบค้น → ตรวจทานแล้วส่ง
// เก็บรูปแบบเดียวกับ TableWorksheetEditor (serializeSheet) ครูตรวจหน้าเดิมได้

const input =
  'w-full rounded-xl border-2 bg-white px-3 py-2.5 outline-none shadow-[inset_0_2px_4px_rgb(15_31_61/0.06)] focus:border-dq-500 disabled:opacity-70 dark:bg-dq-950'
const tone = (v: string) => (v.trim() ? 'border-mint-400 dark:border-emerald-600' : 'border-dq-200 dark:border-dq-700')
const navBtn =
  'tq-press min-h-12 rounded-2xl px-4 font-display text-dq-700 ring-2 ring-dq-200 hover:bg-dq-50 disabled:opacity-50 dark:text-dq-200 dark:ring-dq-700 dark:hover:bg-dq-800'
const nextBtn =
  'tq-press min-h-12 rounded-2xl bg-action px-6 font-semibold text-white shadow-action hover:bg-brand-600 disabled:opacity-50 disabled:shadow-none'

const SYSTEMS = ['ร้านชานม', 'ห้องสมุด', 'ชมรมในโรงเรียน', 'แอปเกม', 'ร้านค้าออนไลน์']
const DBMS_NAMES = ['MySQL', 'PostgreSQL', 'SQLite', 'Microsoft Access', 'Oracle', 'MongoDB']
const MODEL_NAMES = ['แบบตาราง', 'แบบต้นไม้', 'แบบเครือข่าย']
const MODEL_NAMES_6 = ['แบบตาราง', 'แบบกราฟ', 'แบบเอกสาร']

function Field({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block font-display text-dq-900 dark:text-white">{label}</span>
      {hint && <span className="block text-sm text-slate-500 dark:text-dq-300">{hint}</span>}
      {children}
    </label>
  )
}

function Tip({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-xp-300/35 px-4 py-2.5 text-base dark:bg-xp-500/15">💡 {children}</p>
}

// ตารางของนักเรียนเอง (ใช้ซ้ำหลายหน้า)
export function SheetPreview({ sheet, highlightPk = true }: { sheet: TableSheet; highlightPk?: boolean }) {
  const cols = sheet.fields.map((f, i) => ({ f, i })).filter((c) => c.f.trim())
  if (cols.length === 0) return null
  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-dq-100 dark:ring-dq-800">
      <p className="bg-dq-50 px-3 py-1.5 font-display text-base dark:bg-dq-900">ตาราง: {sheet.table.trim() || '(ยังไม่ตั้งชื่อ)'}</p>
      <table className="w-full border-collapse text-left text-base">
        <thead className="bg-dq-100 text-dq-900 dark:bg-dq-800 dark:text-white">
          <tr>
            {cols.map(({ f, i }) => (
              <th key={i} className={`px-3 py-2 font-display font-medium ${highlightPk && sheet.pk === i ? 'bg-xp-300 text-ink' : ''}`}>
                {f}
                {highlightPk && sheet.pk === i && <span className="ml-1 rounded bg-ink px-1 text-xs text-white">PK</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row, r) => (
            <tr key={r}>
              {cols.map(({ i }) => (
                <td key={i} className={`border-t border-dq-100 px-3 py-2 dark:border-dq-800 ${highlightPk && sheet.pk === i ? 'bg-xp-300/25 dark:bg-xp-500/15' : ''}`}>
                  {row[i] || <span className="text-slate-400">…</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function WorksheetWizard({
  sheet,
  cfg,
  disabled,
  onChange,
  submit,
}: {
  sheet: TableSheet
  cfg: TableSheetConfig
  disabled: boolean
  onChange: (s: TableSheet) => void
  // ปุ่มส่ง + ข้อความผล (แสดงหน้าสุดท้าย)
  submit: ReactNode
}) {
  const pages = sheetPages(cfg)
  const all = [...pages, { id: 'review' as const, icon: '📋', title: 'ตรวจทานแล้วส่ง', parts: [] as string[] }]
  const [at, setAt] = useState(() => {
    const first = pages.findIndex((p) => pageMissing(sheet, cfg, p).length > 0)
    return first < 0 ? pages.length : first
  })
  const page = all[at]!
  const set = (patch: Partial<TableSheet>) => onChange({ ...sheet, ...patch })
  const setField = (c: number, v: string) => set({ fields: sheet.fields.map((f, i) => (i === c ? v : f)) })
  const setCell = (r: number, c: number, v: string) => set({ rows: sheet.rows.map((row, ri) => (ri === r ? row.map((x, ci) => (ci === c ? v : x)) : row)) })
  const missingHere = page.id === 'review' ? missingParts(sheet, cfg) : pageMissing(sheet, cfg, page)
  const doneAt = (i: number) => {
    const p = all[i]!
    return p.id === 'review' ? missingParts(sheet, cfg).length === 0 : pageMissing(sheet, cfg, p).length === 0
  }
  // ไปหน้าไหนได้: หน้าที่ผ่านมาแล้วทุกหน้าครบ (ครูตรวจแล้ว = ดูได้ทุกหน้า)
  const reachable = (i: number) => disabled || all.slice(0, i).every((_, k) => k >= pages.length || doneAt(k))
  const go = (i: number) => setAt(Math.max(0, Math.min(all.length - 1, i)))
  const named = sheet.fields.map((f, i) => ({ f: f.trim(), i })).filter((x) => x.f)
  const dup = pkHasDuplicates(sheet)
  const keys = parseKeys(sheet.bstKeys)
  const tree = build(keys)
  const gLinks = parseLinks(sheet.graphLinks)
  const graph = graphOfLinks(gLinks)
  const docFields = parseDoc(sheet.docText)
  const modelNames = cfg.graphdoc ? MODEL_NAMES_6 : MODEL_NAMES

  return (
    <div className="space-y-5">
      <nav aria-label="หน้าของใบงาน" className="tq-raised overflow-x-auto p-3 sm:p-4">
        <ol className="mx-auto flex w-max items-start">
          {all.map((p, i) => {
            const on = i === at
            const ok = doneAt(i)
            const can = reachable(i)
            return (
              <li key={p.id} className="flex items-start">
                <button
                  type="button"
                  disabled={!can}
                  onClick={() => go(i)}
                  aria-current={on ? 'step' : undefined}
                  aria-label={`หน้า ${i + 1} ${p.title}${ok ? ' ครบแล้ว' : ''}`}
                  className="flex w-20 flex-col items-center gap-1 text-center disabled:opacity-45 sm:w-24"
                >
                  <span
                    className={`relative grid size-12 place-items-center rounded-full text-2xl transition ${
                      on
                        ? 'tq-orb tq-glow scale-110'
                        : ok
                          ? 'bg-radial-[at_32%_28%] from-mint-400 to-mint-500 shadow-[inset_0_3px_6px_rgb(255_255_255/0.45)]'
                          : 'bg-white ring-2 ring-dq-200 dark:bg-dq-900 dark:ring-dq-700'
                    }`}
                  >
                    <span aria-hidden>{p.icon}</span>
                  </span>
                  <span className={`text-sm leading-tight ${on ? 'font-semibold text-action dark:text-dq-200' : 'text-ink-2 dark:text-dq-300'}`}>
                    {i + 1}. {p.title}
                  </span>
                </button>
                {i < all.length - 1 && (
                  <span aria-hidden className={`mt-6 ${ok ? 'text-mint-500' : 'text-dq-300 dark:text-dq-600'}`}>
                    <span className="tq-flow-line block h-1 w-5 rounded-full sm:w-10" />
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      <AnimatePresence mode="wait">
        <motion.section
          key={page.id}
          initial={{ opacity: 0, rotateY: -10, x: 32 }}
          animate={{ opacity: 1, rotateY: 0, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformPerspective: 1300 }}
          className="tq-raised space-y-4 p-5 sm:p-6"
        >
          <div className="flex items-center gap-3">
            <span className="tq-orb grid size-12 shrink-0 place-items-center rounded-full text-2xl" aria-hidden>
              {page.icon}
            </span>
            <div>
              <p className="text-sm font-semibold text-action dark:text-dq-300">
                หน้า {at + 1}/{all.length}
              </p>
              <h3 className="text-xl leading-tight text-dq-900 dark:text-white">{page.title}</h3>
            </div>
          </div>

          {page.id === 'system' && (
            <>
              <Field label="ระบบที่เลือก" hint="ระบบที่เราเคยใช้จริง แตะเลือกหรือพิมพ์เองก็ได้">
                <input className={`${input} ${tone(sheet.system)}`} maxLength={100} disabled={disabled} placeholder="เช่น ร้านชานม" value={sheet.system} onChange={(e) => set({ system: e.target.value })} />
              </Field>
              {!disabled && (
                <div className="flex flex-wrap gap-2">
                  {SYSTEMS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={sheet.system === s}
                      onClick={() => set({ system: s })}
                      className={`tq-press min-h-10 rounded-xl px-3 font-display ${
                        sheet.system === s ? 'bg-action text-white shadow-action' : 'bg-white text-dq-700 ring-1 ring-dq-200 hover:bg-dq-50 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {cfg.why && (
                <Field label="1. ระบบนี้ใช้ฐานข้อมูลเก็บอะไร และทำไมต้องใช้ฐานข้อมูล" hint="นึกถึงการ์ด 1: ข้อมูลเยอะ ต้องเป็นระเบียบ ค้นหาให้เร็ว">
                  <textarea
                    className={`${input} ${tone(sheet.why)} min-h-24`}
                    maxLength={800}
                    disabled={disabled}
                    placeholder="เช่น ร้านเก็บข้อมูลสมาชิกและแต้มสะสม เพราะมีลูกค้าหลายร้อยคน ต้อง…"
                    value={sheet.why}
                    onChange={(e) => set({ why: e.target.value })}
                  />
                </Field>
              )}
            </>
          )}

          {page.id === 'fields' && (
            <>
              <Field label="2. ชื่อตาราง" hint="1 ตารางเก็บเรื่องเดียว">
                <input className={`${input} ${tone(sheet.table)}`} maxLength={100} disabled={disabled} placeholder="เช่น สมาชิก" value={sheet.table} onChange={(e) => set({ table: e.target.value })} />
              </Field>
              <div className="space-y-2">
                <p className="font-display text-dq-900 dark:text-white">เขตข้อมูล (Field) อย่างน้อย {cfg.minFields} เขตข้อมูล</p>
                <p className="text-sm text-slate-500 dark:text-dq-300">เขตข้อมูล = คอลัมน์ = คุณสมบัติ 1 อย่างที่ต้องเก็บ</p>
                <ol className="space-y-2">
                  {sheet.fields.map((f, c) => (
                    <li key={c} className="flex items-center gap-2">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-xp-300 font-display text-ink">{c + 1}</span>
                      <input
                        className={`${input} ${tone(f)}`}
                        maxLength={60}
                        disabled={disabled}
                        placeholder={c === 0 ? 'เช่น รหัสสมาชิก' : c === 1 ? 'เช่น ชื่อเล่น' : `เขตข้อมูลที่ ${c + 1}`}
                        aria-label={`ชื่อเขตข้อมูลที่ ${c + 1}`}
                        value={f}
                        onChange={(e) => setField(c, e.target.value)}
                      />
                      {sheet.fields.length > cfg.minFields && !disabled && (
                        <button
                          type="button"
                          aria-label={`ลบเขตข้อมูลที่ ${c + 1}`}
                          className="grid size-10 shrink-0 place-items-center rounded-xl text-dq-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                          onClick={() => onChange(removeField(sheet, c))}
                        >
                          <X className="size-4" aria-hidden />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                {!disabled && sheet.fields.length < cfg.maxFields && (
                  <button type="button" className={`${navBtn} inline-flex items-center gap-1`} onClick={() => onChange(addField(sheet))}>
                    <Plus className="size-4" aria-hidden /> เพิ่มเขตข้อมูล
                  </button>
                )}
              </div>
              <Tip>ควรมีเขตข้อมูลที่ไม่ซ้ำกันเลยไว้ 1 ช่อง (เช่น รหัส…) เพราะหน้าคีย์หลักจะต้องใช้</Tip>
            </>
          )}

          {page.id === 'records' && (
            <>
              <p>
                3. กรอกตัวอย่าง <strong>ระเบียน (Record) {cfg.rows} ระเบียน</strong> · 1 ระเบียน = ข้อมูล 1 แถวของ 1 สิ่ง กรอกให้ครบทุกเขตข้อมูล
              </p>
              <div className="grid gap-3 md:grid-cols-3">
                {sheet.rows.map((row, r) => {
                  const full = named.length > 0 && named.every(({ i }) => row[i]?.trim())
                  return (
                    <fieldset key={r} className={`space-y-2 rounded-2xl p-3 ring-2 ${full ? 'bg-emerald-50 ring-mint-400 dark:bg-emerald-950/30' : 'bg-dq-50 ring-dq-100 dark:bg-dq-950 dark:ring-dq-800'}`}>
                      <legend className="flex items-center gap-1.5 px-1 font-display">
                        {full ? <CircleCheck className="size-4 text-mint-500" aria-hidden /> : '📄'} ระเบียนที่ {r + 1}
                      </legend>
                      {named.map(({ f, i }) => (
                        <label key={i} className="block">
                          <span className="text-sm text-slate-600 dark:text-dq-300">{f}</span>
                          <input
                            className={`${input} ${tone(row[i] ?? '')} py-2`}
                            maxLength={100}
                            disabled={disabled}
                            aria-label={`ระเบียนที่ ${r + 1} ${f}`}
                            value={row[i] ?? ''}
                            onChange={(e) => setCell(r, i, e.target.value)}
                          />
                        </label>
                      ))}
                    </fieldset>
                  )
                })}
              </div>
              <p className="font-display text-dq-700 dark:text-dq-200">ตารางของเราตอนนี้</p>
              <SheetPreview sheet={sheet} highlightPk={false} />
            </>
          )}

          {page.id === 'hierarchy' && (
            <>
              <p>
                แตะเลือก <strong>ข้อมูล 1 ช่อง</strong> จากระเบียนของเรา (แนะนำช่องที่เป็นตัวอักษรอังกฤษหรือตัวเลข เช่น รหัส) แล้วไล่ดูว่าช่องนั้นอยู่ชั้นไหนบ้าง
              </p>
              <div className="overflow-x-auto rounded-2xl ring-1 ring-dq-100 dark:ring-dq-800">
                <table className="w-full border-collapse text-left text-base">
                  <thead className="bg-dq-100 text-dq-900 dark:bg-dq-800 dark:text-white">
                    <tr>
                      {named.map(({ f, i }) => (
                        <th key={i} className="px-3 py-2 font-display font-medium">
                          {f}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.rows.map((row, r) => (
                      <tr key={r}>
                        {named.map(({ i }) => {
                          const on = sheet.pick?.[0] === r && sheet.pick?.[1] === i
                          return (
                            <td key={i} className="border-t border-dq-100 p-1 dark:border-dq-800">
                              <button
                                type="button"
                                disabled={disabled || !row[i]?.trim()}
                                aria-pressed={on}
                                onClick={() => set({ pick: on ? null : [r, i] })}
                                className={`tq-press w-full rounded-lg px-2 py-1.5 text-left ${on ? 'bg-xp-400 text-ink shadow-[0_3px_0_var(--color-xp-600)]' : 'hover:bg-dq-50 dark:hover:bg-dq-800'}`}
                              >
                                {row[i] || <span className="text-slate-400">…</span>}
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {sheet.pick && pickedValue(sheet) && (
                <ol className="grid gap-2 text-base sm:grid-cols-2">
                  <li className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
                    🏷️ <b>เขตข้อมูล:</b> {sheet.fields[sheet.pick[1]]} = “{pickedValue(sheet)}”
                  </li>
                  <li className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
                    ➡️ <b>ระเบียน:</b> ระเบียนที่ {sheet.pick[0] + 1} ของตาราง
                  </li>
                  <li className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
                    📁 <b>แฟ้มข้อมูล:</b> ตาราง{sheet.table.trim() || '…'}
                  </li>
                  <li className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
                    🗄️ <b>ฐานข้อมูล:</b> ระบบ{sheet.system.trim() || '…'}
                  </li>
                </ol>
              )}
              <Field label="ข้อมูลที่เลือกมีกี่อักขระ = กี่ไบต์ = กี่บิต (แสดงวิธีคิด)" hint="คิดแบบในบทเรียน: อักษรอังกฤษหรือตัวเลข 1 ตัว = 1 ไบต์ = 8 บิต">
                <input
                  className={`${input} ${tone(sheet.bytes)}`}
                  maxLength={200}
                  disabled={disabled}
                  placeholder="เช่น M001 มี 4 อักขระ = 4 ไบต์ = 4 × 8 = 32 บิต"
                  value={sheet.bytes}
                  onChange={(e) => set({ bytes: e.target.value })}
                />
              </Field>
              <Field label="ฐานข้อมูลของระบบนี้ควรมีแฟ้มข้อมูล (ตาราง) อื่นอะไรอีก อย่างน้อย 2 แฟ้ม และเกี่ยวข้องกับตารางของเราอย่างไร">
                <textarea
                  className={`${input} ${tone(sheet.files)} min-h-24`}
                  maxLength={600}
                  disabled={disabled}
                  placeholder="เช่น แฟ้มเมนู (เก็บชื่อเมนูและราคา) · แฟ้มการซื้อ (เก็บว่าสมาชิกคนไหนซื้อเมนูอะไร)"
                  value={sheet.files}
                  onChange={(e) => set({ files: e.target.value })}
                />
              </Field>
              <Tip>บิต → ไบต์ → เขตข้อมูล → ระเบียน → แฟ้มข้อมูล → ฐานข้อมูล: ชั้นใหญ่เกิดจากชั้นเล็กหลายชิ้นรวมกัน</Tip>
            </>
          )}

          {page.id === 'pk' && (
            <>
              <p>
                4. แตะเลือก <strong>คีย์หลัก (Primary Key)</strong> 1 เขตข้อมูล ต้อง <strong>ไม่ซ้ำ</strong> และ <strong>ห้ามว่าง</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                {named.map(({ f, i }) => (
                  <button
                    key={i}
                    type="button"
                    disabled={disabled}
                    aria-pressed={sheet.pk === i}
                    onClick={() => set({ pk: sheet.pk === i ? null : i })}
                    className={`tq-press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-display ${
                      sheet.pk === i ? 'bg-xp-400 text-ink shadow-[0_3px_0_var(--color-xp-600)]' : 'bg-white text-dq-700 ring-1 ring-dq-200 hover:bg-dq-50 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'
                    }`}
                  >
                    <KeyRound className="size-4" aria-hidden /> {f}
                  </button>
                ))}
              </div>
              <SheetPreview sheet={sheet} />
              {dup && <p className="rounded-2xl bg-amber-50 px-4 py-2 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">⚠️ ค่าในคอลัมน์คีย์หลักซ้ำกัน ลองเลือกเขตข้อมูลอื่น หรือกลับไปแก้ระเบียน</p>}
              <Field
                label={
                  <>
                    ทำไม <span className="rounded bg-xp-300 px-1.5 text-ink">{sheet.pk != null && sheet.fields[sheet.pk]?.trim() ? sheet.fields[sheet.pk] : 'คีย์หลัก'}</span> จึงไม่ซ้ำกัน
                  </>
                }
              >
                <textarea
                  className={`${input} ${tone(sheet.reason)} min-h-24`}
                  maxLength={1000}
                  disabled={disabled}
                  placeholder="เช่น เพราะร้านออกรหัสใหม่ให้ทุกคนตอนสมัคร ไม่มีทางซ้ำ ส่วนชื่อเล่น…"
                  value={sheet.reason}
                  onChange={(e) => set({ reason: e.target.value })}
                />
              </Field>
            </>
          )}

          {page.id === 'dbms' && (
            <>
              <p>
                ฐานข้อมูลของเราไม่ได้ทำงานเอง ต้องมี <strong>ระบบจัดการฐานข้อมูล (DBMS)</strong> คอยเก็บ ค้นหา ตรวจ และกันข้อมูลให้
              </p>
              <Field label="4. ระบบนี้ใช้โปรแกรม DBMS ตัวไหนได้" hint="แตะเลือกหรือพิมพ์เอง">
                <input
                  className={`${input} ${tone(sheet.dbmsName)}`}
                  maxLength={80}
                  disabled={disabled}
                  placeholder="เช่น MySQL"
                  value={sheet.dbmsName}
                  onChange={(e) => set({ dbmsName: e.target.value })}
                />
              </Field>
              {!disabled && (
                <div className="flex flex-wrap gap-2">
                  {DBMS_NAMES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={sheet.dbmsName === d}
                      onClick={() => set({ dbmsName: d })}
                      className={`tq-press min-h-10 rounded-xl px-3 font-display ${
                        sheet.dbmsName === d ? 'bg-action text-white shadow-action' : 'bg-white text-dq-700 ring-1 ring-dq-200 hover:bg-dq-50 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
              <Field label={`หน้าที่ของ DBMS อย่างน้อย 3 อย่าง ที่ช่วยระบบ${sheet.system.trim() || 'นี้'}`} hint="บอกว่า DBMS ทำอะไร และช่วยตารางของเราอย่างไร">
                <textarea
                  className={`${input} ${tone(sheet.dbmsJobs)} min-h-28`}
                  maxLength={800}
                  disabled={disabled}
                  placeholder="เช่น 1) ค้นหาสมาชิกจากรหัสได้เร็ว 2) ไม่ยอมให้รหัสสมาชิกซ้ำ 3) สำรองข้อมูลทุกคืน"
                  value={sheet.dbmsJobs}
                  onChange={(e) => set({ dbmsJobs: e.target.value })}
                />
              </Field>
              <Field label="5. ใครใช้ข้อมูลนี้บ้าง (อย่างน้อย 2 กลุ่ม) แต่ละกลุ่มทำอะไรได้" hint="สิทธิ์: ดู · เพิ่ม · แก้ไข · ลบ">
                <textarea
                  className={`${input} ${tone(sheet.users)} min-h-24`}
                  maxLength={600}
                  disabled={disabled}
                  placeholder="เช่น ลูกค้า: ดูแต้มของตัวเองได้อย่างเดียว · พนักงาน: เพิ่ม/แก้แต้มได้ แต่ลบสมาชิกไม่ได้"
                  value={sheet.users}
                  onChange={(e) => set({ users: e.target.value })}
                />
              </Field>
              <Tip>DBMS ทำหน้าที่ เก็บ/ค้นหา · ตรวจกฎข้อมูล · กำหนดสิทธิ์ · ให้หลายคนใช้พร้อมกัน · สำรองและกู้คืน</Tip>
            </>
          )}

          {page.id === 'bst' && (
            <>
              <p>
                ข้อมูลจริงมักถูกเก็บให้ <strong>ค้นหาเร็ว</strong> ด้วยต้นไม้ค้นหาแบบทวิภาค ลองนำ <strong>คีย์ที่เป็นตัวเลข</strong> ของระบบ{sheet.system.trim() || 'เรา'} มาใส่ลงต้นไม้
              </p>
              <Field
                label={`3. คีย์ตัวเลขอย่างน้อย ${BST_MIN_KEYS} ตัว ตามลำดับที่ใส่`}
                hint="คั่นด้วยจุลภาค ใช้ตัวเลข 0–999 เช่น เลขท้ายของรหัส ตัวแรกจะเป็นราก ระบบวาดต้นไม้ให้ดูทันที"
              >
                <input
                  className={`${input} ${tone(keys.length >= BST_MIN_KEYS ? 'ok' : '')} font-display tabular-nums`}
                  maxLength={120}
                  disabled={disabled}
                  inputMode="numeric"
                  placeholder="เช่น 50, 30, 70, 20, 40"
                  value={sheet.bstKeys}
                  onChange={(e) => set({ bstKeys: e.target.value })}
                />
              </Field>
              {keys.length > 0 && (
                <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
                  <BstTreeView tree={tree} label={`ต้นไม้จากคีย์ ${keys.join(', ')}`} minLevels={3} />
                  <p className="px-2 pb-1 text-sm text-slate-600 dark:text-dq-300">
                    ใส่แล้ว {tree.size} ตัว · เรียงจากซ้ายไปขวา: <span className="font-display tabular-nums">{inOrder(tree).join(' · ')}</span>
                    {tree.size < keys.length && ' · ⚠️ บางตัวลึกเกินจอ ลองสลับลำดับ'}
                  </p>
                </div>
              )}
              <Field label="4. เลือกคีย์ 1 ตัว เขียนเส้นทางค้นหาจากราก และนับว่าเทียบกี่ครั้ง" hint="ดูจากต้นไม้ด้านบน เดินจากราก น้อยกว่าไปซ้าย มากกว่าไปขวา">
                <input
                  className={`${input} ${tone(sheet.bstPath)}`}
                  maxLength={200}
                  disabled={disabled}
                  placeholder="เช่น ค้นหา 40: 50 → 30 → 40 เทียบ 3 ครั้ง"
                  value={sheet.bstPath}
                  onChange={(e) => set({ bstPath: e.target.value })}
                />
              </Field>
              <Tip>คีย์ในต้นไม้ห้ามซ้ำ เหมือนคีย์หลัก · ถ้าใส่ตัวเลขเรียงจากน้อยไปมาก ต้นไม้จะเอียงเป็นเส้นยาว ค้นช้าลง ลองสลับลำดับดู</Tip>
            </>
          )}

          {page.id === 'graph' && (
            <>
              <p>
                ข้อมูลของระบบ{sheet.system.trim() || 'เรา'}มี <strong>สิ่งที่เชื่อมถึงกัน</strong> ไหม (เช่น ลูกค้าที่แนะนำกัน สถานที่กับทางเดิน) ลองเขียนเป็น <strong>กราฟ</strong>
              </p>
              <Field label={`3. เส้นความสัมพันธ์อย่างน้อย ${MIN_LINKS} เส้น (บรรทัดละ 1 เส้น)`} hint="เขียนชื่อ 2 จุดคั่นด้วย - เช่น มิว - นุ่น ระบบวาดกราฟให้ดูทันที">
                <textarea
                  className={`${input} ${tone(gLinks.length >= MIN_LINKS ? 'ok' : '')} min-h-28`}
                  maxLength={400}
                  disabled={disabled}
                  placeholder={'เช่น\nมิว - นุ่น\nมิว - ต้น\nนุ่น - ปลา'}
                  value={sheet.graphLinks}
                  onChange={(e) => set({ graphLinks: e.target.value })}
                />
              </Field>
              {graph.nodes.length >= 2 && graph.nodes.length <= 9 && (
                <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
                  <GraphView g={graph} pos={circlePos(graph.nodes.length)} label={`กราฟ ${graph.nodes.length} จุด ${graph.edges.length} เส้น`} edgeOn={() => true} />
                  <p className="px-2 pb-1 text-sm text-slate-600 dark:text-dq-300">
                    วาดได้ {graph.nodes.length} จุด {graph.edges.length} เส้น
                  </p>
                </div>
              )}
              {graph.nodes.length > 9 && <p className="text-sm text-slate-600 dark:text-dq-300">จุดเยอะกว่า 9 จุด ระบบไม่วาดภาพให้ แต่ส่งได้ปกติ</p>}
              <Field label="เลือกจุด 1 จุด เขียนเพื่อนของเพื่อน (ห่าง 2 เส้น) หรือทางที่ผ่านเส้นน้อยที่สุดไปอีกจุดหนึ่ง" hint="ตามเส้นจากกราฟด้านบนทีละเส้น">
                <input
                  className={`${input} ${tone(sheet.graphHops)}`}
                  maxLength={200}
                  disabled={disabled}
                  placeholder="เช่น เพื่อนของเพื่อนของมิว: ปลา, ฟ้า (ผ่านนุ่นและต้น)"
                  value={sheet.graphHops}
                  onChange={(e) => set({ graphHops: e.target.value })}
                />
              </Field>
              <Tip>จุด = สิ่งที่สนใจ (คน สถานที่) · เส้น = ความสัมพันธ์ · ห่าง 1 เส้น = เพื่อนตรง ๆ ห่าง 2 เส้น = เพื่อนของเพื่อน</Tip>
            </>
          )}

          {page.id === 'doc' && (
            <>
              <p>
                ลองเขียนข้อมูล <strong>1 ระเบียน</strong> ของระบบ{sheet.system.trim() || 'เรา'}ใหม่เป็น <strong>เอกสาร 1 ใบ</strong> ที่มีช่องข้อมูลมากกว่าหรือต่างจากตาราง
              </p>
              <Field label={`4. เอกสาร 1 ใบ อย่างน้อย ${MIN_DOC_FIELDS} เขตข้อมูล (บรรทัดละ 1 เขตข้อมูล)`} hint="รูปแบบ ชื่อเขตข้อมูล: ค่า ใส่หลายค่าในช่องเดียวได้ เช่น สี: ดำ, ขาว">
                <textarea
                  className={`${input} ${tone(docFields.length >= MIN_DOC_FIELDS ? 'ok' : '')} min-h-32 font-mono`}
                  maxLength={500}
                  disabled={disabled}
                  placeholder={'เช่น\nชื่อ: ขนมปังนม\nราคา: 25\nวันหมดอายุ: 3 วัน'}
                  value={sheet.docText}
                  onChange={(e) => set({ docText: e.target.value })}
                />
              </Field>
              {docFields.length > 0 && (
                <div className="overflow-hidden rounded-2xl bg-white font-mono ring-1 ring-dq-200 dark:bg-dq-900 dark:ring-dq-700">
                  <p className="bg-dq-100 px-3 py-1.5 font-display text-sm text-dq-800 dark:bg-dq-800 dark:text-dq-100">📄 เอกสารที่ได้ ({docFields.length} เขตข้อมูล)</p>
                  <div className="space-y-0.5 px-3 py-2 text-base">
                    {docFields.map(([k, v]) => (
                      <p key={k}>
                        <span className="text-db-600 dark:text-db-300">"{k}"</span>: {v}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              <Field label="มีเขตข้อมูลไหนที่เอกสารใบนี้มี แต่ระเบียนอื่นอาจไม่มี (ตารางต้องเว้นช่องว่างให้)" hint="เขียนชื่อเขตข้อมูลพร้อมเหตุผลสั้น ๆ">
                <input
                  className={`${input} ${tone(sheet.docExtra)}`}
                  maxLength={200}
                  disabled={disabled}
                  placeholder="เช่น วันหมดอายุ เพราะมีเฉพาะขนม สินค้าอื่นไม่มี"
                  value={sheet.docExtra}
                  onChange={(e) => set({ docExtra: e.target.value })}
                />
              </Field>
              <Tip>เอกสารแต่ละใบมีช่องไม่เท่ากันได้ และเก็บหลายค่าหรือข้อมูลซ้อนกันในช่องเดียวได้ จึงเหมาะกับข้อมูลที่เปลี่ยนแปลงบ่อย</Tip>
            </>
          )}

          {page.id === 'model' && (
            <>
              <p>
                5. ระบบ{sheet.system.trim() || 'ของเรา'}มีข้อมูลหลายเรื่องที่เชื่อมกัน ควรเก็บด้วย <strong>โมเดลแบบไหน</strong>
              </p>
              {!disabled && (
                <div className="flex flex-wrap gap-2">
                  {modelNames.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={sheet.model.startsWith(m)}
                      onClick={() => set({ model: sheet.model.startsWith(m) ? sheet.model : `${m} เพราะ ` })}
                      className={`tq-press min-h-10 rounded-xl px-3 font-display ${
                        sheet.model.startsWith(m) ? 'bg-action text-white shadow-action' : 'bg-white text-dq-700 ring-1 ring-dq-200 hover:bg-dq-50 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
              <Field label="โมเดลที่เลือก พร้อมเหตุผลจากข้อมูลของระบบนี้" hint="บอกว่าข้อมูลเรื่องไหนเชื่อมกันแบบใด (หนึ่งต่อหลาย หรือ หลายต่อหลาย)">
                <textarea
                  className={`${input} ${tone(sheet.model)} min-h-28`}
                  maxLength={600}
                  disabled={disabled}
                  placeholder="เช่น แบบตาราง เพราะสมาชิก 1 คนซื้อชานมได้หลายแก้ว เก็บเป็นตารางสมาชิกกับตารางการซื้อ แล้วเชื่อมด้วยรหัสสมาชิก"
                  value={sheet.model}
                  onChange={(e) => set({ model: e.target.value })}
                />
              </Field>
              <Tip>ตาราง = เชื่อมด้วยคีย์ ยืดหยุ่น นิยมที่สุด · ต้นไม้ = พ่อแม่ 1 มีลูกหลายตัว (1:M) · เครือข่าย = หลายต่อหลาย (M:N)</Tip>
            </>
          )}

          {page.id === 'query' && (
            <>
              <p>
                5. ตั้ง <strong>คำถามสืบค้น (Query)</strong> 1 ข้อที่ถามตารางของเราได้ แล้วตอบจากระเบียนตัวอย่าง
              </p>
              <SheetPreview sheet={sheet} />
              <Field label="คำถามสืบค้น" hint="ขึ้นต้นแบบ “ใครบ้างที่…” “มีกี่…ที่…” “…ของ…คืออะไร”">
                <input className={`${input} ${tone(sheet.query)}`} maxLength={200} disabled={disabled} placeholder="เช่น ใครบ้างที่มีแต้มสะสมครบ 10 แก้ว" value={sheet.query} onChange={(e) => set({ query: e.target.value })} />
              </Field>
              <Field label="คำตอบจากตารางของเรา">
                <textarea
                  className={`${input} ${tone(sheet.queryResult)} min-h-20`}
                  maxLength={500}
                  disabled={disabled}
                  placeholder="เช่น แพรว (M003)"
                  value={sheet.queryResult}
                  onChange={(e) => set({ queryResult: e.target.value })}
                />
              </Field>
              <Tip>เหมือนตัวอย่าง SQL ในการ์ด 3: เลือกเงื่อนไขจากเขตข้อมูล แล้วดูว่าแถวไหนตรงเงื่อนไข</Tip>
            </>
          )}

          {page.id === 'review' && (
            <>
              <dl className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
                  <dt className="text-sm text-slate-500 dark:text-dq-300">ระบบ</dt>
                  <dd className="font-display">{sheet.system || '-'}</dd>
                </div>
                {cfg.why && (
                  <div className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
                    <dt className="text-sm text-slate-500 dark:text-dq-300">ทำไมใช้ฐานข้อมูล</dt>
                    <dd className="whitespace-pre-wrap">{sheet.why || '-'}</dd>
                  </div>
                )}
              </dl>
              <SheetPreview sheet={sheet} />
              <p className="whitespace-pre-wrap">
                <span className="text-slate-500 dark:text-dq-300">เหตุผลคีย์หลัก:</span> {sheet.reason || '-'}
              </p>
              {cfg.query && (
                <p className="whitespace-pre-wrap">
                  <span className="text-slate-500 dark:text-dq-300">🔍 {sheet.query || '(ยังไม่มีคำถาม)'}</span>
                  <br />→ {sheet.queryResult || '-'}
                </p>
              )}
              {cfg.hierarchy && (
                <p className="whitespace-pre-wrap">
                  <span className="text-slate-500 dark:text-dq-300">🪜 ข้อมูลที่เลือก:</span> {pickedValue(sheet) || '-'} · {sheet.bytes || '-'}
                  <br />
                  <span className="text-slate-500 dark:text-dq-300">แฟ้มข้อมูลอื่น:</span> {sheet.files || '-'}
                </p>
              )}
              {cfg.dbms && (
                <p className="whitespace-pre-wrap">
                  <span className="text-slate-500 dark:text-dq-300">🧰 DBMS:</span> {sheet.dbmsName || '-'}
                  <br />
                  <span className="text-slate-500 dark:text-dq-300">หน้าที่ของ DBMS:</span> {sheet.dbmsJobs || '-'}
                  <br />
                  <span className="text-slate-500 dark:text-dq-300">ผู้ใช้และสิทธิ์:</span> {sheet.users || '-'}
                </p>
              )}
              {cfg.graphdoc && (
                <>
                  {graph.nodes.length >= 2 && graph.nodes.length <= 9 && (
                    <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
                      <GraphView g={graph} pos={circlePos(graph.nodes.length)} label={`กราฟ ${graph.nodes.length} จุด ${graph.edges.length} เส้น`} edgeOn={() => true} />
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">
                    <span className="text-slate-500 dark:text-dq-300">🔗 เส้นความสัมพันธ์:</span> {gLinks.length ? gLinks.map(([a, b]) => `${a} – ${b}`).join(' · ') : '-'}
                    <br />
                    <span className="text-slate-500 dark:text-dq-300">เพื่อนของเพื่อน/เส้นทาง:</span> {sheet.graphHops || '-'}
                    <br />
                    <span className="text-slate-500 dark:text-dq-300">📄 เอกสาร:</span> {docFields.length ? docFields.map(([k, v]) => `${k}: ${v}`).join(' · ') : '-'}
                    <br />
                    <span className="text-slate-500 dark:text-dq-300">ช่องที่ตารางไม่มี:</span> {sheet.docExtra || '-'}
                    <br />
                    <span className="text-slate-500 dark:text-dq-300">🧭 โมเดลที่เลือก:</span> {sheet.model || '-'}
                  </p>
                </>
              )}
              {cfg.bst && (
                <>
                  {keys.length > 0 && (
                    <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
                      <BstTreeView tree={tree} label={`ต้นไม้จากคีย์ ${keys.join(', ')}`} />
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">
                    <span className="text-slate-500 dark:text-dq-300">🌳 คีย์ที่ใส่:</span> {sheet.bstKeys || '-'}
                    <br />
                    <span className="text-slate-500 dark:text-dq-300">เส้นทางค้นหา:</span> {sheet.bstPath || '-'}
                    <br />
                    <span className="text-slate-500 dark:text-dq-300">🧭 โมเดลที่เลือก:</span> {sheet.model || '-'}
                  </p>
                </>
              )}
              {submit}
            </>
          )}

          {!disabled && missingHere.length > 0 && <p className="text-slate-600 dark:text-dq-300">ยังขาด: {missingHere.join(' · ')}</p>}
        </motion.section>
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={navBtn} disabled={at === 0} onClick={() => go(at - 1)}>
          ← ก่อนหน้า
        </button>
        {at < all.length - 1 && (
          <button type="button" className={nextBtn} disabled={!disabled && missingHere.length > 0} onClick={() => go(at + 1)}>
            {at === all.length - 2 ? 'ตรวจทานก่อนส่ง →' : 'ถัดไป →'}
          </button>
        )}
      </div>
    </div>
  )
}
