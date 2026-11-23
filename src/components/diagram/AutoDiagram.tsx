import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { AutoFrame, AutoTimeline } from './AutoBits'

// แผนภาพประกอบบทเรียน ใช้ร่วมกันทั้ง ม.3 (:::diagram) และ ม.5 DB Quest ({ "kind": "diagram" })
// เลื่อนมาเห็นแล้วค่อย ๆ ประกอบภาพเองทีละส่วนพร้อมคำอธิบาย แล้ววนไฮไลต์ไปเรื่อย ๆ (ไม่มีปุ่มเล่น/หยุด) แตะส่วนไหน = ไปส่วนนั้น
//   hub      ผังความคิด: แนวคิดหลักตรงกลาง แตกแขนงเป็นองค์ประกอบ/ตัวอย่าง (3–6 แขนง)
//   layers   ผังชั้น: ชั้นบนสุดถึงล่างสุด (เช่น ระบบซ้อนกันเป็นชั้น หรือจากใหญ่ไปเล็ก)
//   compare  ผังเปรียบเทียบ 2 ฝั่ง: แต่ละแถว = หัวข้อที่เทียบ

export interface DiagramNode {
  icon: string
  label: string
  detail: string
}
export type DiagramData =
  | { type: 'hub'; center: { icon: string; label: string }; nodes: DiagramNode[] }
  | { type: 'layers'; nodes: DiagramNode[] }
  | { type: 'compare'; columns: [string, string]; rows: { label: string; a: string; b: string }[] }

export type DiagramType = DiagramData['type']
export const DIAGRAM_TYPES: DiagramType[] = ['hub', 'layers', 'compare']

const STEP_MS = 3200

const BADGE: Record<DiagramType, string> = {
  hub: '🧭 ผังความคิด',
  layers: '🧱 ผังชั้น',
  compare: '⚖️ ผังเปรียบเทียบ',
}

function partCount(d: DiagramData) {
  return d.type === 'compare' ? d.rows.length : d.nodes.length
}

export function AutoDiagram({
  data,
  title,
  renderText,
}: {
  data: DiagramData
  title?: ReactNode
  // แต่ละระบบใช้ Markdown ของตัวเอง
  renderText: (md: string) => ReactNode
}) {
  const n = partCount(data)
  // วนเล่นทีละส่วนไม่หยุด: รอบแรกประกอบภาพทีละชิ้น รอบต่อไปไฮไลต์ทีละชิ้น
  const { ref, inView, active, seen, jump, wait, tick } = useAutoCycle<HTMLDivElement>(n, STEP_MS)
  const shown = Math.max(...seen)
  const visible = (i: number) => i <= shown
  const tap = (i: number) => jump(i)
  const node = data.type !== 'compare' ? data.nodes[active] : undefined
  const row = data.type === 'compare' ? data.rows[active] : undefined

  return (
    <div ref={ref}>
      <AutoFrame badge={BADGE[data.type]} title={title} live={inView}>
        {data.type === 'hub' && <Hub data={data} visible={visible} active={active} onTap={tap} />}
        {data.type === 'layers' && <Layers data={data} visible={visible} active={active} onTap={tap} />}
        {data.type === 'compare' && <Compare data={data} visible={visible} active={active} onTap={tap} />}

        <div aria-live="polite" className="mt-4 min-h-20">
          <AnimatePresence mode="wait">
            {node && (
              <motion.div
                key={active}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-sky-100 sm:p-5 dark:bg-dq-900 dark:ring-dq-700"
              >
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-sky-50 text-4xl dark:bg-dq-950" aria-hidden>
                  {node.icon}
                </span>
                <div className="min-w-0 text-base leading-relaxed sm:text-lg">
                  <p className="mb-1 font-display text-xl text-brand-900 dark:text-white">{node.label}</p>
                  {node.detail && renderText(node.detail)}
                </div>
              </motion.div>
            )}
            {row && data.type === 'compare' && (
              <motion.p
                key={active}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="rounded-2xl bg-white p-4 text-base leading-relaxed shadow-sm ring-1 ring-sky-100 sm:text-lg dark:bg-dq-900 dark:text-dq-50 dark:ring-dq-700"
              >
                <span className="font-display text-brand-900 dark:text-white">{row.label}: </span>
                {data.columns[0]} → {row.a} · {data.columns[1]} → {row.b}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <AutoTimeline
          n={n}
          active={active}
          tick={tick}
          wait={wait}
          live={inView}
          onJump={jump}
          labelOf={(i) => (data.type === 'compare' ? (data.rows[i]?.label ?? '') : (data.nodes[i]?.label ?? ''))}
        />
      </AutoFrame>
    </div>
  )
}
type PartProps<T> = { data: T; visible: (i: number) => boolean; active: number; onTap: (i: number) => void }

const partClass = (on: boolean) =>
  `flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left transition ${
    on
      ? 'tq-glow scale-[1.03] bg-action text-white shadow-action'
      : 'bg-white text-brand-900 ring-1 ring-sky-200 hover:bg-sky-50 dark:bg-dq-900 dark:text-dq-50 dark:ring-dq-700'
  }`

function Pop({ show, children, className = '' }: { show: boolean; children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={false}
      animate={show ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.85, y: 8 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden={!show}
    >
      {children}
    </motion.div>
  )
}

// ผังความคิด: กลางจอคือแนวคิดหลัก แขนงซ้าย/ขวาสลับกัน (มือถือเรียงลงมาใต้แนวคิดหลัก)
function Hub({ data, visible, active, onTap }: PartProps<Extract<DiagramData, { type: 'hub' }>>) {
  const left = data.nodes.map((_, i) => i).filter((i) => i % 2 === 0)
  const right = data.nodes.map((_, i) => i).filter((i) => i % 2 === 1)
  const branch = (i: number, side: 'l' | 'r') => {
    const node = data.nodes[i]
    if (!node) return null
    return (
      <Pop key={i} show={visible(i)} className={`flex items-center ${side === 'l' ? 'sm:flex-row' : 'sm:flex-row-reverse'}`}>
        <button type="button" onClick={() => onTap(i)} aria-pressed={active === i} tabIndex={visible(i) ? 0 : -1} className={partClass(active === i)}>
          <span className="text-2xl" aria-hidden>
            {node.icon}
          </span>
          <span className="font-display leading-tight">{node.label}</span>
        </button>
        <span aria-hidden className={`hidden h-1 w-8 shrink-0 rounded-full sm:block ${active === i ? 'bg-action' : 'bg-sky-200 dark:bg-dq-700'}`} />
      </Pop>
    )
  }
  return (
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
      <div className="order-2 flex flex-col gap-2 sm:order-1">{left.map((i) => branch(i, 'l'))}</div>
      <div className="order-1 flex justify-center sm:order-2">
        <motion.div
          className="grid size-32 place-items-center rounded-full bg-gradient-to-br from-action to-action-strong p-3 text-center text-white shadow-action sm:size-36"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 16 }}
        >
          <span>
            <span className="block text-4xl" aria-hidden>
              {data.center.icon}
            </span>
            <span className="font-display leading-tight">{data.center.label}</span>
          </span>
        </motion.div>
      </div>
      <div className="order-3 flex flex-col gap-2">{right.map((i) => branch(i, 'r'))}</div>
    </div>
  )
}

// ผังชั้น: กว้างขึ้นทีละชั้น ให้เห็นว่าชั้นล่างรองรับชั้นบน
function Layers({ data, visible, active, onTap }: PartProps<Extract<DiagramData, { type: 'layers' }>>) {
  const n = data.nodes.length
  return (
    <ol className="flex flex-col items-center gap-1.5">
      {data.nodes.map((node, i) => (
        <li key={`${node.label}-${i}`} className="w-full" style={{ maxWidth: `${60 + (40 * (i + 1)) / n}%` }}>
          <Pop show={visible(i)}>
            <button type="button" onClick={() => onTap(i)} aria-pressed={active === i} tabIndex={visible(i) ? 0 : -1} className={`${partClass(active === i)} justify-center`}>
              <span className="text-2xl" aria-hidden>
                {node.icon}
              </span>
              <span className="font-display leading-tight">{node.label}</span>
            </button>
          </Pop>
        </li>
      ))}
    </ol>
  )
}

// ผังเปรียบเทียบ: หัวคอลัมน์ 2 ฝั่ง แต่ละแถวเผยทีละข้อ
function Compare({ data, visible, active, onTap }: PartProps<Extract<DiagramData, { type: 'compare' }>>) {
  const [a, b] = data.columns
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(6rem,10rem)_1fr_1fr]">
        <span className="hidden sm:block" />
        <p className="rounded-2xl bg-amber-100 px-3 py-2 text-center font-display text-amber-900 dark:bg-amber-950/60 dark:text-amber-100">{a}</p>
        <p className="rounded-2xl bg-sky-100 px-3 py-2 text-center font-display text-sky-900 dark:bg-sky-950/60 dark:text-sky-100">{b}</p>
      </div>
      {data.rows.map((r, i) => {
        const on = active === i
        return (
          <Pop key={`${r.label}-${i}`} show={visible(i)}>
            <button
              type="button"
              onClick={() => onTap(i)}
              aria-pressed={on}
              tabIndex={visible(i) ? 0 : -1}
              className={`grid w-full grid-cols-2 gap-2 rounded-2xl p-1.5 text-left transition sm:grid-cols-[minmax(6rem,10rem)_1fr_1fr] ${on ? 'tq-glow bg-action/10 ring-2 ring-action' : 'ring-1 ring-sky-100 hover:bg-sky-50 dark:ring-dq-800 dark:hover:bg-dq-900'}`}
            >
              <span className="col-span-2 px-2 font-display text-brand-800 sm:col-span-1 sm:self-center dark:text-dq-100">{r.label}</span>
              <span className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-ink dark:bg-amber-950/30 dark:text-amber-50">{r.a}</span>
              <span className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-ink dark:bg-sky-950/30 dark:text-sky-50">{r.b}</span>
            </button>
          </Pop>
        )
      })}
    </div>
  )
}
