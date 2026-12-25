import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { dropCls, Insight, NextBtn, shake, Tray, usePlacing, type Chip } from './RiceWarmup'

// กิจกรรมเปิดคาบ 6 (ม.3): ทบทวนหน่วยที่ 1 ด้วยการลงมือทำ ทีละด่าน
//   1 🔗 โยงปัจจัย      แตะเทคโนโลยี แล้วแตะปัจจัยที่ผลักดันให้เกิดขึ้น (1 เทคโนโลยีมีหลายปัจจัย · 1 ปัจจัยผลักได้หลายเทคโนโลยี)
//   2 ⏳ เรียงไทม์ไลน์   แตะบัตรโทรศัพท์แต่ละยุค แล้ววางลงช่อง 1–4 ตามลำดับเวลา
//   3 🧭 เลือกปัจจัย     ตอบคำถามใหญ่: ปัจจัยไหนผลักดันเทคโนโลยีของหน่วยนี้มากที่สุด (ไม่มีถูกผิด ท้ายคาบกลับมาเทียบ)
// วางผิด = บัตรสั่นแล้วกลับที่เดิม ไม่หักคะแนน นับไว้แค่ "ลองใหม่กี่ครั้ง"

// ---------- ข้อมูล (ใช้ในเทสต์ด้วย) ----------
export const FACTORS = [
  { id: 'need', icon: '🙋', label: 'ความต้องการของมนุษย์' },
  { id: 'science', icon: '🔬', label: 'วิทยาศาสตร์-คณิตศาสตร์' },
  { id: 'economy', icon: '💰', label: 'เศรษฐกิจ' },
  { id: 'env', icon: '🌱', label: 'สิ่งแวดล้อม' },
] as const

export const LINK_TECHS = [
  { icon: '📡', label: '5G' },
  { icon: '🔋', label: 'รถยนต์ไฟฟ้า' },
  { icon: '📦', label: 'ตู้รับพัสดุ' },
]

// [เทคโนโลยี (ดัชนีใน LINK_TECHS), ปัจจัย (ดัชนีใน FACTORS), เหตุผลสั้น ๆ]
export const FACTOR_LINKS: [number, number, string][] = [
  [0, 1, 'คลื่นความถี่สูงกับการเข้ารหัสข้อมูลทำให้ส่งข้อมูลได้เร็วขึ้น'],
  [0, 0, 'คนอยากดูคลิปและเล่นเกมโดยไม่กระตุก'],
  [1, 3, 'ลดควันและฝุ่นจากท่อไอเสีย'],
  [1, 2, 'น้ำมันแพง ค่าไฟต่อกิโลเมตรถูกกว่า'],
  [2, 0, 'คนสั่งของออนไลน์แต่ไม่มีใครอยู่บ้านรับของ'],
  [2, 2, 'ลดต้นทุนการส่งซ้ำหลายรอบ'],
]

// ไทม์ไลน์โทรศัพท์ เรียงตามเวลาจริง
export const PHONE_LINE = [
  { icon: '☎️', label: 'โทรศัพท์บ้านแบบมีสาย' },
  { icon: '📟', label: 'มือถือแบบปุ่มกด' },
  { icon: '📱', label: 'สมาร์ตโฟนหน้าจอสัมผัส' },
  { icon: '🎥', label: 'สมาร์ตโฟน 5G วิดีโอคอลชัด' },
]

export const FACTOR_CHOICES = ['🙋 ความต้องการของมนุษย์', '🔬 ความรู้วิทยาศาสตร์และคณิตศาสตร์', '💰 เศรษฐกิจและการแข่งขัน', '🌱 สิ่งแวดล้อมและทรัพยากร'] as const

export const FACTOR_STAGES = [
  { icon: '🔗', title: 'โยงปัจจัย', goal: 'แตะเทคโนโลยี แล้วแตะปัจจัยที่ผลักดันให้เกิดขึ้น โยงให้ครบทุกเส้น' },
  { icon: '⏳', title: 'เรียงไทม์ไลน์', goal: 'แตะบัตรโทรศัพท์ แล้ววางลงช่องตามลำดับเวลา จากเก่าไปใหม่' },
  { icon: '🧭', title: 'ปัจจัยไหนแรงสุด', goal: 'ดูสิ่งที่เราโยงเอง แล้วเลือกตามที่คิด ไม่มีถูกผิด' },
]

export function factorGuessText(choice: number, misses: number) {
  const c = FACTOR_CHOICES[choice] ?? ''
  return `ก่อนเรียน ฉันเลือกปัจจัย: ${c.replace(/^\S+\s/, '')} (โยงปัจจัยและเรียงไทม์ไลน์ครบ ลองใหม่ ${misses} ครั้ง)`
}

// ---------- ด่าน 1: โยงเทคโนโลยีกับปัจจัย ----------
const LY = [55, 130, 205]
const FY = [40, 105, 170, 235]
const LX = 130
const RX = 470

function LinkStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const [links, setLinks] = useState<number[]>([]) // ดัชนีใน FACTOR_LINKS
  const [from, setFrom] = useState<{ side: 't' | 'f'; i: number } | null>(null)
  const [bad, setBad] = useState<[number, number] | null>(null)
  const done = links.length === FACTOR_LINKS.length
  const tap = (side: 't' | 'f', i: number) => {
    if (done) return
    if (!from || from.side === side) {
      setFrom(from && from.side === side && from.i === i ? null : { side, i })
      return
    }
    const t = side === 't' ? i : from.i
    const f = side === 'f' ? i : from.i
    setFrom(null)
    const k = FACTOR_LINKS.findIndex(([a, b]) => a === t && b === f)
    if (k >= 0) setLinks((l) => (l.includes(k) ? l : [...l, k]))
    else {
      onMiss()
      setBad([t, f])
      setTimeout(() => setBad(null), 700)
    }
  }
  const last = links.length ? FACTOR_LINKS[links[links.length - 1]!] : null
  const node = (side: 't' | 'f', i: number) => {
    const x = side === 't' ? LX : RX
    const y = side === 't' ? LY[i]! : FY[i]!
    const text = side === 't' ? `${LINK_TECHS[i]!.icon} ${LINK_TECHS[i]!.label}` : `${FACTORS[i]!.icon} ${FACTORS[i]!.label}`
    const on = from?.side === side && from.i === i
    return (
      <g
        key={`${side}${i}`}
        role="button"
        tabIndex={0}
        aria-label={text}
        aria-pressed={on}
        className="cursor-pointer outline-none"
        onClick={() => tap(side, i)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), tap(side, i))}
      >
        <rect x={x - 110} y={y - 25} width={220} height={50} rx={18} strokeWidth={3} className={`transition-colors ${on ? 'fill-sun-300 stroke-amber-500' : side === 't' ? 'fill-brand-50 stroke-brand-400' : 'fill-white stroke-brand-200'}`} />
        <text x={x} y={y + 6} textAnchor="middle" className={`font-display text-[18px] ${on ? 'fill-ink' : 'fill-brand-900'}`}>
          {text}
        </text>
      </g>
    )
  }
  return (
    <div className="space-y-4">
      <p className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-3 text-base leading-relaxed">
        🗒️ <b>5G</b> เกิดจากการค้นคว้าเรื่องคลื่น และคนอยากใช้เน็ตเร็ว · <b>รถยนต์ไฟฟ้า</b> ช่วยลดฝุ่นควัน และประหยัดเงินเมื่อน้ำมันแพง · <b>ตู้รับพัสดุ</b> เกิดเพราะรับของที่บ้านไม่สะดวก และช่วยลดต้นทุนการส่งซ้ำ
      </p>
      <div className="rounded-2xl bg-brand-50 p-2">
        <svg viewBox="0 0 600 270" className="block h-auto w-full select-none" role="group" aria-label="แตะเทคโนโลยีแล้วแตะปัจจัยเพื่อโยงเส้น">
          {links.map((k) => {
            const [t, f] = FACTOR_LINKS[k]!
            return <motion.line key={k} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45 }} x1={LX + 110} y1={LY[t]} x2={RX - 110} y2={FY[f]} strokeWidth={4} strokeLinecap="round" className="stroke-mint-500" />
          })}
          {bad && <line x1={LX + 110} y1={LY[bad[0]]} x2={RX - 110} y2={FY[bad[1]]} strokeWidth={4} strokeDasharray="8 8" className="stroke-coral-400" />}
          {LINK_TECHS.map((_, i) => node('t', i))}
          {FACTORS.map((_, i) => node('f', i))}
        </svg>
      </div>
      <p className="text-center font-display text-lg text-brand-900">
        โยงแล้ว {links.length}/{FACTOR_LINKS.length} เส้น{bad ? ' · ❌ ปัจจัยนี้ไม่ได้ผลักดันเทคโนโลยีนั้น ดูโน้ตอีกที' : ''}
      </p>
      {last && !done && <p className="text-center text-base text-slate-600">✓ {LINK_TECHS[last[0]]!.label} ← {FACTORS[last[1]]!.label}: {last[2]}</p>}
      {done && (
        <Insight icon="🔗">
          เทคโนโลยี <b>1 อย่างเกิดจากหลายปัจจัย</b> และ <b>ปัจจัยเดียวผลักดันได้หลายเทคโนโลยี</b> (ความต้องการผลักดันทั้ง 5G และตู้รับพัสดุ) เทคโนโลยีจึงไม่ได้เปลี่ยนเพราะเหตุเดียว
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 2: เรียงไทม์ไลน์โทรศัพท์ ----------
const PHONE_CHIPS: Chip[] = [2, 0, 3, 1].map((i) => ({ id: `p${i}`, text: `${PHONE_LINE[i]!.icon} ${PHONE_LINE[i]!.label}` }))

function TimelineStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const s = usePlacing(PHONE_CHIPS)
  const filled = Object.keys(s.placed).length
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PHONE_LINE.map((_, pos) => {
          const chip = s.inSlot(String(pos))[0]
          const armed = !!s.picked && pos === filled
          return (
            <li key={pos}>
              <button
                type="button"
                aria-label={`ช่องที่ ${pos + 1}`}
                disabled={pos !== filled}
                className={`grid min-h-24 w-full place-items-center rounded-2xl px-2 text-center font-display transition ${
                  chip ? 'bg-emerald-100 text-emerald-950 ring-2 ring-mint-400' : armed ? 'animate-pulse border-2 border-dashed border-amber-500 bg-sun-300/20' : 'border-2 border-dashed border-brand-200 text-slate-400'
                }`}
                onClick={() => s.place(String(pos), (c) => Number(c.slice(1)) === pos, onMiss)}
              >
                {chip ? chip.text : `${pos + 1} (${pos === 0 ? 'เก่าสุด' : pos === PHONE_LINE.length - 1 ? 'ใหม่สุด' : '…'})`}
              </button>
            </li>
          )
        })}
      </ol>
      <Tray chips={s.tray} picked={s.picked} onPick={s.pick} wrong={s.wrong} />
      {s.done && (
        <Insight icon="⏳">
          ทุกยุคเปลี่ยนเพราะ <b>ความต้องการ</b> (อยากพกพา อยากเห็นหน้า) กับ <b>วิทยาศาสตร์</b> (คลื่นวิทยุ จอสัมผัส เครือข่าย 5G) ทำงานร่วมกัน เทคโนโลยีใหม่มักต่อยอดจากของเดิม
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 3: เลือก ----------
function PickStage({ question, choice, onChoose }: { question: string; choice: number | null; onChoose: (i: number) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { icon: '🔗', t: 'โยงปัจจัยแล้ว ✅', m: '5G · รถยนต์ไฟฟ้า · ตู้รับพัสดุ แต่ละอย่างมีหลายปัจจัยอยู่เบื้องหลัง' },
          { icon: '⏳', t: 'เรียงไทม์ไลน์แล้ว ✅', m: 'โทรศัพท์เปลี่ยนจากสายโทรศัพท์ เป็นมือถือ สมาร์ตโฟน และ 5G' },
        ].map((x, i) => (
          <motion.div key={x.t} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.15 }} className="tq-raised p-3 text-center">
            <p className="text-4xl" aria-hidden>
              {x.icon}
            </p>
            <p className="font-display text-lg text-brand-900">{x.t}</p>
            <p className="text-base text-slate-600">{x.m}</p>
          </motion.div>
        ))}
      </div>
      <div className="tq-banner rounded-2xl px-4 py-4 text-white sm:px-5">
        <p className="text-sm text-brand-100">ภารกิจสุดท้าย: แตะเลือกตามที่คิด</p>
        <p className="mt-1 text-lg font-semibold leading-snug sm:text-xl">{question}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {FACTOR_CHOICES.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-pressed={choice === i}
            className={`min-h-14 rounded-2xl px-4 text-left font-display text-lg ring-2 transition ${choice === i ? 'bg-sun-300 text-ink shadow-lg ring-amber-500' : 'bg-white text-brand-900 ring-brand-200 hover:-translate-y-px'}`}
            onClick={() => onChoose(i)}
          >
            {c}
          </button>
        ))}
      </div>
      {choice !== null && <p className="text-center text-base text-slate-600">บันทึกคำตอบไว้แล้ว ท้ายคาบเราจะกลับมาเทียบกันว่ายังคิดเหมือนเดิมไหม</p>}
    </div>
  )
}

// ---------- ทั้งกิจกรรม ----------
export function FactorLinkWarmup({ question, onGuess }: { question: string; onGuess: (guess: string) => void }) {
  const [stage, setStage] = useState(0)
  const [misses, setMisses] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const miss = () => setMisses((m) => m + 1)
  const next = () => setStage((s) => Math.min(s + 1, FACTOR_STAGES.length - 1))
  const st = FACTOR_STAGES[stage]!
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-3 gap-2" aria-label="ด่านของกิจกรรม">
        {FACTOR_STAGES.map((x, i) => (
          <li key={x.title}>
            <button
              type="button"
              disabled={i > stage}
              aria-current={i === stage ? 'step' : undefined}
              className={`flex w-full flex-col items-center gap-0.5 rounded-2xl p-2 text-center transition ${i === stage ? 'bg-brand-600 text-white shadow-lg' : i < stage ? 'bg-emerald-100 text-emerald-900' : 'bg-brand-50 text-slate-400'}`}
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
            <p className="font-display text-xl text-brand-900">
              ด่าน {stage + 1}: {st.title}
            </p>
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">{st.goal}</p>
          </div>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={stage} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
            {stage === 0 && <LinkStage onMiss={miss} onDone={next} />}
            {stage === 1 && <TimelineStage onMiss={miss} onDone={next} />}
            {stage === 2 && (
              <PickStage
                question={question}
                choice={choice}
                onChoose={(i) => {
                  setChoice(i)
                  onGuess(factorGuessText(i, misses))
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="text-right text-sm text-slate-500">ลองใหม่ {misses} ครั้ง (ไม่หักคะแนน)</p>
    </div>
  )
}

// ใช้ shake/dropCls ร่วมกับกิจกรรมคาบ 5 (ส่งออกไว้ให้ไฟล์นี้ใช้ ไม่มีการใช้ซ้ำภายนอก)
export { dropCls, shake }
