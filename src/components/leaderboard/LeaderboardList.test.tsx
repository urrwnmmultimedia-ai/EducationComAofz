import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LeaderboardList, rowMeta, type BoardRow } from './LeaderboardList'

const row = (rank: number, nickname: string, score: number, is_me = false): BoardRow => ({ rank, nickname, avatar: 'non', score, is_me })
const stages = [0, 50].map((minScore, art) => ({ name: 's', tagline: '', minScore, grade: '0', gradeLabel: '', art, main: art, minor: 0 }))
const Art = ({ stage }: { stage: number }) => <i data-stage={stage} />
const html = (rows: BoardRow[]) => renderToString(<LeaderboardList rows={rows} art={Art} stages={stages} />).replaceAll('<!-- -->', '')

describe('LeaderboardList', () => {
  const ten = Array.from({ length: 10 }, (_, i) => row(i + 1, `น${i + 1}`, 80 - i * 4))
  it('shows ranks 1–10 and tells someone outside how many points are missing', () => {
    const h = html([...ten, row(15, 'ดี', 33.5, true)])
    expect(h).toContain('aria-label="บันไดอันดับ 1 ถึง 10"')
    expect(h).toContain('น10')
    expect(h).toContain('อีก 10.5 คะแนนติด Top 10')
    expect(h).toContain('data-stage="1"')
    expect(h.split('data-crown').length - 1).toBe(1) // มงกุฎเฉพาะที่ 1
  })
  it('has no corner card when I am in the top 10', () => {
    expect(html([row(1, 'เอ', 80), row(7, 'บี', 60, true)])).not.toContain('ติด Top 10')
  })
  it('keeps the throne empty until someone scores', () => {
    const h = html([row(1, 'ดี', 0, true)])
    expect(h).toContain('บัลลังก์ยังว่าง')
    expect(h).not.toContain('บันไดอันดับ')
    expect(h).toContain('ได้คะแนนแรกก็ติด Top 10')
  })
  it('caps a big tie and keeps me on screen', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(1, `น${i}`, 90, i === 11))
    const h = html(rows)
    expect(h).toContain('และอีก 2 คน')
    expect(h).toContain('น11 (ฉัน)')
  })
  it('waits for migration 040 instead of inventing scores', () => {
    expect(html([{ rank: 1, nickname: 'เอ', avatar: 'non', is_me: true }])).toContain('กำลังปรับปรุง')
  })
  it('shows room and student number, skipping what is missing', () => {
    const base = row(1, 'a', 0)
    expect(rowMeta({ ...base, classroom_name: 'ม.3/6', number: 12 })).toBe('ม.3/6 · เลขที่ 12')
    expect(rowMeta({ ...base, classroom_name: 'ม.5/6', number: null })).toBe('ม.5/6')
    expect(rowMeta(base)).toBe('')
  })
})
