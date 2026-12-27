import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { M3_STAGES } from '@/features/student/evolutionM3'
import { EvolutionArtM3 } from '@/features/student/EvolutionArtM3'
import { countProgress } from './progress'
import { ProgressHero } from './ProgressHero'

describe('countProgress', () => {
  it('counts sessions passed, left and whole units', () => {
    const p = countProgress([
      { unit: 1, done: true },
      { unit: 1, done: true },
      { unit: 2, done: true },
      { unit: 2, done: false },
      { unit: null, done: false },
    ])
    expect(p).toEqual({ done: 3, total: 5, left: 2, unitsDone: 1, unitsTotal: 2 })
  })
})

describe('ProgressHero', () => {
  it('shows pending work, lessons passed and left, and both exam scores', () => {
    const h = renderToString(
      <MemoryRouter>
        <ProgressHero
          score={52}
          stages={M3_STAGES}
          art={EvolutionArtM3}
          world="forest"
          pending={[{ title: 'ใบงาน IPO', to: '/a' }]}
          progress={{ done: 4, total: 20, left: 16, unitsDone: 1, unitsTotal: 5 }}
          midterm={{ points: 12, weight: 15 }}
          final={{ points: null, weight: 15 }}
        />
      </MemoryRouter>,
    ).replaceAll('<!-- -->', '')
    expect(h).toContain('ใบงาน IPO')
    expect(h).toContain('เหลืออีก 16 คาบ')
    expect(h).toContain('12 / 15')
    expect(h).toContain('ยังไม่มีคะแนน')
  })
})
