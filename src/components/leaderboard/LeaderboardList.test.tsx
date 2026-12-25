import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LeaderboardList, type BoardRow } from './LeaderboardList'

const row = (rank: number, nickname: string, gold: number, is_me = false): BoardRow => ({ rank, nickname, avatar: 'non', gold, silver: 0, bronze: 0, is_me })
const html = (rows: BoardRow[]) => renderToString(<LeaderboardList rows={rows} />)

describe('LeaderboardList', () => {
  it('shows a podium for a clear top 3 and my rank', () => {
    const h = html([row(1, 'เอ', 3), row(2, 'บี', 2), row(3, 'ซี', 1), row(4, 'ดี', 0, true)])
    expect(h).toContain('aria-label="สามอันดับแรก"')
    expect(h).toMatch(/ฉันอยู่อันดับ.*>4</)
  })
  it('explains a big tie instead of a fake podium', () => {
    const h = html([row(1, 'เอ', 4), row(1, 'บี', 4), row(1, 'ซี', 4), row(1, 'ดี', 4, true)])
    expect(h).not.toContain('สามอันดับแรก')
    expect(h).toContain('เสมอกันที่อันดับ 1 ถึง <!-- -->4<!-- --> คน')
    expect(h.split('>ร่วม<').length - 1).toBe(4)
  })
  it('nudges when nobody has a medal yet', () => {
    expect(html([row(1, 'เอ', 0), row(1, 'บี', 0)])).toContain('ยังไม่มีใครได้เหรียญ')
  })
})

describe('room and number under each name', () => {
  it('shows room and student number, skipping what is missing', async () => {
    const { rowMeta } = await import('./LeaderboardList')
    const base = { rank: 1, nickname: 'a', avatar: 'non', gold: 0, silver: 0, bronze: 0, is_me: false }
    expect(rowMeta({ ...base, classroom_name: 'ม.3/6', number: 12 })).toBe('ม.3/6 · เลขที่ 12')
    expect(rowMeta({ ...base, classroom_name: 'ม.5/6', number: null })).toBe('ม.5/6')
    expect(rowMeta(base)).toBe('')
  })
})
