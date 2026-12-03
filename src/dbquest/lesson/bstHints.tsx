import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { build, insert, walk, type Bst, type BstOp } from '../bst'
import { BstTreeView } from '../BstTreeView'
import { StepDetail, useWalker } from './treeWidgets'

// ภาพเคลื่อนไหวใบ้ ขั้นฝึกปฏิบัติคาบ 5 (เปิดไว้ให้เลยในด่าน 2–4) — เล่นเองวนไป ใช้เลขคนละชุดกับโจทย์ จึงไม่เฉลยคำตอบ
//   bst-hint-path   ใส่ข้อมูลทีละตัวตามลำดับจนได้ต้นไม้ แล้วค้นหา จดเส้นทางทุกโหนดที่เทียบ (ใบ้ด่าน "เส้นทางค้นหา")
//   bst-hint-count  ค้นหาแบบเจอ กับแบบไม่เจอ นับครั้งที่เทียบ ช่องว่างไม่นับ (ใบ้ด่าน "นับครั้งที่เทียบ")
//   bst-hint-skew   ใส่ข้อมูลที่เรียงจากมากไปน้อย ต้นไม้เอียงไปทางเดียว ค้นหาตัวสุดท้ายต้องเทียบทุกตัว (ใบ้ด่าน "ต้นไม้เอียง")

export interface BstHintScript {
  title: string
  start: number[]
  ops: BstOp[]
}

export const HINT_PATH: BstHintScript = {
  title: 'ใบ้: ใส่ทีละตัวตามลำดับ แล้วเดินจากรากไปหาข้อมูล',
  start: [],
  ops: [...[60, 30, 90, 15, 45, 75, 95, 70].map((key) => ({ op: 'insert' as const, key })), { op: 'search', key: 70 }],
}
export const HINT_COUNT: BstHintScript = {
  title: 'ใบ้: นับเฉพาะโหนดที่มีข้อมูลและได้เทียบ ช่องว่างไม่นับ',
  start: [60, 30, 90, 15, 45],
  ops: [
    { op: 'search', key: 45 },
    { op: 'search', key: 95 },
  ],
}
export const HINT_SKEW: BstHintScript = {
  title: 'ใบ้: ข้อมูลที่เรียงแล้ว ทำให้ต้นไม้เอียงไปทางเดียว',
  start: [],
  ops: [...[50, 40, 30, 20, 10].map((key) => ({ op: 'insert' as const, key })), { op: 'search', key: 10 }],
}

// สถานะของขั้นที่ i: ต้นไม้ก่อนทำ คำสั่ง และเส้นทางที่ต้องเดิน (คีย์ที่เทียบตามลำดับ)
export function hintRun(s: BstHintScript, i: number) {
  const before: Bst = build([...s.start, ...s.ops.slice(0, i).flatMap((o) => (o.op === 'insert' ? [o.key] : []))])
  const op = s.ops[i]!
  const w = walk(before, op.key)
  const keys = w.path.map((slot) => before.get(slot)!)
  return { before, op, w, keys }
}

export function hintStory(s: BstHintScript, i: number): string {
  const { op, w, keys } = hintRun(s, i)
  const k = op.key
  const steps = keys.map((v, j) => (v === k ? `${k} = ${v} 🎯` : `${k} ${w.moves[j] === 'L' ? '<' : '>'} ${v} → ${w.moves[j] === 'L' ? 'ซ้าย' : 'ขวา'}`))
  if (op.op === 'insert') {
    if (keys.length === 0) return `ต้นไม้ยังว่าง **${k}** ตัวแรกจึงเป็น **ราก**`
    return `${steps.join(' · ')} · เจอช่องว่าง **วาง ${k} ที่นี่**`
  }
  if (w.found) return `${steps.join(' · ')} · เส้นทาง **${keys.join(' → ')}** เทียบ **${keys.length} ครั้ง** จึงเจอ`
  return `${steps.join(' · ')} · เจอ **ช่องว่าง** = ไม่มี ${k} (ช่องว่างไม่นับ) · เทียบ **${keys.length} ครั้ง**`
}

function BstHint({ script }: { script: BstHintScript }) {
  const n = script.ops.length
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(n, 6000, 7500)
  const { before, op, w, keys } = hintRun(script, active)
  const at = useWalker(`hint-${active}-${tick}`, w.path.length + 1, 750)
  const end = at > w.path.length
  const isInsert = op.op === 'insert'
  const tree = end && isInsert ? insert(before, op.key).tree : before
  const cursor = end ? null : (w.path[Math.max(0, at - 1)] ?? null)
  const here = cursor != null ? before.get(cursor) : undefined
  const counted = Math.min(at, keys.length)
  const chip = 'rounded-lg px-2 py-0.5 font-display tabular-nums transition'
  return (
    <div ref={ref}>
      <AutoFrame badge="💡 ภาพเคลื่อนไหวใบ้" title={script.title} live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <div className="mb-1 flex flex-wrap items-center gap-1.5 px-1 text-sm">
            <span className="text-slate-500 dark:text-dq-300">{script.start.length ? `ต้นไม้มี ${script.start.join(', ')} · ` : ''}ลำดับงาน:</span>
            {script.ops.map((o, i) => (
              <span
                key={i}
                className={`${chip} ${i === active ? 'bg-action text-white' : i < active ? 'bg-dq-100 text-slate-400 line-through dark:bg-dq-800 dark:text-dq-400' : 'bg-white text-dq-800 ring-1 ring-dq-200 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'}`}
              >
                {o.op === 'insert' ? '📥' : '🔎'} {o.key}
              </span>
            ))}
          </div>
          <BstTreeView
            tree={tree}
            path={end && isInsert ? [...w.path, w.end] : w.path.slice(0, at)}
            cursor={cursor}
            found={end && !isInsert && w.found ? w.end : null}
            ghost={!isInsert ? (end && !w.found ? w.end : null) : !end && at >= w.path.length && w.path.length > 0 ? w.end : null}
            fresh={end && isInsert ? w.end : null}
            token={end ? null : { slot: cursor ?? 1, text: String(op.key), kind: op.op }}
            minLevels={4}
            label={`${isInsert ? 'ใส่' : 'ค้นหา'} ${op.key} ในต้นไม้`}
          />
          <p className="min-h-8 text-center font-display text-lg text-dq-900 dark:text-white" aria-hidden>
            {here !== undefined ? (
              op.key === here ? (
                <>
                  {op.key} = {here} 🎯
                </>
              ) : (
                <>
                  {op.key} {op.key < here ? '<' : '>'} {here} → {op.key < here ? '⬅️ ซ้าย' : 'ขวา ➡️'}
                </>
              )
            ) : end ? (
              isInsert ? (
                <span className="text-emerald-700 dark:text-emerald-300">✓ วาง {op.key} แล้ว</span>
              ) : w.found ? (
                <span className="text-emerald-700 dark:text-emerald-300">🎯 เจอ {op.key}</span>
              ) : (
                <span className="text-rose-700 dark:text-rose-300">❌ ช่องว่าง = ไม่มี {op.key} (ไม่นับ)</span>
              )
            ) : null}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1.5 px-1 pb-1 text-base">
            <span className="text-slate-500 dark:text-dq-300">เส้นทางที่เทียบ:</span>
            {keys.slice(0, counted).map((v, j) => (
              <span key={j} className="flex items-center gap-1.5">
                {j > 0 && <span className="text-slate-400">→</span>}
                <span className={`${chip} ${v === op.key ? 'bg-emerald-400 text-ink' : 'bg-white text-dq-900 ring-1 ring-dq-200 dark:bg-dq-900 dark:text-white dark:ring-dq-700'}`}>{v}</span>
              </span>
            ))}
            {counted === 0 && <span className="text-slate-400">–</span>}
            <span className="ml-2 rounded-full bg-xp-300/50 px-3 py-0.5 font-display text-dq-900 dark:bg-xp-500/25 dark:text-white">เทียบ {counted} ครั้ง</span>
          </div>
        </div>
        <StepDetail k={active} icon={isInsert ? '📥' : w.found ? '🔎' : '❌'} title={`${active + 1}. ${isInsert ? 'ใส่' : 'ค้นหา'} ${op.key}`} md={hintStory(script, active)} />
        <AutoTimeline
          n={n}
          active={active}
          tick={tick}
          wait={wait}
          live={inView}
          onJump={jump}
          labelOf={(k) => `${script.ops[k]!.op === 'insert' ? 'ใส่' : 'ค้นหา'} ${script.ops[k]!.key}`}
        />
      </AutoFrame>
    </div>
  )
}

export const BST_HINTS = {
  'bst-hint-path': () => <BstHint script={HINT_PATH} />,
  'bst-hint-count': () => <BstHint script={HINT_COUNT} />,
  'bst-hint-skew': () => <BstHint script={HINT_SKEW} />,
}
