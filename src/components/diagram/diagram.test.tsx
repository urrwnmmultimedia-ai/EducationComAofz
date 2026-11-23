import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { parseSegments } from '@/features/lessons/lessonFormat'
import { SegmentView } from '@/features/lessons/LessonCards'
import { blockSchema, diagramData } from '@/content/lesson'
import { BlockView } from '@/dbquest/lesson/Blocks'
import { AutoDiagram } from './AutoDiagram'

const strip = (html: string) => html.replace(/<!-- -->/g, '')

describe(':::diagram (ม.3)', () => {
  it('hub: บรรทัด กลาง: + แขนง', () => {
    const [seg] = parseSegments(':::diagram hub\nส่วนประกอบของ AI\nกลาง: 🧠 | ปัญญาประดิษฐ์\n- 📷 | มองเห็น | กล้อง\n- 👂 | ได้ยิน | ไมค์\n:::')
    expect(seg).toEqual({
      kind: 'diagram',
      prompt: 'ส่วนประกอบของ AI',
      data: {
        type: 'hub',
        center: { icon: '🧠', label: 'ปัญญาประดิษฐ์' },
        nodes: [
          { icon: '📷', label: 'มองเห็น', detail: 'กล้อง' },
          { icon: '👂', label: 'ได้ยิน', detail: 'ไมค์' },
        ],
      },
    })
  })
  it('layers และ compare', () => {
    const [layers] = parseSegments(':::diagram layers\n- 📱 | แอป | ใช้งาน\n- ⚙️ | ระบบปฏิบัติการ | คุมเครื่อง\n:::')
    expect(layers).toMatchObject({ kind: 'diagram', data: { type: 'layers' } })
    const [cmp] = parseSegments(':::diagram compare\nหัว: 📒 สมุด | 📱 มือถือ\n- ความเร็ว | ช้า | เร็ว\n:::')
    expect(cmp).toEqual({ kind: 'diagram', prompt: '', data: { type: 'compare', columns: ['📒 สมุด', '📱 มือถือ'], rows: [{ label: 'ความเร็ว', a: 'ช้า', b: 'เร็ว' }] } })
  })
  it('เขียนผิดรูปแบบ แสดงเป็นข้อความธรรมดา', () => {
    expect(parseSegments(':::diagram hub\n- 📷 | มองเห็น\n:::')[0]?.kind).toBe('markdown')
    expect(parseSegments(':::diagram compare\n- ก | ข | ค\n:::')[0]?.kind).toBe('markdown')
    expect(parseSegments(':::diagram wheel\n- a | b\n- c | d\n:::')[0]?.kind).toBe('markdown')
  })
  it('เรนเดอร์ได้ทุกแบบ และไม่มีปุ่มหยุด', () => {
    const md = [
      ':::diagram hub\nกลาง: 🧠 | AI\n- 📷 | มองเห็น | กล้อง\n- 👂 | ได้ยิน | ไมค์\n- 🦾 | ลงมือ | แขนกล\n:::',
      ':::diagram layers\n- 📱 | แอป | ใช้งาน\n- ⚙️ | OS | คุมเครื่อง\n:::',
      ':::diagram compare\nหัว: สมุด | มือถือ\n- ความเร็ว | ช้า | เร็ว\n:::',
      ':::flow\n- 1️⃣ | รับ | เข้า\n- 2️⃣ | ประมวลผล | คิด\n:::',
      ':::timeline\n- 📞 | 1G | 1980 | เสียง\n- 💬 | 2G | 1990 | SMS\n:::',
    ]
    for (const m of md) {
      const [seg] = parseSegments(m)
      const html = strip(renderToString(<SegmentView segment={seg!} />))
      expect(html).toContain('tq-raised') // แสดงเป็นสื่อจริง ไม่ใช่ข้อความสำรอง
      expect(html).not.toContain('หยุด')
    }
  })
})

describe('diagram block (ม.5)', () => {
  it('schema + แปลงข้อมูล + เรนเดอร์', () => {
    const b = blockSchema.parse({
      kind: 'diagram',
      type: 'hub',
      title: 'ฐานข้อมูลมีอะไรบ้าง',
      center: { icon: '🗄️', label: 'ฐานข้อมูล' },
      nodes: [
        { icon: '📋', label: 'ตาราง', md: 'เก็บเรื่องเดียวกัน' },
        { icon: '🔑', label: 'คีย์หลัก', md: 'ไม่ซ้ำ ไม่ว่าง' },
      ],
    })
    expect(b.kind).toBe('diagram')
    const html = strip(renderToString(<BlockView block={b} />))
    expect(html).toContain('ฐานข้อมูลมีอะไรบ้าง')
    expect(html).toContain('คีย์หลัก')
  })
  it('ข้อมูลไม่ครบตามชนิด = null', () => {
    expect(diagramData({ kind: 'diagram', type: 'compare', title: 'x' })).toBeNull()
    expect(diagramData({ kind: 'diagram', type: 'hub', title: 'x', nodes: [{ icon: '', label: 'a', md: '' }, { icon: '', label: 'b', md: '' }] })).toBeNull()
  })
  it('แผนภาพในเนื้อหาทุกคาบ (sNN.json) ข้อมูลครบตามชนิด', () => {
    const units = import.meta.glob<{ default: { cards: { id: string; blocks: unknown[] }[] } }>('../../content/units/s*.json', { eager: true })
    for (const [file, mod] of Object.entries(units)) {
      for (const card of mod.default.cards) {
        for (const raw of card.blocks) {
          const b = blockSchema.parse(raw)
          if (b.kind === 'diagram') expect(diagramData(b), `${file} ${card.id}`).not.toBeNull()
        }
      }
    }
  })
  it('compare เรนเดอร์หัว 2 ฝั่ง', () => {
    const html = strip(renderToString(<AutoDiagram data={{ type: 'compare', columns: ['Excel', 'ฐานข้อมูล'], rows: [{ label: 'คนใช้พร้อมกัน', a: 'ทีละคน', b: 'หลายคน' }] }} renderText={(t) => t} />))
    expect(html).toContain('Excel')
    expect(html).toContain('หลายคน')
  })
})
