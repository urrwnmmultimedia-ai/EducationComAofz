import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EVO_STAGES } from '@/dbquest/evolution'
import { EvolutionArt } from '@/dbquest/EvolutionArt'
import { EvolutionArtM3 } from '@/features/student/EvolutionArtM3'
import { M3_STAGES } from '@/features/student/evolutionM3'
import { JourneyView } from './JourneyScene'

const html = (el: React.ReactElement) => renderToString(el).replace(/<!-- -->/g, '')

describe('ฉากการเดินทางวิวัฒนาการ', () => {
  it('ลิงเริ่มในป่า ควายเริ่มในทุ่งนา และแสดงครบทุกขั้น', () => {
    const monkey = html(<JourneyView score={0} stages={M3_STAGES} art={EvolutionArtM3} world="forest" onClose={() => {}} />)
    const buffalo = html(<JourneyView score={0} stages={EVO_STAGES} art={EvolutionArt} world="field" onClose={() => {}} />)
    expect(monkey).toContain('data-scene="jungle"')
    expect(buffalo).toContain('data-scene="paddy"')
    for (const s of M3_STAGES) expect(monkey).toContain(s.name)
    for (const s of EVO_STAGES) expect(buffalo).toContain(s.name)
  })

  it('ครูเห็นทุกร่าง ไม่มีเงาดำ · นักเรียนยังเป็นเงาในขั้นที่ไม่ถึง', () => {
    const view = (revealAll: boolean) => html(<JourneyView score={0} stages={EVO_STAGES} art={EvolutionArt} world="field" revealAll={revealAll} onClose={() => {}} />)
    expect(view(false)).toContain('brightness-0')
    expect(view(true)).not.toContain('brightness-0')
  })

  it('ฉากเปลี่ยนตามขั้นที่ทำได้ พร้อมความพยายามของนักเรียน', () => {
    const out = html(
      <JourneyView score={82} stages={EVO_STAGES} art={EvolutionArt} world="field" info={{ medals: { gold: 2, silver: 1, bronze: 0 }, pending: 1, progressPct: 60 }} onClose={() => {}} />,
    )
    expect(out).toContain('data-scene="city"')
    expect(out).toContain('ผ่านมาแล้ว 12/12 ขั้น'.replace(/12/g, String(EVO_STAGES.length)))
    expect(out).toContain('เรียนแล้ว')
  })
})
