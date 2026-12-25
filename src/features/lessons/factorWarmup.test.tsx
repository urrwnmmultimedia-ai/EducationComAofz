import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { tableConfigSchema } from '../assignments/assignmentModel'
import { FACTOR_LABELS, MUSIC, paybackMonths, paybackYears, SOLAR, SOLAR_RATES, WEB } from './FactorAnimations'
import { FACTOR_CHOICES, FACTOR_LINKS, FACTOR_STAGES, FACTORS, FactorLinkWarmup, factorGuessText, LINK_TECHS, PHONE_LINE } from './FactorWarmup'
import { splitCards } from './lessonFormat'
import { parseSteps, totalMinutes } from './sessionSteps'
import { WARMUP_ACTIVITIES } from './warmupActivities'

const seed = readFileSync('supabase/seed.sql', 'utf8')
const lessons = [...seed.matchAll(/\$md\$([\s\S]*?)\$md\$/g)].map((m) => m[1] ?? '')
const md = lessons[5] ?? ''

describe('กิจกรรมเปิดคาบ factor-link (ม.3 คาบ 6)', () => {
  it('ข้อมูลสอดคล้องกัน และทุกเส้นมีเหตุผล', () => {
    expect(FACTOR_STAGES).toHaveLength(3)
    expect(FACTOR_CHOICES).toHaveLength(4)
    expect(FACTOR_LINKS).toHaveLength(6)
    for (const [t, f, why] of FACTOR_LINKS) {
      expect(LINK_TECHS[t]).toBeTruthy()
      expect(FACTORS[f]).toBeTruthy()
      expect(why.length).toBeGreaterThan(5)
    }
    // ทุกเทคโนโลยีโยงได้อย่างน้อย 2 ปัจจัย (insight บอก "หลายปัจจัย") และไม่มีเส้นซ้ำ
    for (let t = 0; t < LINK_TECHS.length; t++) expect(FACTOR_LINKS.filter(([a]) => a === t).length).toBeGreaterThanOrEqual(2)
    expect(new Set(FACTOR_LINKS.map(([t, f]) => `${t}-${f}`)).size).toBe(FACTOR_LINKS.length)
    // insight: ความต้องการผลักดัน 5G และตู้รับพัสดุ (2 เทคโนโลยี) และเศรษฐกิจก็ 2 เทคโนโลยี เท่ากัน (ตรงกับเฉลยตอนปิดคาบ)
    const techsOf = (f: number) => FACTOR_LINKS.filter(([, b]) => b === f).map(([a]) => a)
    expect(techsOf(0)).toEqual([0, 2])
    expect(techsOf(2)).toHaveLength(2)
    expect(PHONE_LINE).toHaveLength(4)
  })
  it('ข้อความคำตอบก่อนเรียน', () => {
    expect(factorGuessText(2, 1)).toBe('ก่อนเรียน ฉันเลือกปัจจัย: เศรษฐกิจและการแข่งขัน (โยงปัจจัยและเรียงไทม์ไลน์ครบ ลองใหม่ 1 ครั้ง)')
  })
  it('เรนเดอร์ด่านแรก ไม่มีช่องพิมพ์ และลงทะเบียนไว้แล้ว', () => {
    const html = renderToString(<FactorLinkWarmup question="Q" onGuess={() => undefined} />).replace(/<!-- -->/g, '')
    expect(html).toContain('ด่าน 1: โยงปัจจัย')
    expect(html).toContain('รถยนต์ไฟฟ้า')
    expect(html).not.toContain('<textarea')
    expect(WARMUP_ACTIVITIES['factor-link']).toBe(FactorLinkWarmup)
  })
})

describe('ขั้นตอนคาบ 6 ใน seed', () => {
  const row = /\(6, 1, 'กิจกรรมท้ายบท \+ ทดสอบท้ายหน่วยที่ 1',\r?\n\s+'[^']*',\r?\n\s+'[^']*', 'factor-hunter',\r?\n\s+'(\[[^\n]*\])'::jsonb\)/.exec(seed)
  it('เปิดคาบด้วยกิจกรรม มีเกม ครบ 120 นาที และมีเฉลยคำถามใหญ่ที่ตรงกับตัวเลขในสื่อ', () => {
    expect(row).not.toBeNull()
    const steps = parseSteps(JSON.parse((row?.[1] ?? '[]').replace(/''/g, "'")))
    expect(steps.map((s) => s.key)).toEqual(['warmup', 'content', 'game', 'work', 'exit', 'summary'])
    expect(totalMinutes(steps)).toBe(120)
    expect(steps[0]?.activity).toBe('factor-link')
    expect(steps[0]?.question).toBeTruthy()
    expect(steps[5]?.items).toHaveLength(3)
    const recap = steps[5]?.recap ?? ''
    // ตัวเลขใน recap คำนวณจากแบบจำลองโซลาร์: ค่าไฟ 3 → 5 บาท คืนทุน ≈ 6.9 → ≈ 4.2 ปี
    expect(recap).toContain(`≈ ${paybackYears(3).toFixed(1)} ปี`)
    expect(recap).toContain(`≈ ${paybackYears(5).toFixed(1)} ปี`)
    expect(recap).toContain('2 เทคโนโลยีเท่ากัน')
  })
  it('ไฟล์อัปเดตใช้ขั้นตอนชุดเดียวกับ seed และมีใบงานแบบภารกิจ', () => {
    const upd = readFileSync('supabase/updates/m3_session6_unit1_review.sql', 'utf8')
    expect(upd).toContain(row?.[1] ?? 'x')
    expect(upd).toContain(':::widget solar-payback')
    expect(upd).toContain("game_slug = 'factor-hunter'")
    expect(upd).toContain('"layout":"quest"')
  })
  it('ใบงานคาบ 6 ใน seed เป็นภารกิจ 4 ด่าน อ่านด้วย schema ของแอปได้', () => {
    const m = /\(6, 'กิจกรรมท้ายบท: เทคโนโลยีเปลี่ยนโลก',[\s\S]*?'table', 2, 'work',\r?\n\s+'[^\n]*', '(\{[^\n]*\})', 1\)/.exec(seed)
    expect(m).not.toBeNull()
    const cfg = tableConfigSchema.parse(JSON.parse((m?.[1] ?? '{}').replace(/''/g, "'")))
    expect(cfg.layout).toBe('quest')
    expect(cfg.rows).toBe(4)
    expect(cfg.rowLabels).toHaveLength(4)
    expect(cfg.missions).toHaveLength(4)
    expect(cfg.missions?.every((x) => x.fields?.length === 2)).toBe(true)
    expect(cfg.topic?.choices).toHaveLength(6)
    // ตัวอย่างในใบงานต้องเป็นเรื่องเดียวกับตัวอย่างในบทเรียน (การถ่ายรูป) และไม่ซ้ำกับตัวเลือกให้นักเรียนเลือก
    expect(cfg.example?.rows).toHaveLength(4)
    expect(md).toContain('**การถ่ายรูป**')
    expect(cfg.topic?.choices?.some((c) => c.includes('ถ่ายรูป'))).toBe(false)
  })
})

describe('คาบ 6 (สรุปหน่วยที่ 1) มีภาพเคลื่อนไหว แผนภาพ และกิจกรรม', () => {
  const cards = splitCards(md, 'x')
  it('มีบล็อกครบและไม่มีบล็อกผิดรูปแบบ ทุกการ์ดมีภาพหรือกิจกรรม', () => {
    const kinds = cards.flatMap((c) => c.segments.map((s) => s.kind))
    for (const k of ['order', 'diagram', 'flip', 'sort', 'timeline', 'widget', 'check', 'think']) expect(kinds).toContain(k)
    expect(kinds).not.toContain('think-fallback')
    expect(cards.length).toBeGreaterThanOrEqual(6)
    const active = cards.filter((c) => c.segments.some((s) => ['diagram', 'flow', 'timeline', 'sort', 'flip', 'bars', 'order', 'widget'].includes(s.kind)))
    expect(active.length).toBe(cards.length)
  })
  it('ภาพเคลื่อนไหว 3 ชุดอยู่ในบทเรียน เรนเดอร์ได้ และไม่มีปุ่มหยุด', async () => {
    const { SegmentView } = await import('./LessonCards')
    for (const card of cards) for (const seg of card.segments) expect(() => renderToString(<SegmentView segment={seg} />)).not.toThrow()
    const names = cards.flatMap((c) => c.segments.flatMap((s) => (s.kind === 'widget' ? [s.name] : [])))
    const widgets = { 'factor-web': 'เทคโนโลยี 1 อย่าง', 'music-eras': 'การฟังเพลงเปลี่ยนไปอย่างไร', 'solar-payback': 'สิ่งที่ผิดพลาด' }
    for (const [name, text] of Object.entries(widgets)) {
      expect(names).toContain(name)
      const html = renderToString(<SegmentView segment={{ kind: 'widget', name }} />).replace(/<!-- -->/g, '')
      expect(html, name).toContain(text)
      expect(html, name).toContain('ภาพเคลื่อนไหว')
      expect(html, name).not.toContain('หยุด')
    }
  })
  it('ตัวเลขโซลาร์เซลล์คิดถูก และตรงกับบทเรียน เกม และสรุปท้ายคาบ', () => {
    expect(SOLAR_RATES).toEqual([3, 4, 5])
    // 90,000 ÷ (360 × 3) = 83.3 เดือน ≈ 6.9 ปี · ค่าไฟ 5 บาท = 50 เดือน ≈ 4.2 ปี
    expect(paybackMonths(SOLAR.cost, SOLAR.kwhPerMonth, 3)).toBeCloseTo(83.33, 2)
    expect(paybackMonths(SOLAR.cost, SOLAR.kwhPerMonth, 5)).toBe(50)
    expect(paybackYears(3).toFixed(1)).toBe('6.9')
    expect(paybackYears(4).toFixed(1)).toBe('5.2')
    expect(paybackYears(5).toFixed(1)).toBe('4.2')
    // ค่าไฟแพงขึ้น คืนทุนเร็วขึ้นเสมอ
    expect(paybackYears(3)).toBeGreaterThan(paybackYears(4))
    expect(paybackYears(4)).toBeGreaterThan(paybackYears(5))
    // โจทย์ check ในบทเรียน: ค่าไฟ 6 บาท × 360 หน่วย = 2,160 และเฉลยอยู่ข้อ 3
    expect(md).toContain(`${SOLAR.kwhPerMonth} หน่วยต่อเดือน`)
    expect(md).toContain(`- [x] ${(SOLAR.kwhPerMonth * 6).toLocaleString('en-US')} บาท`)
    // เกมโบนัส: ค่าไฟ 5 บาท = 1,800
    const games = JSON.parse(readFileSync('supabase/games/games.json', 'utf8')) as { slug: string; config: { bonus: { q: string; choices: string[]; answer: number }[] } }[]
    const hunter = games.find((g) => g.slug === 'factor-hunter')!
    const b = hunter.config.bonus.find((x) => x.q.includes('5 บาท'))!
    expect(b.choices[b.answer]).toBe(`${(SOLAR.kwhPerMonth * 5).toLocaleString('en-US')} บาท`)
  })
  it('ข้อมูลภาพเคลื่อนไหวปัจจัยและไทม์ไลน์ครบ', () => {
    expect(WEB).toHaveLength(3)
    for (const w of WEB) {
      expect(w.on.every((k) => k in FACTOR_LABELS)).toBe(true)
      expect(w.on.length).toBeGreaterThanOrEqual(3)
    }
    expect(MUSIC).toHaveLength(5)
    // ไทม์ไลน์ในบทเรียน 5 ยุค ต้องตรงกับในภาพเคลื่อนไหว
    for (const m of MUSIC) expect(md).toContain(m.era.split(' · ')[0]!.split(' + ')[0]!)
  })
})

describe('เกมนักล่าปัจจัย (factor-hunter)', () => {
  const games = JSON.parse(readFileSync('supabase/games/games.json', 'utf8')) as { slug: string; unit: number; config: { engine: string; mode: string; buckets: { id: string }[]; cards: { text: string; bucket: string }[]; bonus: { choices: string[]; answer: number }[] } }[]
  const g = games.find((x) => x.slug === 'factor-hunter')!
  it('จัดกลุ่ม 4 ปัจจัย 16 เหตุการณ์ กระจายเท่ากัน และมีโบนัส 4 ข้อ', () => {
    expect(g.unit).toBe(1)
    expect(g.config.engine).toBe('sort')
    expect(g.config.mode).toBe('stream')
    expect(g.config.buckets).toHaveLength(4)
    expect(g.config.cards).toHaveLength(16)
    for (const b of g.config.buckets) expect(g.config.cards.filter((c) => c.bucket === b.id)).toHaveLength(4)
    expect(g.config.bonus).toHaveLength(4)
    for (const b of g.config.bonus) expect(b.answer).toBeLessThan(b.choices.length)
    // ข้อความเหตุการณ์ไม่ซ้ำกับตัวอย่างในบล็อกจัดกลุ่มของบทเรียน
    for (const c of g.config.cards) expect(md.includes(c.text)).toBe(false)
  })
  it('สร้างอยู่ใน seed_games.sql และใช้เป็นเกมของคาบ 6', () => {
    expect(readFileSync('supabase/seed_games.sql', 'utf8')).toContain("'factor-hunter'")
  })
})
