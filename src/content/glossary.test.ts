import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { course } from './course'
import { GLOSSARY } from './glossary'
import { matchTerm } from '@/dbquest/pages/DbqGlossaryPage'

const sessionText = (no: number) => readFileSync(`src/content/units/s${String(no).padStart(2, '0')}.json`, 'utf8')

describe('glossary', () => {
  it('every term belongs to a real lesson session and names are unique', () => {
    const lessons = new Set(course.sessions.filter((s) => s.kind === 'lesson').map((s) => s.no))
    for (const t of GLOSSARY) expect(lessons.has(t.session), t.th).toBe(true)
    expect(new Set(GLOSSARY.map((t) => t.th)).size).toBe(GLOSSARY.length)
  })
  it('every term is actually taught in its session (Thai, English or abbreviation appears in the content)', () => {
    for (const t of GLOSSARY) {
      const text = sessionText(t.session)
      const words = [t.th.replace(/^(ภาษา|รหัส|การ) ?/, ''), t.en, t.abbr].filter(Boolean) as string[]
      expect(words.some((w) => text.includes(w)), `${t.th} in s${t.session}`).toBe(true)
    }
  })
  it('search matches Thai, English and abbreviation, ignoring case and spaces', () => {
    const pk = GLOSSARY.find((t) => t.en === 'Primary Key')!
    expect(matchTerm(pk, 'คีย์หลัก')).toBe(true)
    expect(matchTerm(pk, 'primarykey')).toBe(true)
    expect(matchTerm(GLOSSARY.find((t) => t.abbr === 'DBMS')!, 'dbms')).toBe(true)
    expect(matchTerm(pk, 'ไบต์')).toBe(false)
  })
})
