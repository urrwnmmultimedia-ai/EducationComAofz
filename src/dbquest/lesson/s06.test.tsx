import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { sessionContentSchema } from '@/content/lesson'
import { atDistance, C2_GRAPH, CLOSING_GRAPH, distances, FRIENDS, P2_GRAPH, P5_GRAPH, Q4_GRAPH, shortestPath, type Graph } from '../graph'
import { BlockView } from './Blocks'
import { GRAPHDOC_RECAP, GRAPH_WIDGETS, HINT_COUNT_MD, HINT_PATH_MD, MODEL_CLUES } from './graphWidgets'
import { QuizExam } from './QuizExam'
import { emptySheet, loadSheet, missingParts, pageMissing, serializeSheet, sheetPages } from './tableSheetModel'
import { ModelPickWarmup, PICK_CARDS, PICK_CHOICES, PICK_LINKS, PICK_PEOPLE, PICK_STAGES, pickGuessText } from './warmupPick'
import { DBQ_WIDGETS, RecapBoard } from './widgets'
import { WorksheetWizard } from './WorksheetWizard'

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const s06 = sessionContentSchema.parse(JSON.parse(read('../../content/units/s06.json')))
const keys = JSON.parse(read('../../../supabase/answer_keys/s06.json')) as {
  items: { item_id: string; item_type: string; answer: { accept?: string[]; choice?: number; choices?: number[]; order?: string[]; pairs?: Record<string, string> } }[]
}
const key = (id: string) => keys.items.find((k) => k.item_id === id)!
const strip = (h: string) => h.replace(/<!-- -->/g, '')
const pair = (g: Graph, [a, b]: [number, number]) => `${g.nodes[a]}–${g.nodes[b]}`
const allQuestions = () => [...s06.cards.map((c) => c.check), ...s06.practice, ...(s06.closing?.questions ?? []), ...s06.quiz!.questions]

describe('คาบ 6 DB Quest: โครง', () => {
  it('5 การ์ด ฝึก 5 ด่านครบ ตัวช่วย 3 ชุด เกมไม่ใช่ไพ่ และเปิดคาบด้วยกิจกรรม', () => {
    expect(s06.cards).toHaveLength(5)
    expect(s06.practice).toHaveLength(5)
    expect(s06.practiceLevels).toHaveLength(5)
    expect(s06.practiceBonus).toHaveLength(3)
    expect(s06.warmup).toHaveLength(0)
    expect(s06.warmupActivity).toBe('model-pick')
    expect(s06.intro?.guide).toHaveLength(2)
    expect(s06.game?.slug).toBe('model-pick')
    expect(s06.game?.howTo).toHaveLength(3)
    expect(s06.summary).toHaveLength(3)
    expect(s06.closing?.questions).toHaveLength(4)
    expect(s06.closing?.levels).toHaveLength(4)
  })

  it('ตัวช่วยและสื่อที่อ้างถึงลงทะเบียนครบ', () => {
    for (const l of s06.practiceLevels ?? []) if (l.widget) expect(DBQ_WIDGETS[l.widget], l.widget).toBeTruthy()
    const used = s06.cards.flatMap((c) => c.blocks.filter((b) => b.kind === 'widget').map((b) => (b as { name: string }).name))
    for (const n of used) expect(DBQ_WIDGETS[n], n).toBeTruthy()
    for (const n of Object.keys(GRAPH_WIDGETS)) expect(DBQ_WIDGETS[n], n).toBeTruthy()
  })
})

describe('คาบ 6: คำตอบคำนวณจากตรรกะกราฟจริง', () => {
  it('ตัวเลขในโจทย์ตรงกับกราฟ และเฉลยตรงกับที่คำนวณได้', () => {
    const c2 = s06.cards[1]!.check
    for (const e of C2_GRAPH.edges) expect(c2.prompt).toContain(`**${pair(C2_GRAPH, e)}**`)
    expect(key('s06-c2-q').answer.accept).toContain(String(distances(C2_GRAPH, 0)[3]))

    const p2 = s06.practice[1]!
    for (const e of P2_GRAPH.edges) expect(p2.prompt).toContain(`**${pair(P2_GRAPH, e)}**`)
    expect(key('s06-p2').answer.accept).toContain(String(atDistance(P2_GRAPH, 0, 2).length))

    const p5 = s06.practice[4]!
    for (const e of P5_GRAPH.edges) expect(p5.prompt).toContain(`**${pair(P5_GRAPH, e)}**`)
    const path = shortestPath(P5_GRAPH, 0, 3)!.map((i) => P5_GRAPH.nodes[i])
    const idText = new Map((p5.type === 'order' ? p5.items : []).map((i) => [i.id, i.text]))
    expect(key('s06-p5').answer.order!.map((id) => idText.get(id))).toEqual(path)

    const q4 = s06.quiz!.questions[3]!
    for (const e of Q4_GRAPH.edges) expect(q4.prompt).toContain(`**${pair(Q4_GRAPH, e)}**`)
    expect(key('s06-q4').answer.accept).toContain(String(distances(Q4_GRAPH, 0)[3]))
  })

  it('ปิดคาบ: ตารางคู่เพื่อนตรงกับกราฟ ทางสั้นสุดฝ้าย→ภู และเพื่อนของเพื่อนของภู', () => {
    const table = s06.closing!.blocks.find((b) => b.kind === 'table')
    const rows = table && table.kind === 'table' ? table.rows.map((r) => `${r[1]}–${r[2]}`) : []
    expect(rows).toEqual(CLOSING_GRAPH.edges.map((e) => pair(CLOSING_GRAPH, e)))
    const w3 = s06.closing!.questions[2]!
    const idText = new Map((w3.type === 'order' ? w3.items : []).map((i) => [i.id, i.text]))
    expect(key('s06-w3').answer.order!.map((id) => idText.get(id))).toEqual(shortestPath(CLOSING_GRAPH, 0, 4)!.map((i) => CLOSING_GRAPH.nodes[i]))
    expect(key('s06-w4').answer.accept).toContain(String(atDistance(CLOSING_GRAPH, 4, 2).length))
  })

  it('คำตอบการ์ด 3 (แท็ก 3 ค่า) และตัวช่วยโชว์ตัวเลขเดียวกับโจทย์', () => {
    expect(s06.cards[2]!.check.prompt).toContain('ดาราศาสตร์, เด็ก, ภาพประกอบ')
    expect(key('s06-c3-q').answer.accept).toContain('3')
    const count = renderToString(<BlockView block={{ kind: 'widget', name: 'graph-hint-count' }} />)
    for (const n of P2_GRAPH.nodes) expect(count).toContain(n)
    expect(count).toContain('6 คน 6 เส้น')
    expect(HINT_COUNT_MD).toContain('พอดี **2 เส้น**')
    const path = renderToString(<BlockView block={{ kind: 'widget', name: 'graph-hint-path' }} />)
    for (const n of P5_GRAPH.nodes) expect(path).toContain(n)
    expect(HINT_PATH_MD).toContain('น้อยที่สุด')
  })

  it('ข้อสอบ/เช็ก/ฝึก/ปิดคาบ มีเฉลยครบ ชนิดตรงกัน และข้อสอบ 10 ข้อไม่ซ้ำกับข้ออื่น', () => {
    const ids = new Set(keys.items.map((k) => k.item_id))
    for (const q of allQuestions()) expect(ids.has(q.id), q.id).toBe(true)
    expect(ids.has('ws-s06')).toBe(true)
    expect(keys.items.filter((k) => k.item_type === 'quiz')).toHaveLength(10)
    const qs = s06.quiz!.questions
    expect(qs).toHaveLength(10)
    expect(new Set(qs.map((q) => q.id)).size).toBe(10)
    const others = new Set([...s06.practice, ...s06.cards.map((c) => c.check), ...(s06.closing?.questions ?? [])].map((q) => q.prompt))
    for (const q of qs) expect(others.has(q.prompt), q.id).toBe(false)
    const intro = strip(renderToString(<QuizExam no={6} quiz={s06.quiz!} result={null} preview={false} onSubmitted={() => {}} />))
    expect(intro).toContain('เริ่มทำข้อสอบ')
    expect(intro).toContain('10 ข้อ')
  })

  it('ข้อความในด่านเกมฝึก (drill) ไม่ซ้ำกับโจทย์ที่ให้คะแนน', () => {
    const prompts = allQuestions().map((q) => q.prompt)
    for (const b of s06.practiceBonus ?? []) {
      if (b.kind !== 'drill') continue
      for (const it of b.items) for (const p of prompts) expect(p.includes(it.text), it.text).toBe(false)
      expect(new Set(b.items.map((i) => i.group)).size).toBe(b.groups.length)
    }
  })
})

describe('คาบ 6: สื่อเคลื่อนไหวเล่นเอง', () => {
  it('ทุกสื่อมีป้ายภาพเคลื่อนไหวและไม่มีปุ่มหยุด', () => {
    for (const name of ['graph-friends', 'graph-hops', 'doc-cards', 'doc-vs-table', 'model-chooser']) {
      const html = strip(renderToString(<BlockView block={{ kind: 'widget', name }} />))
      expect(html, name).toContain('ภาพเคลื่อนไหว')
      expect(html, name).not.toContain('หยุด')
    }
  })

  it('ข้อมูลในสื่อ: เพื่อนของมิว และคำใบ้ 5 โมเดลตรงกับตารางเปรียบเทียบ', () => {
    expect(distances(FRIENDS, 0)).toEqual([0, 1, 1, 2, 2, 3])
    expect(MODEL_CLUES).toHaveLength(5)
    const table = s06.cards[4]!.blocks.find((b) => b.kind === 'table')
    const names = table && table.kind === 'table' ? table.rows.map((r) => r[0]) : []
    expect(names).toEqual(MODEL_CLUES.map((m) => `${m.icon} ${m.model.replace('แบบ', '')}`))
  })

  it('ผังสรุป: 7 คำ ตรงกับลำดับภาพ และเรนเดอร์ได้', () => {
    expect(s06.recap?.items).toHaveLength(GRAPHDOC_RECAP.length)
    expect(s06.recap?.widget).toBe('recap-graphdoc')
    const html = renderToString(<RecapBoard items={s06.recap!.items} visual="recap-graphdoc" />)
    expect(html).toContain('โมเดลแบบกราฟ')
    expect(html).toContain('NoSQL')
    expect(s06.intro?.recap).toContain('เพื่อนของเพื่อน')
  })
})

describe('เปิดคาบ 6: กิจกรรมโยงเส้นเพื่อนและทำการ์ดสินค้า (ไม่ใช่ถามตอบ)', () => {
  it('เริ่มที่ด่านโยงเส้น ทีละด่าน ไม่มีช่องพิมพ์ และข้อมูลต่างจากโจทย์ในบทเรียน', () => {
    const html = strip(renderToString(<ModelPickWarmup question={s06.intro!.bigQuestion} footer={() => null} />))
    expect(html).toContain('ด่าน 1: โยงเส้นเพื่อน')
    expect(html).not.toContain('ด่าน 2: ทำการ์ดสินค้า')
    expect(html).not.toContain('<textarea')
    for (const s of PICK_STAGES) expect(html).toContain(s.title)
    expect(PICK_STAGES).toHaveLength(3)
    // เส้นของกิจกรรมต้องเชื่อมถึงกันเป็นทางเดียวจากใบเตยถึงดาว (3 เส้น)
    const g: Graph = { nodes: PICK_PEOPLE, edges: PICK_LINKS }
    expect(distances(g, 0)[4]).toBe(3)
    // ชื่อในกิจกรรมต้องไม่ไปซ้ำกับชื่อในโจทย์ที่ให้คะแนน
    const prompts = allQuestions().map((q) => q.prompt).join('\n')
    for (const n of PICK_PEOPLE) expect(prompts.includes(n), n).toBe(false)
    expect(PICK_CARDS).toHaveLength(2)
    expect(PICK_CARDS.every((c) => c.chips.length === 3)).toBe(true)
    expect(PICK_CHOICES).toHaveLength(3)
    expect(pickGuessText(1, 2)).toContain('แบบกราฟ')
    expect(s06.intro!.bigQuestion).toContain('เพื่อนของเพื่อน')
  })
})

describe('ใบงานที่ 6', () => {
  const cfg = s06.worksheet!.table!
  it('หน้ากราฟ เอกสาร และเลือกโมเดลต่อจากคีย์หลัก และแต่ละหน้าอ้างส่วนที่ขาดของตัวเอง', () => {
    expect(cfg.graphdoc).toBe(true)
    const pages = sheetPages(cfg)
    expect(pages.map((p) => p.id)).toEqual(['system', 'fields', 'records', 'pk', 'graph', 'doc', 'model'])
    const empty = emptySheet(cfg)
    expect(pages.flatMap((p) => pageMissing(empty, cfg, p)).sort()).toEqual([...missingParts(empty, cfg)].sort())
    const s = { ...empty, graphLinks: 'มิว - นุ่น\nมิว - ต้น', graphHops: 'ปลา', docText: 'ชื่อ: ขนมปัง\nราคา: 25', docExtra: 'วันหมดอายุ', model: 'แบบกราฟ เพราะ…' }
    expect(pageMissing(s, cfg, pages[4]!)).toEqual(['เส้นความสัมพันธ์อย่างน้อย 3 เส้น'])
    expect(pageMissing({ ...s, graphLinks: 'มิว - นุ่น\nมิว - ต้น\nนุ่น - ปลา' }, cfg, pages[4]!)).toEqual([])
    expect(pageMissing(s, cfg, pages[5]!)).toEqual(['เอกสารตัวอย่างอย่างน้อย 3 เขตข้อมูล'])
    expect(pageMissing({ ...s, docText: 'ชื่อ: ขนมปัง\nราคา: 25\nวันหมดอายุ: 3 วัน' }, cfg, pages[5]!)).toEqual([])
    expect(pageMissing(s, cfg, pages[6]!)).toEqual([])
  })

  it('บันทึกแล้วโหลดกลับได้ครบ ฉบับเก่าเปิดได้ และคาบอื่นไม่ถามส่วนนี้', () => {
    const s = { ...emptySheet(cfg), graphLinks: 'ก - ข\nข - ค', graphHops: 'ค', docText: 'ชื่อ: x', docExtra: 'y', model: 'แบบเอกสาร เพราะ…' }
    expect(loadSheet(serializeSheet(s), cfg)).toMatchObject({ graphLinks: 'ก - ข\nข - ค', docExtra: 'y', model: 'แบบเอกสาร เพราะ…' })
    expect(loadSheet(JSON.stringify({ kind: 'table', fields: ['a'], rows: [['1']], pk: 0 }), cfg)).toMatchObject({ graphLinks: '', graphHops: '', docText: '', docExtra: '' })
    const plain = { minFields: 3, maxFields: 8, rows: 3 }
    expect(missingParts(emptySheet(plain), plain)).not.toContain('เอกสารตัวอย่างอย่างน้อย 3 เขตข้อมูล')
  })

  it('ฟอร์มทีละหน้าเรนเดอร์ได้ มี 8 หน้ารวมตรวจทาน', () => {
    const html = strip(renderToString(<WorksheetWizard sheet={emptySheet(cfg)} cfg={cfg} disabled={false} onChange={() => {}} submit={null} />))
    expect(html).toContain('หน้า 1/8')
    expect(html).toContain('กราฟของระบบ')
    expect(html).toContain('เอกสารของระบบ')
  })

  it('เฉลยใบงานมีเกณฑ์ 5 ข้อ ข้อละ 1 คะแนน', () => {
    const k = JSON.parse(read('../../../supabase/answer_keys/s06.json')).items.find((i: { item_id: string }) => i.item_id === 'ws-s06') as { rubric: { points: number }[] }
    expect(k.rubric).toHaveLength(5)
    expect(k.rubric.reduce((n, r) => n + r.points, 0)).toBe(s06.worksheet!.max_score)
  })
})
