import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LessonCards } from './LessonCards'
import { splitCards } from './lessonFormat'

// ตรวจว่าเนื้อหาบทเรียนใน supabase/seed.sql แสดงผลได้ทุกคาบ
const sql = readFileSync('supabase/seed.sql', 'utf8')
const lessons = [...sql.matchAll(/\$md\$([\s\S]*?)\$md\$/g)].map((m) => m[1] ?? '')

describe('seed lessons', () => {
  it('มีเนื้อหาครบ 20 คาบ', () => {
    expect(lessons).toHaveLength(20)
  })

  it.each(lessons.map((md, i) => [i + 1, md] as const))('คาบที่ %d แสดงผลได้', (_no, md) => {
    const cards = splitCards(md, 'บทเรียน')
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.every((c) => c.title.trim().length > 0)).toBe(true)
    const html = renderToString(<LessonCards title="บทเรียน" markdown={md} />).replace(/<!-- -->/g, '')
    expect(html).toContain(`การ์ด 1 / ${cards.length}`)
  })
})

describe('คาบ 2 (5G) มีภาพเคลื่อนไหวและกิจกรรม', () => {
  const md = lessons[1] ?? ''
  it('มีบล็อกกิจกรรมครบและแสดงได้ทุกการ์ด', () => {
    const kinds = splitCards(md, 'x').flatMap((c) => c.segments.map((s) => s.kind))
    for (const k of ['order', 'timeline', 'bars', 'flip', 'sort', 'widget', 'flow']) expect(kinds).toContain(k)
    expect(kinds).not.toContain('think-fallback')
  })
  it('ทุกการ์ดเรนเดอร์ได้ (รวมสื่อโต้ตอบ)', async () => {
    const { SegmentView } = await import('./LessonCards')
    for (const card of splitCards(md, 'x')) {
      for (const seg of card.segments) expect(() => renderToString(<SegmentView segment={seg} />)).not.toThrow()
    }
    expect(renderToString(<SegmentView segment={{ kind: 'widget', name: 'latency-brake' }} />)).toContain('ความหน่วงกับรถไร้คนขับ')
  })
})

describe('คาบ 3 (รถยนต์ไฟฟ้า) มีภาพเคลื่อนไหว แผนภาพ และกิจกรรม', () => {
  const md = lessons[2] ?? ''
  const cards = splitCards(md, 'x')
  it('มีบล็อกครบและไม่มีบล็อกผิดรูปแบบ', () => {
    const kinds = cards.flatMap((c) => c.segments.map((s) => s.kind))
    for (const k of ['diagram', 'flip', 'sort', 'flow', 'bars', 'widget']) expect(kinds).toContain(k)
    expect(kinds).not.toContain('think-fallback')
    const types = cards.flatMap((c) => c.segments.flatMap((s) => (s.kind === 'diagram' ? [s.data.type] : [])))
    expect(types).toEqual(expect.arrayContaining(['compare', 'hub']))
  })
  it('การ์ดส่วนใหญ่มีแผนภาพหรือกิจกรรม', () => {
    const active = cards.filter((c) => c.segments.some((s) => ['diagram', 'flow', 'timeline', 'sort', 'flip', 'bars', 'order', 'widget'].includes(s.kind)))
    expect(active.length).toBe(cards.length)
  })
  it('ทุกการ์ดเรนเดอร์ได้ และเครื่องคำนวณเวลาชาร์จคิดถูก', async () => {
    const { SegmentView } = await import('./LessonCards')
    for (const card of cards) {
      for (const seg of card.segments) expect(() => renderToString(<SegmentView segment={seg} />)).not.toThrow()
    }
    const html = renderToString(<SegmentView segment={{ kind: 'widget', name: 'ev-charge' }} />).replace(/<!-- -->/g, '')
    expect(html).toContain('ชาร์จรถไฟฟ้านานแค่ไหน')
    // ค่าเริ่มต้น 50 kWh 20% → 80% ด้วย 7 kW: เติม 30 kWh ≈ 4.29 ชั่วโมง
    expect(html).toContain('30 kWh')
    expect(html).toContain('4.29 ชั่วโมง')
  })
  it('ภาพเคลื่อนไหวรถไฟฟ้า 4 ชุดอยู่ในบทเรียน เรนเดอร์ได้ และไม่มีปุ่มหยุด', async () => {
    const { SegmentView } = await import('./LessonCards')
    const names = cards.flatMap((c) => c.segments.flatMap((s) => (s.kind === 'widget' ? [s.name] : [])))
    const anims = { 'ev-vs-gas': 'วิ่งคู่กัน', 'ev-types': '4 ประเภท', 'ev-powertrain': 'อินเวอร์เตอร์', 'ev-cost-race': '100 กม.' }
    for (const [name, text] of Object.entries(anims)) {
      expect(names).toContain(name)
      const html = renderToString(<SegmentView segment={{ kind: 'widget', name }} />).replace(/<!-- -->/g, '')
      expect(html, name).toContain(text)
      expect(html, name).not.toContain('หยุด')
    }
  })
})

describe('คาบ 4 (โลจิสติกส์) มีภาพเคลื่อนไหว แผนภาพ และกิจกรรม', () => {
  const md = lessons[3] ?? ''
  const cards = splitCards(md, 'x')
  it('มีบล็อกครบและไม่มีบล็อกผิดรูปแบบ', () => {
    const kinds = cards.flatMap((c) => c.segments.map((s) => s.kind))
    for (const k of ['order', 'diagram', 'flip', 'sort', 'flow', 'bars', 'widget']) expect(kinds).toContain(k)
    expect(kinds).not.toContain('think-fallback')
  })
  it('ทุกการ์ดมีแผนภาพหรือกิจกรรม', () => {
    const active = cards.filter((c) => c.segments.some((s) => ['diagram', 'flow', 'timeline', 'sort', 'flip', 'bars', 'order', 'widget'].includes(s.kind)))
    expect(active.length).toBe(cards.length)
  })
  it('ภาพเคลื่อนไหวและเครื่องมือ 6 ชิ้นอยู่ในบทเรียน เรนเดอร์ได้ และไม่มีปุ่มหยุด', async () => {
    const { SegmentView } = await import('./LessonCards')
    for (const card of cards) {
      for (const seg of card.segments) expect(() => renderToString(<SegmentView segment={seg} />)).not.toThrow()
    }
    const names = cards.flatMap((c) => c.segments.flatMap((s) => (s.kind === 'widget' ? [s.name] : [])))
    const widgets = {
      'parcel-journey': 'พัสดุ 1 กล่อง',
      'transport-modes': 'ขนส่ง 5 แบบ',
      'tracking-tech': 'เทคโนโลยี 4 อย่าง',
      'smart-warehouse': 'คลังสินค้าอัจฉริยะ',
      'barcode-check': 'เลขตรวจสอบบาร์โค้ด',
      'route-planner': 'วางเส้นทางส่งของ',
    }
    for (const [name, text] of Object.entries(widgets)) {
      expect(names).toContain(name)
      const html = renderToString(<SegmentView segment={{ kind: 'widget', name }} />).replace(/<!-- -->/g, '')
      expect(html, name).toContain(text)
      expect(html, name).not.toContain('หยุด')
    }
  })
  it('เลขตรวจสอบ EAN-13 และระยะทางเส้นทางคิดถูก', async () => {
    const { eanCheck, eanBits, routeLength } = await import('./LogisticsAnimations')
    // โจทย์ในบทเรียน: 885123456789 → 8
    expect(eanCheck('885123456789')).toMatchObject({ odd: 33, even: 99, total: 132, check: 8 })
    // ค่าเริ่มต้นของเครื่องมือต่างจากโจทย์: 885012345678 → 7
    expect(eanCheck('885012345678').check).toBe(7)
    // บาร์โค้ดมาตรฐาน 95 แถบ (ตัวอย่างจริง 4006381333931)
    expect(eanCheck('400638133393').check).toBe(1)
    expect(eanBits('4006381333931')).toHaveLength(95)
    expect(routeLength(['A', 'B', 'C'])).toBe(11)
    expect(routeLength(['B', 'A', 'C'])).toBe(18)
    expect(routeLength(['C', 'B', 'A'])).toBe(11)
    expect(routeLength(['A', 'C', 'B'])).toBe(15)
  })
})

describe('คาบ 5 (ข้าวมันไก่แสนอร่อย) มีภาพเคลื่อนไหว แผนภาพ และกิจกรรม', () => {
  const md = lessons[4] ?? ''
  const cards = splitCards(md, 'x')
  it('มีบล็อกครบและไม่มีบล็อกผิดรูปแบบ', () => {
    const kinds = cards.flatMap((c) => c.segments.map((s) => s.kind))
    for (const k of ['order', 'diagram', 'flip', 'sort', 'flow', 'bars', 'timeline', 'widget', 'check', 'think']) expect(kinds).toContain(k)
    expect(kinds).not.toContain('think-fallback')
    const types = cards.flatMap((c) => c.segments.flatMap((s) => (s.kind === 'diagram' ? [s.data.type] : [])))
    expect(types).toEqual(expect.arrayContaining(['hub', 'compare', 'layers']))
    expect(cards.length).toBeGreaterThanOrEqual(8)
  })
  it('ทุกการ์ดมีแผนภาพหรือกิจกรรม', () => {
    const active = cards.filter((c) => c.segments.some((s) => ['diagram', 'flow', 'timeline', 'sort', 'flip', 'bars', 'order', 'widget'].includes(s.kind)))
    expect(active.length).toBe(cards.length)
  })
  it('ภาพเคลื่อนไหว 4 ชุดอยู่ในบทเรียน เรนเดอร์ได้ และไม่มีปุ่มหยุด', async () => {
    const { SegmentView } = await import('./LessonCards')
    for (const card of cards) {
      for (const seg of card.segments) expect(() => renderToString(<SegmentView segment={seg} />)).not.toThrow()
    }
    const names = cards.flatMap((c) => c.segments.flatMap((s) => (s.kind === 'widget' ? [s.name] : [])))
    const widgets = {
      'rice-journey': 'ข้าวมันไก่ 1 จาน',
      'rice-cooker': 'หม้อหุงข้าว',
      'pay-evolution': 'จ่ายค่าข้าวมันไก่',
      'queue-rush': 'สิ่งที่ผิดพลาด',
    }
    for (const [name, text] of Object.entries(widgets)) {
      expect(names).toContain(name)
      const html = renderToString(<SegmentView segment={{ kind: 'widget', name }} />).replace(/<!-- -->/g, '')
      expect(html, name).toContain(text)
      expect(html, name).not.toContain('หยุด')
    }
  })
  it('ตัวเลขคิวเที่ยงและหม้อหุงข้าวคิดถูก (ตรงกับบทเรียนและสรุปท้ายคาบ)', async () => {
    const { simulateQueue, QUEUE_SETUP, QUEUE_MODES, COOKER } = await import('./RiceAnimations')
    const { customers, gapMin, patienceMin } = QUEUE_SETUP
    const run = (service: number) => simulateQueue(customers, gapMin, service, patienceMin)
    const left = (service: number) => run(service).filter((r) => r.start === null).length
    // แบบเดิม 2 นาที/คน → เดินกลับ 6 คน · สั่งล่วงหน้า + QR 1 นาที/คน → 0 คน
    expect(QUEUE_MODES.map((m) => m.serviceMin)).toEqual([2, 1])
    expect(left(2)).toBe(6)
    expect(left(1)).toBe(0)
    // ลองคิดดู: 10 นาทีแรก มาแล้ว 10 คน ทำเสร็จ 5 คน
    const old = run(2)
    expect(old.filter((r) => r.arrive < 10)).toHaveLength(10)
    expect(old.filter((r) => r.end !== null && r.end <= 10)).toHaveLength(5)
    expect(md).toContain('ร้านทำเสร็จแค่ **5 คน**')
    // หม้อหุงข้าว: น้ำเดือดค้าง 100 °C จนน้ำหมด แล้วค่อยร้อนเกิน 100 °C และตัดไฟ
    const withWater = COOKER.filter((c) => c.water > 0 && c.temp >= 100)
    expect(withWater.every((c) => c.temp === 100)).toBe(true)
    const cut = COOKER.findIndex((c) => !c.heat)
    expect(COOKER[cut]!.temp).toBeGreaterThan(100)
    expect(COOKER.slice(0, cut).every((c) => c.heat)).toBe(true)
  })
})
