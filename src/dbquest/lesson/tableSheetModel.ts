import { parseKeys } from '../bst'
import { MIN_DOC_FIELDS, MIN_LINKS, parseDoc, parseLinks } from '../graph'

// ใบงานแบบ "ตาราง": นักเรียนออกแบบตาราง (ชื่อตาราง เขตข้อมูล ระเบียนตัวอย่าง คีย์หลัก + เหตุผล)
// เก็บเป็น JSON ในช่อง content.text เดิม (เซิร์ฟเวอร์รับใบงานแบบข้อความ) — หน้าครูแปลงกลับเป็นตารางได้

// why/query: ใบงานมีส่วน "ทำไมต้องใช้ฐานข้อมูล" และ "ตั้งคำถามสืบค้น (Query) + คำตอบจากข้อมูลตัวอย่าง"
// hierarchy: ใบงานมีหน้า "ไล่ลำดับชั้นข้อมูล" (คาบ 3) — เลือกข้อมูล 1 ช่อง นับไบต์/บิต และบอกแฟ้มข้อมูลอื่นในฐานข้อมูลเดียวกัน
// dbms: ใบงานมีหน้า "ระบบจัดการฐานข้อมูล" (คาบ 4) — โปรแกรม DBMS ที่เลือก หน้าที่ของ DBMS ในระบบนี้ และผู้ใช้แต่ละกลุ่มกับสิทธิ์
// bst: ใบงานมีหน้า "ต้นไม้ทวิภาคของคีย์" + "เลือกโมเดล" (คาบ 5) — คีย์ตัวเลขอย่างน้อย BST_MIN_KEYS ตัว (วาดต้นไม้ให้เอง) เส้นทางค้นหา 1 คีย์ และโมเดลที่เหมาะพร้อมเหตุผล
// graphdoc: ใบงานมีหน้า "กราฟของระบบ" (เส้นความสัมพันธ์ ≥ MIN_LINKS เส้น + เพื่อนของเพื่อน/เส้นทาง) · "เอกสารของระบบ" (≥ MIN_DOC_FIELDS เขตข้อมูล + ช่องที่ตารางไม่มี) และ "เลือกโมเดล" (คาบ 6)
export type TableSheetConfig = { minFields: number; maxFields: number; rows: number; why?: boolean; query?: boolean; hierarchy?: boolean; dbms?: boolean; bst?: boolean; graphdoc?: boolean }

export const BST_MIN_KEYS = 5

export type TableSheet = {
  kind: 'table'
  system: string
  table: string
  fields: string[]
  rows: string[][]
  pk: number | null
  reason: string
  why: string
  query: string
  queryResult: string
  // ช่องข้อมูลที่เลือก [แถว, คอลัมน์] · วิธีนับไบต์/บิต · แฟ้มข้อมูลอื่นที่ระบบควรมี
  pick: [number, number] | null
  bytes: string
  files: string
  // โปรแกรม DBMS · หน้าที่ของ DBMS ที่ช่วยระบบนี้ · ผู้ใช้และสิทธิ์
  dbmsName: string
  dbmsJobs: string
  users: string
  // คีย์ที่ใส่ลงต้นไม้ (ข้อความ คั่นด้วยจุลภาค) · เส้นทางค้นหา 1 คีย์ + จำนวนครั้งที่เทียบ · โมเดลที่เหมาะ + เหตุผล
  bstKeys: string
  bstPath: string
  model: string
  // คาบ 6: เส้นของกราฟ (บรรทัดละ 1 เส้น "ก - ข") · คำตอบเพื่อนของเพื่อน/เส้นทาง · เอกสาร 1 ใบ (บรรทัดละ 1 เขตข้อมูล "ชื่อ: ค่า") · ช่องที่เอกสารมีได้แต่ตารางไม่มี
  graphLinks: string
  graphHops: string
  docText: string
  docExtra: string
}

export function emptySheet(cfg: TableSheetConfig): TableSheet {
  return {
    kind: 'table',
    system: '',
    table: '',
    fields: Array.from({ length: cfg.minFields }, () => ''),
    rows: Array.from({ length: cfg.rows }, () => Array.from({ length: cfg.minFields }, () => '')),
    pk: null,
    reason: '',
    why: '',
    query: '',
    queryResult: '',
    pick: null,
    bytes: '',
    files: '',
    dbmsName: '',
    dbmsJobs: '',
    users: '',
    bstKeys: '',
    bstPath: '',
    model: '',
    graphLinks: '',
    graphHops: '',
    docText: '',
    docExtra: '',
  }
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isIdx = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

function parsePick(v: unknown, rows: number, cols: number): [number, number] | null {
  if (!Array.isArray(v) || !isIdx(v[0]) || !isIdx(v[1])) return null
  return v[0] < rows && v[1] < cols ? [v[0], v[1]] : null
}

// ข้อความในช่องที่เลือก (ไม่มี/ช่องว่าง = '')
export function pickedValue(s: TableSheet): string {
  return s.pick ? (s.rows[s.pick[0]]?.[s.pick[1]] ?? '').trim() : ''
}

// แปลงข้อความที่ส่งไปแล้วกลับเป็นตาราง (ไม่ใช่ใบงานแบบตาราง = null)
export function parseSheet(text: string | undefined): TableSheet | null {
  if (!text || !text.startsWith('{')) return null
  try {
    const o = JSON.parse(text) as Record<string, unknown>
    if (o.kind !== 'table' || !Array.isArray(o.fields) || !Array.isArray(o.rows)) return null
    const fields = o.fields.filter(isStr)
    const rows = o.rows.filter(Array.isArray).map((r: unknown[]) => fields.map((_, i) => (isStr(r[i]) ? r[i] : '')))
    const pk = typeof o.pk === 'number' && o.pk >= 0 && o.pk < fields.length ? o.pk : null
    const str = (v: unknown) => (isStr(v) ? v : '')
    return {
      kind: 'table',
      system: str(o.system),
      table: str(o.table),
      fields,
      rows,
      pk,
      reason: str(o.reason),
      why: str(o.why),
      query: str(o.query),
      queryResult: str(o.queryResult),
      pick: parsePick(o.pick, rows.length, fields.length),
      bytes: str(o.bytes),
      files: str(o.files),
      dbmsName: str(o.dbmsName),
      dbmsJobs: str(o.dbmsJobs),
      users: str(o.users),
      bstKeys: str(o.bstKeys),
      bstPath: str(o.bstPath),
      model: str(o.model),
      graphLinks: typeof o.graphLinks === 'string' ? o.graphLinks : '',
      graphHops: str(o.graphHops),
      docText: typeof o.docText === 'string' ? o.docText : '',
      docExtra: str(o.docExtra),
    }
  } catch {
    return null
  }
}

// โหลดฉบับที่เคยส่ง แล้วเติมช่องให้ครบตามโจทย์
export function loadSheet(text: string | undefined, cfg: TableSheetConfig): TableSheet {
  const s = parseSheet(text)
  if (!s) return emptySheet(cfg)
  const width = Math.min(cfg.maxFields, Math.max(cfg.minFields, s.fields.length))
  const pad = (a: string[]) => Array.from({ length: width }, (_, i) => a[i] ?? '')
  const rows = Array.from({ length: Math.max(cfg.rows, s.rows.length) }, (_, r) => pad(s.rows[r] ?? []))
  return { ...s, fields: pad(s.fields), rows, pk: s.pk != null && s.pk < width ? s.pk : null, pick: s.pick && s.pick[1] < width ? s.pick : null }
}

export function serializeSheet(s: TableSheet): string {
  const t = (v: string) => v.trim()
  return JSON.stringify({
    ...s,
    system: t(s.system),
    table: t(s.table),
    fields: s.fields.map(t),
    rows: s.rows.map((r) => r.map(t)),
    reason: t(s.reason),
    why: t(s.why),
    query: t(s.query),
    queryResult: t(s.queryResult),
    bytes: t(s.bytes),
    files: t(s.files),
    dbmsName: t(s.dbmsName),
    dbmsJobs: t(s.dbmsJobs),
    users: t(s.users),
    bstKeys: t(s.bstKeys),
    bstPath: t(s.bstPath),
    model: t(s.model),
    graphLinks: s.graphLinks.trim(),
    graphHops: t(s.graphHops),
    docText: s.docText.trim(),
    docExtra: t(s.docExtra),
  })
}

export function addField(s: TableSheet): TableSheet {
  return { ...s, fields: [...s.fields, ''], rows: s.rows.map((r) => [...r, '']) }
}

export function removeField(s: TableSheet, col: number): TableSheet {
  const pk = s.pk == null || s.pk === col ? null : s.pk > col ? s.pk - 1 : s.pk
  const pick: [number, number] | null = !s.pick || s.pick[1] === col ? null : [s.pick[0], s.pick[1] > col ? s.pick[1] - 1 : s.pick[1]]
  return { ...s, fields: s.fields.filter((_, i) => i !== col), rows: s.rows.map((r) => r.filter((_, i) => i !== col)), pk, pick }
}

// สิ่งที่ยังขาดก่อนส่ง (ว่าง = ส่งได้)
export function missingParts(s: TableSheet, cfg: TableSheetConfig): string[] {
  const out: string[] = []
  if (!s.system.trim()) out.push('ระบบที่เลือก')
  if (!s.table.trim()) out.push('ชื่อตาราง')
  const named = s.fields.map((f, i) => (f.trim() ? i : -1)).filter((i) => i >= 0)
  if (named.length < cfg.minFields) out.push(`ชื่อเขตข้อมูลอย่างน้อย ${cfg.minFields} ช่อง`)
  const fullRows = s.rows.filter((r) => named.length > 0 && named.every((i) => r[i]?.trim())).length
  if (fullRows < cfg.rows) out.push(`ข้อมูลระเบียนให้ครบ ${cfg.rows} แถว`)
  if (s.pk == null || !s.fields[s.pk]?.trim()) out.push('เลือกคีย์หลัก')
  if (!s.reason.trim()) out.push('เหตุผลที่คีย์หลักไม่ซ้ำ')
  if (cfg.why && !s.why.trim()) out.push('ทำไมระบบนี้ต้องใช้ฐานข้อมูล')
  if (cfg.query && !s.query.trim()) out.push('คำถามสืบค้น (Query)')
  if (cfg.query && !s.queryResult.trim()) out.push('คำตอบของคำถามสืบค้น')
  if (cfg.hierarchy && !pickedValue(s)) out.push('เลือกข้อมูล 1 ช่องจากระเบียน')
  if (cfg.hierarchy && !s.bytes.trim()) out.push('นับไบต์และบิตของข้อมูลที่เลือก')
  if (cfg.hierarchy && !s.files.trim()) out.push('แฟ้มข้อมูลอื่นในฐานข้อมูลเดียวกัน')
  if (cfg.dbms && !s.dbmsName.trim()) out.push('โปรแกรม DBMS ที่เลือกใช้')
  if (cfg.dbms && !s.dbmsJobs.trim()) out.push('หน้าที่ของ DBMS ในระบบนี้')
  if (cfg.dbms && !s.users.trim()) out.push('ผู้ใช้แต่ละกลุ่มและสิทธิ์')
  if (cfg.bst && parseKeys(s.bstKeys).length < BST_MIN_KEYS) out.push(`คีย์ตัวเลขอย่างน้อย ${BST_MIN_KEYS} ตัว`)
  if (cfg.bst && !s.bstPath.trim()) out.push('เส้นทางค้นหาและจำนวนครั้งที่เทียบ')
  if (cfg.graphdoc && parseLinks(s.graphLinks).length < MIN_LINKS) out.push(`เส้นความสัมพันธ์อย่างน้อย ${MIN_LINKS} เส้น`)
  if (cfg.graphdoc && !s.graphHops.trim()) out.push('เพื่อนของเพื่อนหรือเส้นทางในกราฟ')
  if (cfg.graphdoc && parseDoc(s.docText).length < MIN_DOC_FIELDS) out.push(`เอกสารตัวอย่างอย่างน้อย ${MIN_DOC_FIELDS} เขตข้อมูล`)
  if (cfg.graphdoc && !s.docExtra.trim()) out.push('เขตข้อมูลที่เอกสารมีได้แต่ตารางไม่มี')
  if ((cfg.bst || cfg.graphdoc) && !s.model.trim()) out.push('โมเดลที่เหมาะพร้อมเหตุผล')
  return out
}

// ใบงานทีละหน้า: แต่ละหน้ารับผิดชอบส่วนที่ขาดของตัวเอง (ชื่อใน missingParts)
export type SheetPage = { id: 'system' | 'fields' | 'records' | 'hierarchy' | 'pk' | 'dbms' | 'bst' | 'graph' | 'doc' | 'model' | 'query'; icon: string; title: string; parts: string[] }

export function sheetPages(cfg: TableSheetConfig): SheetPage[] {
  return [
    { id: 'system', icon: '🏪', title: 'เลือกระบบ', parts: ['ระบบที่เลือก', 'ทำไมระบบนี้ต้องใช้ฐานข้อมูล'] },
    { id: 'fields', icon: '🧩', title: 'ตารางและเขตข้อมูล', parts: ['ชื่อตาราง', `ชื่อเขตข้อมูลอย่างน้อย ${cfg.minFields} ช่อง`] },
    { id: 'records', icon: '📄', title: 'ระเบียนตัวอย่าง', parts: [`ข้อมูลระเบียนให้ครบ ${cfg.rows} แถว`] },
    ...(cfg.hierarchy
      ? [{ id: 'hierarchy' as const, icon: '🪜', title: 'ไล่ลำดับชั้นข้อมูล', parts: ['เลือกข้อมูล 1 ช่องจากระเบียน', 'นับไบต์และบิตของข้อมูลที่เลือก', 'แฟ้มข้อมูลอื่นในฐานข้อมูลเดียวกัน'] }]
      : []),
    { id: 'pk', icon: '🔑', title: 'คีย์หลัก', parts: ['เลือกคีย์หลัก', 'เหตุผลที่คีย์หลักไม่ซ้ำ'] },
    ...(cfg.dbms
      ? [{ id: 'dbms' as const, icon: '🧰', title: 'ระบบจัดการฐานข้อมูล', parts: ['โปรแกรม DBMS ที่เลือกใช้', 'หน้าที่ของ DBMS ในระบบนี้', 'ผู้ใช้แต่ละกลุ่มและสิทธิ์'] }]
      : []),
    ...(cfg.bst
      ? [
          { id: 'bst' as const, icon: '🌳', title: 'ต้นไม้ทวิภาค', parts: [`คีย์ตัวเลขอย่างน้อย ${BST_MIN_KEYS} ตัว`, 'เส้นทางค้นหาและจำนวนครั้งที่เทียบ'] },
          { id: 'model' as const, icon: '🧭', title: 'เลือกโมเดล', parts: ['โมเดลที่เหมาะพร้อมเหตุผล'] },
        ]
      : []),
    ...(cfg.graphdoc
      ? [
          { id: 'graph' as const, icon: '🔗', title: 'กราฟของระบบ', parts: [`เส้นความสัมพันธ์อย่างน้อย ${MIN_LINKS} เส้น`, 'เพื่อนของเพื่อนหรือเส้นทางในกราฟ'] },
          { id: 'doc' as const, icon: '📄', title: 'เอกสารของระบบ', parts: [`เอกสารตัวอย่างอย่างน้อย ${MIN_DOC_FIELDS} เขตข้อมูล`, 'เขตข้อมูลที่เอกสารมีได้แต่ตารางไม่มี'] },
          { id: 'model' as const, icon: '🧭', title: 'เลือกโมเดล', parts: ['โมเดลที่เหมาะพร้อมเหตุผล'] },
        ]
      : []),
    ...(cfg.query ? [{ id: 'query' as const, icon: '🔍', title: 'ลองสืบค้น', parts: ['คำถามสืบค้น (Query)', 'คำตอบของคำถามสืบค้น'] }] : []),
  ]
}

export function pageMissing(s: TableSheet, cfg: TableSheetConfig, page: SheetPage): string[] {
  const all = missingParts(s, cfg)
  return page.parts.filter((p) => all.includes(p))
}

// ค่าในคอลัมน์คีย์หลักซ้ำกันไหม (เตือนนักเรียน ไม่บังคับ)
export function pkHasDuplicates(s: TableSheet): boolean {
  if (s.pk == null) return false
  const vals = s.rows.map((r) => r[s.pk!]?.trim().toLowerCase()).filter(Boolean)
  return new Set(vals).size !== vals.length
}
