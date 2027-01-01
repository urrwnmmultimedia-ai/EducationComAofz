import { describe, expect, it } from 'vitest'
import { pageMotion } from './pageMotion'

describe('pageMotion', () => {
  it('เข้าด่านและออกจากด่าน', () => {
    expect(pageMotion('/home', '/sessions/5')).toBe('enter')
    expect(pageMotion('/db/lesson/3', '/db/map')).toBe('back')
    expect(pageMotion('/units/1', '/sessions/2')).toBe('enter')
  })
  it('สลับเมนูเลื่อนตามลำดับปุ่ม', () => {
    expect(pageMotion('/home', '/profile')).toBe('next')
    expect(pageMotion('/db/me', '/db/map')).toBe('prev')
  })
  it('เปิดครั้งแรกและหน้าในระดับเดียวกัน', () => {
    expect(pageMotion(null, '/home')).toBe('enter')
    expect(pageMotion('/sessions/1', '/sessions/2')).toBe('fade')
  })
})
