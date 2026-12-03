import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { build, insert, walk, type Bst, type BstOp } from '../bst'
import { BstTreeView } from '../BstTreeView'
import { DbqMarkdown } from './DbqMarkdown'
import { StepDetail, useWalker } from './treeWidgets'

// ภาพเคลื่อนไหวใบ้ ขั้นฝึกปฏิบัติคาบ 5 (เปิดไว้ให้เลยในด่าน 2–4) — เล่นเองวนไป ใช้ตัวเลขเดียวกับโจทย์
// ทำให้ดูช่วงแรก (วาดต้นไม้) แล้วหยุดที่ขั้นสุดท้าย "ถึงตาเรา" ให้นักเรียนทำต่อเอง จึงไม่เฉลยคำตอบตรง ๆ
//   bst-hint-path   ด่าน 2: ใส่ 55, 35, 80, 20, 45, 65, 90 ให้ดูทีละตัว → ถึงตาเรา: ใส่ 40 แล้วค้นหา 40
//   bst-hint-count  ด่าน 3: ใส่ 55, 35, 80, 20, 45 ให้ดูทีละตัว → ถึงตาเรา: ค้นหา 50 นับครั้งที่เทียบ
//   bst-hint-skew   ด่าน 4: ใส่ 101, 102, 103 ให้ดู → ถึงตาเรา: ใส่ 104, 105, 106 ต่อ แล้วดูรูปร่างต้นไม้

export interface BstHintScript {
  title: string
  ops: BstOp[]
  // ขั้นสุดท้าย: ต้นไม้ที่วาดเสร็จ + ตัวเลขที่ต้องทำต่อ + คำชวนให้ทำเอง
  ask: { keys: number[]; label: string; md: string }
}

const inserts = (keys: number[]): BstOp[] => keys.map((key) => ({ op: 'insert', key }))

export const HINT_PATH: BstHintScript = {
  title: 'ใบ้ด่านนี้: วาดต้นไม้จากตัวเลขในโจทย์ทีละตัว',
  ops: inserts([55, 35, 80, 20, 45, 65, 90]),
  ask: {
    keys: [40],
    label: 'ถึงตาเรา: 40',
    md: 'ต้นไม้พร้อมแล้ว **ถึงตาเรา!** ใส่ **40** ตัวสุดท้ายแล้วค้นหา 40 เริ่มที่ราก **55** ถามทีละโหนดว่า 40 น้อยกว่า (ไปซ้าย) หรือมากกว่า (ไปขวา) จดทุกตัวที่เทียบจนเจอ 40 แล้วนำไปเรียงในโจทย์',
  },
}
export const HINT_COUNT: BstHintScript = {
  title: 'ใบ้ด่านนี้: วาดต้นไม้จากตัวเลขในโจทย์ก่อน แล้วค่อยนับ',
  ops: inserts([55, 35, 80, 20, 45]),
  ask: {
    keys: [50],
    label: 'ถึงตาเรา: ค้นหา 50',
    md: 'ต้นไม้พร้อมแล้ว **ถึงตาเรา!** ค้นหา **50** เริ่มที่ราก นับ 1 ครั้งทุกครั้งที่เทียบกับโหนดที่ **มีตัวเลข** พอเดินไปเจอ **ช่องว่าง** ให้หยุด (ช่องว่างไม่นับ) ได้กี่ครั้งตอบเลขนั้น',
  },
}
export const HINT_SKEW: BstHintScript = {
  title: 'ใบ้ด่านนี้: ใส่รหัสสินค้าตามลำดับในโจทย์ สังเกตว่าแต่ละตัวไปทางไหน',
  ops: inserts([101, 102, 103]),
  ask: {
    keys: [104, 105, 106],
    label: 'ถึงตาเรา: 104–106',
    md: 'ดู 3 ตัวแรกแล้ว **ถึงตาเรา!** ใส่ **104, 105, 106** ต่อเอง แต่ละตัวมากกว่าทุกตัวที่อยู่ในต้นไม้ จะไปทางไหน ต้นไม้หน้าตาเป็นแบบไหน แล้วค้นหา 106 ต้องเทียบกี่ครั้ง',
  },
}

// สถานะของขั้นที่ i (ไม่รวมขั้นถึงตาเรา): ต้นไม้ก่อนทำ คำสั่ง และเส้นทางที่ต้องเดิน (คีย์ที่เทียบตามลำดับ)
export function hintRun(s: BstHintScript, i: number) {
  const before: Bst = build(s.ops.slice(0, i).map((o) => o.key))
  const op = s.ops[i]!
  const w = walk(before, op.key)
  const keys = w.path.map((slot) => before.get(slot)!)
  return { before, op, w, keys }
}

export function hintStory(s: BstHintScript, i: number): string {
  const { op, w, keys } = hintRun(s, i)
  const k = op.key
  if (keys.length === 0) return `ต้นไม้ยังว่าง **${k}** ตัวแรกจึงเป็น **ราก** (บนสุด)`
  const steps = keys.map((v, j) => `${k} ${w.moves[j] === 'L' ? '<' : '>'} ${v} → ${w.moves[j] === 'L' ? 'ซ้าย' : 'ขวา'}`)
  return `${steps.join(' · ')} · เจอช่องว่าง **วาง ${k} ที่นี่**`
}

function BstHint({ script }: { script: BstHintScript }) {
  const n = script.ops.length + 1
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(n, 5200, 9000)
  const asking = active >= script.ops.length
  const { before, op, w, keys } = hintRun(script, Math.min(active, script.ops.length - 1))
  const at = useWalker(`hint-${active}-${tick}`, asking ? 0 : w.path.length + 1, 700)
  const end = asking || at > w.path.length
  const full = build(script.ops.map((o) => o.key))
  const tree = asking ? full : end ? insert(before, op.key).tree : before
  const cursor = end ? null : (w.path[Math.max(0, at - 1)] ?? null)
  const here = cursor != null ? before.get(cursor) : undefined
  const counted = Math.min(at, keys.length)
  const chip = 'rounded-lg px-2 py-0.5 font-display tabular-nums transition'
  const doneChip = 'bg-dq-100 text-slate-400 line-through dark:bg-dq-800 dark:text-dq-400'
  return (
    <div ref={ref}>
      <AutoFrame badge="💡 ภาพเคลื่อนไหวใบ้" title={script.title} live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <div className="mb-1 flex flex-wrap items-center gap-1.5 px-1 text-sm">
            <span className="text-slate-500 dark:text-dq-300">ตัวเลขในโจทย์ (ใส่จากซ้ายไปขวา):</span>
            {script.ops.map((o, i) => (
              <span
                key={i}
                className={`${chip} ${i === active ? 'bg-action text-white' : i < active ? doneChip : 'bg-white text-dq-800 ring-1 ring-dq-200 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'}`}
              >
                {o.key}
              </span>
            ))}
            {script.ask.keys.map((k) => (
              <span key={k} className={`${chip} ${asking ? 'tq-glow bg-xp-300 text-ink' : 'border-2 border-dashed border-xp-400 bg-white text-dq-800 dark:bg-dq-900 dark:text-dq-100'}`}>
                {k} ❓
              </span>
            ))}
          </div>
          <BstTreeView
            tree={tree}
            path={asking ? [] : end ? [...w.path, w.end] : w.path.slice(0, at)}
            cursor={cursor}
            ghost={!end && at >= w.path.length && w.path.length > 0 ? w.end : null}
            fresh={!asking && end ? w.end : null}
            token={asking ? { slot: 1, text: `${script.ask.keys[0]} ?`, kind: 'search' } : end ? null : { slot: cursor ?? 1, text: String(op.key), kind: 'insert' }}
            minLevels={4}
            label={asking ? `ต้นไม้จาก ${script.ops.map((o) => o.key).join(', ')} ถึงตาเราทำต่อ` : `ใส่ ${op.key} ลงต้นไม้`}
          />
          <p className="min-h-8 text-center font-display text-lg text-dq-900 dark:text-white" aria-hidden>
            {asking ? (
              <span className="text-action dark:text-xp-300">🙋 ถึงตาเรา! เริ่มที่ราก {script.ops[0]!.key} แล้วทำต่อเอง</span>
            ) : here !== undefined ? (
              <>
                {op.key} {op.key < here ? '<' : '>'} {here} → {op.key < here ? '⬅️ ซ้าย' : 'ขวา ➡️'}
              </>
            ) : end ? (
              <span className="text-emerald-700 dark:text-emerald-300">✓ วาง {op.key} แล้ว</span>
            ) : null}
          </p>
          {!asking && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 px-1 pb-1 text-base">
              <span className="text-slate-500 dark:text-dq-300">เทียบกับ:</span>
              {keys.slice(0, counted).map((v, j) => (
                <span key={j} className="flex items-center gap-1.5">
                  {j > 0 && <span className="text-slate-400">→</span>}
                  <span className={`${chip} bg-white text-dq-900 ring-1 ring-dq-200 dark:bg-dq-900 dark:text-white dark:ring-dq-700`}>{v}</span>
                </span>
              ))}
              {counted === 0 && <span className="text-slate-400">– (ตัวแรก = ราก)</span>}
            </div>
          )}
        </div>
        {asking ? (
          <div aria-live="polite" className="mt-4 flex gap-4 rounded-2xl bg-xp-300/45 p-4 dark:bg-xp-500/20">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/70 text-4xl dark:bg-dq-950/60" aria-hidden>
              🙋
            </span>
            <div className="min-w-0 text-base leading-relaxed sm:text-lg">
              <p className="mb-1 font-display text-xl text-dq-900 dark:text-white">{script.ask.label}</p>
              <DbqMarkdown text={script.ask.md} />
            </div>
          </div>
        ) : (
          <StepDetail k={active} icon="📥" title={`${active + 1}. ใส่ ${op.key}`} md={hintStory(script, active)} />
        )}
        <AutoTimeline
          n={n}
          active={active}
          tick={tick}
          wait={wait}
          live={inView}
          onJump={jump}
          labelOf={(k) => (k >= script.ops.length ? script.ask.label : `ใส่ ${script.ops[k]!.key}`)}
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
