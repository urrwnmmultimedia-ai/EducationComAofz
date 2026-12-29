import { createContext, useContext } from 'react'

// ตัวละครวิวัฒนาการมีร่างชาย/หญิง ตามคำนำหน้าชื่อ (เด็กชาย นาย = ชาย · เด็กหญิง นางสาว นาง = หญิง)
export const isFemale = (prefix?: string | null) => /^(เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.|นาง)/.test((prefix ?? '').trim())

// เพศของตัวละครที่กำลังวาด · ค่าเริ่มต้น = ของนักเรียนที่ล็อกอิน (ตั้งใน AuthProvider)
export const ArtGender = createContext(false)

// ครูเลือกดูร่างชายหรือหญิงได้ (ค่ามีเฉพาะตอนล็อกอินเป็นครู · นักเรียนได้ null = ไม่มีปุ่ม)
export const GenderSwitch = createContext<{ female: boolean; set: (female: boolean) => void } | null>(null)

export function TeacherGenderToggle() {
  const pick = useContext(GenderSwitch)
  if (!pick) return null
  return (
    <span role="group" aria-label="เลือกเพศของร่างที่ดูตัวอย่าง" className="inline-flex shrink-0 overflow-hidden rounded-full bg-white text-xs font-bold ring-1 ring-line">
      {[false, true].map((female) => (
        <button
          key={String(female)}
          type="button"
          aria-pressed={pick.female === female}
          onClick={() => pick.set(female)}
          className={`min-h-9 px-3 ${pick.female === female ? 'bg-action text-white' : 'text-ink-2'}`}
        >
          {female ? '👧 หญิง' : '👦 ชาย'}
        </button>
      ))}
    </span>
  )
}

export const BOW = '#ec5f9b'

export function Bow({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g data-bow transform={`translate(${x} ${y}) scale(${s})`} stroke="#b02d68" strokeWidth="0.9" strokeLinejoin="round">
      <path d="M0 0C-4-6-11-6-10 0C-11 6-4 6 0 0C4-6 11-6 10 0C11 6 4 6 0 0Z" fill={BOW} />
      <circle r="2.6" fill={BOW} />
    </g>
  )
}

// ขนตาเหนือดวงตาข้างหนึ่ง · side -1 = ตาซ้าย, 1 = ตาขวา
export function Lashes({ x, y, r, side }: { x: number; y: number; r: number; side: 1 | -1 }) {
  return <path d={`M${x} ${y - r}l${side * r * 0.5} ${-r * 0.8}M${x + side * r * 0.7} ${y - r * 0.7}l${side * r * 0.9} ${-r * 0.5}`} stroke="#1b1f33" strokeWidth="1.1" strokeLinecap="round" fill="none" />
}
