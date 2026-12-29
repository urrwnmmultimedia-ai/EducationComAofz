import { AdminShell } from '@/components/shell/AdminShell'
import { adminNav } from '@/components/shell/adminNav'

export function AdminLayout() {
  return <AdminShell course="m3" nav={adminNav('m3')} previewTo="/home" title="หน้าครู ม.3 · TechQuest" />
}
