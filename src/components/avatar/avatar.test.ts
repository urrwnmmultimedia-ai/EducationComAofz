import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { Avatar } from '@/components/characters/Characters'
import { photoPathFor } from '@/features/auth/authApi'
import { clampCrop, initialCrop } from './PhotoCropper'
import { photoPathOf } from './photoApi'

const student = (course: 'design_m3' | 'dbquest_m5') => ({
  role: 'student' as const,
  student: { id: 's', student_code: '1', prefix: '', first_name: 'a', last_name: 'b', nickname: '', number: null, avatar: 'non', classroom_id: null, classroom_name: null, course },
})

describe('photo avatar', () => {
  it('reads the photo path only from photo: avatars', () => {
    expect(photoPathOf('photo:abc/1.webp')).toBe('abc/1.webp')
    expect(photoPathOf('cat')).toBeNull()
  })
  it('Avatar renders a framed photo for photo: and the cartoon otherwise', () => {
    expect(renderToString(createElement(Avatar, { name: 'photo:abc/1.webp', className: 'size-10' }))).toContain('รูปประจำตัว')
    expect(renderToString(createElement(Avatar, { name: 'cat', className: 'size-10' }))).toContain('<svg')
  })
  it('QR login goes to the avatar tab of the student course', () => {
    expect(photoPathFor(student('design_m3'))).toBe('/profile?tab=avatar')
    expect(photoPathFor(student('dbquest_m5'))).toBe('/db/me?tab=avatar')
    expect(photoPathFor({ role: 'admin', student: null })).toBe('/admin')
  })
})

describe('face crop', () => {
  it('centres on the face with room around it and stays inside the picture', () => {
    const c = initialCrop(1000, 1500, { x: 400, y: 300, width: 200, height: 240 })
    expect(c.size).toBeCloseTo(528)
    expect(c.cx).toBe(500)
    expect(c.cy).toBeCloseTo(432)
  })
  it('without a face uses the largest square, a bit above the middle on portraits', () => {
    expect(initialCrop(1000, 1500, null)).toEqual({ size: 1000, cx: 500, cy: 600 })
  })
  it('clamps dragging and zoom to the picture', () => {
    expect(clampCrop(800, 600, { cx: -50, cy: 900, size: 2000 })).toEqual({ size: 600, cx: 300, cy: 300 })
    expect(clampCrop(800, 600, { cx: 400, cy: 300, size: 10 }).size).toBe(64)
  })
})

describe('photo bonus', () => {
  it('adds the bonus to the total and caps at 100', async () => {
    const { computeStudentScore, PHOTO_BONUS } = await import('@/lib/scoring')
    const policy = {
      weights: { knowledge: 50, skill: 50, affective: 0, game: 0, activity: 0, exam: 0 } as never,
      latePenaltyPct: 0, gradeScale: [], affectiveFullXp: 100,
    } as never
    const items = [{ id: 'a', category: 'knowledge', maxScore: 10, dueAt: null, sessionNo: 1 }] as never
    const entries = new Map([['a', { score: 10, submittedAt: null }]])
    const base = computeStudentScore(items, entries, policy, 0)
    const withBonus = computeStudentScore(items, entries, policy, 0, PHOTO_BONUS)
    expect(PHOTO_BONUS).toBe(3)
    expect(withBonus.bonus).toBe(3)
    expect(withBonus.total).toBe(Math.min(100, base.total + 3))
    expect(base.bonus).toBe(0)
  })
})
