import { build, height } from '../bst'
import { BstTreeView } from '../BstTreeView'
import { DbqMarkdown } from './DbqMarkdown'

// ตัวช่วยขั้นฝึกปฏิบัติคาบ 5 (เปิดไว้ให้เลยในด่าน 2–4): ภาพต้นไม้สำเร็จรูปจากตัวเลขในโจทย์ (ภาพนิ่ง ไม่ใช่ภาพเคลื่อนไหว)
//   bst-hint-path   ด่าน 2: ต้นไม้จาก 55, 35, 80, 20, 45, 65, 90, 40 → นักเรียนเดินหา 40 เอง
//   bst-hint-count  ด่าน 3: ต้นไม้จาก 55, 35, 80, 20, 45 → นักเรียนค้นหา 50 แล้วนับเอง
//   bst-hint-skew   ด่าน 4: ต้นไม้จาก 101–106 (เอียงเป็นเส้นยาว วาดแนวทแยง เพราะลึก 6 ชั้นเกินผังมาตรฐาน)

export interface BstHintSheet {
  title: string
  keys: number[]
  md: string
}

export const HINT_PATH: BstHintSheet = {
  title: 'ต้นไม้ของโจทย์ข้อนี้ (ใส่ครบ 8 ตัวแล้ว)',
  keys: [55, 35, 80, 20, 45, 65, 90, 40],
  md: 'เริ่มที่ราก **55** แล้วถามทีละโหนด: 40 **น้อยกว่า** ไปซ้าย **มากกว่า** ไปขวา จดทุกตัวที่เทียบจนเจอ 40 แล้วนำไปเรียงในโจทย์',
}
export const HINT_COUNT: BstHintSheet = {
  title: 'ต้นไม้ของโจทย์ข้อนี้ (ใส่ครบ 5 ตัวแล้ว)',
  keys: [55, 35, 80, 20, 45],
  md: 'ค้นหา **50** เริ่มที่ราก **55** นับ 1 ครั้งทุกครั้งที่เทียบกับโหนดที่ **มีตัวเลข** เดินไปเจอ **ช่องว่าง** ให้หยุด (ช่องว่างไม่นับ)',
}
export const HINT_SKEW: BstHintSheet = {
  title: 'ต้นไม้ของโจทย์ข้อนี้ (ใส่ 101–106 ครบแล้ว)',
  keys: [101, 102, 103, 104, 105, 106],
  md: 'สังเกตว่าแต่ละรหัสไปทางไหน และถ้าค้นหา **106** ต้องเริ่มที่ราก **101** แล้วเทียบผ่านกี่โหนดจึงเจอ',
}

// ต้นไม้ที่ทุกตัวไปทางขวา (ลึกเกินผังมาตรฐาน) วาดเป็นแนวทแยง
function ChainView({ keys }: { keys: number[] }) {
  const pt = (i: number) => ({ x: 50 + i * 108, y: 30 + i * 46 })
  return (
    <svg viewBox={`0 0 ${100 + (keys.length - 1) * 108} ${60 + (keys.length - 1) * 46}`} role="img" aria-label={`ต้นไม้จาก ${keys.join(', ')}`} className="block h-auto w-full">
      {keys.slice(1).map((_, i) => (
        <line key={i} x1={pt(i).x} y1={pt(i).y} x2={pt(i + 1).x} y2={pt(i + 1).y} strokeWidth={3} strokeLinecap="round" className="stroke-dq-200 dark:stroke-dq-700" />
      ))}
      {keys.map((k, i) => (
        <g key={k}>
          <circle cx={pt(i).x} cy={pt(i).y} r={23} strokeWidth={3} className="fill-white stroke-dq-300 dark:fill-dq-900 dark:stroke-dq-600" />
          <text x={pt(i).x} y={pt(i).y + 7} textAnchor="middle" className="fill-dq-900 font-display text-[18px] dark:fill-white">
            {k}
          </text>
        </g>
      ))}
    </svg>
  )
}

function BstHint({ sheet }: { sheet: BstHintSheet }) {
  const tree = build(sheet.keys)
  return (
    <section className="tq-raised p-4 sm:p-5">
      <p className="font-display text-sm text-action dark:text-dq-300">🌳 ตัวช่วย</p>
      <p className="font-display text-lg text-dq-900 dark:text-white">{sheet.title}</p>
      <p className="mb-2 text-sm text-slate-500 dark:text-dq-300">
        ใส่ตามลำดับ {sheet.keys.join(', ')} · ตัวแรก {sheet.keys[0]} เป็นราก (บนสุด)
      </p>
      <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
        {height(tree) >= 5 ? <ChainView keys={sheet.keys} /> : <BstTreeView tree={tree} minLevels={3} label={`ต้นไม้จาก ${sheet.keys.join(', ')}`} />}
      </div>
      <div className="mt-3 flex gap-3 rounded-2xl bg-xp-300/40 p-3 text-base leading-relaxed dark:bg-xp-500/15 sm:text-lg">
        <span className="text-2xl" aria-hidden>
          🙋
        </span>
        <div className="min-w-0">
          <DbqMarkdown text={sheet.md} />
        </div>
      </div>
    </section>
  )
}

export const BST_HINTS = {
  'bst-hint-path': () => <BstHint sheet={HINT_PATH} />,
  'bst-hint-count': () => <BstHint sheet={HINT_COUNT} />,
  'bst-hint-skew': () => <BstHint sheet={HINT_SKEW} />,
}
