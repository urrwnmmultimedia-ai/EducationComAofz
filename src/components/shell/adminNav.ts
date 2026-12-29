import { BookOpen, Camera, ClipboardCheck, FileQuestion, Gamepad2, LayoutDashboard, NotebookTabs, School, Settings, SquarePen, UserCog, Users } from 'lucide-react'
import type { CourseKey } from '@/app/brand'
import type { NavItem } from './Shell'

// เมนูครูชุดเดียวของทั้งสองวิชา: ชื่อ ลำดับ ไอคอน เหมือนกัน ต่างแค่ปลายทาง (ม.5 ยังไม่มีหน้าจัดการเกม)
const ITEMS: [label: string, icon: NavItem['icon'], m3: string, db: string | null][] = [
  ['ภาพรวม', LayoutDashboard, '/admin', '/db/admin'],
  ['บทเรียน / เปิดคาบ', BookOpen, '/admin/sessions', '/db/admin/unlock'],
  ['ตรวจงาน', ClipboardCheck, '/admin/assignments', '/db/admin/grading'],
  ['สอบ / คะแนนสอบ', SquarePen, '/admin/exams', '/db/admin/exams'],
  ['คลังข้อสอบ / เฉลย', FileQuestion, '/admin/questions', '/db/admin/answer-keys'],
  ['เกม', Gamepad2, '/admin/games', null],
  ['สมุดคะแนน', NotebookTabs, '/admin/gradebook', '/db/admin/gradebook'],
  ['ความคืบหน้านักเรียน', Users, '/admin/progress', '/db/admin/students'],
  ['รายชื่อนักเรียน', UserCog, '/admin/students', '/db/admin/roster'],
  ['ห้องเรียน', School, '/admin/classrooms', '/db/admin/classrooms'],
  ['รูปประจำตัว', Camera, '/admin/photos', '/db/admin/photos'],
  ['ตั้งค่า', Settings, '/admin/settings', '/db/admin/settings'],
]

export function adminNav(course: CourseKey): NavItem[] {
  return ITEMS.flatMap(([label, icon, m3, db]) => {
    const to = course === 'm3' ? m3 : db
    return to ? [{ to, label, icon, end: to === '/admin' || to === '/db/admin' }] : []
  })
}
