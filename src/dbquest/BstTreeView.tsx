import { motion } from 'framer-motion'
import { depthOf, height, parentOf, slotX, type Bst } from './bst'

// วาดต้นไม้ค้นหาแบบทวิภาค (SVG ขยายเต็มกว้าง) — ใช้ในบทเรียน ห้องทดลอง ใบงาน และเกม
// tone: 'light' = การ์ดบทเรียน (มีโหมดมืด) · 'stage' = พื้นเข้มของเกม
// path = ช่องที่เดินผ่าน (เส้นเรืองแสง) · cursor = ช่องที่กำลังเทียบ · ghost = ช่องว่างที่จะไป/ใส่ (วงประ)
// fresh = ช่องที่เพิ่งใส่ (เด้งขึ้นมา) · token = ป้ายข้อมูลที่กำลังเดินทาง (ลอยเหนือช่องนั้น)

const W = 640
const TOP = 34
const ROW = 66
const R = 21

const pos = (slot: number) => ({ x: slotX(slot) * W, y: TOP + depthOf(slot) * ROW })

export function BstTreeView({
  tree,
  path = [],
  cursor = null,
  ghost = null,
  fresh = null,
  found = null,
  token = null,
  minLevels = 3,
  tone = 'light',
  label,
}: {
  tree: Bst
  path?: readonly number[]
  cursor?: number | null
  ghost?: number | null
  fresh?: number | null
  found?: number | null
  token?: { slot: number; text: string; kind: 'insert' | 'search' } | null
  minLevels?: number
  tone?: 'light' | 'stage'
  label: string
}) {
  const levels = Math.max(minLevels, height(tree) + 1, ghost ? depthOf(ghost) + 1 : 0)
  const H = TOP + (levels - 1) * ROW + R + 16
  const slots = [...tree.keys()]
  const onPath = new Set(path)
  const stage = tone === 'stage'
  const edge = (on: boolean) => (on ? (stage ? 'stroke-xp-300' : 'stroke-action') : stage ? 'stroke-white/25' : 'stroke-dq-200 dark:stroke-dq-700')
  const tp = token ? pos(token.slot) : null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full select-none overflow-visible">
      {/* เส้นเชื่อมพ่อแม่-ลูก */}
      {slots
        .filter((s) => s > 1)
        .map((s) => {
          const a = pos(parentOf(s))
          const b = pos(s)
          const on = onPath.has(s) && onPath.has(parentOf(s))
          return <line key={`e${s}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={on ? 5 : 3} strokeLinecap="round" className={`transition-all duration-300 ${edge(on)}`} />
        })}
      {ghost && tree.has(parentOf(ghost)) && (
        <line
          x1={pos(parentOf(ghost)).x}
          y1={pos(parentOf(ghost)).y}
          x2={pos(ghost).x}
          y2={pos(ghost).y}
          strokeWidth={3}
          strokeDasharray="6 6"
          className={stage ? 'stroke-xp-300' : 'stroke-action'}
        />
      )}
      {ghost && (
        <motion.circle
          key={`g${ghost}`}
          cx={pos(ghost).x}
          cy={pos(ghost).y}
          r={R}
          strokeWidth={3}
          strokeDasharray="5 5"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.4, repeat: Infinity }}
          className={stage ? 'fill-white/5 stroke-xp-300' : 'fill-action/5 stroke-action'}
        />
      )}
      {/* โหนด */}
      {slots.map((s) => {
        const p = pos(s)
        const isCursor = s === cursor
        const isFound = s === found
        const fill = isFound
          ? 'fill-emerald-400'
          : isCursor
            ? 'fill-xp-300'
            : onPath.has(s)
              ? stage
                ? 'fill-sky-200'
                : 'fill-sky-100 dark:fill-sky-900'
              : stage
                ? 'fill-white'
                : 'fill-white dark:fill-dq-900'
        const ring = isFound ? 'stroke-emerald-600' : isCursor ? 'stroke-xp-500' : onPath.has(s) ? (stage ? 'stroke-sky-400' : 'stroke-action') : stage ? 'stroke-dq-300' : 'stroke-dq-300 dark:stroke-dq-600'
        const text = isFound || isCursor || stage ? 'fill-ink' : onPath.has(s) ? 'fill-dq-900 dark:fill-white' : 'fill-dq-900 dark:fill-white'
        return (
          <motion.g
            key={`n${s}`}
            initial={s === fresh ? { scale: 0, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}
            style={{ transformOrigin: `${p.x}px ${p.y}px`, transformBox: 'view-box' }}
          >
            {(isCursor || isFound) && <circle cx={p.x} cy={p.y} r={R + 9} className={isFound ? 'fill-emerald-400/30' : 'fill-xp-300/35'} />}
            <circle cx={p.x} cy={p.y} r={R} strokeWidth={3} className={`transition-colors duration-300 ${fill} ${ring}`} />
            <text x={p.x} y={p.y + 7} textAnchor="middle" className={`font-display text-[19px] ${text}`}>
              {tree.get(s)}
            </text>
          </motion.g>
        )
      })}
      {/* ป้ายข้อมูลที่กำลังเดินทาง (ลอยเหนือโหนด) */}
      {token && tp && (
        <motion.g initial={false} animate={{ x: tp.x, y: tp.y - R - 22 }} transition={{ type: 'spring', stiffness: 170, damping: 20 }}>
          <rect x={-34} y={-17} width={68} height={32} rx={11} className={token.kind === 'insert' ? 'fill-action' : 'fill-violet-600'} />
          <text x={0} y={6} textAnchor="middle" className="fill-white font-display text-[17px]">
            {token.kind === 'insert' ? '📥' : '🔎'} {token.text}
          </text>
          <path d="M -7 15 L 0 23 L 7 15 Z" className={token.kind === 'insert' ? 'fill-action' : 'fill-violet-600'} />
        </motion.g>
      )}
    </svg>
  )
}

