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
    expect(html).toContain('ความรู้วิทยาศาสตร์')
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