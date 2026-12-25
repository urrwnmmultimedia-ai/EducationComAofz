import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { chipCls, Insight, NextBtn, Note, shake } from './warmupModels'

// กิจกรรมเปิดคาบ 6 (ม.5): ข้อมูลของชมรมถ่ายรูปและร้านของฝาก ลงมือจัด 2 แบบ แล้วเลือกโมเดลที่คิดว่าตอบคำถามได้ง่าย
//   1 🕸️ กราฟ     แตะ 2 คนเพื่อโยงเส้น "เป็นเพื่อนกัน" ตามโน้ต ครบแล้วตามเส้นหาคนที่ไม่ใช่เพื่อนตรง ๆ
//   2 📄 เอกสาร    แตะบัตรข้อมูลแล้วแตะการ์ดสินค้าที่เป็นเจ้าของ (แต่ละใบมีช่องไม่เหมือนกัน)
//   3 🧭 เลือก     แตะเลือกแบบที่คิดว่าตอบ "เพื่อนของเพื่อน" ได้ง่ายที่สุด (ไม่มีถูกผิด ท้ายคาบกลับมาเทียบ)
// ใช้ข้อมูลคนละชุดกับโจทย์ในบทเรียน (ชมรมถ่ายรูป ใบเตย ก้อง มะลิ พีท จันทร์ · หมีน้อย ขนมปังนม)

export const PICK_CHOICES = ['📋 แบบตาราง', '🕸️ แบบกราฟ', '📄 แบบเอกสาร'] as const

export const PICK_STAGES = [
  { icon: '🕸️', title: 'โยงเส้นเพื่อน', goal: 'อ่านโน้ตว่าใครเป็นเพื่อนกับใคร แล้วแตะ 2 คนเพื่อโยงเส้นให้ครบทุกคู่' },
  { icon: '📄', title: 'ทำการ์ดสินค้า', goal: 'แตะบัตรข้อมูล แล้วแตะการ์ดสินค้าที่เป็นเจ้าของข้อมูลนั้น' },
  { icon: '🧭', title: 'แบบไหนตอบง่ายสุด', goal: 'ดูสิ่งที่เราจัดเอง แล้วเลือกตามที่คิด ไม่มีถูกผิด' },
]

export const PICK_PEOPLE = ['ใบเตย', 'ก้อง', 'มะลิ', 'พีท', 'จันทร์']
// ตำแหน่งบนจอ (viewBox 600×260)
const PX: [number, number][] = [
  [80, 130],
  [200, 45],
  [230, 205],
  [390, 150],
  [520, 70],
]
// เส้นที่ถูกต้อง: ใบเตย–ก้อง · ใบเตย–มะลิ · มะลิ–พีท · พีท–จันทร์
export const PICK_LINKS: [number, number][] = [
  [0, 1],
  [0, 2],
  [2, 3],
  [3, 4],
]

export const PICK_CARDS = [
  {
    title: 'หมีน้อย (ตุ๊กตา)',
    chips: [
      { id: 'a1', text: 'ชื่อ: หมีน้อย' },
      { id: 'a2', text: 'ราคา: 120' },
      { id: 'a3', text: 'วัสดุ: ผ้าฝ้าย' },
    ],
  },
  {
    title: 'ขนมปังนม (ของกิน)',
    chips: [
      { id: 'b1', text: 'ชื่อ: ขนมปังนม' },
      { id: 'b2', text: 'ราคา: 25' },
      { id: 'b3', text: 'วันหมดอายุ: 3 วัน' },
    ],
  },
]

const sameLink = (a: [number, number], b: [number, number]) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0])

function LinkStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const [links, setLinks] = useState<[number, number][]>([])
  const [from, setFrom] = useState<number | null>(null)
  const [bad, setBad] = useState<[number, number] | null>(null)
  const done = links.length === PICK_LINKS.length
  const tap = (i: number) => {
    if (done) return
    if (from === null) return setFrom(i)
    if (from === i) return setFrom(null)
    const pair: [number, number] = [from, i]
    setFrom(null)
    if (links.some((l) => sameLink(l, pair))) return
    if (PICK_LINKS.some((l) => sameLink(l, pair))) setLinks((l) => [...l, pair])
    else {
      onMiss()
      setBad(pair)
      setTimeout(() => setBad(null), 700)
    }
  }
  return (
    <div className="space-y-4">
      <Note>
        🗒️ <b>โน้ตชมรมถ่ายรูป:</b> <b>ใบเตย</b> เป็นเพื่อนกับ <b>ก้อง</b> และ <b>มะลิ</b> · <b>มะลิ</b> เป็นเพื่อนกับ <b>พีท</b> · <b>พีท</b> เป็นเพื่อนกับ <b>จันทร์</b>
      </Note>
      <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
        <svg viewBox="0 0 600 260" className="block h-auto w-full select-none" role="group" aria-label="แตะคนสองคนเพื่อโยงเส้นเป็นเพื่อนกัน">
          {links.map(([a, b]) => (
            <motion.line
              key={`${a}-${b}`}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45 }}
              x1={PX[a]![0]}
              y1={PX[a]![1]}
              x2={PX[b]![0]}
              y2={PX[b]![1]}
              strokeWidth={5}
              strokeLinecap="round"
              className="stroke-mint-500"
            />
          ))}
          {bad && <line x1={PX[bad[0]]![0]} y1={PX[bad[0]]![1]} x2={PX[bad[1]]![0]} y2={PX[bad[1]]![1]} strokeWidth={4} strokeDasharray="8 8" className="stroke-coral-400" />}
          {PICK_PEOPLE.map((name, i) => {
            const on = from === i
            return (
              <g
                key={name}
                role="button"
                tabIndex={0}
                aria-label={name}
                aria-pressed={on}
                className="cursor-pointer outline-none"
                onClick={() => tap(i)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), tap(i))}
              >
                <circle cx={PX[i]![0]} cy={PX[i]![1]} r={36} strokeWidth={4} className={`transition-colors ${on ? 'fill-xp-300 stroke-xp-500' : 'fill-white stroke-dq-300 dark:fill-dq-900 dark:stroke-dq-600'}`} />
                <text x={PX[i]![0]} y={PX[i]![1] + 7} textAnchor="middle" className={`font-display text-[19px] ${on ? 'fill-ink' : 'fill-dq-900 dark:fill-white'}`}>
                  {name}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <p className="text-center font-display text-lg text-dq-900 dark:text-white">
        โยงแล้ว {links.length}/{PICK_LINKS.length} เส้น{bad ? ' · ❌ คู่นี้ไม่ได้เป็นเพื่อนกัน ดูโน้ตอีกที' : ''}
      </p>
      {done && (
        <Insight icon="🕸️">
          <b>นี่คือโมเดลแบบกราฟ</b> คนคือ <b>จุด</b> ความเป็นเพื่อนคือ <b>เส้น</b> ลองตามเส้นจาก <b>ใบเตย</b> ไป <b>จันทร์</b>: ใบเตย → มะลิ → พีท → จันทร์ ต้องเดิน <b>3 เส้น</b> เห็นคำตอบจากภาพทันที
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

function CardStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const all = PICK_CARDS.flatMap((c, ci) => c.chips.map((ch) => ({ ...ch, card: ci })))
  // ลำดับบัตรสลับให้ต่างจากลำดับในการ์ด
  const order = ['b3', 'a2', 'b1', 'a3', 'b2', 'a1']
  const [placed, setPlaced] = useState<Record<string, number>>({}) // chip id → card
  const [picked, setPicked] = useState<string | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const tray = order.map((id) => all.find((c) => c.id === id)!).filter((c) => placed[c.id] === undefined)
  const done = tray.length === 0
  const dropOn = (card: number) => {
    if (!picked) return
    const chip = all.find((c) => c.id === picked)!
    if (chip.card === card) setPlaced((p) => ({ ...p, [picked]: card }))
    else {
      onMiss()
      setWrong(picked)
      setTimeout(() => setWrong(null), 450)
    }
    setPicked(null)
  }
  return (
    <div className="space-y-4">
      <Note>
        🗒️ <b>ร้านของฝากมีสินค้า 2 ชิ้น</b> ข้อมูลแต่ละชิ้นไม่เหมือนกัน แตะบัตรข้อมูลแล้วแตะการ์ดของสินค้าที่เป็นเจ้าของ
      </Note>
      {tray.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-500 dark:text-dq-300">บัตรข้อมูล (แตะเพื่อหยิบ)</p>
          <div className="flex flex-wrap gap-2">
            {tray.map((c) => (
              <motion.button key={c.id} type="button" layout animate={wrong === c.id ? shake : { x: 0 }} aria-pressed={picked === c.id} className={chipCls(picked === c.id)} onClick={() => setPicked((p) => (p === c.id ? null : c.id))}>
                {c.text}
              </motion.button>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {PICK_CARDS.map((card, ci) => {
          const mine = all.filter((c) => placed[c.id] === ci)
          return (
            <button
              key={card.title}
              type="button"
              aria-label={`การ์ด ${card.title}`}
              onClick={() => dropOn(ci)}
              className={`rounded-2xl bg-white p-3 text-left font-mono ring-2 transition dark:bg-dq-900 ${picked ? 'animate-pulse ring-xp-500' : 'ring-dq-200 dark:ring-dq-700'}`}
            >
              <p className="mb-1 font-display text-base text-dq-800 dark:text-dq-100">📄 {card.title}</p>
              <div className="min-h-24 space-y-1 text-base">
                {mine.map((c) => (
                  <p key={c.id} className="rounded-lg bg-emerald-100 px-2 py-1 text-emerald-950 dark:bg-emerald-900/50 dark:text-emerald-50">
                    {c.text}
                  </p>
                ))}
                {mine.length < 3 && <p className="rounded-lg border-2 border-dashed border-dq-200 px-2 py-1 text-slate-400 dark:border-dq-700">…</p>}
              </div>
            </button>
          )
        })}
      </div>
      {done && (
        <Insight icon="📄">
          <b>นี่คือโมเดลแบบเอกสาร</b> สินค้าแต่ละชิ้นคือ <b>เอกสาร 1 ใบ</b> หมีน้อยมี <b>วัสดุ</b> ขนมปังนมมี <b>วันหมดอายุ</b> ช่องข้อมูลไม่ต้องเหมือนกัน ถ้าเป็นตารางต้องเว้นช่องว่างไว้ให้อีกฝั่ง
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

function ChooseStage({ question, choice, onChoose }: { question: string; choice: number | null; onChoose: (i: number) => void }) {
  const minis = [
    { icon: '🕸️', label: 'กราฟ', md: 'คน = จุด · เป็นเพื่อนกัน = เส้น ตามเส้นไปหาคนที่ห่างออกไปได้' },
    { icon: '📄', label: 'เอกสาร', md: 'สินค้า 1 ชิ้น = เอกสาร 1 ใบ ช่องข้อมูลไม่เท่ากันได้' },
  ]
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {minis.map((m, i) => (
          <motion.div key={m.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.15 }} className="tq-raised p-3 text-center">
            <p className="text-4xl" aria-hidden>
              {m.icon}
            </p>
            <p className="font-display text-lg text-dq-900 dark:text-white">ฉันจัดแบบ{m.label}แล้ว ✅</p>
            <p className="text-base text-slate-600 dark:text-dq-300">{m.md}</p>
          </motion.div>
        ))}
      </div>
      <div className="tq-banner rounded-2xl px-4 py-4 text-white sm:px-5">
        <p className="text-sm text-db-100">ภารกิจสุดท้าย: แตะเลือกตามที่คิด</p>
        <p className="mt-1 text-lg font-semibold leading-snug sm:text-xl">{question}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {PICK_CHOICES.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-pressed={choice === i}
            className={`min-h-14 rounded-2xl font-display text-lg ring-2 transition ${
              choice === i ? 'bg-xp-300 text-ink ring-xp-500 shadow-lg' : 'bg-white text-dq-900 ring-dq-200 hover:-translate-y-px dark:bg-dq-900 dark:text-white dark:ring-dq-700'
            }`}
            onClick={() => onChoose(i)}
          >
            {c}
          </button>
        ))}
      </div>
      {choice !== null && <p className="text-center text-base text-slate-600 dark:text-dq-300">บันทึกคำตอบไว้แล้ว ท้ายคาบเราจะกลับมาเทียบกันว่ายังคิดเหมือนเดิมไหม</p>}
    </div>
  )
}

export function pickGuessText(choice: number, misses: number) {
  const name = PICK_CHOICES[choice]!.replace(/^\S+\s/, '')
  return `ก่อนเรียน ฉันเลือก${name} (จัดข้อมูลเป็นกราฟและเอกสารแล้ว ลองใหม่ ${misses} ครั้ง)`
}

export function ModelPickWarmup({ question, footer }: { question: string; footer: (r: { choice: number | null; misses: number; stage: number }) => ReactNode }) {
  const [stage, setStage] = useState(0)
  const [misses, setMisses] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const miss = () => setMisses((m) => m + 1)
  const next = () => setStage((s) => Math.min(s + 1, PICK_STAGES.length - 1))
  const st = PICK_STAGES[stage]!
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-3 gap-2" aria-label="ด่านของกิจกรรม">
        {PICK_STAGES.map((x, i) => (
          <li key={x.title}>
            <button
              type="button"
              disabled={i > stage}
              aria-current={i === stage ? 'step' : undefined}
              className={`flex w-full flex-col items-center gap-0.5 rounded-2xl p-2 text-center transition ${
                i === stage ? 'bg-db-600 text-white shadow-lg' : i < stage ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100' : 'bg-dq-50 text-slate-400 dark:bg-dq-950'
              }`}
              onClick={() => setStage(i)}
            >
              <span className="text-2xl" aria-hidden>
                {i < stage ? '✅' : x.icon}
              </span>
              <span className="font-display text-xs sm:text-sm">{x.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="tq-raised space-y-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="tq-orb grid size-12 shrink-0 place-items-center rounded-2xl text-2xl" aria-hidden>
            {st.icon}
          </span>
          <div>
            <p className="font-display text-xl text-dq-900 dark:text-white">
              ด่าน {stage + 1}: {st.title}
            </p>
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg dark:text-dq-300">{st.goal}</p>
          </div>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={stage} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
            {stage === 0 && <LinkStage onMiss={miss} onDone={next} />}
            {stage === 1 && <CardStage onMiss={miss} onDone={next} />}
            {stage === 2 && <ChooseStage question={question} choice={choice} onChoose={setChoice} />}
          </motion.div>
        </AnimatePresence>
      </div>
      {footer({ choice, misses, stage })}
    </div>
  )
}
