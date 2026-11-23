import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { AutoFrame, AutoTimeline } from './AutoBits'

// แผนภาพลำดับขั้น/วงจรที่เล่นเองวนไปเรื่อย ๆ (ม.3 :::flow และ ม.5 { "kind": "flow" })
// ไม่มีปุ่มหยุด: แตะกล่องไหน = ไปขั้นนั้นแล้วเล่นต่อ

export const FLOW_STEP_MS = 3200 // พออ่านคำอธิบาย 1–2 บรรทัดทัน

export function AutoFlow({
  title,
  cycle,
  nodes,
  renderText,
}: {
  title?: ReactNode
  cycle: boolean
  nodes: { icon: string; label: string; detail: string }[]
  renderText: (md: string) => ReactNode
}) {
  const { ref, inView, active, seen, jump, wait, tick } = useAutoCycle<HTMLDivElement>(nodes.length, FLOW_STEP_MS)
  const node = nodes[active]
  return (
    <div ref={ref}>
      <AutoFrame badge={cycle ? '🔄 แผนภาพวงจร' : '🎬 แผนภาพลำดับขั้น'} title={title} live={inView}>
        <ol className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-center sm:gap-0">
          {nodes.map((n, i) => {
            const on = i === active
            const passed = i < active
            return (
              <li key={`${n.label}-${i}`} className="flex flex-col sm:flex-1 sm:flex-row sm:items-start">
                <button
                  type="button"
                  onClick={() => jump(i)}
                  aria-current={on ? 'step' : undefined}
                  className="group flex w-full items-center gap-3 rounded-2xl p-1.5 text-left sm:flex-col sm:gap-2 sm:text-center"
                >
                  <motion.span
                    animate={on ? { scale: 1.12, y: -3 } : { scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                    className={`relative grid size-14 shrink-0 place-items-center rounded-full text-3xl transition-colors sm:mx-auto sm:size-16 ${
                      on
                        ? 'tq-glow bg-gradient-to-br from-sky-400 to-action text-white shadow-action'
                        : passed || seen.has(i)
                          ? 'bg-brand-100 ring-2 ring-brand-300 dark:bg-dq-800 dark:ring-dq-500'
                          : 'bg-white ring-2 ring-sky-200 group-hover:ring-sky-300 dark:bg-dq-900 dark:ring-dq-700'
                    }`}
                  >
                    <span aria-hidden>{n.icon}</span>
                    <span
                      className={`absolute -right-1 -top-1 grid size-6 place-items-center rounded-full text-xs font-bold ${
                        on ? 'bg-amber-400 text-ink' : 'bg-white text-brand-700 ring-1 ring-brand-200 dark:bg-dq-950 dark:text-dq-200 dark:ring-dq-600'
                      }`}
                    >
                      {i + 1}
                    </span>
                  </motion.span>
                  <span className={`font-display leading-snug ${on ? 'text-brand-900 dark:text-white' : 'text-slate-600 dark:text-dq-300'}`}>{n.label}</span>
                </button>
                {i < nodes.length - 1 && (
                  <span aria-hidden className="relative ml-8 h-5 w-1 shrink-0 overflow-hidden rounded-full bg-sky-100 sm:mx-0 sm:mt-8 sm:h-1.5 sm:w-auto sm:min-w-6 sm:flex-[0.6] dark:bg-dq-800">
                    <motion.span
                      className="absolute inset-0 origin-top rounded-full bg-action sm:origin-left"
                      initial={false}
                      animate={{ scale: passed ? 1 : 0 }}
                      style={{ transformOrigin: 'left top' }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                    />
                  </span>
                )}
              </li>
            )
          })}
        </ol>
        {cycle && (
          <p className="mt-2 text-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 font-display text-sm text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">↺ จบขั้นสุดท้ายแล้ววนกลับไปขั้นที่ 1</span>
          </p>
        )}
        <div aria-live="polite" className="mt-4 min-h-28">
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
                  <p className="font-display text-sm text-action dark:text-dq-300">ขั้นที่ {active + 1}</p>
                  <p className="mb-1 font-display text-xl text-brand-900 dark:text-white">{node.label}</p>
                  {node.detail && renderText(node.detail)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AutoTimeline n={nodes.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => `ขั้นที่ ${i + 1} ${nodes[i]?.label ?? ''}`} />
      </AutoFrame>
    </div>
  )
}
