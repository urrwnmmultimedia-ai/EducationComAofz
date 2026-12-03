import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { build, inOrder, insert, MAX_DEPTH, walk, type Bst } from '../bst'
import { BstTreeView } from '../BstTreeView'
import { DbqMarkdown } from './DbqMarkdown'

// สื่อคาบ 5: โมเดลแบบตาราง ต้นไม้ และเครือข่าย + ต้นไม้ค้นหาแบบทวิภาค (ลงทะเบียนใน DBQ_WIDGETS ของ widgets.tsx)
//   relational-link  ตาราง 2 ตารางเชื่อมด้วยคีย์ → ตามคีย์ไปหาคำตอบ (เล่นเองวนไป)
//   tree-path        โมเดลแบบต้นไม้: ราก → พ่อแม่มีลูกหลายตัว → เดินจากรากหาข้อมูล → ลูกมีพ่อแม่ได้ตัวเดียวจึงต้องเก็บซ้ำ (เล่นเองวนไป)
//   bst-insert       ใส่คีย์ทีละตัวลงต้นไม้ทวิภาค ป้ายข้อมูลเดินจากราก เทียบน้อยกว่า/มากกว่า แล้ววางในช่องว่าง (เล่นเองวนไป)
//   bst-search       ดึงข้อมูลจากต้นไม้ (เจอ / ไม่เจอ) แข่งกับการไล่ดูทีละตัว (เล่นเองวนไป)
//   bst-skew         ข้อมูลชุดเดียวกันใส่คนละลำดับ: ต้นไม้สมดุล vs ต้นไม้เอียง ค้นหาเทียบกี่ครั้ง (เล่นเองวนไป)
//   network-web      โมเดลแบบเครือข่าย: นักเรียน ⇄ ชมรม หลายต่อหลาย (เล่นเองวนไป)
//   bst-lab          ห้องทดลอง: พิมพ์ตัวเลขแล้วกดใส่/ค้นหา ดูเส้นทางและจำนวนครั้งที่เทียบ (ตัวช่วยขั้นฝึกปฏิบัติ)
//   ผังสรุป recap-models  ตาราง · ต้นไม้ · ต้นไม้ทวิภาค (ใส่/ค้นหา) · เครือข่าย ไฮไลต์ตามคำใน MODELS_RECAP

// กล่องคำอธิบายของขั้นปัจจุบัน (ไอคอนใหญ่ + หัวข้อ + เนื้อหา) — แบบเดียวกับสื่อคาบ 4
export function StepDetail({ k, icon, title, md }: { k: string | number; icon: string; title: ReactNode; md: string }) {
  return (
    <div aria-live="polite" className="mt-4 min-h-28">
      <AnimatePresence mode="wait">
        <motion.div
          key={k}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="flex gap-4 rounded-2xl bg-xp-300/35 p-4 dark:bg-xp-500/15"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/70 text-4xl dark:bg-dq-950/60" aria-hidden>
            {icon}
          </span>
          <div className="min-w-0 text-base leading-relaxed sm:text-lg">
            <p className="mb-1 font-display text-xl text-dq-900 dark:text-white">{title}</p>
            <DbqMarkdown text={md} />
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// เดินทีละช่องตามเส้นทาง (หน่วงช่องละ stepMs) เริ่มใหม่ทุกครั้งที่ key เปลี่ยน — คืนจำนวนช่องที่เดินถึงแล้ว
export function useWalker(key: string, length: number, stepMs = 750, delayMs = 500) {
  const [at, setAt] = useState(0)
  useEffect(() => {
    setAt(0)
    const timers: ReturnType<typeof setTimeout>[] = []
    for (let i = 1; i <= length; i++) timers.push(setTimeout(() => setAt(i), delayMs + i * stepMs))
    return () => timers.forEach(clearTimeout)
  }, [key, length, stepMs, delayMs])
  return at
}

// ---------- โมเดลแบบตาราง (Relational) ----------
export const RL_STEPS = [
  { icon: '📋', label: 'ข้อมูลอยู่ในตาราง', md: 'โมเดลแบบตารางเก็บข้อมูลเป็น **ตาราง (Relation)** หลายตาราง ตารางละเรื่อง เช่น ตารางนักเรียน และตารางชมรม' },
  { icon: '➡️', label: 'แถว = ระเบียน · คอลัมน์ = เขตข้อมูล', md: 'แต่ละ **แถว** คือข้อมูล 1 ระเบียน (นักเรียน 1 คน) แต่ละ **คอลัมน์** คือเขตข้อมูล 1 เรื่อง (ชื่อเล่น)' },
  { icon: '🔗', label: 'เชื่อมตารางด้วยคีย์', md: 'ตารางนักเรียนมีช่อง **รหัสชมรม** ที่ตรงกับ **คีย์หลัก** ของตารางชมรม ตารางจึงเชื่อมกันได้โดยไม่ต้องเขียนชื่อชมรมซ้ำทุกแถว' },
  { icon: '🔍', label: 'ถาม: แพรวอยู่ชมรมไหน', md: 'หาแถวของแพรว → เห็นรหัส **C2** → ไปหาแถว C2 ในตารางชมรม → ได้คำตอบ **หุ่นยนต์**' },
]
const RL_STUDENTS = [
  ['S01', 'มิว', 'C1'],
  ['S02', 'โอ๊ต', 'C1'],
  ['S03', 'แพรว', 'C2'],
]
const RL_CLUBS = [
  ['C1', 'ดนตรี'],
  ['C2', 'หุ่นยนต์'],
]

function MiniTable({ title, cols, rows, colOn, rowOn, ring }: { title: string; cols: string[]; rows: string[][]; colOn: (c: number) => boolean; rowOn: (r: number) => boolean; ring: boolean }) {
  return (
    <div className={`overflow-hidden rounded-2xl bg-white transition dark:bg-dq-900 ${ring ? 'tq-glow ring-4 ring-action' : 'ring-1 ring-dq-100 dark:ring-dq-800'}`}>
      <p className="bg-dq-100 px-3 py-1.5 font-display text-sm text-dq-800 dark:bg-dq-800 dark:text-dq-100">🗂️ {title}</p>
      <table className="w-full border-collapse text-left text-sm sm:text-base">
        <thead className="text-dq-900 dark:text-white">
          <tr>
            {cols.map((c, i) => (
              <th key={c} className={`px-3 py-1.5 font-display font-medium whitespace-nowrap transition ${colOn(i) ? 'bg-xp-400 text-ink' : ''}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={r[0]} className={`transition duration-300 ${rowOn(ri) ? 'bg-db-100 dark:bg-db-700/40' : ''}`}>
              {r.map((cell, ci) => (
                <td key={ci} className={`border-t border-dq-100 px-3 py-1.5 transition dark:border-dq-800 ${colOn(ci) ? 'bg-xp-300/50 dark:bg-xp-500/25' : ''}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function RelationalLink() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(RL_STEPS.length, 3800)
  const st = RL_STEPS[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="โมเดลแบบตาราง: ข้อมูลอยู่ในตารางที่เชื่อมกันด้วยคีย์" live={inView}>
        <div className="grid items-center gap-3 rounded-2xl bg-dq-50 p-3 sm:grid-cols-[1.3fr_auto_1fr] dark:bg-dq-950">
          <MiniTable
            title="ตารางนักเรียน"
            cols={['รหัส', 'ชื่อเล่น', 'รหัสชมรม']}
            rows={RL_STUDENTS}
            ring={active === 0}
            colOn={(c) => (active === 1 && c === 1) || (active === 2 && c === 2)}
            rowOn={(r) => (active === 1 && r === 0) || (active === 3 && r === 2)}
          />
          <motion.span
            className="text-center text-3xl"
            animate={active >= 2 ? { scale: [1, 1.3, 1], opacity: 1 } : { scale: 1, opacity: 0.3 }}
            transition={{ duration: 0.8, repeat: active >= 2 ? Infinity : 0, repeatDelay: 0.6 }}
            aria-hidden
          >
            🔗
          </motion.span>
          <MiniTable
            title="ตารางชมรม"
            cols={['รหัสชมรม 🔑', 'ชื่อชมรม']}
            rows={RL_CLUBS}
            ring={active === 0}
            colOn={(c) => active === 2 && c === 0}
            rowOn={(r) => active === 3 && r === 1}
          />
        </div>
        {active === 3 && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-2 text-center font-display text-lg text-emerald-700 dark:text-emerald-300">
            แพรว → C2 → หุ่นยนต์ ✓
          </motion.p>
        )}
        <StepDetail k={active} icon={st.icon} title={`${active + 1}. ${st.label}`} md={st.md} />
        <AutoTimeline n={RL_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => RL_STEPS[k]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- โมเดลแบบต้นไม้ (Hierarchical) ----------
export const TP_STEPS = [
  { icon: '🌱', label: 'รากอยู่บนสุด', md: 'โมเดลแบบต้นไม้ (ลำดับชั้น) มี **ราก (Root)** 1 จุดอยู่บนสุด ข้อมูลอื่นแตกกิ่งลงมาเป็นชั้น ๆ เหมือนผังองค์กร' },
  { icon: '👨‍👧‍👦', label: 'พ่อแม่ 1 ตัว มีลูกได้หลายตัว', md: 'โหนดชั้นบนเป็น **พ่อแม่ (Parent)** ของโหนดชั้นล่าง **(ลูก, Child)** พ่อแม่ 1 ตัวมีลูกได้หลายตัว จึงเป็นความสัมพันธ์ **หนึ่งต่อหลาย (1:M)**' },
  { icon: '🧭', label: 'ค้นหาต้องเดินจากราก', md: 'จะหา **ข้อมูลของโอ๊ต** ต้องเดินจากรากลงไปตามกิ่ง โรงเรียน → ม.5 → 5/6 → โอ๊ต ถ้าเส้นทางชัดเจน ค้นได้เร็วมาก' },
  { icon: '⚠️', label: 'ลูกมีพ่อแม่ได้ตัวเดียว', md: 'โอ๊ตอยู่ทั้งห้อง 5/6 และ **ชมรมดนตรี** แต่ลูก 1 ตัวมีพ่อแม่ได้ตัวเดียว จึงต้อง **เก็บข้อมูลโอ๊ตซ้ำอีกชุด** เสี่ยงข้อมูลไม่ตรงกัน' },
]
type TNode = { id: string; label: string; x: number; y: number; parent?: string }
const TP_NODES: TNode[] = [
  { id: 'root', label: '🏫 โรงเรียน', x: 320, y: 34 },
  { id: 'm5', label: 'ม.5', x: 180, y: 104, parent: 'root' },
  { id: 'club', label: '🎵 ชมรม', x: 480, y: 104, parent: 'root' },
  { id: 'r1', label: '5/1', x: 100, y: 174, parent: 'm5' },
  { id: 'r6', label: '5/6', x: 260, y: 174, parent: 'm5' },
  { id: 'music', label: 'ดนตรี', x: 480, y: 174, parent: 'club' },
  { id: 'mew', label: 'มิว', x: 200, y: 244, parent: 'r6' },
  { id: 'oat', label: 'โอ๊ต', x: 320, y: 244, parent: 'r6' },
  { id: 'oat2', label: 'โอ๊ต (ซ้ำ)', x: 480, y: 244, parent: 'music' },
]
const TP_PATH = ['root', 'm5', 'r6', 'oat']

function TreePath() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(TP_STEPS.length, 4000)
  const st = TP_STEPS[active]!
  const walked = useWalker(`tp-${active}-${tick}`, active === 2 ? TP_PATH.length : 0, 650, 300)
  const lit = new Set(active === 2 ? TP_PATH.slice(0, walked) : [])
  const byId = new Map(TP_NODES.map((n) => [n.id, n]))
  const shown = TP_NODES.filter((n) => n.id !== 'oat2' || active === 3)
  const glow = (id: string) =>
    (active === 0 && id === 'root') || (active === 1 && ['m5', 'r1', 'r6'].includes(id)) || lit.has(id) || (active === 3 && ['oat', 'oat2'].includes(id))
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="โมเดลแบบต้นไม้: ข้อมูลเรียงเป็นชั้นจากราก" live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <svg viewBox="0 0 640 274" role="img" aria-label="ผังต้นไม้ โรงเรียน มี ม.5 และชมรม ม.5 มีห้อง 5/1 และ 5/6 ห้อง 5/6 มีมิวและโอ๊ต" className="block h-auto w-full">
            {shown
              .filter((n) => n.parent)
              .map((n) => {
                const p = byId.get(n.parent!)!
                const on = (lit.has(n.id) && lit.has(p.id)) || (active === 1 && n.parent === 'm5')
                const warn = n.id === 'oat2'
                return (
                  <line
                    key={n.id}
                    x1={p.x}
                    y1={p.y}
                    x2={n.x}
                    y2={n.y}
                    strokeWidth={on ? 5 : 3}
                    strokeDasharray={warn ? '6 6' : undefined}
                    strokeLinecap="round"
                    className={`transition-all duration-300 ${warn ? 'stroke-rose-400' : on ? 'stroke-action' : 'stroke-dq-200 dark:stroke-dq-700'}`}
                  />
                )
              })}
            {shown.map((n) => {
              const on = glow(n.id)
              const warn = active === 3 && (n.id === 'oat' || n.id === 'oat2')
              return (
                <motion.g key={n.id} initial={n.id === 'oat2' ? { opacity: 0, y: -10 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                  <rect
                    x={n.x - 52}
                    y={n.y - 19}
                    width={104}
                    height={38}
                    rx={12}
                    strokeWidth={3}
                    className={`transition-colors duration-300 ${warn ? 'fill-rose-50 stroke-rose-400 dark:fill-rose-950' : on ? 'fill-xp-300 stroke-xp-500' : 'fill-white stroke-dq-200 dark:fill-dq-900 dark:stroke-dq-700'}`}
                  />
                  <text x={n.x} y={n.y + 6} textAnchor="middle" className={`font-display text-[17px] ${on && !warn ? 'fill-ink' : 'fill-dq-900 dark:fill-white'}`}>
                    {n.label}
                  </text>
                </motion.g>
              )
            })}
          </svg>
        </div>
        <StepDetail k={active} icon={st.icon} title={`${active + 1}. ${st.label}`} md={st.md} />
        <AutoTimeline n={TP_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => TP_STEPS[k]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- ต้นไม้ค้นหาแบบทวิภาค: ใส่ข้อมูล ----------
export const INSERT_KEYS = [50, 30, 70, 20, 40, 60, 80]

// ข้อความอธิบายการใส่คีย์ตัวที่ i (เทียบกับแต่ละโหนดตามทาง)
export function insertStory(keys: readonly number[], i: number): string {
  const before = build(keys.slice(0, i))
  const k = keys[i]!
  if (i === 0) return `ต้นไม้ยังว่าง **${k}** จึงเป็น **ราก (Root)** ของต้นไม้`
  const w = walk(before, k)
  const steps = w.path.map((s, j) => `${k} ${w.moves[j] === 'L' ? '<' : '>'} ${before.get(s)} → ${w.moves[j] === 'L' ? 'ซ้าย' : 'ขวา'}`)
  return `${steps.join(' · ')} · เจอช่องว่าง **วาง ${k} ที่นี่** (เทียบ ${w.path.length} ครั้ง)`
}

function BstInsert() {
  const n = INSERT_KEYS.length
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(n, 4600, 5600)
  const key = INSERT_KEYS[active]!
  const before = build(INSERT_KEYS.slice(0, active))
  const w = walk(before, key)
  // เดินผ่านทุกโหนดในเส้นทาง แล้วอีก 1 จังหวะ = วางลงช่องว่าง
  const at = useWalker(`ins-${active}-${tick}`, w.path.length + 1, 720)
  const placed = at > w.path.length
  const tree = placed ? insert(before, key).tree : before
  const cursor = placed ? null : (w.path[Math.max(0, at - 1)] ?? null)
  const here = cursor != null ? before.get(cursor) : undefined
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ใส่ข้อมูลลงต้นไม้ค้นหาแบบทวิภาค: น้อยกว่าไปซ้าย มากกว่าไปขวา" live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <div className="mb-1 flex flex-wrap items-center gap-1.5 px-1 text-sm">
            <span className="text-slate-500 dark:text-dq-300">คิวข้อมูล:</span>
            {INSERT_KEYS.map((k, i) => (
              <span
                key={k}
                className={`rounded-lg px-2 py-0.5 font-display tabular-nums transition ${i === active ? 'bg-action text-white' : i < active ? 'bg-dq-100 text-slate-400 line-through dark:bg-dq-800 dark:text-dq-400' : 'bg-white text-dq-800 ring-1 ring-dq-200 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700'}`}
              >
                {k}
              </span>
            ))}
          </div>
          <BstTreeView
            tree={tree}
            path={placed ? [...w.path, w.end] : w.path.slice(0, at)}
            cursor={cursor}
            ghost={!placed && at >= w.path.length && w.path.length > 0 ? w.end : null}
            fresh={placed ? w.end : null}
            token={placed ? null : { slot: cursor ?? 1, text: String(key), kind: 'insert' }}
            label={`ใส่ ${key} ลงต้นไม้`}
          />
          <p className="min-h-8 text-center font-display text-lg text-dq-900 dark:text-white" aria-hidden>
            {here !== undefined ? (
              <>
                {key} {key < here ? '<' : '>'} {here} → {key < here ? '⬅️ ซ้าย' : 'ขวา ➡️'}
              </>
            ) : placed ? (
              <span className="text-emerald-700 dark:text-emerald-300">✓ วาง {key} แล้ว</span>
            ) : null}
          </p>
        </div>
        <StepDetail k={active} icon="📥" title={`ใส่ ${key}`} md={insertStory(INSERT_KEYS, active)} />
        <p className="mt-2 text-base text-slate-600 dark:text-dq-200">
          อ่านต้นไม้จากซ้ายไปขวา ได้ข้อมูลเรียงจากน้อยไปมากเสมอ: <b className="font-display tabular-nums">{inOrder(tree).join(' · ') || '-'}</b>
        </p>
        <AutoTimeline n={n} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => `ใส่ ${INSERT_KEYS[k]}`} />
      </AutoFrame>
    </div>
  )
}

// ---------- ต้นไม้ค้นหาแบบทวิภาค: ดึงข้อมูล (ค้นหา) ----------
export const SEARCH_TREE = [50, 30, 70, 20, 40, 60, 80, 65]
export const SEARCH_KEYS = [65, 20, 35]

function BstSearch() {
  const tree = build(SEARCH_TREE)
  const n = SEARCH_KEYS.length
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(n, 6200, 7000)
  const key = SEARCH_KEYS[active]!
  const w = walk(tree, key)
  const at = useWalker(`srch-${active}-${tick}`, w.path.length + 1, 800)
  const end = at > w.path.length
  const cursor = end ? null : (w.path[Math.max(0, at - 1)] ?? null)
  const here = cursor != null ? tree.get(cursor) : undefined
  // ไล่ดูทีละตัวตามลำดับที่เก็บ (เทียบให้เห็นว่าต้องดูกี่ตัว)
  const order = [...tree.values()]
  const linear = order.indexOf(key) >= 0 ? order.indexOf(key) + 1 : order.length
  const scan = useWalker(`scan-${active}-${tick}`, linear, 380)
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ดึงข้อมูลออกจากต้นไม้: เทียบทีละชั้น ตัดทิ้งได้ครึ่งหนึ่งทุกครั้ง" live={inView}>
        <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
          <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
            <BstTreeView
              tree={tree}
              path={w.path.slice(0, at)}
              cursor={cursor}
              found={end && w.found ? w.end : null}
              ghost={end && !w.found ? w.end : null}
              token={end ? null : { slot: cursor ?? 1, text: String(key), kind: 'search' }}
              minLevels={4}
              label={`ค้นหา ${key} ในต้นไม้`}
            />
            <p className="min-h-8 text-center font-display text-lg text-dq-900 dark:text-white" aria-hidden>
              {here !== undefined ? (
                key === here ? (
                  <>{key} = {here} 🎯</>
                ) : (
                  <>
                    {key} {key < here ? '<' : '>'} {here} → {key < here ? '⬅️ ซ้าย' : 'ขวา ➡️'}
                  </>
                )
              ) : end ? (
                w.found ? (
                  <span className="text-emerald-700 dark:text-emerald-300">🎯 เจอ {key} · เทียบ {w.path.length} ครั้ง</span>
                ) : (
                  <span className="text-rose-700 dark:text-rose-300">❌ เจอช่องว่าง = ไม่มี {key} · เทียบ {w.path.length} ครั้ง</span>
                )
              ) : null}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-3 ring-1 ring-dq-100 dark:bg-dq-900 dark:ring-dq-800">
            <p className="mb-2 font-display text-base text-dq-800 dark:text-dq-100">🐢 ถ้าไล่ดูทีละตัว</p>
            <div className="flex flex-wrap gap-1.5">
              {order.map((k, i) => (
                <span
                  key={k}
                  className={`rounded-lg px-2 py-1 font-display tabular-nums transition duration-200 ${
                    i < scan ? (k === key ? 'bg-emerald-400 text-ink' : 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200') : 'bg-dq-50 text-dq-700 dark:bg-dq-800 dark:text-dq-200'
                  }`}
                >
                  {k}
                </span>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-sky-50 p-2 dark:bg-sky-950/50">
                <p className="text-sm text-slate-500 dark:text-dq-300">🌳 ต้นไม้</p>
                <p className="font-display text-2xl tabular-nums text-dq-900 dark:text-white">{Math.min(at, w.path.length)}</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-2 dark:bg-rose-950/40">
                <p className="text-sm text-slate-500 dark:text-dq-300">🐢 ทีละตัว</p>
                <p className="font-display text-2xl tabular-nums text-dq-900 dark:text-white">{scan}</p>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-dq-300">จำนวนครั้งที่เทียบ</p>
          </div>
        </div>
        <StepDetail
          k={active}
          icon={w.found ? '🔎' : '❌'}
          title={`ดึงข้อมูล ${key}`}
          md={
            w.found
              ? `เริ่มที่ราก เทียบแล้วเลือกซ้ายหรือขวา **${w.path.length} ครั้งก็เจอ** ส่วนการไล่ดูทีละตัวต้องดู ${linear} ตัว`
              : `เดินตามกฎจนถึง **ช่องว่าง** แปลว่า **ไม่มี ${key}** ในต้นไม้ รู้ผลหลังเทียบ ${w.path.length} ครั้ง ไม่ต้องดูครบทุกตัว`
          }
        />
        <AutoTimeline n={n} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => `ค้นหา ${SEARCH_KEYS[k]}`} />
      </AutoFrame>
    </div>
  )
}

// ---------- ลำดับที่ใส่ทำให้ต้นไม้สมดุลหรือเอียง ----------
export const SKEW_BALANCED = [40, 20, 50, 10, 30, 60]
export const SKEW_SORTED = [10, 20, 30, 40, 50, 60]
export const SKEW_TARGET = 60
export const SK_STEPS = [
  { icon: '🔀', label: 'ข้อมูลชุดเดียวกัน ใส่คนละลำดับ', md: 'ทั้งสองต้นไม้มีข้อมูล **10–60 ชุดเดียวกัน** ต่างกันแค่ **ลำดับที่ใส่** ต้นไม้ซ้ายเตี้ยและแผ่กว้าง ส่วนต้นไม้ขวา **เอียงเป็นเส้นยาว** เพราะใส่เรียงจากน้อยไปมาก ทุกตัวจึงไปทางขวาหมด' },
  { icon: '⏱️', label: `ค้นหา ${SKEW_TARGET} เทียบกี่ครั้ง`, md: `ต้นไม้ที่สมดุลเทียบแค่ **3 ครั้ง** แต่ต้นไม้ที่เอียงต้องเทียบ **6 ครั้ง** เท่ากับไล่ดูทีละตัว ข้อดีของต้นไม้หายไปเลย` },
  { icon: '🛠️', label: 'ทางแก้: ทำให้ต้นไม้สมดุล', md: 'สลับลำดับก่อนใส่ (เริ่มจากค่ากลาง ๆ) หรือให้ DBMS ใช้ **ต้นไม้ที่ปรับสมดุลเอง** เช่น **B-Tree** ที่ระบบฐานข้อมูลจริงใช้ทำดัชนี (Index) ต้นไม้จึงเตี้ยเสมอ' },
]

function BstSkew() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(SK_STEPS.length, 5200, 6000)
  const st = SK_STEPS[active]!
  const balanced = build(SKEW_BALANCED)
  const wb = walk(balanced, SKEW_TARGET)
  const searching = active === 1
  const atB = useWalker(`skb-${active}-${tick}`, searching ? wb.path.length : 0, 700)
  const atS = useWalker(`sks-${active}-${tick}`, searching ? SKEW_SORTED.length : 0, 700)
  // ต้นไม้เอียงวาดเป็นแนวทแยง (ลึก 6 ชั้นเกินผังมาตรฐาน)
  const pt = (i: number) => ({ x: 70 + i * 100, y: 30 + i * 46 })
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ลำดับที่ใส่สำคัญ: ต้นไม้สมดุล กับ ต้นไม้เอียง" live={inView}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={`rounded-2xl p-2 transition ${active === 2 ? 'tq-glow bg-emerald-50 ring-2 ring-emerald-300 dark:bg-emerald-950/40' : 'bg-dq-50 dark:bg-dq-950'}`}>
            <p className="px-1 font-display text-base text-dq-900 dark:text-white">✅ ใส่ {SKEW_BALANCED.join(', ')}</p>
            <BstTreeView
              tree={balanced}
              path={searching ? wb.path.slice(0, atB) : []}
              found={searching && atB >= wb.path.length ? wb.end : null}
              cursor={searching && atB < wb.path.length ? (wb.path[Math.max(0, atB - 1)] ?? null) : null}
              label={`ต้นไม้สมดุลจาก ${SKEW_BALANCED.join(', ')}`}
            />
            <p className="text-center font-display text-lg text-dq-900 dark:text-white">เทียบ {searching ? Math.min(atB, wb.path.length) : '–'} ครั้ง</p>
          </div>
          <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
            <p className="px-1 font-display text-base text-dq-900 dark:text-white">⚠️ ใส่ {SKEW_SORTED.join(', ')}</p>
            <svg viewBox="0 0 640 300" role="img" aria-label={`ต้นไม้เอียงจาก ${SKEW_SORTED.join(', ')}`} className="block h-auto w-full">
              {SKEW_SORTED.slice(1).map((_, i) => (
                <line
                  key={i}
                  x1={pt(i).x}
                  y1={pt(i).y}
                  x2={pt(i + 1).x}
                  y2={pt(i + 1).y}
                  strokeWidth={searching && atS > i + 1 ? 5 : 3}
                  strokeLinecap="round"
                  className={searching && atS > i + 1 ? 'stroke-rose-400' : 'stroke-dq-200 dark:stroke-dq-700'}
                />
              ))}
              {SKEW_SORTED.map((k, i) => {
                const on = searching && atS > i
                const hit = on && k === SKEW_TARGET
                return (
                  <g key={k}>
                    <circle
                      cx={pt(i).x}
                      cy={pt(i).y}
                      r={21}
                      strokeWidth={3}
                      className={`transition-colors duration-300 ${hit ? 'fill-emerald-400 stroke-emerald-600' : on ? 'fill-rose-100 stroke-rose-400 dark:fill-rose-950' : 'fill-white stroke-dq-300 dark:fill-dq-900 dark:stroke-dq-600'}`}
                    />
                    <text x={pt(i).x} y={pt(i).y + 7} textAnchor="middle" className={`font-display text-[19px] ${hit ? 'fill-ink' : 'fill-dq-900 dark:fill-white'}`}>
                      {k}
                    </text>
                  </g>
                )
              })}
            </svg>
            <p className="text-center font-display text-lg text-dq-900 dark:text-white">เทียบ {searching ? atS : '–'} ครั้ง</p>
          </div>
        </div>
        <StepDetail k={active} icon={st.icon} title={`${active + 1}. ${st.label}`} md={st.md} />
        <AutoTimeline n={SK_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => SK_STEPS[k]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- โมเดลแบบเครือข่าย (Network) ----------
export const NW_STEPS = [
  { icon: '🕸️', label: 'โหนดเชื่อมกันเป็นเครือข่าย', md: 'โมเดลแบบเครือข่ายเก็บข้อมูลเป็น **โหนด** ที่โยงเส้นหากันได้หลายทาง ไม่ต้องมีรากเดียวเหมือนต้นไม้' },
  { icon: '👧', label: 'ลูกมีพ่อแม่ได้หลายตัว', md: 'มิวอยู่ทั้ง **ชมรมดนตรี** และ **ชมรมหุ่นยนต์** โยงเส้นไปทั้งสองชมรมได้เลย **ไม่ต้องเก็บข้อมูลมิวซ้ำ**' },
  { icon: '👥', label: 'หลายต่อหลาย (M:N)', md: 'ชมรมหุ่นยนต์มีสมาชิกหลายคน และนักเรียนหนึ่งคนอยู่ได้หลายชมรม จึงเป็นความสัมพันธ์ **หลายต่อหลาย (M:N)**' },
  { icon: '🧶', label: 'ข้อเสีย: เส้นโยงยุ่งเหยิง', md: 'ยิ่งข้อมูลมาก เส้นโยงยิ่งเยอะ **โครงสร้างซับซ้อน** ออกแบบและแก้ไขยากกว่าแบบตาราง' },
]
const NW_PEOPLE = [
  { id: 'mew', label: 'มิว', y: 50 },
  { id: 'oat', label: 'โอ๊ต', y: 130 },
  { id: 'praew', label: 'แพรว', y: 210 },
]
const NW_CLUBS = [
  { id: 'music', label: '🎵 ดนตรี', y: 80 },
  { id: 'robot', label: '🤖 หุ่นยนต์', y: 180 },
]
const NW_LINKS: [string, string][] = [
  ['mew', 'music'],
  ['mew', 'robot'],
  ['oat', 'robot'],
  ['praew', 'music'],
  ['praew', 'robot'],
]

function NetworkWeb() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(NW_STEPS.length, 3800)
  const st = NW_STEPS[active]!
  const linkOn = ([p, c]: [string, string]) => active === 0 || active === 3 || (active === 1 && p === 'mew') || (active === 2 && c === 'robot')
  const nodeOn = (id: string) => (active === 1 && ['mew', 'music', 'robot'].includes(id)) || (active === 2 && ['robot', 'mew', 'oat', 'praew'].includes(id))
  const py = (id: string) => NW_PEOPLE.find((p) => p.id === id)!.y
  const cy = (id: string) => NW_CLUBS.find((c) => c.id === id)!.y
  const box = (x: number, y: number, label: string, on: boolean, key: string) => (
    <g key={key}>
      <rect
        x={x - 62}
        y={y - 20}
        width={124}
        height={40}
        rx={20}
        strokeWidth={3}
        className={`transition-colors duration-300 ${on ? 'fill-xp-300 stroke-xp-500' : 'fill-white stroke-dq-200 dark:fill-dq-900 dark:stroke-dq-700'}`}
      />
      <text x={x} y={y + 6} textAnchor="middle" className={`font-display text-[17px] ${on ? 'fill-ink' : 'fill-dq-900 dark:fill-white'}`}>
        {label}
      </text>
    </g>
  )
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="โมเดลแบบเครือข่าย: โยงเส้นได้หลายทาง (หลายต่อหลาย)" live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <svg viewBox="0 0 640 260" role="img" aria-label="เครือข่ายนักเรียนกับชมรม มิวอยู่ดนตรีและหุ่นยนต์ โอ๊ตอยู่หุ่นยนต์ แพรวอยู่ดนตรีและหุ่นยนต์" className="block h-auto w-full">
            {NW_LINKS.map(([p, c]) => {
              const on = linkOn([p, c])
              return (
                <motion.line
                  key={`${p}-${c}`}
                  x1={170}
                  y1={py(p)}
                  x2={470}
                  y2={cy(c)}
                  strokeLinecap="round"
                  animate={{ strokeWidth: on ? 5 : 2.5, opacity: active === 3 ? [0.4, 1, 0.4] : on ? 1 : 0.35 }}
                  transition={active === 3 ? { duration: 1.2, repeat: Infinity } : { duration: 0.3 }}
                  className={active === 3 ? 'stroke-rose-400' : on ? 'stroke-action' : 'stroke-dq-300 dark:stroke-dq-600'}
                />
              )
            })}
            {NW_PEOPLE.map((p) => box(110, p.y, `🧑‍🎓 ${p.label}`, nodeOn(p.id), p.id))}
            {NW_CLUBS.map((c) => box(530, c.y, c.label, nodeOn(c.id), c.id))}
          </svg>
        </div>
        <StepDetail k={active} icon={st.icon} title={`${active + 1}. ${st.label}`} md={st.md} />
        <AutoTimeline n={NW_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => NW_STEPS[k]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- ห้องทดลองต้นไม้ทวิภาค (ตัวช่วยฝึกปฏิบัติ — ผู้เรียนกดเอง) ----------
export const LAB_START = [40, 20, 60, 10, 30, 50, 70]

type LabRun = { kind: 'insert' | 'search'; key: number; path: number[]; end: number; found: boolean; before: Bst }

function BstLab() {
  const [tree, setTree] = useState<Bst>(() => build(LAB_START))
  const [text, setText] = useState('')
  const [run, setRun] = useState<LabRun | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const runId = useRef(0)
  const at = useWalker(`lab-${runId.current}`, run ? run.path.length + 1 : 0, 650, 200)
  const finished = run != null && at > run.path.length

  useEffect(() => {
    if (!run || !finished) return
    if (run.kind === 'insert' && !run.found) setTree(insert(run.before, run.key).tree)
    setMsg(
      run.kind === 'insert'
        ? run.found
          ? `${run.key} มีอยู่แล้ว ต้นไม้ค้นหาไม่เก็บคีย์ซ้ำ (เหมือนคีย์หลัก)`
          : `✓ ใส่ ${run.key} แล้ว · เทียบ ${run.path.length} ครั้ง`
        : run.found
          ? `🎯 เจอ ${run.key} · เทียบ ${run.path.length} ครั้ง`
          : `❌ ไม่มี ${run.key} · เดินถึงช่องว่างหลังเทียบ ${run.path.length} ครั้ง`,
    )
  }, [run, finished])

  const go = (kind: 'insert' | 'search') => {
    const key = Number(text)
    if (!/^\d{1,3}$/.test(text.trim())) {
      setMsg('พิมพ์ตัวเลข 0–999 ก่อนนะ')
      return
    }
    const w = walk(tree, key)
    if (kind === 'insert' && !w.found && w.end >= 2 ** (MAX_DEPTH + 1)) {
      setMsg('ต้นไม้ลึกเกินจอแล้ว ลองกด ↺ เริ่มใหม่')
      return
    }
    runId.current += 1
    setMsg(null)
    setRun({ kind, key, path: w.path, end: w.end, found: w.found, before: tree })
  }

  const cursor = run && !finished ? (run.path[Math.max(0, at - 1)] ?? null) : null
  const busy = run != null && !finished
  const btn = 'tq-press min-h-11 rounded-xl px-4 font-display text-base disabled:opacity-50'
  return (
    <section className="tq-raised p-4 sm:p-5">
      <p className="font-display text-sm text-action dark:text-dq-300">🧪 ห้องทดลอง</p>
      <p className="mb-3 font-display text-lg text-dq-900 dark:text-white">ลองใส่และดึงข้อมูลในต้นไม้ทวิภาคด้วยตัวเอง</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
          onKeyDown={(e) => e.key === 'Enter' && !busy && go('insert')}
          inputMode="numeric"
          aria-label="ตัวเลขที่จะใส่หรือค้นหา"
          placeholder="เช่น 35"
          className="min-h-11 w-28 rounded-xl border border-dq-200 bg-white px-3 font-display text-lg text-ink dark:border-dq-700 dark:bg-dq-900 dark:text-white"
        />
        <button type="button" disabled={busy} onClick={() => go('insert')} className={`${btn} bg-action text-white shadow-action`}>
          📥 ใส่ข้อมูล
        </button>
        <button type="button" disabled={busy} onClick={() => go('search')} className={`${btn} bg-violet-600 text-white`}>
          🔎 ดึงข้อมูล
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setTree(build(LAB_START))
            setRun(null)
            setMsg(null)
          }}
          className={`${btn} bg-white text-dq-700 ring-1 ring-dq-200 dark:bg-dq-900 dark:text-dq-100 dark:ring-dq-700`}
        >
          ↺ เริ่มใหม่
        </button>
      </div>
      <div className="mt-3 rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
        <BstTreeView
          tree={tree}
          path={run ? run.path.slice(0, at) : []}
          cursor={cursor}
          found={finished && run?.found && run.kind === 'search' ? run.end : null}
          ghost={finished && run && !run.found && run.kind === 'search' ? run.end : null}
          fresh={finished && run?.kind === 'insert' && !run.found ? run.end : null}
          token={busy && run ? { slot: cursor ?? 1, text: String(run.key), kind: run.kind } : null}
          minLevels={4}
          label={`ต้นไม้ในห้องทดลองมีข้อมูล ${[...tree.values()].join(', ')}`}
        />
      </div>
      <p aria-live="polite" className="mt-2 min-h-7 text-base text-dq-900 dark:text-white">
        {busy && run && cursor != null
          ? `เทียบ ${run.key} กับ ${tree.get(cursor) ?? run.before.get(cursor)}…`
          : (msg ?? 'พิมพ์ตัวเลข แล้วกดใส่ข้อมูลหรือดึงข้อมูล')}
      </p>
    </section>
  )
}

// ---------- ผังสรุปปิดคาบ ----------
// ลำดับคำต้องตรงกับ mode ของ RecapModels
export const MODELS_RECAP = ['โมเดลฐานข้อมูล', 'โมเดลแบบตาราง (Relational)', 'โมเดลแบบต้นไม้ (Hierarchical)', 'ใส่ข้อมูลในต้นไม้ทวิภาค', 'ดึงข้อมูลจากต้นไม้ทวิภาค', 'โมเดลแบบเครือข่าย (Network)']
const RECAP_TREE = build([50, 30, 70, 20, 40])

export function RecapModels({ mode }: { mode: number }) {
  const on = (m: boolean) => (m ? 'tq-glow bg-db-50 ring-2 ring-db-300 dark:bg-db-900/50' : 'bg-white ring-1 ring-dq-100 dark:bg-dq-900 dark:ring-dq-800')
  const tree = mode >= 3 && mode <= 4 ? insert(RECAP_TREE, 60).tree : RECAP_TREE
  return (
    <div className="grid grid-cols-2 gap-2 rounded-2xl bg-dq-50 p-3 sm:grid-cols-4 dark:bg-dq-950">
      <div className={`rounded-2xl p-2 text-center transition ${on(mode === 0 || mode === 1)}`}>
        <p className="text-2xl" aria-hidden>
          📋
        </p>
        <p className="font-display text-sm text-dq-900 dark:text-white">ตาราง</p>
        <p className="text-xs text-slate-500 dark:text-dq-300">แถว · คอลัมน์ · คีย์</p>
      </div>
      <div className={`rounded-2xl p-2 text-center transition ${on(mode === 0 || mode === 2)}`}>
        <p className="text-2xl" aria-hidden>
          🌲
        </p>
        <p className="font-display text-sm text-dq-900 dark:text-white">ต้นไม้</p>
        <p className="text-xs text-slate-500 dark:text-dq-300">พ่อแม่ 1 → ลูกหลายตัว</p>
      </div>
      <div className={`rounded-2xl p-1 text-center transition ${on(mode === 0 || mode === 3 || mode === 4)}`}>
        <BstTreeView
          tree={tree}
          path={mode === 4 ? walk(tree, 60).path : []}
          found={mode === 4 ? walk(tree, 60).end : null}
          fresh={mode === 3 ? walk(tree, 60).end : null}
          label="ต้นไม้ทวิภาคตัวอย่าง"
        />
        <p className="font-display text-sm text-dq-900 dark:text-white">{mode === 3 ? 'ใส่ 60' : mode === 4 ? 'ค้นหา 60' : 'ต้นไม้ทวิภาค'}</p>
      </div>
      <div className={`rounded-2xl p-2 text-center transition ${on(mode === 0 || mode === 5)}`}>
        <p className="text-2xl" aria-hidden>
          🕸️
        </p>
        <p className="font-display text-sm text-dq-900 dark:text-white">เครือข่าย</p>
        <p className="text-xs text-slate-500 dark:text-dq-300">หลายต่อหลาย (M:N)</p>
      </div>
    </div>
  )
}

export const TREE_WIDGETS = {
  'relational-link': RelationalLink,
  'tree-path': TreePath,
  'bst-insert': BstInsert,
  'bst-search': BstSearch,
  'bst-skew': BstSkew,
  'network-web': NetworkWeb,
  'bst-lab': BstLab,
}
