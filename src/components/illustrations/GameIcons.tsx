import type { ReactNode } from 'react'

// ไอคอนเมนูแบบเกม: สีสด ขอบกรมท่าหนา (วาดเองชุดเดียวกันทั้งหมด)
type Props = { className?: string }

const GOLD = 'var(--color-gold-400)'
const GOLD_LIGHT = 'var(--color-gold-300)'
const BLUE = 'var(--color-db-400)'
const BLUE_LIGHT = 'var(--color-db-200)'
const RED = 'var(--color-coral-200)'
const WHITE = 'white'

function GameIcon({ className, children }: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`tq-game-icon ${className ?? ''}`}
      stroke="var(--color-school-navy)"
      strokeWidth={2.2}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

export function HomeIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <path d="M6 14h20v14H6z" fill={GOLD_LIGHT} />
      <path d="M3 15 16 4l13 11z" fill={BLUE} />
      <path d="M13 28v-8h6v8" fill={GOLD} />
    </GameIcon>
  )
}

export function MapIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <path d="m3 8 8-3 10 3 8-3v19l-8 3-10-3-8 3z" fill={GOLD_LIGHT} />
      <path d="M11 5v19l10 3V8z" fill={WHITE} />
      <path d="M8 19c4-6 9 1 15-6" fill="none" strokeDasharray="1 4" />
      <circle cx="23" cy="12" r="3" fill={RED} />
    </GameIcon>
  )
}

export function TrophyIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <path d="M9 8H4c0 6 3 8 7 8M23 8h5c0 6-3 8-7 8" fill="none" />
      <path d="M9 4h14v9c0 5-3 8-7 8s-7-3-7-8z" fill={GOLD} />
      <path d="M13 21h6l1 4h-8z" fill={GOLD_LIGHT} />
      <path d="M9 25h14v4H9z" fill={BLUE} />
      <path d="M13 8v5" stroke={WHITE} />
    </GameIcon>
  )
}

export function HeroIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <path d="M16 3 28 7v9c0 7-5 11-12 13C9 27 4 23 4 16V7z" fill={BLUE} />
      <circle cx="16" cy="12.5" r="4.5" fill={GOLD_LIGHT} />
      <path d="M9 24c1-8 13-8 14 0" fill={WHITE} />
    </GameIcon>
  )
}

export function QuestIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <path d="M7 6h18v22H7z" fill={WHITE} />
      <path d="M12 3h8v6h-8z" fill={GOLD} />
      <path d="m11 15 2 2 3-4M11 23l2 2 3-4" fill="none" />
      <path d="M19 16h3M19 24h3" fill="none" />
    </GameIcon>
  )
}

export function CodexIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <path d="M6 6c0-2 1-3 3-3h17v22H9c-2 0-3 1-3 2z" fill={BLUE} />
      <path d="M6 27c0 1 1 2 3 2h17v-4H9c-2 0-3 1-3 2z" fill={WHITE} />
      <path d="m16 8 5 6-5 6-5-6z" fill={GOLD} />
      <path d="M26 3v22" stroke={BLUE_LIGHT} />
    </GameIcon>
  )
}

export function CoinIcon(p: Props) {
  return (
    <GameIcon {...p}>
      <circle cx="16" cy="16" r="13" fill={GOLD} />
      <circle cx="16" cy="16" r="8" fill={GOLD_LIGHT} />
      <path d="m16 10 2 4 4 .5-3 3 .8 4.5-3.8-2-3.8 2 .8-4.500-3-3 4-.5z" fill={WHITE} />
    </GameIcon>
  )
}

export function MedalIcon({ rank, className }: Props & { rank: 'gold' | 'silver' | 'bronze' }) {
  const metal = { gold: GOLD, silver: 'var(--color-slate-300)', bronze: 'var(--color-gold-600)' }[rank]
  return (
    <GameIcon className={className}>
      <path d="M8 3h7l3 11h-6zM24 3h-7l-3 11h6z" fill={BLUE} />
      <circle cx="16" cy="20" r="9" fill={metal} />
      <path d="m16 15 1.5 3 3.5.5-2.5 2.5.5 3.5-3-1.8-3 1.8.5-3.5-2.5-2.5 3.5-.5z" fill={WHITE} />
    </GameIcon>
  )
}
