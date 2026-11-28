import { useEffect, useState, type ReactNode } from 'react'
import { animate, AnimatePresence, motion } from 'framer-motion'
import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'

// ภาพเคลื่อนไหวประกอบเนื้อหาคาบ 3 (รถยนต์ไฟฟ้า) — เล่นเองวนไปเมื่ออยู่บนจอ ไม่มีปุ่มเล่น/หยุด
// แตะแท็บ/จุด = ไปฉากนั้นแล้วเล่นต่อ
//   ev-vs-gas      รถน้ำมันกับรถไฟฟ้าวิ่งคู่กัน: เสียง · ควัน · เติมพลังงาน · ตัวขับล้อ
//   ev-types       รถไฟฟ้า 4 ประเภท: มีถังน้ำมันไหม แบตใหญ่แค่ไหน เสียบปลั๊กได้ไหม ปล่อยอะไรออกมา
//   ev-powertrain  พลังงานไหล แบต → อินเวอร์เตอร์ → มอเตอร์ → ล้อ และไหลกลับตอนเบรก
//   ev-cost-race   ขับ 100 กม. แข่งกัน 3 คัน เหรียญค่าพลังงานนับขึ้นตามระยะทาง (ตัวเลขสมมุติ)

const STEP_MS = 3600

// กล่องคำอธิบายใหญ่อ่านง่าย (หน้าตาเดียวกับ AutoFlow)
export function Detail({ k, icon, title, children }: { k: string | number; icon: string; title: string; children: ReactNode }) {
  return (
    <div aria-live="polite" className="mt-4 min-h-28">
      <AnimatePresence mode="wait">
        <motion.div
          key={k}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-sky-100 sm:p-5"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-sky-50 text-4xl" aria-hidden>
            {icon}
          </span>
          <div className="min-w-0 text-base leading-relaxed sm:text-lg">
            <p className="mb-1 font-display text-xl text-brand-900">{title}</p>
            <div className="text-ink">{children}</div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export function Tabs({ items, active, onJump }: { items: { icon: string; label: string }[]; active: number; onJump: (i: number) => void }) {
  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {items.map((t, i) => (
        <button
          key={t.label}
          type="button"
          onClick={() => onJump(i)}
          aria-current={i === active ? 'step' : undefined}
          className={`tq-press inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 font-display text-sm transition ${
            i === active ? 'bg-action text-white shadow-action' : 'bg-white text-ink ring-1 ring-sky-200 hover:bg-sky-50'
          }`}
        >
          <span aria-hidden>{t.icon}</span> {t.label}
        </button>
      ))}
    </div>
  )
}

// ควันลอยขึ้นวนไปเรื่อย ๆ
function Puffs({ show, tone = 'smoke' }: { show: boolean; tone?: 'smoke' | 'water' }) {
  if (!show) return null
  return (
    <span className="pointer-events-none absolute -left-5 bottom-2 h-10 w-8" aria-hidden>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute bottom-0 left-2 text-xl"
          initial={{ opacity: 0, y: 0, x: 0, scale: 0.6 }}
          animate={{ opacity: [0, 0.9, 0], y: -26, x: -14, scale: 1.3 }}
          transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.5, ease: 'easeOut' }}
        >
          {tone === 'water' ? '💧' : '💨'}
        </motion.span>
      ))}
    </span>
  )
}

// ---------- 1) รถน้ำมันกับรถไฟฟ้า ----------
const VS = [
  { icon: '🔊', label: 'เสียง', gas: 'บรื้น ๆ ดังจากเครื่องยนต์', ev: 'เงียบมาก ได้ยินแค่เสียงยาง', why: 'เครื่องยนต์ **จุดระเบิดน้ำมัน** ในกระบอกสูบตลอดเวลาจึงดัง ส่วนมอเตอร์หมุนด้วย **แรงแม่เหล็ก** จึงเงียบ' },
  { icon: '💨', label: 'ควัน', gas: 'มีไอเสียออกจากท่อ', ev: 'ไม่มีท่อไอเสียเลย', why: 'การ **เผาไหม้น้ำมัน** ทำให้เกิดไอเสียและฝุ่น รถไฟฟ้าไม่เผาอะไรเลย จึงไม่มีควันบนถนน' },
  { icon: '⛽', label: 'เติมพลังงาน', gas: 'เติมน้ำมันไม่กี่นาที', ev: 'เสียบสายชาร์จไฟ', why: 'รถน้ำมันเก็บพลังงานใน **ถังน้ำมัน** รถไฟฟ้าเก็บใน **แบตเตอรี่** จึงต้องชาร์จไฟแทน' },
  { icon: '⚙️', label: 'ตัวขับล้อ', gas: 'เครื่องยนต์ + เกียร์', ev: 'มอเตอร์ไฟฟ้า', why: 'มอเตอร์มีชิ้นส่วนขยับน้อยกว่าเครื่องยนต์มาก จึง **ออกตัวนุ่ม** และ **บำรุงรักษาน้อยกว่า**' },
]

function Lane({ car, label, tag, children, slow }: { car: string; label: string; tag: string; children?: ReactNode; slow?: boolean }) {
  return (
    <div className="relative h-20 overflow-hidden rounded-2xl bg-slate-700">
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fde68a_0_22px,transparent_22px_42px)]" aria-hidden />
      <span className="absolute left-2 top-1.5 rounded-full bg-white/90 px-2 py-0.5 font-display text-xs text-ink">{label}</span>
      <motion.div
        className="absolute bottom-2"
        initial={{ left: '-15%' }}
        animate={{ left: '105%' }}
        transition={{ duration: slow ? 6 : 5, repeat: Infinity, ease: 'linear' }}
      >
        <div className="relative">
          <span className="inline-block -scale-x-100 text-4xl" aria-hidden>
            {car}
          </span>
          {children}
        </div>
      </motion.div>
      <span className="absolute bottom-1.5 right-2 max-w-[60%] truncate rounded-lg bg-black/45 px-2 py-0.5 text-right text-sm text-white">{tag}</span>
    </div>
  )
}

function EvVsGas() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(VS.length, STEP_MS)
  const s = VS[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="รถน้ำมันกับรถไฟฟ้า วิ่งคู่กันต่างกันตรงไหน" live={inView}>
        <Tabs items={VS} active={active} onJump={jump} />
        <div className="grid gap-2">
          <Lane car="🚗" label="⛽ รถน้ำมัน" tag={s.gas}>
            <Puffs show={active === 1} />
            {active === 0 && (
              <motion.span className="absolute -top-5 left-2 font-display text-sm text-amber-300" animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 0.5, repeat: Infinity }} aria-hidden>
                บรื้น!
              </motion.span>
            )}
            {active === 2 && <span className="absolute -top-6 left-3 text-xl" aria-hidden>⛽</span>}
            {active === 3 && (
              <motion.span className="absolute -top-6 left-3 text-xl" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} aria-hidden>
                ⚙️
              </motion.span>
            )}
          </Lane>
          <Lane car="🚙" label="🔌 รถไฟฟ้า" tag={s.ev}>
            {active === 0 && <span className="absolute -top-5 left-2 font-display text-sm text-sky-200" aria-hidden>…ชู่ว</span>}
            {active === 1 && <span className="absolute -top-6 left-3 text-xl" aria-hidden>🍃</span>}
            {active === 2 && (
              <motion.span className="absolute -top-6 left-3 text-xl" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1, repeat: Infinity }} aria-hidden>
                🔌
              </motion.span>
            )}
            {active === 3 && (
              <motion.span className="absolute -top-6 left-3 text-xl" animate={{ rotate: 360 }} transition={{ duration: 0.6, repeat: Infinity, ease: 'linear' }} aria-hidden>
                🧲
              </motion.span>
            )}
          </Lane>
        </div>
        <Detail k={active} icon={s.icon} title={`ต่างกันที่ ${s.label}`}>
          <Md text={s.why} />
        </Detail>
        <AutoTimeline n={VS.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => VS[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ตัวหนาแบบ **…** อย่างง่าย (ข้อความในไฟล์นี้เขียนเอง ไม่ใช่ข้อมูลจากผู้ใช้)
export function Md({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') ? (
          <b key={i} className="text-brand-900">
            {part.slice(2, -2)}
          </b>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

// ---------- 2) รถไฟฟ้า 4 ประเภท ----------
const TYPES = [
  { icon: '⛽🔋', label: 'HEV', name: 'HEV ไฮบริด', fuel: true, batt: 1, plug: false, emit: 'smoke' as const, md: 'มี **เครื่องยนต์ + มอเตอร์** แบตก้อนเล็ก ชาร์จเองจากเครื่องยนต์และตอนเบรก **เสียบปลั๊กไม่ได้** ยังมีไอเสียแต่น้อยลง' },
  { icon: '🔌⛽', label: 'PHEV', name: 'PHEV ปลั๊กอินไฮบริด', fuel: true, batt: 2, plug: true, emit: 'some' as const, md: 'แบต **ใหญ่ขึ้น** และ **เสียบชาร์จได้** ขับในเมืองด้วยไฟล้วน ๆ เดินทางไกลค่อยใช้เครื่องยนต์' },
  { icon: '🔋', label: 'BEV', name: 'BEV ไฟฟ้าล้วน', fuel: false, batt: 3, plug: true, emit: 'none' as const, md: 'มีแค่ **แบตเตอรี่ก้อนใหญ่ + มอเตอร์** ไม่มีถังน้ำมันเลย ต้องชาร์จอย่างเดียว **ไม่มีไอเสีย**' },
  { icon: '💧', label: 'FCEV', name: 'FCEV เซลล์เชื้อเพลิง', fuel: false, batt: 1, plug: false, emit: 'water' as const, md: 'เติม **ไฮโดรเจน** แล้วเซลล์เชื้อเพลิงผลิตไฟในรถ ปล่อยออกมาแค่ **ไอน้ำ** แต่สถานีเติมยังหายาก' },
]

function Part({ on, icon, label, children }: { on: boolean; icon: string; label: string; children?: ReactNode }) {
  return (
    <motion.div
      animate={{ opacity: on ? 1 : 0.35, scale: on ? 1 : 0.94 }}
      transition={{ duration: 0.35 }}
      className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center ${on ? 'bg-white shadow-sm ring-2 ring-sky-200' : 'bg-slate-100 grayscale'}`}
    >
      <span className="text-3xl" aria-hidden>
        {icon}
      </span>
      <span className="font-display text-sm text-ink">{label}</span>
      {children}
      <span className={`text-xs font-semibold ${on ? 'text-emerald-700' : 'text-slate-400'}`}>{on ? 'มี ✓' : 'ไม่มี'}</span>
    </motion.div>
  )
}

function EvTypes() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(TYPES.length, STEP_MS + 400)
  const t = TYPES[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="เปิดดูข้างในรถไฟฟ้า 4 ประเภท" live={inView}>
        <Tabs items={TYPES} active={active} onJump={jump} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Part on={t.fuel} icon="⛽" label="ถังน้ำมัน" />
          <Part on={t.batt > 0} icon="🔋" label="แบตเตอรี่">
            <span className="h-2 w-16 overflow-hidden rounded-full bg-slate-200" aria-label={`ขนาดแบต ${['', 'เล็ก', 'กลาง', 'ใหญ่'][t.batt]}`}>
              <motion.span className="block h-full rounded-full bg-mint-400" animate={{ width: `${(t.batt / 3) * 100}%` }} transition={{ duration: 0.6 }} />
            </span>
          </Part>
          <Part on={t.plug} icon="🔌" label="เสียบชาร์จ" />
          <Part on={t.label === 'FCEV'} icon="💧" label="ถังไฮโดรเจน" />
        </div>
        <div className="relative mt-3 flex h-16 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-r from-sky-100 to-sky-50">
          <motion.span key={active} className="relative text-5xl" initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }}>
            <span className="inline-block -scale-x-100" aria-hidden>
              🚙
            </span>
            <Puffs show={t.emit === 'smoke' || t.emit === 'some'} />
            <Puffs show={t.emit === 'water'} tone="water" />
          </motion.span>
          <span className="absolute right-3 rounded-full bg-white px-2 py-0.5 text-sm text-ink shadow-sm">
            ท่อไอเสีย: {t.emit === 'smoke' ? 'มีไอเสีย (น้อยลง)' : t.emit === 'some' ? 'มีเมื่อใช้เครื่องยนต์' : t.emit === 'water' ? 'ไอน้ำ' : 'ไม่มี'}
          </span>
        </div>
        <Detail k={active} icon={t.icon} title={t.name}>
          <Md text={t.md} />
        </Detail>
        <AutoTimeline n={TYPES.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => TYPES[i]?.name ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 3) พลังงานไหลในรถไฟฟ้า ----------
const PHASES = [
  { icon: '🚗', label: 'ขับไปข้างหน้า', dir: 1, speed: 1.6, batt: [80, 74], color: 'bg-sky-400', md: 'แบตจ่ายไฟ **กระแสตรง (DC)** → อินเวอร์เตอร์แปลงเป็น **กระแสสลับ (AC)** → มอเตอร์เปลี่ยนเป็น **พลังงานกล** หมุนล้อ' },
  { icon: '⚡', label: 'เร่งแซง', dir: 1, speed: 0.8, batt: [74, 66], color: 'bg-action', md: 'เหยียบคันเร่งมาก ไฟไหลแรงขึ้น มอเตอร์หมุนเร็วขึ้น **แบตลดเร็วขึ้น** ด้วย' },
  { icon: '🦶', label: 'เบรกคืนพลังงาน', dir: -1, speed: 1.4, batt: [66, 70], color: 'bg-mint-400', md: 'ยกเท้า/เบรก ล้อที่ยังหมุนไป **หมุนมอเตอร์** มอเตอร์จึงกลายเป็น **เครื่องกำเนิดไฟฟ้า** ส่งไฟ **กลับเข้าแบต**' },
  { icon: '🔌', label: 'จอดชาร์จ', dir: -1, speed: 1.2, batt: [70, 90], color: 'bg-amber-400', md: 'เสียบสายชาร์จ ไฟจากบ้านหรือสถานีชาร์จไหลเข้า **แบตเตอรี่** เก็บไว้เป็น **พลังงานเคมี**' },
]
const PARTS = [
  { icon: '🔋', label: 'แบตเตอรี่' },
  { icon: '🔁', label: 'อินเวอร์เตอร์' },
  { icon: '🧲', label: 'มอเตอร์' },
  { icon: '🛞', label: 'ล้อ' },
]

function FlowDots({ dir, speed, color }: { dir: number; speed: number; color: string }) {
  return (
    <span className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-sky-100" aria-hidden>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={`${dir}-${speed}-${i}`}
          className={`absolute top-0 size-2 rounded-full ${color}`}
          initial={{ left: dir > 0 ? '-10%' : '105%' }}
          animate={{ left: dir > 0 ? '105%' : '-10%' }}
          transition={{ duration: speed, repeat: Infinity, ease: 'linear', delay: (i * speed) / 3 }}
        />
      ))}
    </span>
  )
}

function EvPowertrain() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(PHASES.length, STEP_MS + 400)
  const p = PHASES[active]!
  const charging = active === 3
  const wheelSpin = active < 3
  return (
    <div ref={ref}>
      <AutoFrame badge="⚡ พลังงานไหล" title="ไฟเดินทางจากแบตไปถึงล้อ แล้วไหลกลับได้ด้วย" live={inView}>
        <Tabs items={PHASES} active={active} onJump={jump} />
        <div className="rounded-2xl bg-gradient-to-b from-white to-sky-50 p-3 ring-1 ring-sky-100">
          <div className="flex items-center">
            {charging && (
              <>
                <motion.span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-100 text-2xl" animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 0.9, repeat: Infinity }} aria-hidden>
                  🔌
                </motion.span>
                <span className="relative mx-1 h-6 w-6 shrink-0 sm:w-10">
                  <FlowDots dir={1} speed={0.9} color="bg-amber-400" />
                </span>
              </>
            )}
            {PARTS.map((part, i) => (
              <div key={part.label} className="flex min-w-0 flex-1 items-center">
                <div className="flex min-w-0 flex-col items-center gap-1">
                  <motion.span
                    className="grid size-12 place-items-center rounded-2xl bg-white text-2xl shadow-sm ring-2 ring-sky-200 sm:size-14 sm:text-3xl"
                    animate={i === 3 && wheelSpin ? { rotate: p.dir > 0 ? 360 : -360 } : i === 2 && !charging ? { rotate: [0, 8, -8, 0] } : { rotate: 0 }}
                    transition={i === 3 && wheelSpin ? { duration: p.speed, repeat: Infinity, ease: 'linear' } : { duration: 0.4, repeat: i === 2 && !charging ? Infinity : 0 }}
                    aria-hidden
                  >
                    {part.icon}
                  </motion.span>
                  <span className="truncate font-display text-xs text-ink sm:text-sm">{part.label}</span>
                </div>
                {i < PARTS.length - 1 && (
                  <span className={`relative mx-1 h-6 flex-1 ${charging ? 'opacity-20' : ''}`}>{!charging && <FlowDots dir={p.dir} speed={p.speed} color={p.color} />}</span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="font-display text-sm text-ink">🔋 แบต</span>
            <span className="h-4 flex-1 overflow-hidden rounded-full bg-slate-200">
              <motion.span
                key={active}
                className={`block h-full rounded-full ${p.batt[1]! >= p.batt[0]! ? 'bg-mint-400' : 'bg-sky-400'}`}
                initial={{ width: `${p.batt[0]}%` }}
                animate={{ width: `${p.batt[1]}%` }}
                transition={{ duration: STEP_MS / 1000, ease: 'linear' }}
              />
            </span>
            <span className={`font-display text-sm ${p.batt[1]! >= p.batt[0]! ? 'text-emerald-700' : 'text-sky-700'}`}>{p.batt[1]! >= p.batt[0]! ? '▲ เพิ่ม' : '▼ ลด'}</span>
          </div>
        </div>
        <Detail k={active} icon={p.icon} title={p.label}>
          <Md text={p.md} />
        </Detail>
        <AutoTimeline n={PHASES.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => PHASES[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 4) แข่งค่าพลังงาน 100 กม. ----------
const RACERS = [
  { car: '🚙', name: 'รถไฟฟ้า BEV', cost: 75, how: '15 kWh × 5 บาท', tone: 'bg-mint-400' },
  { car: '🚕', name: 'ไฮบริด HEV', cost: 152, how: '4 ลิตร × 38 บาท', tone: 'bg-amber-400' },
  { car: '🚗', name: 'รถน้ำมัน', cost: 253, how: '6.7 ลิตร × 38 บาท', tone: 'bg-rose-400' },
]
const RACE_MS = 5200

function raceCost(cost: number, progress: number) {
  return Math.round(cost * Math.min(1, Math.max(0, progress)))
}

function EvCostRace() {
  // ฉาก 0 = กำลังวิ่ง (เหรียญนับขึ้น) · ฉาก 1 = ถึงเส้นชัย สรุปผล
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(2, RACE_MS, 4200)
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    if (active === 1) {
      setProgress(1)
      return
    }
    if (!inView) return
    setProgress(0)
    const c = animate(0, 1, { duration: RACE_MS / 1000 - 0.3, ease: 'linear', onUpdate: setProgress })
    return () => c.stop()
  }, [active, inView, tick])
  const km = Math.round(progress * 100)
  return (
    <div ref={ref}>
      <AutoFrame badge="🏁 แข่งค่าพลังงาน" title="ขับ 100 กม. เท่ากัน ใครจ่ายค่าพลังงานน้อยที่สุด" live={inView}>
        <div className="space-y-2">
          {RACERS.map((r) => (
            <div key={r.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <div className="relative h-14 overflow-hidden rounded-2xl bg-slate-700">
                <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fde68a_0_16px,transparent_16px_30px)]" aria-hidden />
                <span className="absolute inset-y-0 right-2 grid place-items-center text-xl" aria-hidden>
                  🏁
                </span>
                <span className="absolute left-2 top-1 rounded-full bg-white/90 px-2 text-xs font-display text-ink">{r.name}</span>
                <span className="absolute bottom-1 text-3xl" style={{ left: `calc(${progress * 82}% + 0.25rem)` }} aria-hidden>
                  <span className="inline-block -scale-x-100">{r.car}</span>
                </span>
              </div>
              <div className="w-24 text-right">
                <p className="font-display text-2xl tabular-nums text-ink">
                  🪙 {raceCost(r.cost, progress)}
                </p>
                <p className="text-xs text-slate-500">บาท</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-center font-display text-sm text-slate-600">ระยะทาง {km} / 100 กม.</p>
        <Detail k={active} icon={active === 0 ? '🛣️' : '🏆'} title={active === 0 ? 'กำลังวิ่ง… ดูเหรียญค่าพลังงาน' : 'ถึงเส้นชัย: รถไฟฟ้าจ่ายน้อยที่สุด'}>
          {active === 0 ? (
            <>ทุกคันวิ่งระยะเท่ากัน แต่ใช้พลังงานคนละแบบ เหรียญจึงนับขึ้นเร็วไม่เท่ากัน</>
          ) : (
            <ul className="space-y-0.5">
              {RACERS.map((r) => (
                <li key={r.name}>
                  {r.car} {r.name}: {r.how} ≈ <b className="text-brand-900">{r.cost} บาท</b>
                </li>
              ))}
              <li className="font-display text-emerald-700">รถไฟฟ้าประหยัดกว่ารถน้ำมัน ≈ {253 - 75} บาท ต่อ 100 กม.</li>
            </ul>
          )}
        </Detail>
        <p className="mt-2 text-sm text-slate-500">ตัวเลขสมมุติโดยประมาณ (ค่าไฟ 5 บาท/kWh น้ำมัน 38 บาท/ลิตร)</p>
        <AutoTimeline n={2} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => (i === 0 ? 'กำลังวิ่ง' : 'สรุปผล')} />
      </AutoFrame>
    </div>
  )
}

export const EV_WIDGETS = {
  'ev-vs-gas': EvVsGas,
  'ev-types': EvTypes,
  'ev-powertrain': EvPowertrain,
  'ev-cost-race': EvCostRace,
}
