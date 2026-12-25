import type { ComponentType } from 'react'
import { FactorLinkWarmup } from './FactorWarmup'
import { RiceTraceWarmup } from './RiceWarmup'

// กิจกรรมลงมือทำของขั้นเปิดคาบ ม.3 (แทนการพิมพ์ตอบคำถาม)
// เปิดใช้ด้วย "activity": "<ชื่อ>" ในขั้น warmup ของ class_sessions.steps · ไม่มีคีย์นี้ = แบบเดิม
// กิจกรรมเรียก onGuess เมื่อนักเรียนตอบคำถามใหญ่ในด่านสุดท้าย ข้อความนี้ใช้เทียบตอนสรุปท้ายคาบ
//   rice-trace   คาบ 5  เดินตามเส้นทางข้าวมันไก่: แยกวัตถุดิบ → เรียงเส้นทางไก่ → วางเทคโนโลยี → ช่วยร้านป้าศรี
//   factor-link  คาบ 6  ทบทวนหน่วย 1: โยงเทคโนโลยีกับปัจจัยที่ผลักดัน → เรียงไทม์ไลน์โทรศัพท์ → เลือกปัจจัยที่แรงที่สุด
export interface WarmupActivityProps {
  question: string
  onGuess: (guess: string) => void
}

export const WARMUP_ACTIVITIES: Record<string, ComponentType<WarmupActivityProps>> = {
  'rice-trace': RiceTraceWarmup,
  'factor-link': FactorLinkWarmup,
}
