import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { sessionContentSchema } from '@/content/lesson'
import { BlockView } from './Blocks'
import { composeGuide, FREE_SLOT, savedSlots } from './warmupGuide'
import { QuizRunner } from './QuizRunner'
import { QuizExam } from './QuizExam'
import { emptySheet, loadSheet, missingParts, pageMissing, serializeSheet, sheetPages } from './tableSheetModel'
import { WorksheetWizard } from './WorksheetWizard'
import { guessText, MODEL_CHOICES, ModelSortWarmup, NET_LINKS, NET_PLAYLISTS, NET_SONGS, STAGES, TABLE_ROWS, TREE_ALBUMS } from './warmupModels'
import { INSERT_KEYS, insertStory, LAB_START, MODELS_RECAP, NW_STEPS, RL_STEPS, SEARCH_KEYS, SEARCH_TREE, SK_STEPS, TP_STEPS } from './treeWidgets'
import { byteChar, byteCount, byteValue, DBMS_RECAP, DBQ_WIDGETS, DM_STEPS, drillStars, FD_STEPS, GUARD_CASES, HZ_LEVELS, pkProblems, RecapBoard, runQuery, searchSteps } from './widgets'

const s02 = sessionContentSchema.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL('../../content/units/s02.json', import.meta.url)), 'utf8')),
)

describe('คาบ 2 DB Quest แบบใหม่', () => {
  it('มีช่องไกด์ทั้งคำถามก่อนเรียนและคำถามชวนคิดทุกข้อ', () => {
    expect(s02.intro?.guide?.length).toBeGreaterThanOrEqual(2)
    expect(s02.warmupGuide?.length).toBe(s02.warmup.length)
    for (const g of s02.warmupGuide ?? []) expect(g.length).toBeGreaterThanOrEqual(2)
  })

  it('ทุกการ์ดมีภารกิจ ไอคอน และสื่อโต้ตอบ', () => {
    for (const c of s02.cards) {
      expect(c.goal, c.id).toBeTruthy()
      expect(c.icon, c.id).toBeTruthy()
      expect(c.blocks.some((b) => b.kind === 'widget' || b.kind === 'flow'), c.id).toBe(true)
    }
  })

  it('ชื่อ widget ทุกตัวมีอยู่จริง และทุกบล็อกเรนเดอร์ได้', () => {
    for (const c of s02.cards)
      for (const b of c.blocks) {
        if (b.kind === 'widget') expect(DBQ_WIDGETS[b.name], b.name).toBeDefined()
        expect(renderToString(<BlockView block={b} />).length).toBeGreaterThan(0)
      }
  })
})

describe('ขั้นฝึกปฏิบัติแบบด่าน คาบ 2', () => {
  it('มีด่านครบทุกข้อ และตัวช่วยทุกตัวมีอยู่จริง', () => {
    expect(s02.practiceLevels?.length).toBe(s02.practice.length)
    for (const lv of s02.practiceLevels ?? []) if (lv.widget) expect(DBQ_WIDGETS[lv.widget], lv.widget).toBeDefined()
  })

  it('เกมซ้อมเพิ่ม: กลุ่มถูกต้อง มีครบทุกกลุ่ม และไม่ใช้ข้อเดียวกับคำถามที่คิดคะแนน', () => {
    const graded = JSON.stringify(s02.practice)
    const drills = (s02.practiceBonus ?? []).filter((b) => b.kind === 'drill')
    expect(drills.length).toBeGreaterThan(0)
    for (const d of drills) {
      expect(new Set(d.items.map((x) => x.group)).size).toBe(d.groups.length)
      for (const x of d.items) {
        expect(x.group).toBeLessThan(d.groups.length)
        expect(graded.includes(x.text), x.text).toBe(false)
      }
      expect(renderToString(<BlockView block={d} />)).toContain('เริ่มเลย')
    }
  })

  it('ตัวช่วยและแผนที่ด่านเรนเดอร์ได้', () => {
    for (const name of ['pk-rules', 'records-grid']) {
      const W = DBQ_WIDGETS[name]!
      expect(renderToString(<W />).length).toBeGreaterThan(0)
    }
    const html = renderToString(
      <QuizRunner questions={s02.practice} solved={new Set()} attempted={new Set()} onChecked={() => {}} levels={s02.practiceLevels} />,
    )
    expect(html).toContain('แผนที่ด่าน')
    expect(html).toContain(s02.practiceLevels![0]!.title)
  })

  it('ดาวเกมซ้อม: 90% = 3 ดาว, 70% = 2, 50% = 1', () => {
    expect([drillStars(9, 10), drillStars(7, 10), drillStars(5, 10), drillStars(4, 10)]).toEqual([3, 2, 1, 0])
  })
})

describe('สื่อโต้ตอบ', () => {
  it('แข่งค้นหา: สมุดดูครึ่งเล่ม รายชื่อเรียงแล้วตัดครึ่ง', () => {
    expect(searchSteps(500)).toEqual({ notebook: 250, phone: 9 })
    expect(searchSteps(1000).phone).toBe(10)
  })

  it('ทดสอบคีย์หลัก: หาแถวซ้ำและแถวว่าง', () => {
    expect(pkProblems(['B101', 'B102', 'B103'])).toEqual({ dup: [], empty: [], ok: true })
    expect(pkProblems(['ก', 'ก', 'ข'])).toMatchObject({ dup: [0, 1], ok: false })
    expect(pkProblems(['ครูเอ', '', 'ป้าแดง'])).toMatchObject({ dup: [], empty: [1], ok: false })
  })

  it('สืบค้น: ไม่มีเงื่อนไข = ทุกแถว มีเงื่อนไข = เฉพาะที่ตรง', () => {
    expect(runQuery('nickname', null)).toHaveLength(6)
    expect(runQuery('nickname', 'มิว').map((r) => r.name)).toEqual(['ณิชา', 'พิมพ์ชนก', 'ปาย'])
    expect(runQuery('room', 'ม.5/2')).toHaveLength(2)
  })
})

describe('ช่องไกด์เปิดคาบ', () => {
  const slots = [{ label: 'A' }, { label: 'B' }]
  it('รวมคำตอบเป็นบรรทัด "ป้าย: คำตอบ" ข้ามช่องว่าง', () => {
    expect(composeGuide(slots, ['x', ' '])).toBe('A: x')
    expect(composeGuide(slots, ['x', 'y'])).toBe('A: x\nB: y')
    expect(composeGuide([FREE_SLOT], ['คิดว่า…'])).toBe('คิดว่า…')
  })
  it('ดึงคำตอบเดิมกลับตามรูปช่อง ข้อมูลเสียได้ช่องว่าง', () => {
    expect(savedSlots({ slots: [['a', 'b'], ['c']] }, [2, 2])).toEqual([['a', 'b'], ['c', '']])
    expect(savedSlots({ guess: 'old' }, [2])).toEqual([['', '']])
    expect(savedSlots(undefined, [1, 1])).toEqual([[''], ['']])
    expect(savedSlots({ slots: [[1, null]] }, [2])).toEqual([['', '']])
  })
})

describe('ใบงานคาบ 2 แบบทีละหน้า', () => {
  const cfg = s02.worksheet!.table!
  it('ใบงานครอบคลุมทุกเรื่องของคาบ (ฐานข้อมูล เขตข้อมูล ระเบียน คีย์หลัก สืบค้น)', () => {
    expect(cfg.why && cfg.query).toBe(true)
    expect(sheetPages(cfg).map((p) => p.id)).toEqual(['system', 'fields', 'records', 'pk', 'query'])
  })

  it('แต่ละหน้ารู้ว่าตัวเองยังขาดอะไร และทุกส่วนที่ขาดอยู่ในหน้าใดหน้าหนึ่ง', () => {
    const empty = emptySheet(cfg)
    const all = missingParts(empty, cfg)
    const pages = sheetPages(cfg)
    expect(pages.flatMap((p) => pageMissing(empty, cfg, p)).sort()).toEqual([...all].sort())
    const filled = { ...empty, system: 'ร้านชานม', why: 'ข้อมูลเยอะ' }
    expect(pageMissing(filled, cfg, pages[0]!)).toEqual([])
    expect(pageMissing(filled, cfg, pages[4]!)).toEqual(['คำถามสืบค้น (Query)', 'คำตอบของคำถามสืบค้น'])
  })

  it('ส่งแล้วโหลดกลับได้ครบรวมส่วนใหม่ ฉบับเก่าที่ไม่มีส่วนใหม่ยังเปิดได้', () => {
    const s = { ...emptySheet(cfg), why: 'เร็ว', query: 'ใครแต้มครบ', queryResult: 'แพรว' }
    expect(loadSheet(serializeSheet(s), cfg)).toMatchObject({ why: 'เร็ว', query: 'ใครแต้มครบ', queryResult: 'แพรว' })
    const old = JSON.stringify({ kind: 'table', system: 'x', table: 't', fields: ['a'], rows: [['1']], pk: 0, reason: 'r' })
    expect(loadSheet(old, cfg)).toMatchObject({ why: '', query: '', queryResult: '' })
  })

  it('หน้าใบงานเรนเดอร์ได้ (เริ่มที่หน้าแรกที่ยังไม่ครบ)', () => {
    const html = renderToString(<WorksheetWizard sheet={emptySheet(cfg)} cfg={cfg} disabled={false} onChange={() => {}} submit={null} />).replace(/<!-- -->/g, "")
    expect(html).toContain('หน้า 1/6')
    expect(html).toContain('ทำไมต้องใช้ฐานข้อมูล')
  })
})

const s03 = sessionContentSchema.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL('../../content/units/s03.json', import.meta.url)), 'utf8')),
)

describe('คาบ 3 DB Quest ลำดับชั้นของข้อมูล', () => {
  it('เป็นคาบแบบใหม่: ช่องไกด์ครบ ทุกการ์ดมีภารกิจ ไอคอน และสื่อ', () => {
    expect(s03.intro?.guide?.length).toBeGreaterThanOrEqual(2)
    expect(s03.warmupGuide?.length).toBe(s03.warmup.length)
    for (const c of s03.cards) {
      expect(c.goal, c.id).toBeTruthy()
      expect(c.icon, c.id).toBeTruthy()
      expect(c.blocks.some((b) => ['widget', 'flow', 'diagram'].includes(b.kind)), c.id).toBe(true)
    }
    const kinds = s03.cards.flatMap((c) => c.blocks.map((b) => (b.kind === 'diagram' ? `diagram:${b.type}` : b.kind)))
    expect(kinds).toEqual(expect.arrayContaining(['flow', 'diagram:compare', 'diagram:hub', 'diagram:layers', 'widget']))
  })

  it('ชื่อ widget ทุกตัวมีอยู่จริง และทุกบล็อกเรนเดอร์ได้', () => {
    for (const c of s03.cards)
      for (const b of c.blocks) {
        if (b.kind === 'widget') expect(DBQ_WIDGETS[b.name], b.name).toBeDefined()
        expect(renderToString(<BlockView block={b} />).length).toBeGreaterThan(0)
      }
    for (const lv of s03.practiceLevels ?? []) if (lv.widget) expect(DBQ_WIDGETS[lv.widget], lv.widget).toBeDefined()
    expect(s03.practiceLevels?.length).toBe(s03.practice.length)
    expect(s03.closing?.levels?.length).toBe(s03.closing?.questions.length)
  })

  it('เกมซ้อมไม่ซ้ำคำถามที่คิดคะแนน และมีครบทุกกลุ่ม', () => {
    const graded = JSON.stringify([...s03.practice, ...s03.cards.map((c) => c.check), ...(s03.closing?.questions ?? []), ...(s03.quiz?.questions ?? [])])
    for (const d of (s03.practiceBonus ?? []).filter((b) => b.kind === 'drill')) {
      expect(new Set(d.items.map((x) => x.group)).size).toBe(d.groups.length)
      for (const x of d.items) expect(graded.includes(x.text), x.text).toBe(false)
    }
  })

  it('สวิตช์บิต: 01000001 = 65 = A · นับไบต์: อังกฤษ 1 ไบต์ ไทย 3 ไบต์', () => {
    expect(byteValue([0, 1, 0, 0, 0, 0, 0, 1])).toBe(65)
    expect(byteChar(65)).toBe('A')
    expect(byteChar(0)).toBeNull()
    expect(byteCount('Mew').bytes).toBe(3)
    expect(byteCount('ก').bytes).toBe(3)
    const html = renderToString(<BlockView block={{ kind: 'widget', name: 'byte-counter' }} />).replace(/<!-- -->/g, '')
    expect(html).toContain('3 ไบต์')
    expect(html).toContain('24 บิต')
  })

  it('ซูมลำดับชั้นเล่นเอง ไม่มีปุ่มหยุด และผังสรุปใช้ภาพลำดับชั้นตรงลำดับคำ', () => {
    const zoom = renderToString(<BlockView block={{ kind: 'widget', name: 'data-zoom' }} />)
    expect(zoom).toContain('ซูมดูข้อมูล')
    expect(zoom).toContain('บิต (Bit)')
    expect(zoom).not.toContain('หยุด')
    expect(s03.recap?.items.map((i) => i.term)).toEqual(HZ_LEVELS.map((l) => l.label))
    const html = renderToString(<RecapBoard items={s03.recap!.items} visual="recap-hierarchy" />)
    expect(html).toContain('ฐานข้อมูลโรงเรียน')
    expect(html).toContain('แฟ้มข้อมูล')
  })

  it('ใบงาน: มีหน้าไล่ลำดับชั้น เลือกช่องข้อมูลได้ และโหลดกลับได้ครบ', () => {
    const cfg = s03.worksheet!.table!
    expect(sheetPages(cfg).map((p) => p.id)).toEqual(['system', 'fields', 'records', 'hierarchy', 'pk'])
    const empty = emptySheet(cfg)
    const pages = sheetPages(cfg)
    expect(pages.flatMap((p) => pageMissing(empty, cfg, p)).sort()).toEqual([...missingParts(empty, cfg)].sort())
    const s = { ...empty, fields: ['รหัส', 'ชื่อ', 'ห้อง'], rows: [['M001', 'Mew', '5/1'], ['', '', ''], ['', '', '']], pick: [0, 0] as [number, number], bytes: '4 ไบต์ = 32 บิต', files: 'แฟ้มเมนู แฟ้มการซื้อ' }
    expect(pageMissing(s, cfg, pages[3]!)).toEqual([])
    expect(loadSheet(serializeSheet(s), cfg)).toMatchObject({ pick: [0, 0], bytes: '4 ไบต์ = 32 บิต', files: 'แฟ้มเมนู แฟ้มการซื้อ' })
    // ช่องที่เลือกว่าง = ยังไม่ครบ · ฉบับเก่าไม่มีส่วนนี้ยังเปิดได้
    expect(pageMissing({ ...s, pick: [1, 0] }, cfg, pages[3]!)).toContain('เลือกข้อมูล 1 ช่องจากระเบียน')
    expect(loadSheet(JSON.stringify({ kind: 'table', fields: ['a'], rows: [['1']], pk: 0 }), cfg)).toMatchObject({ pick: null, bytes: '', files: '' })
    const html = renderToString(<WorksheetWizard sheet={empty} cfg={cfg} disabled={false} onChange={() => {}} submit={null} />).replace(/<!-- -->/g, '')
    expect(html).toContain('หน้า 1/6')
    expect(html).toContain('ไล่ลำดับชั้นข้อมูล')
  })
})

describe('สอบท้ายคาบ 3', () => {
  it('มี 10 ข้อ id ไม่ซ้ำ และไม่ซ้ำกับคำถามอื่นในคาบ', () => {
    const qs = s03.quiz!.questions
    expect(qs).toHaveLength(10)
    const others = new Set([...s03.practice, ...s03.cards.map((c) => c.check), ...(s03.closing?.questions ?? [])].map((q) => q.prompt))
    for (const q of qs) expect(others.has(q.prompt), q.id).toBe(false)
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length)
  })
  it('หน้าเริ่มสอบและหน้าผลสอบเรนเดอร์ได้', () => {
    const intro = renderToString(<QuizExam no={3} quiz={s03.quiz!} result={null} preview={false} onSubmitted={() => {}} />).replace(/<!-- -->/g, '')
    expect(intro).toContain('เริ่มทำข้อสอบ')
    expect(intro).toContain('10 ข้อ')
    const detail = Object.fromEntries(s03.quiz!.questions.map((q, i) => [q.id, i < 7]))
    const res = renderToString(<QuizExam no={3} quiz={s03.quiz!} result={{ score: 7, max: 10, detail }} preview={false} onSubmitted={() => {}} />).replace(/<!-- -->/g, '')
    expect(res).toContain('7/10')
    expect(res).toContain('ทดสอบท้ายหน่วย')
  })
})

const s04 = sessionContentSchema.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL('../../content/units/s04.json', import.meta.url)), 'utf8')),
)

describe('คาบ 4 DB Quest ฐานข้อมูลกับ DBMS', () => {
  it('เป็นคาบแบบใหม่: ช่องไกด์ครบ ทุกการ์ดมีภารกิจ ไอคอน และสื่อ', () => {
    expect(s04.intro?.guide?.length).toBeGreaterThanOrEqual(2)
    expect(s04.warmupGuide?.length).toBe(s04.warmup.length)
    for (const c of s04.cards) {
      expect(c.goal, c.id).toBeTruthy()
      expect(c.icon, c.id).toBeTruthy()
      expect(c.blocks.some((b) => ['widget', 'flow', 'diagram'].includes(b.kind)), c.id).toBe(true)
    }
    const kinds = s04.cards.flatMap((c) => c.blocks.map((b) => (b.kind === 'diagram' ? `diagram:${b.type}` : b.kind)))
    expect(kinds).toEqual(expect.arrayContaining(['diagram:compare', 'diagram:hub', 'diagram:layers', 'widget']))
  })

  it('ชื่อ widget ทุกตัวมีอยู่จริง และทุกบล็อกเรนเดอร์ได้', () => {
    for (const c of s04.cards)
      for (const b of c.blocks) {
        if (b.kind === 'widget') expect(DBQ_WIDGETS[b.name], b.name).toBeDefined()
        expect(renderToString(<BlockView block={b} />).length).toBeGreaterThan(0)
      }
    for (const lv of s04.practiceLevels ?? []) if (lv.widget) expect(DBQ_WIDGETS[lv.widget], lv.widget).toBeDefined()
    expect(s04.practiceLevels?.length).toBe(s04.practice.length)
    expect(s04.closing?.levels?.length).toBe(s04.closing?.questions.length)
  })

  it('เกมซ้อมไม่ซ้ำคำถามที่คิดคะแนน และมีครบทุกกลุ่ม', () => {
    const graded = JSON.stringify([...s04.practice, ...s04.cards.map((c) => c.check), ...(s04.closing?.questions ?? []), ...(s04.quiz?.questions ?? [])])
    for (const d of (s04.practiceBonus ?? []).filter((b) => b.kind === 'drill')) {
      expect(new Set(d.items.map((x) => x.group)).size).toBe(d.groups.length)
      for (const x of d.items) expect(graded.includes(x.text), x.text).toBe(false)
    }
  })

  it('ภาพเคลื่อนไหวเล่นเอง ไม่มีปุ่มหยุด · คำขอ 5 แบบครบทุกหน้าที่ · ผังสรุปตรงลำดับคำ', () => {
    const fd = renderToString(<BlockView block={{ kind: 'widget', name: 'file-vs-db' }} />).replace(/<!-- -->/g, '')
    expect(fd).toContain('ใช้ฐานข้อมูลร่วมกัน')
    expect(fd).toContain('ครูประจำชั้น')
    expect(fd).not.toContain('หยุด')
    const dm = renderToString(<BlockView block={{ kind: 'widget', name: 'dbms-middle' }} />).replace(/<!-- -->/g, '')
    expect(dm).toContain('ผ่าน DBMS')
    expect(dm).not.toContain('หยุด')
    expect(FD_STEPS).toHaveLength(4)
    expect(DM_STEPS).toHaveLength(4)
    expect(new Set(GUARD_CASES.map((g) => g.job)).size).toBe(5)
    const guard = renderToString(<BlockView block={{ kind: 'widget', name: 'dbms-guard' }} />).replace(/<!-- -->/g, '')
    expect(guard).toContain('ส่งคำขอให้ DBMS')
    // สื่อใช้ตัวอย่างต่างจากคำถามเช็กการ์ด 3 (วันเกิด 31 กุมภาพันธ์)
    expect(JSON.stringify(GUARD_CASES)).not.toContain('กุมภาพันธ์')
    expect(s04.recap?.items.map((i) => i.term)).toEqual(DBMS_RECAP)
    const html = renderToString(<RecapBoard items={s04.recap!.items} visual="recap-dbms" />)
    expect(html).toContain('DBMS')
    expect(html).toContain('ฐานข้อมูล')
  })

  it('ใบงาน: มีหน้าระบบจัดการฐานข้อมูล และโหลดกลับได้ครบ', () => {
    const cfg = s04.worksheet!.table!
    expect(sheetPages(cfg).map((p) => p.id)).toEqual(['system', 'fields', 'records', 'pk', 'dbms'])
    const empty = emptySheet(cfg)
    const pages = sheetPages(cfg)
    expect(pages.flatMap((p) => pageMissing(empty, cfg, p)).sort()).toEqual([...missingParts(empty, cfg)].sort())
    const s = { ...empty, dbmsName: 'MySQL', dbmsJobs: 'ค้นหา / ไม่ให้รหัสซ้ำ / สำรองทุกคืน', users: 'ลูกค้า: ดู · พนักงาน: เพิ่ม/แก้' }
    expect(pageMissing(s, cfg, pages[4]!)).toEqual([])
    expect(loadSheet(serializeSheet(s), cfg)).toMatchObject({ dbmsName: 'MySQL', users: 'ลูกค้า: ดู · พนักงาน: เพิ่ม/แก้' })
    expect(pageMissing({ ...s, users: ' ' }, cfg, pages[4]!)).toContain('ผู้ใช้แต่ละกลุ่มและสิทธิ์')
    // ฉบับเก่าไม่มีส่วนนี้ยังเปิดได้ · ใบงานคาบอื่นไม่ถามส่วนนี้
    expect(loadSheet(JSON.stringify({ kind: 'table', fields: ['a'], rows: [['1']], pk: 0 }), cfg)).toMatchObject({ dbmsName: '', dbmsJobs: '', users: '' })
    expect(missingParts(emptySheet(s03.worksheet!.table!), s03.worksheet!.table!)).not.toContain('โปรแกรม DBMS ที่เลือกใช้')
    const html = renderToString(<WorksheetWizard sheet={empty} cfg={cfg} disabled={false} onChange={() => {}} submit={null} />).replace(/<!-- -->/g, '')
    expect(html).toContain('หน้า 1/6')
    expect(html).toContain('ระบบจัดการฐานข้อมูล')
  })
})

describe('สอบท้ายคาบ 4', () => {
  it('มี 10 ข้อ id ไม่ซ้ำ และไม่ซ้ำกับคำถามอื่นในคาบ', () => {
    const qs = s04.quiz!.questions
    expect(qs).toHaveLength(10)
    const others = new Set([...s04.practice, ...s04.cards.map((c) => c.check), ...(s04.closing?.questions ?? [])].map((q) => q.prompt))
    for (const q of qs) expect(others.has(q.prompt), q.id).toBe(false)
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length)
  })
  it('เฉลยครบทุกข้อที่คิดคะแนน และหน้าเริ่มสอบเรนเดอร์ได้', () => {
    const keys = JSON.parse(readFileSync(fileURLToPath(new URL('../../../supabase/answer_keys/s04.json', import.meta.url)), 'utf8')) as { items: { item_id: string; item_type: string }[] }
    const ids = new Set(keys.items.map((k) => k.item_id))
    const graded = [...s04.cards.map((c) => c.check), ...s04.practice, ...(s04.closing?.questions ?? []), ...s04.quiz!.questions].map((q) => q.id)
    for (const id of [...graded, 'ws-s04']) expect(ids.has(id), id).toBe(true)
    expect(keys.items.filter((k) => k.item_type === 'quiz')).toHaveLength(10)
    const intro = renderToString(<QuizExam no={4} quiz={s04.quiz!} result={null} preview={false} onSubmitted={() => {}} />).replace(/<!-- -->/g, '')
    expect(intro).toContain('เริ่มทำข้อสอบ')
    expect(intro).toContain('10 ข้อ')
  })
})

const s05 = sessionContentSchema.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL('../../content/units/s05.json', import.meta.url)), 'utf8')),
)

describe('คาบ 5 DB Quest โมเดลแบบตาราง ต้นไม้ และเครือข่าย', () => {
  it('เป็นคาบแบบใหม่: ช่องไกด์ครบ ทุกการ์ดมีภารกิจ ไอคอน และสื่อ', () => {
    expect(s05.intro?.guide?.length).toBeGreaterThanOrEqual(2)
    expect(s05.warmupGuide?.length ?? 0).toBe(s05.warmup.length)
    for (const c of s05.cards) {
      expect(c.goal, c.id).toBeTruthy()
      expect(c.icon, c.id).toBeTruthy()
      expect(c.blocks.some((b) => ['widget', 'flow', 'diagram'].includes(b.kind)), c.id).toBe(true)
    }
    const kinds = s05.cards.flatMap((c) => c.blocks.map((b) => (b.kind === 'diagram' ? `diagram:${b.type}` : b.kind)))
    expect(kinds).toEqual(expect.arrayContaining(['diagram:compare', 'diagram:hub', 'diagram:layers', 'widget']))
    expect(s05.game?.slug).toBe('bst-quest')
  })

  it('ชื่อ widget ทุกตัวมีอยู่จริง และทุกบล็อกเรนเดอร์ได้', () => {
    for (const c of s05.cards)
      for (const b of c.blocks) {
        if (b.kind === 'widget') expect(DBQ_WIDGETS[b.name], b.name).toBeDefined()
        expect(renderToString(<BlockView block={b} />).length).toBeGreaterThan(0)
      }
    for (const lv of s05.practiceLevels ?? []) if (lv.widget) expect(DBQ_WIDGETS[lv.widget], lv.widget).toBeDefined()
    expect(s05.practiceLevels?.length).toBe(s05.practice.length)
    expect(s05.closing?.levels?.length).toBe(s05.closing?.questions.length)
    expect(renderToString(<BlockView block={{ kind: 'widget', name: 'bst-lab' }} />)).toContain('ห้องทดลอง')
  })

  it('เกมซ้อมไม่ซ้ำคำถามที่คิดคะแนน และมีครบทุกกลุ่ม', () => {
    const graded = JSON.stringify([...s05.practice, ...s05.cards.map((c) => c.check), ...(s05.closing?.questions ?? []), ...(s05.quiz?.questions ?? [])])
    for (const d of (s05.practiceBonus ?? []).filter((b) => b.kind === 'drill')) {
      expect(new Set(d.items.map((x) => x.group)).size).toBe(d.groups.length)
      for (const x of d.items) expect(graded.includes(x.text), x.text).toBe(false)
    }
  })

  it('ภาพเคลื่อนไหวเล่นเอง ไม่มีปุ่มหยุด · สื่อไม่ใช้ข้อมูลเดียวกับคำถาม · ผังสรุปตรงลำดับคำ', () => {
    for (const name of ['relational-link', 'tree-path', 'bst-insert', 'bst-search', 'bst-skew', 'network-web']) {
      const html = renderToString(<BlockView block={{ kind: 'widget', name }} />).replace(/<!-- -->/g, '')
      expect(html, name).toContain('ภาพเคลื่อนไหว')
      expect(html, name).not.toContain('หยุด')
    }
    expect(renderToString(<BlockView block={{ kind: 'widget', name: 'bst-insert' }} />)).toContain('น้อยกว่าไปซ้าย')
    expect(RL_STEPS).toHaveLength(4)
    expect(TP_STEPS).toHaveLength(4)
    expect(NW_STEPS).toHaveLength(4)
    expect(SK_STEPS).toHaveLength(3)
    expect(s05.cards).toHaveLength(5)
    expect(s05.practice).toHaveLength(5)
    expect(s05.warmupActivity).toBe('model-sort')
    expect(s05.warmup).toHaveLength(0)
    expect(insertStory(INSERT_KEYS, 0)).toContain('ราก')
    expect(insertStory(INSERT_KEYS, 4)).toContain('40 < 50')
    // คีย์ในสื่อและห้องทดลองต่างจากต้นไม้ในคำถามเช็กการ์ด 3 (45, 25, 70, 15, 35 แล้วใส่ 30)
    const c3 = JSON.stringify(s05.cards[2]!.check)
    for (const k of [...INSERT_KEYS, ...SEARCH_TREE, ...LAB_START]) expect(c3.includes(`${k},`) && [45, 25, 15, 35].includes(k), String(k)).toBe(false)
    expect(SEARCH_KEYS).toHaveLength(3)
    expect(s05.recap?.items.map((i) => i.term)).toEqual(MODELS_RECAP)
    const html = renderToString(<RecapBoard items={s05.recap!.items} visual="recap-models" />)
    expect(html).toContain('ตาราง')
    expect(html).toContain('เครือข่าย')
  })

  it('ใบงาน: มีหน้าต้นไม้ทวิภาคและเลือกโมเดล วาดต้นไม้จากคีย์ และโหลดกลับได้ครบ', () => {
    const cfg = s05.worksheet!.table!
    expect(sheetPages(cfg).map((p) => p.id)).toEqual(['system', 'fields', 'records', 'pk', 'bst', 'model'])
    const empty = emptySheet(cfg)
    const pages = sheetPages(cfg)
    expect(pages.flatMap((p) => pageMissing(empty, cfg, p)).sort()).toEqual([...missingParts(empty, cfg)].sort())
    const s = { ...empty, bstKeys: '52, 31, 74, 18', bstPath: 'ค้นหา 18: 52 → 31 → 18 เทียบ 3 ครั้ง', model: 'แบบตาราง เพราะ…' }
    expect(pageMissing(s, cfg, pages[4]!)).toContain('คีย์ตัวเลขอย่างน้อย 5 ตัว')
    expect(pageMissing({ ...s, bstKeys: '52, 31, 74, 18, 40' }, cfg, pages[4]!)).toEqual([])
    expect(pageMissing(s, cfg, pages[5]!)).toEqual([])
    expect(loadSheet(serializeSheet(s), cfg)).toMatchObject({ bstKeys: '52, 31, 74, 18', model: 'แบบตาราง เพราะ…' })
    // ฉบับเก่าไม่มีส่วนนี้ยังเปิดได้ · ใบงานคาบอื่นไม่ถามส่วนนี้
    expect(loadSheet(JSON.stringify({ kind: 'table', fields: ['a'], rows: [['1']], pk: 0 }), cfg)).toMatchObject({ bstKeys: '', bstPath: '', model: '' })
    expect(missingParts(emptySheet(s04.worksheet!.table!), s04.worksheet!.table!)).not.toContain('โมเดลที่เหมาะพร้อมเหตุผล')
    const html = renderToString(<WorksheetWizard sheet={empty} cfg={cfg} disabled={false} onChange={() => {}} submit={null} />).replace(/<!-- -->/g, '')
    expect(html).toContain('หน้า 1/7')
    expect(html).toContain('ต้นไม้ทวิภาค')
  })
})

describe('เปิดคาบ 5: กิจกรรมจัดข้อมูลลง 3 โมเดล (ไม่ใช่ถามตอบ)', () => {
  it('เริ่มที่ด่านตาราง แสดงทีละด่าน ไม่มีช่องพิมพ์ตอบ', () => {
    const html = renderToString(<ModelSortWarmup question={s05.intro!.bigQuestion} footer={() => null} />).replace(/<!-- -->/g, '')
    expect(html).toContain('ด่าน 1: จัดลงตาราง')
    expect(html).not.toContain('ด่าน 2: จัดเป็นต้นไม้')
    expect(html).not.toContain('<textarea')
    for (const s of STAGES) expect(html).toContain(s.title)
  })
  it('ข้อมูลในโน้ตตรงกับช่องที่ต้องวาง และคำถามสุดท้ายเลือกได้ 3 โมเดล', () => {
    expect(TABLE_ROWS).toHaveLength(3)
    expect(TREE_ALBUMS.flatMap((a) => a.songs)).toHaveLength(4)
    // เครือข่ายต้องเป็นหลายต่อหลายจริง: มีเพลงที่อยู่ ≥2 เพลย์ลิสต์ และเพลย์ลิสต์ที่มี ≥2 เพลง
    const bySong = NET_SONGS.map((_, i) => NET_LINKS.filter(([, s]) => s === i).length)
    const byList = NET_PLAYLISTS.map((_, i) => NET_LINKS.filter(([p]) => p === i).length)
    expect(Math.max(...bySong)).toBeGreaterThanOrEqual(2)
    expect(Math.max(...byList)).toBeGreaterThanOrEqual(2)
    expect(bySong.every((n) => n >= 1)).toBe(true)
    expect(MODEL_CHOICES).toHaveLength(3)
    expect(guessText(2, 1)).toContain('แบบเครือข่าย')
    expect(s05.intro!.bigQuestion).toContain('ฝนตก')
    expect(s05.intro!.recap).toContain('เครือข่าย')
  })
})

describe('สอบท้ายคาบ 5', () => {
  it('มี 10 ข้อ id ไม่ซ้ำ และไม่ซ้ำกับคำถามอื่นในคาบ', () => {
    const qs = s05.quiz!.questions
    expect(qs).toHaveLength(10)
    const others = new Set([...s05.practice, ...s05.cards.map((c) => c.check), ...(s05.closing?.questions ?? [])].map((q) => q.prompt))
    for (const q of qs) expect(others.has(q.prompt), q.id).toBe(false)
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length)
  })
  it('เฉลยครบทุกข้อที่คิดคะแนน และหน้าเริ่มสอบเรนเดอร์ได้', () => {
    const keys = JSON.parse(readFileSync(fileURLToPath(new URL('../../../supabase/answer_keys/s05.json', import.meta.url)), 'utf8')) as { items: { item_id: string; item_type: string }[] }
    const ids = new Set(keys.items.map((k) => k.item_id))
    const graded = [...s05.cards.map((c) => c.check), ...s05.practice, ...(s05.closing?.questions ?? []), ...s05.quiz!.questions].map((q) => q.id)
    for (const id of [...graded, 'ws-s05']) expect(ids.has(id), id).toBe(true)
    expect(keys.items.filter((k) => k.item_type === 'quiz')).toHaveLength(10)
    const intro = renderToString(<QuizExam no={5} quiz={s05.quiz!} result={null} preview={false} onSubmitted={() => {}} />).replace(/<!-- -->/g, '')
    expect(intro).toContain('เริ่มทำข้อสอบ')
    expect(intro).toContain('10 ข้อ')
  })
})

describe('ปิดคาบ คาบ 2 แบบใหม่', () => {
  it('มีผังสรุปครบทุกคำสำคัญ คำอธิบายคำถามก่อนเรียน และด่านครบทุกข้อภารกิจ', () => {
    expect(s02.recap?.items.map((i) => i.term.split(' ')[0])).toEqual(['ฐานข้อมูล', 'ตาราง', 'ระเบียน', 'เขตข้อมูล', 'คีย์หลัก', 'การสืบค้น'])
    expect(s02.intro?.recap).toBeTruthy()
    expect(s02.closing?.levels?.length).toBe(s02.closing?.questions.length)
  })

  it('ผังสรุปเรนเดอร์ได้ พร้อมตารางไฮไลต์', () => {
    const html = renderToString(<RecapBoard items={s02.recap!.items} visual="recap-table" />)
    expect(html).toContain('ฐานข้อมูลโรงเรียน')
    expect(html).toContain('สรุปเล่นเองอัตโนมัติ')
    // เล่นเองตลอด ไม่มีปุ่มหยุด
    expect(html).not.toContain('หยุด')
  })
})

describe('คาบ 5: เกมประจำหน่วยและตัวช่วยฝึกปฏิบัติ', () => {
  it('วิธีเล่นเหนือเกมตรงกับเกมต้นไม้ ไม่ใช่เกมจับคู่ไพ่', () => {
    const how = (s05.game?.howTo ?? []).map((h) => h.text).join(' ')
    expect(s05.game?.howTo).toHaveLength(3)
    expect(how).toContain('ซ้าย')
    expect(how).toContain('ราก')
    expect(how).not.toContain('ไพ่')
  })
  it('ด่าน 2–4 เปิดตัวช่วยไว้เลย และเป็นภาพเคลื่อนไหวใบ้', () => {
    const lv = s05.practiceLevels ?? []
    expect(lv.map((l) => !!l.open)).toEqual([false, true, true, true, false])
    expect(lv.slice(1, 4).map((l) => l.widget)).toEqual(['bst-hint-path', 'bst-hint-count', 'bst-hint-skew'])
    const html = renderToString(
      <QuizRunner questions={s05.practice.slice(1)} solved={new Set()} attempted={new Set()} onChecked={() => {}} levels={lv.slice(1)} />,
    ).replace(/<!-- -->/g, '')
    expect(html).toContain('ซ่อนตัวช่วย')
    expect(html).toContain('ภาพเคลื่อนไหวใบ้')
  })
  it('ภาพใบ้ใช้ตัวเลขของโจทย์ แต่ไม่ทำขั้นสุดท้ายให้ (ถึงตาเรา)', async () => {
    const { HINT_PATH, HINT_COUNT, HINT_SKEW, hintStory } = await import('./bstHints')
    const prompt = (id: string) => s05.practice.find((q) => q.id === id)!.prompt
    const nums = (t: string) => /\*\*([\d, ]+)\*\*/.exec(t)![1]!.split(',').map((x) => Number(x.trim()))
    // ตัวเลขที่ภาพใส่ให้ + ตัวที่ให้ทำเอง = ลำดับเต็มในโจทย์
    const all = (h: typeof HINT_PATH) => [...h.ops.map((o) => o.key), ...h.ask.keys]
    expect(all(HINT_PATH)).toEqual(nums(prompt('s05-p2')))
    expect(HINT_COUNT.ops.map((o) => o.key)).toEqual(nums(prompt('s05-p3')))
    expect(all(HINT_SKEW)).toEqual(nums(prompt('s05-p4')))
    // ภาพไม่ใส่ 40 ให้ (ด่าน 2) ไม่ค้นหา 50 ให้ (ด่าน 3) ไม่ใส่ 104–106 ให้ (ด่าน 4)
    expect(HINT_PATH.ops.some((o) => o.key === 40)).toBe(false)
    expect(HINT_COUNT.ops.some((o) => o.op === 'search')).toBe(false)
    expect(HINT_SKEW.ops).toHaveLength(3)
    expect(hintStory(HINT_PATH, 4)).toBe('45 < 55 → ซ้าย · 45 > 35 → ขวา · เจอช่องว่าง **วาง 45 ที่นี่**')
    expect(hintStory(HINT_SKEW, 2)).toContain('103 > 102 → ขวา')
    for (const name of ['bst-hint-path', 'bst-hint-count', 'bst-hint-skew']) {
      const W = DBQ_WIDGETS[name]!
      expect(renderToString(<W />)).toContain('ภาพเคลื่อนไหวใบ้')
    }
  })
})
