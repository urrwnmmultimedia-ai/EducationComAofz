import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseTableConfig } from './assignmentModel'
import { GuidedWorksheet } from './GuidedWorksheet'

// ใบงานกิจกรรม 1.1 (คาบ 2) ใน seed ต้องเป็นแบบไกด์และแสดงผลได้
const sql = readFileSync('supabase/seed.sql', 'utf8')
const raw = /\(2, 'กิจกรรม 1\.1 ไทม์ไลน์เทคโนโลยี',[\s\S]*?'table', 3, 'work',\s*'[^']*',\s*'(\{[^']*\})', 1\)/.exec(sql)?.[1]

describe('ใบงานคาบ 2 แบบไกด์', () => {
  it('config ใน seed อ่านได้ครบ', () => {
    expect(raw).toBeTruthy()
    const config = parseTableConfig(JSON.parse(raw ?? '{}'))
    expect(config.rowLabels).toHaveLength(3)
    expect(config.topic?.choices?.length).toBeGreaterThan(0)
    expect(config.example?.rows).toHaveLength(3)
    const html = renderToString(<GuidedWorksheet config={config} content={{}} locked={false} onChange={() => undefined} />).replace(/<!-- -->/g, '')
    expect(html).toContain('อดีต')
    expect(html).toContain('กรอกแล้ว 0/7 ช่อง')
    // ไม่มีปุ่มคำตอบให้กดใต้ช่องพิมพ์ และข้อความในช่องไม่ชี้ไปหาปุ่ม
    expect(html).not.toContain('ความรู้วิทยาศาสตร์')
    expect(html).not.toMatch(/แตะคำ|แตะเลือก/)
  })
})

const raw3 = /\(3, 'กิจกรรม 1\.2 ยากแค่ไหนกว่าจะได้ใช้รถยนต์',[\s\S]*?'table', 3, 'work',\s*'[^']*',\s*'(\{[^']*\})', 1\)/.exec(sql)?.[1]

describe('ใบงานคาบ 3 (รถยนต์ไฟฟ้า) แบบไกด์', () => {
  it('config ใน seed อ่านได้ครบ', () => {
    expect(raw3).toBeTruthy()
    const config = parseTableConfig(JSON.parse(raw3 ?? '{}'))
    expect(config.rowLabels).toHaveLength(4)
    expect(config.topic?.choices?.length).toBeGreaterThan(0)
    expect(config.example?.rows).toHaveLength(4)
    expect(config.chips?.[1]?.length).toBeGreaterThan(0)
    const html = renderToString(<GuidedWorksheet config={config} content={{}} locked={false} onChange={() => undefined} />).replace(/<!-- -->/g, '')
    expect(html).toContain('แหล่งพลังงาน')
    // 4 แถว × 2 ช่องที่กรอกได้ + ช่องเลือกเรื่อง = 9
    expect(html).toContain('กรอกแล้ว 0/9 ช่อง')
  })
})

const raw4 = /\(4, 'ใบงานวิเคราะห์ระบบส่งของ',[\s\S]*?'table', 3, 'work',\s*'[^']*',\s*'(\{[^']*\})', 1\)/.exec(sql)?.[1]

describe('ใบงานคาบ 4 (โลจิสติกส์) แบบไกด์', () => {
  it('config ใน seed อ่านได้ครบ และมีแถวเสนอการปรับปรุง', () => {
    expect(raw4).toBeTruthy()
    const config = parseTableConfig(JSON.parse(raw4 ?? '{}'))
    expect(config.rows).toBe(6)
    expect(config.rowLabels).toHaveLength(6)
    expect(config.rowLabels?.at(-1)).toContain('ปรับปรุง')
    expect(config.topic?.choices?.length).toBeGreaterThan(0)
    expect(config.example?.rows).toHaveLength(6)
    expect(config.chips?.[1]).toContain('RFID')
    const html = renderToString(<GuidedWorksheet config={config} content={{}} locked={false} onChange={() => undefined} />).replace(/<!-- -->/g, '')
    expect(html).toContain('คัดแยก')
    // 6 แถว × 2 ช่องที่กรอกได้ + ช่องเลือกเรื่อง = 13
    expect(html).toContain('กรอกแล้ว 0/13 ช่อง')
  })
})
const raw5 = /\(5, 'ใบงาน: นักสืบเทคโนโลยีในจานโปรด',[\s\S]*?'table', 2, 'work',\s*'[^']*',\s*'(\{[^\n]*\})', 1\)/.exec(sql)?.[1]

describe('ใบงานคาบ 5 แบบภารกิจ (ทำเดี่ยว)', () => {
  it('config ใน seed อ่านได้ครบ: 6 ภารกิจ มีเรื่องเล่า ช่อง และคำให้แตะ', async () => {
    expect(raw5).toBeTruthy()
    const config = parseTableConfig(JSON.parse((raw5 ?? '{}').replace(/''/g, "'")))
    expect(config.layout).toBe('quest')
    expect(config.rowLabels).toHaveLength(6)
    expect(config.missions).toHaveLength(6)
    for (const m of config.missions ?? []) {
      expect(m.story.length).toBeGreaterThan(10)
      expect(m.fields).toHaveLength(2)
      expect(m.hints).toHaveLength(2)
    }
    expect(config.topic?.choices?.length).toBeGreaterThanOrEqual(4)
    expect(config.topic?.choices?.join()).not.toContain('ข้าวมันไก่')
    expect(config.example?.rows).toHaveLength(6)
    expect(JSON.stringify(config)).not.toContain('กลุ่ม')
    const { QuestWorksheet } = await import('./QuestWorksheet')
    // หน้าแรก = เลือกจานโปรด
    const first = renderToString(<QuestWorksheet config={config} content={{}} locked={false} onChange={() => undefined} />).replace(/<!-- -->/g, '')
    expect(first).toContain('อาหารจานโปรดที่จะสืบ')
    expect(first).toContain('ชานมไข่มุก')
    expect(first).toContain('กรอกแล้ว 0/13')
    // ส่งแล้ว (ล็อก) = เปิดที่บัตรสรุป
    const rows = config.rowLabels!.map((l) => [l, 'รถเกี่ยวข้าว, โดรนพ่นปุ๋ย', 'เร็วขึ้น'])
    const done = renderToString(<QuestWorksheet config={config} content={{ text: '🍜 ก๋วยเตี๋ยว', rows }} locked onChange={() => undefined} />).replace(/<!-- -->/g, '')
    expect(done).toContain('ยอดนักสืบเทคโนโลยี')
    expect(done).toContain('พบเทคโนโลยี 8 อย่าง')
  })
  it('นับเทคโนโลยีและระดับนักสืบ', async () => {
    const { countItems, detectiveRank } = await import('./QuestWorksheet')
    expect(countItems('รถเกี่ยวข้าว, โดรนพ่นปุ๋ย')).toBe(2)
    expect(countItems('หม้อหุงข้าว + ตู้แช่\nเตาแก๊ส')).toBe(3)
    expect(countItems('หม้อหุงข้าว และ ตู้แช่')).toBe(2)
    expect(countItems('  ')).toBe(0)
    expect(detectiveRank(0).name).toBe('นักสืบฝึกหัด')
    expect(detectiveRank(3).name).toBe('นักสืบฝึกหัด')
    expect(detectiveRank(4).name).toBe('นักสืบตัวจริง')
    expect(detectiveRank(8).name).toBe('ยอดนักสืบเทคโนโลยี')
  })
})
