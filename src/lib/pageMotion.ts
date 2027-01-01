// การเปลี่ยนหน้าบอกทิศทางเหมือนเกม: เข้าด่าน = พุ่งเข้า · ออกจากด่าน = ถอยออก · สลับเมนู = เลื่อนตามลำดับปุ่มเมนู
export type PageMotion = 'enter' | 'back' | 'next' | 'prev' | 'fade'

// หน้าเมนูหลัก เรียงตามปุ่มในแถบเมนู (ม.3 และ DB Quest)
const TABS = [
  ['/home', '/lessons', '/leaderboard', '/profile'],
  ['/db/home', '/db/map', '/db/assignments', '/db/glossary', '/db/leaderboard', '/db/me'],
]

// ความลึก: 0 = เมนูหลัก · 1 = หน้ารายการ · 2 = ในด่าน (คาบเรียน เกม งาน ข้อสอบ)
function depth(path: string): number {
  if (TABS.some((tabs) => tabs.includes(path))) return 0
  if (path === '/games' || path.startsWith('/units/') || path === '/db/sql') return 1
  return 2
}

export function pageMotion(from: string | null, to: string): PageMotion {
  if (from === null) return 'enter'
  const a = depth(from)
  const b = depth(to)
  if (b > a) return 'enter'
  if (b < a) return 'back'
  const tabs = TABS.find((t) => t.includes(from) && t.includes(to))
  if (tabs) return tabs.indexOf(to) > tabs.indexOf(from) ? 'next' : 'prev'
  return 'fade'
}
