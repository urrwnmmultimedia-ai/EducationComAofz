import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INGREDIENTS, ORIGINS, RICE_CHOICES, RICE_STAGES, ROUTE, RiceTraceWarmup, TECHS, riceGuessText } from './RiceWarmup'
import { parseSteps, totalMinutes } from './sessionSteps'
import { WARMUP_ACTIVITIES } from './warmupActivities'

// กิจกรรมเปิดคาบ 5 (ม.3) และขั้นตอนของคาบใน seed
describe('กิจกรรมเปิดคาบ rice-trace', () => {
  it('ข้อมูลครบและสอดคล้องกัน', () => {
    expect(ORIGINS).toHaveLength(4)
    expect(INGREDIENTS.every((i) => ORIGINS.some((o) => o.id === i.origin))).toBe(true)
    // ทุกแหล่งมีวัตถุดิบอย่างน้อย 1 อย่าง (insight บอก "4 แหล่ง")
    expect(ORIGINS.every((o) => INGREDIENTS.some((i) => i.origin === o.id))).toBe(true)
    expect(ROUTE).toHaveLength(6)
    expect(TECHS).toHaveLength(8)
    expect(TECHS.every((t) => t.at >= 0 && t.at < ROUTE.length)).toBe(true)
    expect(RICE_STAGES).toHaveLength(4)
    expect(RICE_CHOICES).toHaveLength(3)
  })
  it('ข้อความคำตอบก่อนเรียน', () => {
    expect(riceGuessText(1, 3)).toBe('ก่อนเรียน ฉันเลือก: เทคโนโลยีง่าย ๆ ที่ลูกค้ามีอยู่แล้ว เช่น สั่งล่วงหน้า คิวออนไลน์ (เดินตามเส้นทางข้าวมันไก่ครบ 3 ด่าน ลองใหม่ 3 ครั้ง)')
  })
  it('เรนเดอร์ด่านแรกได้ และลงทะเบียนไว้แล้ว', () => {
    const html = renderToString(<RiceTraceWarmup question="Q" onGuess={() => undefined} />).replace(/<!-- -->/g, '')
    expect(html).toContain('ด่าน 1: แยกวัตถุดิบ')
    expect(html).toContain('ฟาร์มไก่')
    expect(WARMUP_ACTIVITIES['rice-trace']).toBe(RiceTraceWarmup)
  })
})

describe('ขั้นตอนคาบ 5 ใน seed', () => {
  const sql = readFileSync('supabase/seed.sql', 'utf8')
  const row = /\(5, 1, 'กิจกรรมท้าทายความคิด[^']*',\r?\n\s+'[^']*',\r?\n\s+'[^']*', 'chicken-rice-rush',\r?\n\s+'(\[[^\n]*\])'::jsonb\)/.exec(sql)
  it('เปิดคาบด้วยกิจกรรม มีเกม ครบ 120 นาที และมีเฉลยคำถามใหญ่', () => {
    expect(row).not.toBeNull()
    const steps = parseSteps(JSON.parse((row?.[1] ?? '[]').replace(/''/g, "'")))
    expect(steps.map((s) => s.key)).toEqual(['warmup', 'content', 'game', 'work', 'exit', 'summary'])
    expect(totalMinutes(steps)).toBe(120)
    expect(steps[0]?.activity).toBe('rice-trace')
    expect(steps[0]?.question).toBeTruthy()
    expect(steps[5]?.items).toHaveLength(3)
    expect(steps[5]?.recap).toContain('6 คน → 0 คน')
  })
  it('ไฟล์อัปเดตใช้ขั้นตอนชุดเดียวกับ seed', () => {
    const upd = readFileSync('supabase/updates/m3_session5_chicken_rice.sql', 'utf8')
    expect(upd).toContain(row?.[1] ?? 'x')
    expect(upd).toContain(':::widget queue-rush')
  })
})
