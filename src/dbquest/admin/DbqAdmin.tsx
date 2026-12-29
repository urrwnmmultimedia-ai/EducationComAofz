import { AdminClassroomsPage } from '@/features/admin/AdminClassroomsPage'
import { AdminStudentsPage } from '@/features/admin/AdminStudentsPage'
import { DBQ } from '@/features/admin/courseScope'
import { AdminShell } from '@/components/shell/AdminShell'
import { adminNav } from '@/components/shell/adminNav'

// หน้าครูของ DB Quest — ใช้รหัสครูเดียวกับเว็บ ม.3 สลับวิชาได้จากแถบด้านซ้าย
export function DbqAdminLayout() {
  return <AdminShell course="db" nav={adminNav('db')} previewTo="/db/map" title="หน้าครู ม.5 · TechQuest" />
}

// จัดการรายชื่อ/ห้องของ DB Quest (ใช้หน้าเดียวกับ ม.3 แต่เห็นเฉพาะห้อง ม.5)
export function DbqRosterPage() {
  return <AdminStudentsPage course={DBQ} />
}

export function DbqClassroomsPage() {
  return <AdminClassroomsPage course={DBQ} />
}
