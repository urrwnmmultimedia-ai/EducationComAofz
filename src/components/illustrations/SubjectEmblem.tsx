import type { CourseKey } from '@/app/brand'

// ตราประจำวิชา: แผ่นมนหนา มีขอบล่างและเงาสะท้อนด้านบน ทรงเดียวกันทั้งสองวิชา ต่างกันที่สีพื้นและสัญลักษณ์
//   ม.3 = หลอดไฟในฟันเฟือง (คิดแล้วสร้าง) · ม.5 = ถังข้อมูลกับกุญแจ (คีย์ของตาราง)
const TONE: Record<CourseKey, { face: string; edge: string }> = {
  m3: { face: 'var(--color-brand-500)', edge: 'var(--color-brand-800)' },
  db: { face: 'var(--color-db-500)', edge: 'var(--color-db-700)' },
}

const SYMBOLS: Record<CourseKey, React.ReactNode> = {
  m3: (
    <>
      {/* ฟันเฟือง: วงแหวนเส้นประหนา = ซี่เฟือง 8 ซี่ */}
      <circle cx="48" cy="44" r="27" fill="none" stroke="white" strokeWidth="10" strokeDasharray="10.6 10.6" strokeDashoffset="5.3" />
      <circle cx="48" cy="44" r="24" className="fill-white" />
      <path d="M48 27a14 14 0 0 1 7.500 25.800V57h-15v-4.200A14 14 0 0 1 48 27z" className="fill-xp-400" />
      <rect x="41" y="59" width="14" height="5" rx="2.500" className="fill-brand-800" />
    </>
  ),
  db: (
    <>
      <path d="M20 26v38c0 5.500 10 10 22 10s22-4.500 22-10V26z" className="fill-white" />
      <ellipse cx="42" cy="26" rx="22" ry="9" className="fill-db-100" />
      <path d="M20 39c0 5.500 10 10 22 10s22-4.500 22-10M20 52c0 5.500 10 10 22 10s22-4.500 22-10" fill="none" className="stroke-db-500" strokeWidth="4" />
      <g className="stroke-brand-900" strokeWidth="3" strokeLinejoin="round">
        <path d="M66 45a13 13 0 0 1 4.500 25.200V83h-9v-4h-4v-6h4v-2.800A13 13 0 0 1 66 45z" className="fill-xp-400" />
        <circle cx="66" cy="55" r="3.500" className="fill-white" />
      </g>
    </>
  ),
}

export function SubjectEmblem({ course, className = '' }: { course: CourseKey; className?: string }) {
  const { face, edge } = TONE[course]
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
      <rect x="4" y="8" width="88" height="86" rx="26" fill={edge} />
      <rect x="4" y="2" width="88" height="86" rx="26" fill={face} />
      <path d="M14 30C14 17 22 10 34 10h28c12 0 20 7 20 20-20-8-48-8-68 0z" fill="white" opacity="0.2" />
      {SYMBOLS[course]}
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
