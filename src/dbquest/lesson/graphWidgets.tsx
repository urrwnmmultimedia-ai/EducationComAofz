import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { atDistance, distances, FRIENDS, P2_GRAPH, P5_GRAPH, shortestPath, type Graph } from '../graph'
import { DbqMarkdown } from './DbqMarkdown'
import { StepDetail } from './treeWidgets'

// สื่อคาบ 6: โมเดลแบบกราฟ แบบเอกสาร และการเลือกโมเดล (ลงทะเบียนใน DBQ_WIDGETS ของ widgets.tsx)
//   graph-friends   จุด (คน) กับเส้น (เป็นเพื่อนกัน) ของเพื่อนมิว (เล่นเองวนไป)
//   graph-hops      เดินตามเส้นจากมิว: ห่าง 1 เส้น = เพื่อน · ห่าง 2 เส้น = เพื่อนของเพื่อน (เล่นเองวนไป)
//   doc-cards       เอกสาร 1 ใบ = 1 สิ่ง ช่องข้อมูลไม่เท่ากันได้ ซ้อนกันได้ (เล่นเองวนไป)
//   doc-vs-table    เพิ่มช่อง "วันหมดอายุ": ตารางต้องเติมทุกแถว · เอกสารเพิ่มเฉพาะใบที่ต้องมี (เล่นเองวนไป)
//   model-chooser   คำใบ้ในโจทย์ → โมเดลที่เหมาะ ครบ 5 โมเดล (เล่นเองวนไป)
//   model-cheat     สรุป 5 โมเดลในแผ่นเดียว (ตัวช่วยขั้นฝึก ภาพนิ่ง)
//   graph-hint-count / graph-hint-path   ตัวช่วยด่านฝึก 2 และ 5: ภาพกราฟสำเร็จรูปจากโจทย์ (ภาพนิ่ง)
//   ผังสรุป recap-graphdoc  กราฟ · เอกสาร · เลือกโมเดล ไฮไลต์ตามคำใน GRAPHDOC_RECAP

export type Pos = [number, number]
type Tone = 'start' | 'hit' | 'path' | 'dim' | null

export const FRIENDS_POS: Pos[] = [
  [90, 130],
  [240, 55],
  [240, 205],
  [390, 55],
  [390, 205],
  [530, 55],
]
export const P2_POS: Pos[] = [
  [80, 130],
  [220, 55],
  [220, 205],
  [370, 95],
  [370, 220],
  [520, 95],
]
export const P5_POS: Pos[] = [
  [60, 55],
  [200, 55],
  [370, 55],
  [535, 135],
  [110, 215],
  [270, 215],
  [430, 215],
]

// จุดเรียงเป็นวงกลม (ใช้กับกราฟที่นักเรียนพิมพ์เอง)
export function circlePos(n: number): Pos[] {
  if (n === 1) return [[300, 130]]
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    return [300 + 210 * Math.cos(a), 130 + 100 * Math.sin(a)] as Pos
  })
}

const NODE_CLS: Record<Exclude<Tone, null>, string> = {
  start: 'fill-xp-300 stroke-xp-500',
  hit: 'fill-emerald-100 stroke-mint-500 dark:fill-emerald-900/60',
  path: 'fill-db-100 stroke-db-500 dark:fill-db-700/60',
  dim: 'fill-white stroke-dq-200 opacity-50 dark:fill-dq-900 dark:stroke-dq-700',
}

// วาดกราฟ: tone ของจุด / เส้นที่ไฮไลต์ / ป้ายบนเส้น
export function GraphView({
  g,
  pos,
  tone,
  edgeOn,
  edgeLabel,
  label,
}: {
  g: Graph
  pos: Pos[]
  tone?: (i: number) => Tone
  edgeOn?: (a: number, b: number) => boolean
  edgeLabel?: (a: number, b: number) => string | null
  label: string
}) {
  return (
    <svg viewBox="0 0 600 260" role="img" aria-label={label} className="block h-auto w-full select-none">
      {g.edges.map(([a, b]) => {
        const on = edgeOn?.(a, b) ?? false
        const [x1, y1] = pos[a]!
        const [x2, y2] = pos[b]!
        const text = edgeLabel?.(a, b)
        return (
          <g key={`${a}-${b}`}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={on ? 6 : 3}
              strokeLinecap="round"
              className={`transition-all duration-500 ${on ? 'stroke-action' : 'stroke-dq-300 dark:stroke-dq-600'}`}
            />
            {text && (
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 10} textAnchor="middle" className="fill-coral-500 font-display text-[15px]">
                {text}
              </text>
            )}
          </g>
        )
      })}
      {g.nodes.map((name, i) => {
        const t = tone?.(i) ?? null
        const [x, y] = pos[i]!
        return (
          <g key={name} className="transition-opacity duration-500">
            <circle cx={x} cy={y} r={t === 'start' ? 32 : 28} strokeWidth={4} className={`transition-all duration-500 ${t ? NODE_CLS[t] : 'fill-white stroke-dq-300 dark:fill-dq-900 dark:stroke-dq-600'}`} />
            <text x={x} y={y + 6} textAnchor="middle" className={`font-display text-[17px] ${t === 'start' ? 'fill-ink' : 'fill-dq-900 dark:fill-white'}`}>
              {name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const hasEdge = (g: Graph, a: number, b: number) => g.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

// ---------- การ์ด 1: จุดกับเส้น ----------
const GF_STEPS = [
  { icon: '🧑‍🤝‍🧑', label: 'จุด (Node) = สิ่งที่เราสนใจ', md: 'ในแอปเพื่อน **แต่ละคนคือ 1 จุด** (Node) จุดเก็บข้อมูลของสิ่งนั้น เช่น ชื่อ ห้อง' },
  { icon: '🔗', label: 'เส้น (Edge) = ความสัมพันธ์', md: '**เส้น** (Edge) เชื่อม 2 จุดที่มีความสัมพันธ์กัน ในภาพคือ **เป็นเพื่อนกัน** ความสัมพันธ์ถูกเก็บเป็น "เส้น" ตรง ๆ ไม่ต้องไปหาจากตารางอื่น' },
  { icon: '👀', label: 'ดูเส้นที่ออกจากจุดเดียว', md: 'อยากรู้ว่า **มิว** เป็นเพื่อนกับใคร ก็ดู **เส้นที่ออกจากจุดมิว** จะเจอ **นุ่น** กับ **ต้น**' },
  { icon: '🏷️', label: 'เส้นติดข้อมูลได้', md: 'เส้นเก็บข้อมูลของความสัมพันธ์ได้ด้วย เช่น **เป็นเพื่อนกันตั้งแต่ ม.1** ข้อมูลนี้เป็นของ "ความสัมพันธ์" ไม่ใช่ของคนใดคนหนึ่ง' },
]

function GraphFriends() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(GF_STEPS.length, 3800)
  const st = GF_STEPS[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="โมเดลแบบกราฟ: เก็บข้อมูลเป็น จุด และ เส้น" live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <GraphView
            g={FRIENDS}
            pos={FRIENDS_POS}
            label="กราฟเพื่อนของมิว 6 คน 5 เส้น"
            tone={(i) => (active === 0 ? 'hit' : active === 2 ? (i === 0 ? 'start' : hasEdge(FRIENDS, 0, i) ? 'hit' : 'dim') : active === 3 ? (i <= 1 ? 'path' : 'dim') : null)}
            edgeOn={(a, b) => active === 1 || (active === 2 && (a === 0 || b === 0)) || (active === 3 && a === 0 && b === 1)}
            edgeLabel={(a, b) => (active === 3 && a === 0 && b === 1 ? 'เพื่อนตั้งแต่ ม.1' : null)}
          />
        </div>
        <StepDetail k={active} icon={st.icon} title={st.label} md={st.md} />
        <AutoTimeline n={GF_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => GF_STEPS[k]!.label} />
      </AutoFrame>
    </div>
  )
}

// ---------- การ์ด 2: เดินตามเส้น ----------
const D = distances(FRIENDS, 0)
const GH_STEPS = [
  { icon: '📍', label: 'เริ่มที่จุดมิว', md: 'การตามเส้นเริ่มจากจุดเดียว ในที่นี้คือ **มิว** ระยะห่างของมิวกับตัวเองคือ **0 เส้น**' },
  { icon: '1️⃣', label: 'ห่าง 1 เส้น = เพื่อน', md: 'เดินตามเส้นออกไป **1 เส้น** เจอ **นุ่น** และ **ต้น** คือเพื่อนตรง ๆ ของมิว' },
  { icon: '2️⃣', label: 'ห่าง 2 เส้น = เพื่อนของเพื่อน', md: 'เดินต่ออีก 1 เส้น เจอ **ปลา** (ผ่านนุ่น) และ **ฟ้า** (ผ่านต้น) คือ **เพื่อนของเพื่อน** แอปใช้แนะนำว่า "คุณอาจรู้จัก"' },
  { icon: '3️⃣', label: 'ห่าง 3 เส้น', md: 'เดินอีกเส้นเจอ **เก่ง** อยู่ห่าง **3 เส้น** ยิ่งห่างยิ่งไกลจากมิว' },
]

function GraphHops() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(GH_STEPS.length, 3800)
  const st = GH_STEPS[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ตามเส้นไปหาเพื่อนของเพื่อน (นับจำนวนเส้นที่เดิน)" live={inView}>
        <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
          <GraphView
            g={FRIENDS}
            pos={FRIENDS_POS}
            label={`กราฟเพื่อนของมิว ตอนนี้ไฮไลต์จุดที่ห่าง ${active} เส้น`}
            tone={(i) => (i === 0 ? 'start' : D[i]! > 0 && D[i]! <= active ? (D[i] === active ? 'hit' : 'path') : 'dim')}
            edgeOn={(a, b) => D[a]! <= active && D[b]! <= active && D[a]! >= 0 && D[b]! >= 0 && Math.max(D[a]!, D[b]!) > 0}
          />
        </div>
        <p className="mt-2 text-center font-display text-lg text-dq-900 dark:text-white">
          ห่าง {active} เส้น: {active === 0 ? 'มิว' : atDistance(FRIENDS, 0, active).map((i) => FRIENDS.nodes[i]).join(' · ')}
        </p>
        <StepDetail k={active} icon={st.icon} title={st.label} md={st.md} />
        <AutoTimeline n={GH_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => GH_STEPS[k]!.label} />
      </AutoFrame>
    </div>
  )
}

// ---------- เอกสาร ----------
type DocLine = { k: string; v: string; indent?: number }
const DOC_PHONE: DocLine[] = [
  { k: 'ชื่อ', v: '"โทรศัพท์รุ่นเอ"' },
  { k: 'ราคา', v: '9900' },
  { k: 'แรม', v: '"8 GB"' },
  { k: 'สี', v: '["ดำ", "ขาว"]' },
]
const DOC_SHIRT: DocLine[] = [
  { k: 'ชื่อ', v: '"เสื้อยืดลายแมว"' },
  { k: 'ราคา', v: '259' },
  { k: 'ไซซ์', v: '["S", "M", "L"]' },
  { k: 'รีวิว', v: '[ { "ดาว": 5, "คอมเมนต์": "ใส่สบาย" } ]' },
]
const DOC_SNACK: DocLine[] = [
  { k: 'ชื่อ', v: '"ขนมปลาแผ่น"' },
  { k: 'ราคา', v: '35' },
  { k: 'วันหมดอายุ', v: '"2027-03-01"' },
]

function DocCard({ title, lines, on, newKey }: { title: string; lines: DocLine[]; on?: (k: string) => boolean; newKey?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-white font-mono text-sm shadow-sm ring-1 ring-dq-200 sm:text-base dark:bg-dq-900 dark:ring-dq-700">
      <p className="bg-dq-100 px-3 py-1.5 font-display text-sm text-dq-800 dark:bg-dq-800 dark:text-dq-100">📄 {title}</p>
      <div className="space-y-0.5 px-3 py-2">
        <p className="text-slate-500">{'{'}</p>
        {lines.map((l) => (
          <p key={l.k} className={`rounded px-2 transition-colors duration-500 ${on?.(l.k) ? 'bg-xp-300 text-ink' : newKey === l.k ? 'bg-emerald-100 dark:bg-emerald-900/50' : ''}`}>
            <span className="text-db-600 dark:text-db-300">"{l.k}"</span>: {l.v},
          </p>
        ))}
        <p className="text-slate-500">{'}'}</p>
      </div>
    </div>
  )
}

const DC_STEPS = [
  { icon: '📄', label: 'เอกสาร 1 ใบ = 1 สิ่ง', md: 'โมเดลแบบเอกสารเก็บสิ่งหนึ่งไว้ใน **เอกสาร 1 ใบ** ในรูปแบบ **ชื่อช่อง: ค่า** (เช่น JSON) ข้อมูลทุกอย่างของสิ่งนั้นอยู่ที่เดียวกัน' },
  { icon: '🧩', label: 'ช่องข้อมูลไม่ต้องเหมือนกัน', md: 'โทรศัพท์มี **แรม** เสื้อมี **ไซซ์** และ **รีวิว** แต่ละเอกสารมีช่องของตัวเองได้ โดยไม่ต้องมีช่องว่างให้ช่องที่ไม่ใช้' },
  { icon: '📚', label: 'ช่องเดียวเก็บได้หลายค่า', md: 'ช่อง **สี** และ **ไซซ์** เก็บเป็น **รายการ** (หลายค่า) ในช่องเดียว ไม่ต้องแตกเป็นหลายแถว' },
  { icon: '🪆', label: 'ซ้อนกันได้', md: 'ช่อง **รีวิว** มีเอกสารเล็กซ้อนอยู่ข้างใน (ดาว + คอมเมนต์) อ่านข้อมูลทั้งชุดได้ในการดึงครั้งเดียว' },
]

function DocCards() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(DC_STEPS.length, 3800)
  const st = DC_STEPS[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="โมเดลแบบเอกสาร: 1 สิ่ง = 1 เอกสาร" live={inView}>
        <div className="grid gap-3 sm:grid-cols-2">
          <DocCard title="สินค้า A" lines={DOC_PHONE} on={(k) => (active === 1 && k === 'แรม') || (active === 2 && k === 'สี')} />
          <DocCard title="สินค้า B" lines={DOC_SHIRT} on={(k) => (active === 1 && (k === 'ไซซ์' || k === 'รีวิว')) || (active === 2 && k === 'ไซซ์') || (active === 3 && k === 'รีวิว')} />
        </div>
        <StepDetail k={active} icon={st.icon} title={st.label} md={st.md} />
        <AutoTimeline n={DC_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => DC_STEPS[k]!.label} />
      </AutoFrame>
    </div>
  )
}

// ---------- การ์ด 4: เพิ่มช่องใหม่ ----------
const DT_STEPS = [
  { icon: '🍪', label: 'ร้านมีสินค้า 3 ชิ้นแล้ว', md: 'ตารางมี 3 แถว เอกสารมี 3 ใบ ข้อมูลเท่ากัน ต่างกันที่วิธีเก็บ' },
  { icon: '➕', label: 'มีขนมใหม่ที่ต้องมี "วันหมดอายุ"', md: 'ขนมชิ้นใหม่ต้องเก็บ **วันหมดอายุ** แต่เสื้อกับของใช้ไม่มี' },
  { icon: '📋', label: 'ตาราง: ต้องเพิ่มคอลัมน์ให้ทุกแถว', md: 'ตารางต้องเพิ่ม **คอลัมน์** ใหม่ แถวเดิมทุกแถวต้องมีช่องนี้ด้วย (ปล่อยว่างไว้) ช่องว่างเป็นจำนวนมากถ้ามีช่องแบบนี้หลายช่อง' },
  { icon: '📄', label: 'เอกสาร: เพิ่มเฉพาะใบที่ต้องมี', md: 'เอกสารเพิ่มช่อง **วันหมดอายุ** เฉพาะใบของขนม ใบอื่นไม่ต้องแก้เลย' },
]
const DT_ROWS = [
  ['P1', 'เสื้อยืด', '259'],
  ['P2', 'สมุด', '45'],
  ['P3', 'ขนมปลาแผ่น', '35'],
]

function DocVsTable() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(DT_STEPS.length, 3800)
  const st = DT_STEPS[active]!
  const newCol = active >= 2
  const newDoc = active === 3
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="เพิ่มช่องข้อมูลใหม่: ตารางกับเอกสารต่างกันอย่างไร" live={inView}>
        <div className="grid items-start gap-3 rounded-2xl bg-dq-50 p-3 sm:grid-cols-2 dark:bg-dq-950">
          <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-dq-200 dark:bg-dq-900 dark:ring-dq-700">
            <p className="bg-dq-100 px-3 py-1.5 font-display text-sm text-dq-800 dark:bg-dq-800 dark:text-dq-100">📋 แบบตาราง</p>
            <table className="w-full text-left text-sm sm:text-base">
              <thead className="text-dq-900 dark:text-white">
                <tr>
                  {['รหัส', 'ชื่อ', 'ราคา'].map((c) => (
                    <th key={c} className="px-2 py-1 font-display font-medium">
                      {c}
                    </th>
                  ))}
                  {newCol && <th className="bg-xp-300 px-2 py-1 font-display font-medium text-ink">วันหมดอายุ</th>}
                </tr>
              </thead>
              <tbody>
                {DT_ROWS.map((r, i) => (
                  <tr key={r[0]}>
                    {r.map((c) => (
                      <td key={c} className="border-t border-dq-100 px-2 py-1 dark:border-dq-800">
                        {c}
                      </td>
                    ))}
                    {newCol && (
                      <td className={`border-t border-dq-100 px-2 py-1 dark:border-dq-800 ${i === 2 ? 'bg-emerald-100 dark:bg-emerald-900/50' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40'}`}>
                        {i === 2 ? '2027-03-01' : 'ว่าง'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-2">
            <p className="font-display text-sm text-slate-500 dark:text-dq-300">📄 แบบเอกสาร</p>
            <DocCard title="เสื้อยืด" lines={[{ k: 'ชื่อ', v: '"เสื้อยืด"' }, { k: 'ราคา', v: '259' }]} />
            <DocCard title="สมุด" lines={[{ k: 'ชื่อ', v: '"สมุด"' }, { k: 'ราคา', v: '45' }]} />
            <DocCard title="ขนมปลาแผ่น" lines={newDoc ? DOC_SNACK : DOC_SNACK.slice(0, 2)} newKey={newDoc ? 'วันหมดอายุ' : undefined} />
          </div>
        </div>
        <StepDetail k={active} icon={st.icon} title={st.label} md={st.md} />
        <AutoTimeline n={DT_STEPS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => DT_STEPS[k]!.label} />
      </AutoFrame>
    </div>
  )
}

// ---------- การ์ด 5: เลือกโมเดล ----------
export const MODEL_CLUES = [
  { icon: '📋', model: 'แบบตาราง', clue: 'ข้อมูลทุกชิ้นมีช่องเหมือนกัน ต้องค้นและสรุปหลายแบบ ต้องถูกต้องแม่นยำ', example: 'ทะเบียนนักเรียน ระบบบัญชี ใบเสร็จ' },
  { icon: '🌲', model: 'แบบต้นไม้', clue: 'มีรากเดียว แตกเป็นชั้น ๆ ลูกอยู่ใต้พ่อแม่ตัวเดียว', example: 'โฟลเดอร์ในคอมพิวเตอร์ ผังองค์กร หมวดหมู่สินค้า' },
  { icon: '🕸️', model: 'แบบเครือข่าย', clue: 'ข้อมูลหนึ่งอยู่ได้หลายกลุ่ม (หลายต่อหลาย) และวางผังไว้ล่วงหน้า', example: 'นักเรียนกับวิชา เส้นทางบินระหว่างเมือง' },
  { icon: '🔗', model: 'แบบกราฟ', clue: 'คำถามหลักคือ "ใครเกี่ยวข้องกับใคร / ไปถึงกันได้ทางไหน" ตามเส้นหลายต่อ', example: 'เพื่อนของเพื่อน แผนที่เส้นทาง แนะนำสินค้า' },
  { icon: '📄', model: 'แบบเอกสาร', clue: 'แต่ละชิ้นมีช่องข้อมูลไม่เหมือนกัน เปลี่ยนรูปแบบบ่อย มีข้อมูลซ้อนกัน', example: 'โปรไฟล์ผู้ใช้ รายละเอียดสินค้า โพสต์พร้อมคอมเมนต์' },
]

function ModelChooser() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(MODEL_CLUES.length, 4200)
  const m = MODEL_CLUES[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="คำใบ้ในโจทย์ บอกว่าควรเลือกโมเดลไหน" live={inView}>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2" aria-hidden>
          {MODEL_CLUES.map((x, i) => (
            <div
              key={x.model}
              className={`rounded-2xl p-2 text-center transition ${i === active ? 'tq-glow bg-action text-white shadow-action' : 'bg-white ring-1 ring-dq-200 dark:bg-dq-900 dark:ring-dq-700'}`}
            >
              <p className="text-2xl sm:text-3xl">{x.icon}</p>
              <p className="font-display text-xs sm:text-sm">{x.model.replace('แบบ', '')}</p>
            </div>
          ))}
        </div>
        <StepDetail k={active} icon={m.icon} title={`ถ้าเห็นคำใบ้นี้ → เลือก${m.model}`} md={`**คำใบ้:** ${m.clue}\n\n**ตัวอย่าง:** ${m.example}`} />
        <AutoTimeline n={MODEL_CLUES.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(k) => MODEL_CLUES[k]!.model} />
      </AutoFrame>
    </div>
  )
}

// สรุป 5 โมเดลแผ่นเดียว (ตัวช่วยขั้นฝึก ภาพนิ่ง)
function ModelCheat() {
  return (
    <section className="tq-raised p-4 sm:p-5">
      <p className="font-display text-sm text-action dark:text-dq-300">🧭 ตัวช่วย</p>
      <p className="mb-2 font-display text-lg text-dq-900 dark:text-white">สรุป 5 โมเดล: คำใบ้ → โมเดล</p>
      <ul className="space-y-1.5">
        {MODEL_CLUES.map((m) => (
          <li key={m.model} className="flex gap-3 rounded-2xl bg-dq-50 p-2.5 text-base leading-relaxed dark:bg-dq-950">
            <span className="text-2xl" aria-hidden>
              {m.icon}
            </span>
            <span>
              <b>{m.model}</b> · {m.clue}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------- ตัวช่วยด่านฝึก (ภาพกราฟสำเร็จรูป) ----------
function HintShell({ title, sub, children, md }: { title: string; sub: string; children: React.ReactNode; md: string }) {
  return (
    <section className="tq-raised p-4 sm:p-5">
      <p className="font-display text-sm text-action dark:text-dq-300">🔗 ตัวช่วย</p>
      <p className="font-display text-lg text-dq-900 dark:text-white">{title}</p>
      <p className="mb-2 text-sm text-slate-500 dark:text-dq-300">{sub}</p>
      <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">{children}</div>
      <div className="mt-3 flex gap-3 rounded-2xl bg-xp-300/40 p-3 text-base leading-relaxed dark:bg-xp-500/15 sm:text-lg">
        <span className="text-2xl" aria-hidden>
          🙋
        </span>
        <div className="min-w-0">
          <DbqMarkdown text={md} />
        </div>
      </div>
    </section>
  )
}

export const HINT_COUNT_MD = 'เริ่มที่ **มิ้นท์** นับจุดที่ห่างพอดี **2 เส้น** (ไม่นับเพื่อนตรง ๆ ไม่นับมิ้นท์เอง) คนที่ไปถึงได้หลายทางให้นับ **ครั้งเดียว** แล้วพิมพ์จำนวนคน'
export const HINT_PATH_MD = 'ลองนับเส้นของแต่ละทางจาก **บ้าน** ไป **ห้องสมุด** ทางที่ผ่านเส้น **น้อยที่สุด** คือทางสั้นที่สุด แล้วเรียงสถานที่ตามทางนั้น'

function GraphHintCount() {
  const d = distances(P2_GRAPH, 0)
  return (
    <HintShell title="กราฟของโจทย์ข้อนี้ (6 คน 6 เส้น)" sub="จุดสีเหลืองคือมิ้นท์ · เส้นหนาคือเส้นที่ออกจากมิ้นท์" md={HINT_COUNT_MD}>
      <GraphView
        g={P2_GRAPH}
        pos={P2_POS}
        label="กราฟเพื่อนของมิ้นท์ 6 คน"
        tone={(i) => (i === 0 ? 'start' : d[i] === 1 ? 'path' : null)}
        edgeOn={(a, b) => a === 0 || b === 0}
      />
    </HintShell>
  )
}

function GraphHintPath() {
  const path = shortestPath(P5_GRAPH, 0, 3) ?? []
  const onPath = (a: number, b: number) => path.some((p, k) => k > 0 && ((path[k - 1] === a && p === b) || (path[k - 1] === b && p === a)))
  return (
    <HintShell title="แผนที่ของโจทย์ข้อนี้ (7 สถานที่ 7 ทางเชื่อม)" sub="เส้นหนาคือทางที่ผ่านเส้นน้อยที่สุด" md={HINT_PATH_MD}>
      <GraphView g={P5_GRAPH} pos={P5_POS} label="แผนที่บ้านถึงห้องสมุด" tone={(i) => (i === 0 ? 'start' : i === 3 ? 'hit' : path.includes(i) ? 'path' : null)} edgeOn={onPath} />
    </HintShell>
  )
}

// ---------- ผังสรุปปิดคาบ ----------
// ลำดับคำ (แต่ละคำไฮไลต์ภาพต่างกัน): 0 โมเดลกราฟ · 1 จุดกับเส้น · 2 เพื่อนของเพื่อน · 3 โมเดลเอกสาร · 4 เอกสารหรือตาราง · 5 NoSQL · 6 เลือกโมเดล
export const GRAPHDOC_RECAP = ['graph', 'nodes', 'hops', 'doc', 'docVsTable', 'nosql', 'choose'] as const

export function RecapGraphDoc({ mode }: { mode: number }) {
  const kind = GRAPHDOC_RECAP[mode] ?? 'graph'
  if (kind === 'doc' || kind === 'docVsTable') {
    return (
      <div className="grid gap-2 rounded-2xl bg-dq-50 p-3 sm:grid-cols-2 dark:bg-dq-950">
        <DocCard title="สินค้า A" lines={DOC_PHONE} on={(k) => kind === 'docVsTable' && k === 'แรม'} />
        <DocCard title="สินค้า B" lines={DOC_SHIRT} on={(k) => kind === 'docVsTable' && k === 'ไซซ์'} />
      </div>
    )
  }
  if (kind === 'nosql' || kind === 'choose') {
    return (
      <div className="grid grid-cols-5 gap-1.5 rounded-2xl bg-dq-50 p-3 dark:bg-dq-950" aria-hidden>
        {MODEL_CLUES.map((x, i) => (
          <div key={x.model} className={`rounded-2xl p-2 text-center ring-1 transition ${kind === 'nosql' ? (i >= 3 ? 'bg-xp-300 text-ink ring-xp-500' : 'bg-white ring-dq-200 dark:bg-dq-900 dark:ring-dq-700') : 'bg-white ring-dq-200 dark:bg-dq-900 dark:ring-dq-700'}`}>
            <p className="text-2xl">{x.icon}</p>
            <p className="font-display text-xs">{x.model.replace('แบบ', '')}</p>
          </div>
        ))}
      </div>
    )
  }
  const d = distances(FRIENDS, 0)
  return (
    <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
      <GraphView
        g={FRIENDS}
        pos={FRIENDS_POS}
        label="กราฟเพื่อนของมิว"
        tone={(i) => (kind === 'hops' ? (i === 0 ? 'start' : d[i] === 2 ? 'hit' : d[i] === 1 ? 'path' : 'dim') : null)}
        edgeOn={(a, b) => kind === 'nodes' || (kind === 'hops' && Math.max(d[a]!, d[b]!) <= 2)}
      />
    </div>
  )
}

export const GRAPH_WIDGETS = {
  'graph-friends': GraphFriends,
  'graph-hops': GraphHops,
  'doc-cards': DocCards,
  'doc-vs-table': DocVsTable,
  'model-chooser': ModelChooser,
  'model-cheat': ModelCheat,
  'graph-hint-count': GraphHintCount,
  'graph-hint-path': GraphHintPath,
}
