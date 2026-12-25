import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// กิจกรรมเปิดคาบ 5 (ม.3): เดินตามเส้นทางข้าวมันไก่ 1 จาน ทีละด่าน
//   1 🍗 แยกวัตถุดิบ   แตะบัตรวัตถุดิบ แล้วแตะแหล่งที่มา (ฟาร์ม / นา / สวน / โรงงาน)
//   2 🛤️ เรียงเส้นทางไก่ แตะบัตรจุดแวะ แล้ววางลงช่อง 1–6 ตามลำดับที่ไก่เดินทาง
//   3 🔧 เทคโนโลยีอยู่ตรงไหน แตะบัตรเทคโนโลยี แล้วแตะจุดบนเส้นทางที่ใช้มัน
//   4 🧭 ตอบคำถามใหญ่: ร้านป้าศรีควรใช้เทคโนโลยีแบบไหน (ไม่มีถูกผิด ท้ายคาบกลับมาเทียบ)
// วางผิด = บัตรสั่นแล้วกลับที่เดิม ไม่หักคะแนน นับไว้แค่ "ลองใหม่กี่ครั้ง"

// ---------- ข้อมูล (ใช้ในเทสต์ด้วย) ----------
export const ORIGINS = [
  { id: 'farm', icon: '🐔', label: 'ฟาร์มไก่' },
  { id: 'field', icon: '🌾', label: 'นาข้าว' },
  { id: 'garden', icon: '🌿', label: 'สวนผัก' },
  { id: 'factory', icon: '🏭', label: 'โรงงาน' },
] as const
type OriginId = (typeof ORIGINS)[number]['id']

export const INGREDIENTS: { text: string; origin: OriginId }[] = [
  { text: '🍗 ไก่ต้ม', origin: 'farm' },
  { text: '🥚 ไข่ไก่ (ในซุป)', origin: 'farm' },
  { text: '🍚 ข้าวสาร', origin: 'field' },
  { text: '🫚 ขิง', origin: 'garden' },
  { text: '🧄 กระเทียม', origin: 'garden' },
  { text: '🥒 แตงกวา', origin: 'garden' },
  { text: '🫙 ซีอิ๊วดำ', origin: 'factory' },
  { text: '🥣 เต้าเจี้ยว', origin: 'factory' },
]

// เส้นทางของไก่ เรียงตามลำดับจริง
export const ROUTE = [
  { icon: '🐔', label: 'ฟาร์มไก่' },
  { icon: '🏭', label: 'โรงชำแหละ' },
  { icon: '🚚', label: 'รถห้องเย็น' },
  { icon: '🏪', label: 'ตลาด' },
  { icon: '🍳', label: 'ร้านป้าศรี' },
  { icon: '🙋', label: 'ลูกค้า' },
]

// เทคโนโลยี → จุดบนเส้นทาง (ดัชนีของ ROUTE)
export const TECHS: { text: string; at: number }[] = [
  { text: '🌀 พัดลม + ม่านน้ำ', at: 0 },
  { text: '💧 ระบบให้น้ำอัตโนมัติ', at: 0 },
  { text: '⚙️ เครื่องถอนขนอัตโนมัติ', at: 1 },
  { text: '🛰️ GPS ติดตามรถ', at: 2 },
  { text: '⚖️ เครื่องชั่งดิจิทัล', at: 3 },
  { text: '🍚 หม้อหุงข้าวไฟฟ้า', at: 4 },
  { text: '🔳 สแกน QR จ่ายเงิน', at: 5 },
  { text: '🛵 แอปเดลิเวอรี', at: 5 },
]

export const RICE_CHOICES = ['🤖 เทคโนโลยีที่ล้ำที่สุด เช่น หุ่นยนต์ โดรน', '📱 เทคโนโลยีง่าย ๆ ที่ลูกค้ามีอยู่แล้ว เช่น สั่งล่วงหน้า คิวออนไลน์', '🙅 ไม่ต้องใช้ จ้างคนเพิ่มอย่างเดียว'] as const

export const RICE_STAGES = [
  { icon: '🍗', title: 'แยกวัตถุดิบ', goal: 'แตะบัตรวัตถุดิบด้านล่าง แล้วแตะแหล่งที่มาของมัน ให้ครบทุกใบ' },
  { icon: '🛤️', title: 'เรียงเส้นทางไก่', goal: 'ไก่ 1 ตัวเดินทางผ่าน 6 จุดก่อนมาอยู่บนจาน แตะบัตรแล้ววางลงช่องตามลำดับ' },
  { icon: '🔧', title: 'เทคโนโลยีอยู่ตรงไหน', goal: 'แตะบัตรเทคโนโลยี แล้วแตะจุดบนเส้นทางที่ใช้เทคโนโลยีนั้น' },
  { icon: '🧭', title: 'ช่วยร้านป้าศรี', goal: 'อ่านปัญหาของร้าน แล้วเลือกตามที่คิด ไม่มีถูกผิด' },
]

export function riceGuessText(choice: number, misses: number) {
  const c = RICE_CHOICES[choice] ?? ''
  return `ก่อนเรียน ฉันเลือก: ${c.replace(/^\S+\s/, '')} (เดินตามเส้นทางข้าวมันไก่ครบ 3 ด่าน ลองใหม่ ${misses} ครั้ง)`
}

// ---------- ชิ้นส่วนร่วม ----------
export type Chip = { id: string; text: string }
export const shake = { x: [0, -10, 10, -7, 7, 0], transition: { duration: 0.4 } }

export function chipCls(on: boolean) {
  return `min-h-11 rounded-2xl px-4 font-display text-base shadow-sm ring-2 transition ${
    on ? 'bg-sun-300 text-ink ring-amber-500 -translate-y-0.5 shadow-lg' : 'bg-white text-brand-900 ring-brand-200 hover:-translate-y-px hover:ring-brand-400'
  }`
}

export function Insight({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 ring-2 ring-mint-400">
      <span className="text-3xl" aria-hidden>
        {icon}
      </span>
      <div className="text-base leading-relaxed text-emerald-950 sm:text-lg">{children}</div>
    </motion.div>
  )
}

export function NextBtn({ onClick }: { onClick: () => void }) {
  return (
    <span className="mt-3 block">
      <button type="button" className="tq-press min-h-11 rounded-2xl bg-action px-5 font-semibold text-white shadow-action hover:bg-brand-600" onClick={onClick}>
        ด่านต่อไป →
      </button>
    </span>
  )
}

export function Tray({ chips, picked, onPick, wrong }: { chips: Chip[]; picked: string | null; onPick: (id: string) => void; wrong: string | null }) {
  if (!chips.length) return null
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-500">บัตร (แตะเพื่อหยิบ แล้วแตะช่องที่จะวาง)</p>
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <motion.button key={c.id} type="button" layout animate={wrong === c.id ? shake : { x: 0 }} aria-pressed={picked === c.id} className={chipCls(picked === c.id)} onClick={() => onPick(c.id)}>
            {c.text}
          </motion.button>
        ))}
      </div>
    </div>
  )
}

// บัตรที่วางแล้ว (chip → ช่อง) · หยิบ → วาง · ผิด = สั่นแล้วกลับ
export function usePlacing(chips: Chip[]) {
  const [placed, setPlaced] = useState<Record<string, string>>({}) // chip id → slot
  const [picked, setPicked] = useState<string | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const place = (slot: string, ok: (chipId: string) => boolean, onMiss: () => void) => {
    if (!picked) return
    if (ok(picked)) setPlaced((p) => ({ ...p, [picked]: slot }))
    else {
      setWrong(picked)
      onMiss()
      setTimeout(() => setWrong(null), 450)
    }
    setPicked(null)
  }
  return {
    placed,
    picked,
    wrong,
    tray: chips.filter((c) => !placed[c.id]),
    inSlot: (slot: string) => chips.filter((c) => placed[c.id] === slot),
    pick: (id: string) => setPicked((p) => (p === id ? null : id)),
    place,
    done: Object.keys(placed).length === chips.length,
  }
}

export function dropCls(armed: boolean) {
  return `flex min-h-28 w-full flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition ${
    armed ? 'border-2 border-dashed border-amber-500 bg-sun-300/20' : 'border-2 border-dashed border-brand-200 bg-white'
  }`
}

// ---------- ด่าน 1: วัตถุดิบมาจากไหน ----------
const ING_CHIPS: Chip[] = [5, 2, 0, 6, 3, 7, 1, 4].map((i) => ({ id: `i${i}`, text: INGREDIENTS[i]!.text }))

function IngredientStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const s = usePlacing(ING_CHIPS)
  const originOf = (chipId: string) => INGREDIENTS[Number(chipId.slice(1))]!.origin
  return (
    <div className="space-y-4">
      <p className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-3 text-base leading-relaxed">
        🍛 <b>ข้าวมันไก่ 1 จาน</b> ของร้านป้าศรี มีข้าวมัน ไก่ต้ม แตงกวา น้ำจิ้มเต้าเจี้ยว (ขิง กระเทียม ซีอิ๊วดำ) และซุปไข่ — แต่ละอย่างมาจากไหน?
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ORIGINS.map((o) => (
          <button key={o.id} type="button" aria-label={`วางที่${o.label}`} className={dropCls(!!s.picked)} onClick={() => s.place(o.id, (c) => originOf(c) === o.id, onMiss)}>
            <span className="text-3xl" aria-hidden>
              {o.icon}
            </span>
            <span className="font-display text-brand-900">{o.label}</span>
            <span className="flex flex-wrap justify-center gap-1">
              {s.inSlot(o.id).map((c) => (
                <span key={c.id} className="rounded-full bg-emerald-100 px-2 py-0.5 text-sm text-emerald-900 ring-1 ring-mint-400">
                  {c.text}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      <Tray chips={s.tray} picked={s.picked} onPick={s.pick} wrong={s.wrong} />
      {s.done && (
        <Insight icon="🍛">
          จานเดียวมาจาก <b>{ORIGINS.length} แหล่ง</b> ทั้งฟาร์ม นา สวน และโรงงาน แต่ละแหล่งต้องใช้ <b>เทคโนโลยีของตัวเอง</b> ก่อนของจะมาเจอกันบนจานของเรา
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 2: เส้นทางของไก่ ----------
const ROUTE_CHIPS: Chip[] = [3, 0, 5, 2, 4, 1].map((i) => ({ id: `r${i}`, text: `${ROUTE[i]!.icon} ${ROUTE[i]!.label}` }))

function RouteStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const s = usePlacing(ROUTE_CHIPS)
  // วางได้เฉพาะช่องถัดไป และต้องเป็นจุดที่ถูกลำดับ
  const filled = Object.keys(s.placed).length
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ROUTE.map((_, pos) => {
          const chip = s.inSlot(String(pos))[0]
          const armed = !!s.picked && pos === filled
          return (
            <li key={pos} className="relative">
              <button
                type="button"
                aria-label={`จุดที่ ${pos + 1}`}
                disabled={pos !== filled}
                className={`grid min-h-20 w-full place-items-center rounded-2xl px-1 text-center font-display transition ${
                  chip ? 'bg-emerald-100 text-emerald-950 ring-2 ring-mint-400' : armed ? 'animate-pulse border-2 border-dashed border-amber-500 bg-sun-300/20' : 'border-2 border-dashed border-brand-200 text-slate-400'
                }`}
                onClick={() => s.place(String(pos), (c) => Number(c.slice(1)) === pos, onMiss)}
              >
                {chip ? chip.text : pos + 1}
              </button>
              {pos < ROUTE.length - 1 && (
                <span className="absolute -right-2 top-1/2 hidden -translate-y-1/2 text-brand-300 sm:block" aria-hidden>
                  ›
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <Tray chips={s.tray} picked={s.picked} onPick={s.pick} wrong={s.wrong} />
      {s.done && (
        <Insight icon="🛤️">
          ไก่ 1 ตัวต้องผ่าน <b>{ROUTE.length} จุด</b> กว่าจะมาอยู่บนจาน ถ้าจุดใดจุดหนึ่งพลาด เช่น รถไม่มีความเย็น ไก่ก็เสียก่อนถึงร้าน ทุกจุดจึงต้องมีเทคโนโลยีช่วย
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 3: เทคโนโลยีอยู่ตรงไหน ----------
const TECH_CHIPS: Chip[] = [4, 0, 6, 2, 7, 3, 1, 5].map((i) => ({ id: `t${i}`, text: TECHS[i]!.text }))

function TechStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const s = usePlacing(TECH_CHIPS)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ROUTE.map((r, pos) => (
          <button key={r.label} type="button" aria-label={`วางที่${r.label}`} className={dropCls(!!s.picked)} onClick={() => s.place(String(pos), (c) => TECHS[Number(c.slice(1))]!.at === pos, onMiss)}>
            <span className="font-display text-brand-900">
              <span aria-hidden>{r.icon}</span> {pos + 1}. {r.label}
            </span>
            <span className="flex flex-wrap justify-center gap-1">
              {s.inSlot(String(pos)).map((c) => (
                <span key={c.id} className="rounded-full bg-emerald-100 px-2 py-0.5 text-sm text-emerald-900 ring-1 ring-mint-400">
                  {c.text}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      <Tray chips={s.tray} picked={s.picked} onPick={s.pick} wrong={s.wrong} />
      {s.done && (
        <Insight icon="🔧">
          แค่ด่านนี้ก็เจอเทคโนโลยี <b>{TECHS.length} อย่าง</b> แล้ว ยังไม่นับรถเกี่ยวข้าว ห้องเย็น ตู้แช่ หม้อต้มก๊าซ อีกมาก อาหารจานเดียวจึงพึ่ง <b>เทคโนโลยีหลายอย่างที่ทำงานต่อกันเป็นระบบ</b>
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 4: คำถามใหญ่ ----------
function PickStage({ question, choice, onChoose }: { question: string; choice: number | null; onChoose: (i: number) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {['⏰ คิวยาวมากช่วงเที่ยง ลูกค้าบางคนรอไม่ไหว', '🥶 ส่งเดลิเวอรีไกล ๆ ข้าวเย็นชืด', '📝 จดออเดอร์ด้วยกระดาษ ผิดบ้าง ลืมบ้าง'].map((p, i) => (
          <motion.p key={p} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.15 }} className="tq-raised p-3 text-base leading-relaxed">
            {p}
          </motion.p>
        ))}
      </div>
      <div className="tq-banner rounded-2xl px-4 py-4 text-white sm:px-5">
        <p className="text-sm text-brand-100">ร้านป้าศรี: ร้านเล็กในซอยใกล้โรงเรียน งบไม่มาก ลูกค้าส่วนใหญ่มีมือถือ · แตะเลือกตามที่คิด</p>
        <p className="mt-1 text-lg font-semibold leading-snug sm:text-xl">{question}</p>
      </div>
      <div className="grid gap-3">
        {RICE_CHOICES.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-pressed={choice === i}
            className={`min-h-14 rounded-2xl px-4 text-left font-display text-lg ring-2 transition ${
              choice === i ? 'bg-sun-300 text-ink shadow-lg ring-amber-500' : 'bg-white text-brand-900 ring-brand-200 hover:-translate-y-px'
            }`}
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
export function RiceTraceWarmup({ question, onGuess }: { question: string; onGuess: (guess: string) => void }) {
  const [stage, setStage] = useState(0)
  const [misses, setMisses] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const miss = () => setMisses((m) => m + 1)
  const next = () => setStage((s) => Math.min(s + 1, RICE_STAGES.length - 1))
  const st = RICE_STAGES[stage]!
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-4 gap-2" aria-label="ด่านของกิจกรรม">
        {RICE_STAGES.map((x, i) => (
          <li key={x.title}>
            <button
              type="button"
              disabled={i > stage}
              aria-current={i === stage ? 'step' : undefined}
              className={`flex w-full flex-col items-center gap-0.5 rounded-2xl p-2 text-center transition ${
                i === stage ? 'bg-brand-600 text-white shadow-lg' : i < stage ? 'bg-emerald-100 text-emerald-900' : 'bg-brand-50 text-slate-400'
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
            <p className="font-display text-xl text-brand-900">
              ด่าน {stage + 1}: {st.title}
            </p>
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">{st.goal}</p>
          </div>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={stage} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
            {stage === 0 && <IngredientStage onMiss={miss} onDone={next} />}
            {stage === 1 && <RouteStage onMiss={miss} onDone={next} />}
            {stage === 2 && <TechStage onMiss={miss} onDone={next} />}
            {stage === 3 && (
              <PickStage
                question={question}
                choice={choice}
                onChoose={(i) => {
                  setChoice(i)
                  onGuess(riceGuessText(i, misses))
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
