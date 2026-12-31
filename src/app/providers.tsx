import type { ReactNode } from 'react'
import { MotionConfig } from 'framer-motion'
import { AuthProvider } from './AuthContext'

export function AppProviders({ children }: { children: ReactNode }) {
  // ภาพเคลื่อนไหวของ framer-motion ทำตามการตั้งค่า "ลดการเคลื่อนไหว" ของเครื่อง (กฎใน CSS คุมส่วนนี้ไม่ได้)
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>{children}</AuthProvider>
    </MotionConfig>
  )
}
