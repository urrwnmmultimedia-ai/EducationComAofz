import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// กิจกรรมเปิดคาบ 5 (ม.5): จัดข้อมูลเพลงชุดเดียวกันลง 3 โมเดล ทีละด่าน
//   1 📋 ตาราง     แตะบัตรข้อมูล แล้วแตะช่องในตาราง (ชื่อเพลง / ศิลปิน)
//   2 🌲 ต้นไม้     วางอัลบั้มใต้ศิลปิน แล้ววางเพลงใต้อัลบั้มของมัน
//   3 🕸️ เครือข่าย  แตะเพลย์ลิสต์แล้วแตะเพลง เพื่อโยงเส้น (เพลงหนึ่งอยู่ได้หลายเพลย์ลิสต์)
//   4 🧭 เลือกแบบที่คิดว่าตอบคำถามได้ง่ายที่สุด (ไม่มีถูกผิด ท้ายคาบกลับมาเทียบ)
// วางผิด = บัตรสั่นแล้วกลับที่เดิม ไม่หักคะแนน นับไว้แค่ "ลองใหม่กี่ครั้ง"

export const MODEL_CHOICES = ['📋 แบบตาราง', '🌲 แบบต้นไม้', '🕸️ แบบเครือข่าย'] as const

// ---------- ข้อมูล ----------
export const TABLE_ROWS = [
  { code: 'S01', name: 'ฝนตก', artist: 'ฟ้าใส' },
  { code: 'S02', name: 'คลื่น', artist: 'ฟ้าใส' },
  { code: 'S03', name: 'ดาวเหนือ', artist: 'ปลายฟ้า' },
]
const TABLE_COLS = [
  { key: 'name', label: '🎵 ชื่อเพลง' },
  { key: 'artist', label: '🎤 ศิลปิน' },
] as const

export const TREE_ALBUMS = [
  { name: 'อัลบั้ม เมฆ', songs: ['ฝนตก', 'รุ้ง'] },
  { name: 'อัลบั้ม ทะเล', songs: ['คลื่น', 'ลมเย็น'] },
]

export const NET_PLAYLISTS = ['🏃 วิ่งตอนเช้า', '📚 อ่านหนังสือ', '🚗 เดินทาง']
export const NET_SONGS = ['ฝนตก', 'คลื่น', 'รุ้ง']
// [เพลย์ลิสต์, เพลง]
export const NET_LINKS: [number, number][] = [
  [1, 0],
  [2, 0],
  [0, 1],
  [2, 1],
  [1, 2],
]

export const STAGES = [
  { icon: '📋', title: 'จัดลงตาราง', goal: 'แตะบัตรข้อมูลด้านล่าง แล้วแตะช่องในตารางที่ใช่ ให้ครบทุกช่อง' },
  { icon: '🌲', title: 'จัดเป็นต้นไม้', goal: 'วางอัลบั้มใต้ศิลปินก่อน แล้ววางเพลงใต้อัลบั้มของมัน' },
  { icon: '🕸️', title: 'โยงเป็นเครือข่าย', goal: 'แตะเพลย์ลิสต์ แล้วแตะเพลงที่อยู่ในเพลย์ลิสต์นั้น โยงให้ครบทุกเส้น' },
  { icon: '🧭', title: 'แบบไหนดูง่ายสุด', goal: 'ดูทั้ง 3 แบบที่เราจัดเอง แล้วเลือกตามที่คิด ไม่มีถูกผิด' },
]

export type Chip = { id: string; text: string }

export const shake = { x: [0, -10, 10, -7, 7, 0], transition: { duration: 0.4 } }

export function chipCls(on: boolean) {
  return `min-h-11 rounded-2xl px-4 font-display text-base shadow-sm ring-2 transition ${
    on
      ? 'bg-xp-300 text-ink ring-xp-500 -translate-y-0.5 shadow-lg'
      : 'bg-white text-dq-900 ring-dq-200 hover:-translate-y-px hover:ring-dq-400 dark:bg-dq-900 dark:text-white dark:ring-dq-700'
  }`
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-dq-300 bg-amber-50 p-3 text-base leading-relaxed text-ink dark:border-dq-600 dark:bg-amber-950/30 dark:text-amber-50">
      {children}
    </div>
  )
}

export function Insight({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 ring-2 ring-mint-400 dark:bg-emerald-950/40"
    >
      <span className="text-3xl" aria-hidden>
        {icon}
      </span>
      <p className="text-base leading-relaxed text-emerald-950 sm:text-lg dark:text-emerald-50">{children}</p>
    </motion.div>
  )
}

// บัตรที่ยังไม่ได้วาง
export function Tray({ chips, picked, onPick, wrong }: { chips: Chip[]; picked: string | null; onPick: (id: string) => void; wrong: string | null }) {
  if (!chips.length) return null
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-500 dark:text-dq-300">บัตรข้อมูล (แตะเพื่อหยิบ)</p>
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <motion.button
            key={c.id}
            type="button"
            layout
            animate={wrong === c.id ? shake : { x: 0 }}
            aria-pressed={picked === c.id}
            className={chipCls(picked === c.id)}
            onClick={() => onPick(c.id)}
          >
            {c.text}
          </motion.button>
        ))}
      </div>
    </div>
  )
}

export function useSlots(chips: Chip[]) {
  const [placed, setPlaced] = useState<Record<string, string>>({}) // slot → chip id
  const [picked, setPicked] = useState<string | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const used = new Set(Object.values(placed))
  const textOf = (id: string) => chips.find((c) => c.id === id)?.text ?? ''
  const tryPlace = (slot: string, ok: (text: string) => boolean, onMiss: () => void) => {
    if (!picked || placed[slot]) return
    if (ok(textOf(picked))) {
      setPlaced((p) => ({ ...p, [slot]: picked }))
      setPicked(null)
    } else {
      setWrong(picked)
      onMiss()
      setTimeout(() => setWrong(null), 450)
      setPicked(null)
    }
  }
  return {
    placed,
    picked,
    wrong,
    textOf,
    tray: chips.filter((c) => !used.has(c.id)),
    pick: (id: string) => setPicked((p) => (p === id ? null : id)),
    tryPlace,
  }
}

export function slotCls(filled: boolean, armed: boolean) {
  return `grid min-h-12 w-full place-items-center rounded-xl px-2 font-display text-base transition ${
    filled
      ? 'bg-emerald-100 text-emerald-950 ring-2 ring-mint-400 dark:bg-emerald-900/50 dark:text-emerald-50'
      : armed
        ? 'animate-pulse border-2 border-dashed border-xp-500 bg-xp-300/20 text-slate-500'
        : 'border-2 border-dashed border-dq-200 text-slate-400 dark:border-dq-700'
  }`
}

// ---------- ด่าน 1: ตาราง ----------
const TABLE_CHIPS: Chip[] = [
  { id: 't-a2', text: 'ฟ้าใส' },
  { id: 't-n3', text: 'ดาวเหนือ' },
  { id: 't-n1', text: 'ฝนตก' },
  { id: 't-a3', text: 'ปลายฟ้า' },
  { id: 't-n2', text: 'คลื่น' },
  { id: 't-a1', text: 'ฟ้าใส' },
]

function TableStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const s = useSlots(TABLE_CHIPS)
  const done = Object.keys(s.placed).length === TABLE_ROWS.length * TABLE_COLS.length
  return (
    <div className="space-y-4">
      <Note>
        🗒️ <b>โน้ตเพลงที่จดไว้:</b> S01 เพลง <b>ฝนตก</b> ของ <b>ฟ้าใส</b> · S02 เพลง <b>คลื่น</b> ของ <b>ฟ้าใส</b> · S03 เพลง <b>ดาวเหนือ</b> ของ{' '}
        <b>ปลายฟ้า</b>
      </Note>
      <div className="overflow-x-auto rounded-2xl ring-2 ring-dq-200 dark:ring-dq-700">
        <table className="w-full text-center">
          <thead className="bg-dq-100 font-display text-dq-900 dark:bg-dq-800 dark:text-white">
            <tr>
              <th className="p-2">🔑 รหัสเพลง</th>
              {TABLE_COLS.map((c) => (
                <th key={c.key} className="p-2">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TABLE_ROWS.map((r, i) => (
              <tr key={r.code} className="border-t-2 border-dq-100 dark:border-dq-800">
                <td className="p-2 font-display text-dq-700 dark:text-dq-200">{r.code}</td>
                {TABLE_COLS.map((c) => {
                  const slot = `${i}-${c.key}`
                  const chip = s.placed[slot]
                  return (
                    <td key={c.key} className="p-1.5">
                      <button
                        type="button"
                        aria-label={`${r.code} ${c.label}`}
                        className={slotCls(!!chip, !!s.picked && !chip)}
                        onClick={() => s.tryPlace(slot, (t) => t === r[c.key], onMiss)}
                      >
                        {chip ? s.textOf(chip) : '…'}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Tray chips={s.tray} picked={s.picked} onPick={s.pick} wrong={s.wrong} />
      {done && (
        <Insight icon="📋">
          <b>นี่คือโมเดลแบบตาราง</b> 1 แถว = 1 เพลง (ระเบียน) 1 คอลัมน์ = ข้อมูลเรื่องเดียว สังเกตว่า <b>ฟ้าใส ถูกเขียนซ้ำ 2 แถว</b> ในบทเรียนเราจะเห็นวิธีแยกตาราง แล้วเชื่อมด้วยรหัสแทน
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

export function NextBtn({ onClick, children = 'ด่านต่อไป →' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <span className="mt-3 block">
      <button
        type="button"
        className="min-h-11 rounded-2xl bg-action px-5 font-semibold text-white shadow-action hover:-translate-y-px hover:bg-brand-600"
        onClick={onClick}
      >
        {children}
      </button>
    </span>
  )
}

// ---------- ด่าน 2: ต้นไม้ ----------
const TREE_CHIPS: Chip[] = [
  { id: 'r-s1', text: 'คลื่น' },
  { id: 'r-a1', text: 'อัลบั้ม เมฆ' },
  { id: 'r-s2', text: 'รุ้ง' },
  { id: 'r-s3', text: 'ฝนตก' },
  { id: 'r-a2', text: 'อัลบั้ม ทะเล' },
  { id: 'r-s4', text: 'ลมเย็น' },
]

function TreeStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const s = useSlots(TREE_CHIPS)
  const albumAt = (i: number) => (s.placed[`a${i}`] ? s.textOf(s.placed[`a${i}`]!) : null)
  const done = Object.keys(s.placed).length === TREE_CHIPS.length
  const isAlbum = (t: string) => TREE_ALBUMS.some((a) => a.name === t)
  return (
    <div className="space-y-4">
      <Note>
        🗒️ <b>ข้อมูลศิลปินฟ้าใส:</b> <b>อัลบั้ม เมฆ</b> มีเพลง ฝนตก, รุ้ง · <b>อัลบั้ม ทะเล</b> มีเพลง คลื่น, ลมเย็น
      </Note>
      <div className="rounded-2xl bg-dq-50 p-3 dark:bg-dq-950">
        <div className="mx-auto w-fit rounded-2xl bg-db-600 px-5 py-2 font-display text-lg text-white shadow-lg">🎤 ฟ้าใส (ราก)</div>
        <div className="mx-auto h-4 w-0.5 bg-dq-300 dark:bg-dq-600" aria-hidden />
        <div className="grid grid-cols-2 gap-3">
          {TREE_ALBUMS.map((_, i) => {
            const album = albumAt(i)
            const songs = album ? TREE_ALBUMS.find((a) => a.name === album)!.songs : []
            return (
              <div key={i} className="space-y-2 rounded-2xl border-t-4 border-dq-300 pt-2 dark:border-dq-600">
                <button
                  type="button"
                  aria-label={`ช่องอัลบั้มที่ ${i + 1}`}
                  className={slotCls(!!album, !!s.picked && !album)}
                  onClick={() => s.tryPlace(`a${i}`, isAlbum, onMiss)}
                >
                  {album ? `💿 ${album}` : '💿 อัลบั้ม?'}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1].map((j) => {
                    const slot = `a${i}s${j}`
                    const chip = s.placed[slot]
                    return (
                      <button
                        key={j}
                        type="button"
                        disabled={!album}
                        aria-label={`เพลงใต้${album ?? 'อัลบั้มที่ ' + (i + 1)}`}
                        className={`${slotCls(!!chip, !!s.picked && !chip && !!album)} disabled:opacity-40`}
                        onClick={() => s.tryPlace(slot, (t) => songs.includes(t), onMiss)}
                      >
                        {chip ? `🎵 ${s.textOf(chip)}` : album ? '🎵 ?' : '🔒'}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <Tray chips={s.tray} picked={s.picked} onPick={s.pick} wrong={s.wrong} />
      {done && (
        <Insight icon="🌲">
          <b>นี่คือโมเดลแบบต้นไม้</b> เริ่มจาก <b>ราก</b> (ศิลปิน) แตกกิ่งเป็นอัลบั้ม แล้วเป็นเพลง เพลงแต่ละเพลงอยู่ใต้อัลบั้ม <b>ได้ที่เดียว</b> (ลูกมีพ่อแม่ตัวเดียว)
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 3: เครือข่าย ----------
const NY = [60, 150, 240]
const PX = 130
const SX = 470

function NetStage({ onMiss, onDone }: { onMiss: () => void; onDone: () => void }) {
  const [links, setLinks] = useState<string[]>([])
  const [from, setFrom] = useState<{ side: 'p' | 's'; i: number } | null>(null)
  const [bad, setBad] = useState<[number, number] | null>(null)
  const done = links.length === NET_LINKS.length
  const tap = (side: 'p' | 's', i: number) => {
    if (done) return
    if (!from || from.side === side) {
      setFrom(from && from.side === side && from.i === i ? null : { side, i })
      return
    }
    const p = side === 'p' ? i : from.i
    const sg = side === 's' ? i : from.i
    setFrom(null)
    const key = `${p}-${sg}`
    if (links.includes(key)) return
    if (NET_LINKS.some(([a, b]) => a === p && b === sg)) setLinks((l) => [...l, key])
    else {
      onMiss()
      setBad([p, sg])
      setTimeout(() => setBad(null), 700)
    }
  }
  const node = (side: 'p' | 's', i: number, text: string) => {
    const x = side === 'p' ? PX : SX
    const on = from?.side === side && from.i === i
    const deg = links.filter((k) => (side === 'p' ? k.startsWith(`${i}-`) : k.endsWith(`-${i}`))).length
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
        <rect
          x={x - 100}
          y={NY[i]! - 26}
          width={200}
          height={52}
          rx={18}
          strokeWidth={3}
          className={`transition-colors ${on ? 'fill-xp-300 stroke-xp-500' : side === 'p' ? 'fill-db-50 stroke-db-400 dark:fill-db-700/40' : 'fill-white stroke-dq-300 dark:fill-dq-900 dark:stroke-dq-600'}`}
        />
        <text x={x} y={NY[i]! + 7} textAnchor="middle" className={`font-display text-[20px] ${on ? 'fill-ink' : 'fill-dq-900 dark:fill-white'}`}>
          {side === 's' ? `🎵 ${text}` : text}
        </text>
        {deg > 1 && (
          <text x={side === 'p' ? x - 112 : x + 112} y={NY[i]! + 6} textAnchor="middle" className="fill-coral-500 font-display text-[16px]">
            ×{deg}
          </text>
        )}
      </g>
    )
  }
  return (
    <div className="space-y-4">
      <Note>
        🗒️ <b>เพลย์ลิสต์ของฉัน:</b> ฝนตก อยู่ใน <b>อ่านหนังสือ</b> และ <b>เดินทาง</b> · คลื่น อยู่ใน <b>วิ่งตอนเช้า</b> และ <b>เดินทาง</b> · รุ้ง อยู่ใน <b>อ่านหนังสือ</b>
      </Note>
      <div className="rounded-2xl bg-dq-50 p-2 dark:bg-dq-950">
        <svg viewBox="0 0 600 300" className="block h-auto w-full select-none" role="group" aria-label="แตะเพลย์ลิสต์แล้วแตะเพลงเพื่อโยงเส้น">
          {links.map((k) => {
            const [p, sg] = k.split('-').map(Number) as [number, number]
            return (
              <motion.line
                key={k}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45 }}
                x1={PX + 100}
                y1={NY[p]}
                x2={SX - 100}
                y2={NY[sg]}
                strokeWidth={4}
                strokeLinecap="round"
                className="stroke-mint-500"
              />
            )
          })}
          {bad && (
            <line x1={PX + 100} y1={NY[bad[0]]} x2={SX - 100} y2={NY[bad[1]]} strokeWidth={4} strokeDasharray="8 8" className="stroke-coral-400" />
          )}
          {NET_PLAYLISTS.map((t, i) => node('p', i, t))}
          {NET_SONGS.map((t, i) => node('s', i, t))}
        </svg>
      </div>
      <p className="text-center font-display text-lg text-dq-900 dark:text-white">
        โยงแล้ว {links.length}/{NET_LINKS.length} เส้น{bad ? ' · ❌ เพลงนี้ไม่อยู่ในเพลย์ลิสต์นั้น ดูโน้ตอีกที' : ''}
      </p>
      {done && (
        <Insight icon="🕸️">
          <b>นี่คือโมเดลแบบเครือข่าย</b> เพลง <b>ฝนตก</b> โยงกับ 2 เพลย์ลิสต์ และเพลย์ลิสต์ <b>เดินทาง</b> ก็มีหลายเพลง เป็น <b>หลายต่อหลาย</b> ซึ่งต้นไม้ทำไม่ได้ เพราะลูกมีพ่อแม่ได้ตัวเดียว
          <NextBtn onClick={onDone} />
        </Insight>
      )}
    </div>
  )
}

// ---------- ด่าน 4: เลือก ----------
function PickStage({ question, choice, onChoose }: { question: string; choice: number | null; onChoose: (i: number) => void }) {
  const minis = [
    { icon: '📋', label: 'ตาราง', md: 'แถว = เพลง · คอลัมน์ = ชื่อเพลง / ศิลปิน' },
    { icon: '🌲', label: 'ต้นไม้', md: 'ศิลปิน → อัลบั้ม → เพลง (อยู่ได้ที่เดียว)' },
    { icon: '🕸️', label: 'เครือข่าย', md: 'เพลย์ลิสต์ ↔ เพลง โยงได้หลายเส้น' },
  ]
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {minis.map((m, i) => (
          <motion.div
            key={m.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.15 }}
            className="tq-raised p-3 text-center"
          >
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
        {MODEL_CHOICES.map((c, i) => (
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
      {choice !== null && (
        <p className="text-center text-base text-slate-600 dark:text-dq-300">บันทึกคำตอบไว้แล้ว ท้ายคาบเราจะกลับมาเทียบกันว่ายังคิดเหมือนเดิมไหม</p>
      )}
    </div>
  )
}

// ---------- ทั้งกิจกรรม ----------
export function guessText(choice: number, misses: number) {
  const name = MODEL_CHOICES[choice]!.replace(/^\S+\s/, '')
  return `ก่อนเรียน ฉันเลือก${name} (จัดข้อมูลเพลงครบทั้ง 3 โมเดล ลองใหม่ ${misses} ครั้ง)`
}

export function ModelSortWarmup({
  question,
  footer,
}: {
  question: string
  footer: (r: { choice: number | null; misses: number; stage: number }) => ReactNode
}) {
  const [stage, setStage] = useState(0)
  const [misses, setMisses] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const miss = () => setMisses((m) => m + 1)
  const next = () => setStage((s) => Math.min(s + 1, STAGES.length - 1))
  const st = STAGES[stage]!
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-4 gap-2" aria-label="ด่านของกิจกรรม">
        {STAGES.map((x, i) => (
          <li key={x.title}>
            <button
              type="button"
              disabled={i > stage}
              aria-current={i === stage ? 'step' : undefined}
              className={`flex w-full flex-col items-center gap-0.5 rounded-2xl p-2 text-center transition ${
                i === stage
                  ? 'bg-db-600 text-white shadow-lg'
                  : i < stage
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100'
                    : 'bg-dq-50 text-slate-400 dark:bg-dq-950'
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
            {stage === 0 && <TableStage onMiss={miss} onDone={next} />}
            {stage === 1 && <TreeStage onMiss={miss} onDone={next} />}
            {stage === 2 && <NetStage onMiss={miss} onDone={next} />}
            {stage === 3 && <PickStage question={question} choice={choice} onChoose={setChoice} />}
          </motion.div>
        </AnimatePresence>
      </div>
      {footer({ choice, misses, stage })}
    </div>
  )
}
