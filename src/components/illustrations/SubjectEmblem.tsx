import type { CourseKey } from '@/app/brand'

// ไอคอนแบบเกมของหน้าล็อกอิน: เหรียญหกเหลี่ยมทรงเดียวกันทั้งสองวิชา ต่างกันที่สีพื้นและสัญลักษณ์กลาง
const HEX = 'M48 4 86 26v44L48 92 10 70V26z'
const INNER = 'M48 13 78 30.500v35L48 83 18 65.500v-35z'

const FILL: Record<CourseKey, string> = { m3: 'var(--color-brand-700)', db: 'var(--color-db-500)' }

const SYMBOLS: Record<CourseKey, React.ReactNode> = {
  // ออกแบบและเทคโนโลยี: ฟันเฟืองกับดินสอ
  m3: (
    <>
      <path d="m43 24 10 0 2 7 6 2 6-4 7 7-4 6 2 6 7 2v10l-7 2-2 6 4 6-7 7-6-4-6 2-2 7H43l-2-7-6-2-6 4-7-7 4-6-2-6-7-2V50l7-2 2-6-4-6 7-7 6 4 6-2z" transform="translate(12 9.600) scale(.75)" />
      <path d="m39 58 3-9 17-17 6 6-17 17z" className="fill-xp-400" />
    </>
  ),
  // ฐานข้อมูล: ถังข้อมูลสามชั้น
  db: (
    <>
      <path d="M31 55v8c0 4.500 7.500 7 17 7s17-2.500 17-7v-8c-4 7-30 7-34 0z" />
      <path d="M31 43v8c0 4.500 7.500 7 17 7s17-2.500 17-7v-8c-4 7-30 7-34 0z" />
      <path d="M31 32v6c0 4.500 7.500 7 17 7s17-2.500 17-7v-6z" />
      <ellipse cx="48" cy="32" rx="17" ry="6.500" className="fill-xp-400" />
    </>
  ),
}

export function SubjectEmblem({ course, className = '' }: { course: CourseKey; className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
      <path d={HEX} className="fill-white stroke-db-400" strokeWidth="5" strokeLinejoin="round" />
      <path d={INNER} fill={FILL[course]} strokeLinejoin="round" />
      <g className="fill-white stroke-brand-900" strokeWidth="2.500" strokeLinejoin="round">
        {SYMBOLS[course]}
      </g>
    </svg>
  )
}

export function PlayIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M6 4.500c0-1.200 1.300-1.900 2.300-1.300l11.200 7.500c.9.600.9 2 0 2.600L8.300 20.800c-1 .6-2.3-.1-2.3-1.300z" />
    </svg>
  )
}

export function BackIcon({ className = '' }: { className?: string }) {
  return <PlayIcon className={`rotate-180 ${className}`} />
}

export function TeacherIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 3 1 8.500 12 14l9-4.500V16h2V8.500zM5 13v4c0 2 3.100 3.500 7 3.500s7-1.500 7-3.500v-4l-7 3.500z" />
    </svg>
  )
}
