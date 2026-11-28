import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle, useAutoStart } from '@/lib/useAutoPlay'
import { Detail, Md, Tabs } from './EvAnimations'

// สื่อประกอบเนื้อหาคาบ 4 (การจัดการโลจิสติกส์)
// ภาพเคลื่อนไหวเล่นเองวนไปเมื่ออยู่บนจอ ไม่มีปุ่มเล่น/หยุด · แตะแท็บ/จุด = ไปฉากนั้นแล้วเล่นต่อ
//   parcel-journey   พัสดุ 1 กล่องเดินทาง 6 จุด พร้อมป้าย "ข้อมูล" ที่เปลี่ยนไปทุกขั้น
//   transport-modes  ถนน ราง น้ำ อากาศ ท่อ: วิ่งเร็วไม่เท่ากัน ขนได้ไม่เท่ากัน ค่าส่งไม่เท่ากัน (ค่าประมาณ)
//   tracking-tech    Barcode (แสง) · QR (กล้อง) · RFID (คลื่นวิทยุ ทางด่วน) · GPS (ดาวเทียม แผนที่)
//   smart-warehouse  WMS → หุ่นยนต์ยกชั้นวาง → แพ็ก → สายพานคัดแยก → ห้องเย็น IoT
// เครื่องมือให้ลองเอง (สาธิตให้ดูเองครั้งแรกเมื่อเลื่อนมาเห็น):
//   barcode-check    คิดเลขตรวจสอบ EAN-13 ทีละขั้น + วาดบาร์โค้ดจริง + จำลองสแกนผิด 1 หลัก
//   route-planner    แตะบ้านเรียงลำดับ รถวิ่งตามเส้นทาง รวมระยะทาง เก็บสถิติเส้นทางที่ลองแล้ว

const STEP_MS = 3600

// ---------- 1) พัสดุเดินทาง ----------
const JOURNEY = [
  { icon: '🛒', label: 'สั่งซื้อ', data: ['📄 คำสั่งซื้อ: เสื้อยืด ไซซ์ M', '💸 เงิน: จ่ายแล้ว', '📍 ที่อยู่ + เบอร์ผู้รับ'], md: 'กดสั่งและจ่ายเงิน ระบบส่ง **คำสั่งซื้อ** ไปยังคลังสินค้าทันที ตอนนี้ **เงิน** และ **ข้อมูล** เริ่มเคลื่อนที่ก่อนสินค้า' },
  { icon: '🏬', label: 'คลังสินค้า', data: ['🏷️ ใบปะหน้า + บาร์โค้ดเลขพัสดุ', '📦 สถานะ: กำลังแพ็ก'], md: 'พนักงานหรือหุ่นยนต์ **หยิบเสื้อจากชั้นวาง** แพ็กกล่อง พิมพ์ **ใบปะหน้าที่มีบาร์โค้ด** เลขพัสดุนี้จะติดไปกับกล่องตลอดทาง' },
  { icon: '🔀', label: 'คัดแยก', data: ['▮▯▮ สแกนบาร์โค้ด', '🗺️ ปลายทาง: ศูนย์ใกล้บ้านผู้รับ'], md: 'สายพานพากล่องผ่าน **เครื่องสแกน** ระบบอ่านปลายทางแล้ว **ผลักกล่องลงช่อง** ของศูนย์ที่ใกล้บ้านเรา' },
  { icon: '🚚', label: 'ขนส่ง', data: ['🛰️ GPS: ตำแหน่งรถสด ๆ', '🚚 สถานะ: ออกจากศูนย์คัดแยก'], md: 'รถบรรทุก **วิ่งข้ามคืน** ไปศูนย์กระจายสินค้าใกล้บ้าน ระบบรู้ตำแหน่งรถด้วย **GPS** เราจึงดูในแอปได้ว่าของอยู่ไหน' },
  { icon: '🛵', label: 'ไมล์สุดท้าย', data: ['📱 แจ้งเตือน: กำลังนำส่ง', '⏰ คาดว่าถึงใน 30 นาที'], md: 'ไรเดอร์รับกล่องจากศูนย์ แวะส่ง **ทีละบ้าน** ช่วงนี้สั้นที่สุดแต่ **ยากและแพงต่อชิ้นที่สุด**' },
  { icon: '🏠', label: 'ผู้รับ', data: ['📸 รูปถ่ายหลักฐานการส่ง', '✅ สถานะ: ส่งสำเร็จ + เวลา'], md: 'ผู้รับได้ของ ระบบ **สแกนยืนยันและถ่ายรูป** เป็นหลักฐาน ข้อมูลทั้งหมดตลอดทางทำให้ของถึง **ถูกคน ถูกที่ ถูกเวลา**' },
]

function ParcelJourney() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(JOURNEY.length, STEP_MS)
  const s = JOURNEY[active]!
  const pct = (active / (JOURNEY.length - 1)) * 100
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ตามพัสดุ 1 กล่อง: สินค้า ข้อมูล และเงิน เดินทางไปด้วยกัน" live={inView}>
        <div className="rounded-2xl bg-gradient-to-b from-white to-sky-50 p-3 ring-1 ring-sky-100">
          <div className="relative pt-10">
            {/* เส้นทาง (จากกลางช่องแรกถึงกลางช่องสุดท้าย) + ส่วนที่เดินทางแล้ว */}
            <div className="absolute left-[8.33%] right-[8.33%] top-[3.85rem] h-1.5 rounded-full bg-sky-100 sm:top-[4rem]" aria-hidden>
              <motion.div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-action" animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: 'easeInOut' }} />
            </div>
            <motion.span
              className="absolute top-0 -ml-4 text-3xl"
              style={{ left: '8.33%' }}
              animate={{ left: `${8.33 + active * 16.67}%`, y: [0, -6, 0] }}
              transition={{ left: { duration: 0.9, ease: 'easeInOut' }, y: { duration: 0.6, repeat: Infinity } }}
              aria-hidden
            >
              📦
            </motion.span>
            <ol className="relative grid grid-cols-6 gap-1">
              {JOURNEY.map((st, i) => (
                <li key={st.label} className="flex flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => jump(i)}
                    aria-label={`ไปที่ ${st.label}`}
                    aria-current={i === active ? 'step' : undefined}
                    className={`grid size-11 place-items-center rounded-2xl text-2xl transition sm:size-12 ${
                      i === active ? 'scale-110 bg-white shadow-md ring-2 ring-action' : i < active ? 'bg-white ring-2 ring-sky-300' : 'bg-slate-100 opacity-60'
                    }`}
                  >
                    <span aria-hidden>{st.icon}</span>
                  </button>
                  <span className="text-center font-display text-[11px] leading-tight text-ink sm:text-xs">{st.label}</span>
                </li>
              ))}
            </ol>
          </div>
          {/* ป้ายข้อมูลที่เดินทางไปกับกล่อง */}
          <div className="mt-3 flex min-h-9 flex-wrap justify-center gap-1.5" aria-live="polite">
            <AnimatePresence mode="popLayout">
              {s.data.map((d, i) => (
                <motion.span
                  key={`${active}-${d}`}
                  initial={{ opacity: 0, y: 8, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: 0.25 + i * 0.25 }}
                  className="rounded-full bg-amber-50 px-3 py-1 text-sm text-ink ring-1 ring-amber-200"
                >
                  {d}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
        </div>
        <Detail k={active} icon={s.icon} title={`ขั้นที่ ${active + 1}: ${s.label}`}>
          <Md text={s.md} />
        </Detail>
        <AutoTimeline n={JOURNEY.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => JOURNEY[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 2) รูปแบบการขนส่ง ----------
// คะแนน 1–5 เป็นค่าเปรียบเทียบโดยประมาณ ไม่ใช่ค่าจริง
const MODES = [
  { icon: '🚚', label: 'ถนน', vehicle: '🚚', scene: 'road', speed: 3, load: 2, cost: 3, ride: 3.2, md: '**ยืดหยุ่นที่สุด** ไปถึงหน้าบ้านได้ เหมาะกับระยะใกล้-กลาง แต่ถ้าไกลมาก **ต้นทุนต่อตันสูง** และเจอรถติด' },
  { icon: '🚆', label: 'ราง', vehicle: '🚆', scene: 'rail', speed: 3, load: 4, cost: 2, ride: 3.4, md: 'ขนได้ **ครั้งละมาก** และ **ประหยัดพลังงาน** แต่ต้องมีรางรถไฟ และต้องต่อรถไปปลายทางอีกทอด' },
  { icon: '🚢', label: 'น้ำ', vehicle: '🚢', scene: 'water', speed: 1, load: 5, cost: 1, ride: 6, md: '**ถูกที่สุดต่อตัน** ขนตู้คอนเทนเนอร์ได้หลายพันตู้ แต่ **ช้าที่สุด** เหมาะกับสินค้าที่ไม่เร่งรีบ' },
  { icon: '✈️', label: 'อากาศ', vehicle: '✈️', scene: 'air', speed: 5, load: 1, cost: 5, ride: 1.6, md: '**เร็วที่สุด** ข้ามประเทศได้ในไม่กี่ชั่วโมง แต่ **แพงที่สุด** ใช้กับของเบา มีค่า หรือด่วน เช่น ยา ผลไม้พรีเมียม' },
  { icon: '🛢️', label: 'ท่อ', vehicle: '🟠', scene: 'pipe', speed: 2, load: 4, cost: 1, ride: 2.4, md: 'ส่ง **ต่อเนื่องตลอดเวลา** ไม่ต้องใช้คนขับ แต่ใช้ได้กับ **ของเหลวและก๊าซ** เท่านั้น เช่น น้ำมัน ก๊าซธรรมชาติ' },
]
const SCENE_BG: Record<string, string> = {
  road: 'bg-slate-700',
  rail: 'bg-stone-300',
  water: 'bg-gradient-to-b from-sky-300 to-sky-600',
  air: 'bg-gradient-to-b from-sky-100 to-sky-300',
  pipe: 'bg-amber-50',
}

function Meter({ icon, label, value, tone }: { icon: string; label: string; value: number; tone: string }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-sky-100">
      <p className="font-display text-sm text-ink">
        <span aria-hidden>{icon}</span> {label}
      </p>
      <div className="mt-1 flex gap-1" role="img" aria-label={`${label} ${value} จาก 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.span key={n} className={`h-2.5 flex-1 rounded-full ${n <= value ? tone : 'bg-slate-200'}`} initial={false} animate={{ scaleY: n <= value ? 1 : 0.6 }} />
        ))}
      </div>
    </div>
  )
}

function TransportModes() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(MODES.length, STEP_MS + 400)
  const m = MODES[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ขนส่ง 5 แบบ วิ่งเร็วไม่เท่ากัน ขนได้ไม่เท่ากัน" live={inView}>
        <Tabs items={MODES} active={active} onJump={jump} />
        <div className={`relative h-24 overflow-hidden rounded-2xl ${SCENE_BG[m.scene]}`}>
          {m.scene === 'road' && <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fde68a_0_22px,transparent_22px_42px)]" aria-hidden />}
          {m.scene === 'rail' && (
            <div className="absolute inset-x-0 bottom-4 h-3 border-y-2 border-stone-600 bg-[repeating-linear-gradient(90deg,#78716c_0_4px,transparent_4px_18px)]" aria-hidden />
          )}
          {m.scene === 'water' && (
            <motion.div className="absolute inset-x-0 bottom-3 text-center text-sky-100" animate={{ x: [0, -12, 0] }} transition={{ duration: 2, repeat: Infinity }} aria-hidden>
              〰️〰️〰️〰️〰️〰️〰️〰️〰️〰️
            </motion.div>
          )}
          {m.scene === 'air' && (
            <span className="absolute right-6 top-2 text-2xl opacity-80" aria-hidden>
              ☁️
            </span>
          )}
          {m.scene === 'pipe' ? (
            <div className="absolute inset-x-3 top-1/2 h-8 -translate-y-1/2 overflow-hidden rounded-full bg-slate-400 ring-4 ring-slate-500" aria-hidden>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <motion.span
                  key={i}
                  className="absolute top-1.5 size-5 rounded-full bg-amber-400"
                  initial={{ left: '-8%' }}
                  animate={{ left: '104%' }}
                  transition={{ duration: m.ride, repeat: Infinity, ease: 'linear', delay: (i * m.ride) / 6 }}
                />
              ))}
            </div>
          ) : (
            <motion.span
              key={m.label}
              className={`absolute text-4xl ${m.scene === 'air' ? 'top-3' : 'bottom-4'}`}
              initial={{ left: '-14%' }}
              animate={{ left: '106%' }}
              transition={{ duration: m.ride, repeat: Infinity, ease: 'linear' }}
              aria-hidden
            >
              <span className={`inline-block ${m.scene === 'air' ? '' : '-scale-x-100'}`}>{m.vehicle}</span>
            </motion.span>
          )}
          <span className="absolute left-2 top-1.5 rounded-full bg-white/90 px-2 py-0.5 font-display text-xs text-ink">
            {m.icon} ทาง{m.label}
          </span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Meter icon="⚡" label="ความเร็ว" value={m.speed} tone="bg-sky-400" />
          <Meter icon="🏋️" label="ขนได้ครั้งละมาก" value={m.load} tone="bg-mint-400" />
          <Meter icon="💰" label="ค่าส่งต่อตัน" value={m.cost} tone="bg-amber-400" />
        </div>
        <Detail k={active} icon={m.icon} title={`ขนส่งทาง${m.label}`}>
          <Md text={m.md} />
        </Detail>
        <p className="mt-2 text-sm text-slate-500">แถบ 1–5 เป็นค่าเปรียบเทียบโดยประมาณ ไม่ใช่ตัวเลขจริง</p>
        <AutoTimeline n={MODES.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => `ทาง${MODES[i]?.label ?? ''}`} />
      </AutoFrame>
    </div>
  )
}

// ---------- 3) เทคโนโลยีติดตามสินค้า ----------
const TECH = [
  { icon: '▮▯▮', label: 'Barcode', title: 'Barcode: อ่านด้วยแสง', md: 'เครื่องสแกน **ส่องแสง** ไปที่แถบดำ-ขาว แถบดำดูดแสง แถบขาวสะท้อนแสง เครื่องแปลงเป็น **ตัวเลข** ต้องหันแถบเข้าหาเครื่องทีละชิ้น' },
  { icon: '🔳', label: 'QR Code', title: 'QR Code: อ่านด้วยกล้อง', md: 'ภาพสี่เหลี่ยม **2 มิติ** เก็บข้อมูลได้มากกว่าบาร์โค้ด (ตัวอักษร ลิงก์ เลขพัสดุ) **กล้องมือถือ** สแกนได้ทันที' },
  { icon: '📡', label: 'RFID', title: 'RFID: อ่านด้วยคลื่นวิทยุ', md: 'ป้ายในรถ **ส่งคลื่นวิทยุ** ให้เครื่องอ่านที่ด่าน **ไม่ต้องมองเห็นและไม่ต้องจอดรถ** ระบบตัดค่าผ่านทางอัตโนมัติ' },
  { icon: '🛰️', label: 'GPS', title: 'GPS: ใช้ดาวเทียมหาตำแหน่ง', md: 'เครื่องในรถหรือมือถือรับสัญญาณจาก **ดาวเทียมหลายดวง** แล้วคำนวณ **ตำแหน่ง** ส่งขึ้นแอป เราจึงเห็นไรเดอร์ขยับบนแผนที่' },
]
const BARS = [3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1]

function TechScene({ active }: { active: number }) {
  if (active === 0)
    return (
      <div className="relative mx-auto flex h-28 w-64 items-end justify-center gap-[3px] rounded-xl bg-white px-4 pb-6 pt-3 shadow-sm ring-1 ring-slate-200">
        {BARS.map((w, i) => (
          <span key={i} className="h-full bg-ink" style={{ width: w * 2 }} aria-hidden />
        ))}
        <span className="absolute bottom-1 font-mono text-xs tracking-widest text-ink">8 850123 456787</span>
        <motion.span
          className="absolute inset-x-2 h-0.5 bg-rose-500 shadow-[0_0_8px_2px_rgba(244,63,94,0.6)]"
          animate={{ top: ['12%', '70%', '12%'] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
      </div>
    )
  if (active === 1)
    return (
      <div className="flex items-center justify-center gap-5">
        <div className="grid size-24 grid-cols-6 gap-0.5 rounded-lg bg-white p-1.5 shadow-sm ring-1 ring-slate-200" aria-hidden>
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className={(i * 7 + (i % 5) * 3) % 3 === 0 || [0, 1, 6, 7, 4, 5, 10, 11, 24, 25, 30, 31].includes(i) ? 'bg-ink' : 'bg-white'} />
          ))}
        </div>
        <motion.div className="relative" animate={{ x: [-30, 0, 0, -30] }} transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.3, 0.8, 1] }} aria-hidden>
          <span className="text-6xl">📱</span>
          <motion.span className="absolute -right-2 -top-2 text-2xl" animate={{ scale: [0, 0, 1, 1, 0] }} transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.35, 0.45, 0.8, 1] }}>
            ✅
          </motion.span>
        </motion.div>
      </div>
    )
  if (active === 2)
    return (
      <div className="relative h-28 overflow-hidden rounded-2xl bg-slate-700">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fde68a_0_22px,transparent_22px_42px)]" aria-hidden />
        {/* ซุ้มด่านเก็บเงิน */}
        <div className="absolute inset-y-2 left-1/2 w-3 -translate-x-1/2 rounded bg-amber-300" aria-hidden />
        <span className="absolute left-1/2 top-1 -translate-x-1/2 rounded bg-amber-300 px-1.5 font-display text-xs text-ink">ด่าน</span>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-300"
            animate={{ scale: [0.3, 2.2], opacity: [0.9, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.5 }}
            aria-hidden
          />
        ))}
        <motion.span className="absolute bottom-2 text-4xl" animate={{ left: ['-12%', '106%'] }} transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }} aria-hidden>
          <span className="inline-block -scale-x-100">🚗</span>
        </motion.span>
        <motion.span
          className="absolute right-2 top-2 rounded-lg bg-white px-2 py-0.5 text-sm text-ink"
          animate={{ opacity: [0, 0, 1, 1, 0] }}
          transition={{ duration: 3.4, repeat: Infinity, times: [0, 0.5, 0.58, 0.9, 1] }}
        >
          📡 อ่านป้ายแล้ว · ตัดเงินอัตโนมัติ
        </motion.span>
      </div>
    )
  return (
    <div className="relative h-32 overflow-hidden rounded-2xl bg-[linear-gradient(#e0f2fe_1px,transparent_1px),linear-gradient(90deg,#e0f2fe_1px,transparent_1px)] bg-[size:24px_24px] bg-white ring-1 ring-sky-100">
      <span className="absolute left-3 top-1 text-3xl" aria-hidden>
        🛰️
      </span>
      <motion.span
        className="absolute left-10 top-8 h-0.5 w-24 origin-left bg-sky-400"
        style={{ rotate: 25 }}
        animate={{ opacity: [0.2, 1, 0.2] }}
        transition={{ duration: 1, repeat: Infinity }}
        aria-hidden
      />
      <span className="absolute bottom-3 right-4 text-3xl" aria-hidden>
        🏠
      </span>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d="M10 85 L40 85 L40 55 L70 55 L70 80 L88 80" fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <motion.span
        className="absolute -ml-3 -mt-4 text-2xl"
        animate={{ left: ['10%', '40%', '40%', '70%', '70%', '86%'], top: ['85%', '85%', '55%', '55%', '80%', '80%'] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
        aria-hidden
      >
        🛵
      </motion.span>
      <span className="absolute right-2 top-2 rounded-lg bg-white px-2 py-0.5 text-sm text-ink shadow-sm">📍 ไรเดอร์อยู่ห่าง 2 ซอย</span>
    </div>
  )
}

function TrackingTech() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(TECH.length, STEP_MS + 400)
  const t = TECH[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="เทคโนโลยี 4 อย่างที่ทำให้รู้ว่าของอยู่ไหน" live={inView}>
        <Tabs items={TECH} active={active} onJump={jump} />
        <AnimatePresence mode="wait">
          <motion.div key={active} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
            <TechScene active={active} />
          </motion.div>
        </AnimatePresence>
        <Detail k={active} icon={t.icon} title={t.title}>
          <Md text={t.md} />
        </Detail>
        <AutoTimeline n={TECH.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => TECH[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 4) คลังสินค้าอัจฉริยะ ----------
const WH = [
  { icon: '🖥️', label: 'WMS', title: 'WMS รู้ว่าของอยู่ตรงไหน', md: 'คำสั่งซื้อเข้ามา ระบบ **WMS** ค้นทันทีว่าเสื้อไซซ์ M อยู่ **ชั้นวาง B3** เหลือกี่ตัว และควรหยิบล็อตไหนก่อน' },
  { icon: '🤖', label: 'หุ่นยนต์', title: 'หุ่นยนต์ยกชั้นวางมาหาคน', md: '**หุ่นยนต์** วิ่งไปมุดใต้ชั้นวาง B3 แล้ว **ยกมาหาพนักงาน** แทนให้คนเดินหาของทั้งคลัง ประหยัดเวลาได้มาก' },
  { icon: '📦', label: 'แพ็ก', title: 'แพ็กกล่อง ติดบาร์โค้ด', md: 'พนักงานหยิบเสื้อใส่ **กล่องขนาดพอดี** พิมพ์ **ใบปะหน้าที่มีบาร์โค้ด** แล้ววางลงสายพาน' },
  { icon: '🔀', label: 'คัดแยก', title: 'สายพานคัดแยกอัตโนมัติ', md: 'เครื่อง **สแกนบาร์โค้ด** บนสายพาน แล้ว **ผลักกล่องลงช่อง** ตามภาคปลายทาง แยกได้หลายพันชิ้นต่อชั่วโมง' },
  { icon: '🧊', label: 'ห้องเย็น', title: 'ห้องเย็นติดเซนเซอร์ IoT', md: '**เซนเซอร์** วัดอุณหภูมิตลอดเวลา ถ้าร้อนเกินกำหนด ระบบ **ส่งแจ้งเตือน** ทันที ใช้กับอาหารทะเลและวัคซีน' },
]
const SHELVES = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3']
const CHUTES = ['เหนือ', 'อีสาน', 'ใต้']

function WarehouseScene({ active }: { active: number }) {
  if (active <= 1)
    return (
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="relative grid h-32 grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-2">
          {SHELVES.map((s) => {
            const target = s === 'B3'
            return (
              <motion.div
                key={s}
                className={`grid place-items-center rounded-lg font-display text-sm ${target ? 'bg-amber-200 text-ink ring-2 ring-amber-400' : 'bg-white text-slate-500'}`}
                animate={target ? (active === 0 ? { scale: [1, 1.08, 1] } : { x: [0, 0, -12], opacity: [1, 1, 0.5] }) : {}}
                transition={{ duration: 1.2, repeat: Infinity }}
              >
                🗄️ {s}
              </motion.div>
            )
          })}
          {active === 1 && (
            <motion.span
              className="absolute text-3xl"
              animate={{ left: ['4%', '70%', '70%', '4%'], top: ['70%', '70%', '55%', '55%'] }}
              transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.4, 0.55, 1], ease: 'easeInOut' }}
              aria-hidden
            >
              🤖
            </motion.span>
          )}
        </div>
        <div className="rounded-2xl bg-ink p-3 font-mono text-xs leading-relaxed text-mint-300 sm:w-48" aria-label="หน้าจอ WMS">
          <p>คำสั่งซื้อ #1024</p>
          <p>เสื้อยืด M × 1</p>
          <motion.p animate={{ opacity: [0, 1] }} transition={{ duration: 0.6, delay: 0.5 }}>
            → ชั้นวาง B3 (เหลือ 12)
          </motion.p>
          <p className="text-amber-300">{active === 0 ? 'กำลังค้นหา…' : '🤖 ส่งหุ่นยนต์ไปรับ'}</p>
        </div>
      </div>
    )
  if (active === 2)
    return (
      <div className="flex h-32 items-center justify-center gap-4 rounded-2xl bg-slate-100">
        <motion.span className="text-4xl" animate={{ x: [0, 40, 40], opacity: [1, 1, 0] }} transition={{ duration: 2.4, repeat: Infinity, times: [0, 0.5, 0.6] }} aria-hidden>
          👕
        </motion.span>
        <motion.span className="relative text-6xl" animate={{ scale: [1, 1, 1.1, 1] }} transition={{ duration: 2.4, repeat: Infinity, times: [0, 0.55, 0.7, 1] }} aria-hidden>
          📦
          <motion.span className="absolute -right-6 top-0 rounded bg-white px-1 text-xs text-ink shadow" animate={{ opacity: [0, 0, 1, 1] }} transition={{ duration: 2.4, repeat: Infinity, times: [0, 0.7, 0.8, 1] }}>
            🏷️ ▮▯▮
          </motion.span>
        </motion.span>
      </div>
    )
  if (active === 3)
    return (
      <div className="relative h-32 overflow-hidden rounded-2xl bg-slate-100">
        <div className="absolute inset-x-0 top-6 h-8 bg-[repeating-linear-gradient(90deg,#94a3b8_0_6px,#cbd5e1_6px_14px)]" aria-hidden />
        <span className="absolute left-1/3 top-1 text-sm" aria-hidden>
          🔦 สแกน
        </span>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute top-6 text-2xl"
            animate={{ left: ['-8%', `${22 + i * 28}%`, `${22 + i * 28}%`], top: ['1.5rem', '1.5rem', '5.5rem'] }}
            transition={{ duration: 3, repeat: Infinity, delay: i * 1, times: [0, 0.6, 1], ease: 'easeIn' }}
            aria-hidden
          >
            📦
          </motion.span>
        ))}
        <div className="absolute inset-x-0 bottom-1 grid grid-cols-3 gap-2 px-6">
          {CHUTES.map((c) => (
            <span key={c} className="rounded-lg bg-white py-1 text-center font-display text-xs text-ink ring-1 ring-slate-300">
              ช่อง{c}
            </span>
          ))}
        </div>
      </div>
    )
  return (
    <div className="flex h-32 items-center justify-center gap-6 rounded-2xl bg-sky-50">
      <span className="text-5xl" aria-hidden>
        🦐
      </span>
      <div className="relative h-24 w-6 overflow-hidden rounded-full bg-white ring-2 ring-slate-300" aria-hidden>
        <motion.span className="absolute inset-x-0 bottom-0 rounded-full" animate={{ height: ['30%', '30%', '75%', '75%', '30%'], backgroundColor: ['#38bdf8', '#38bdf8', '#f43f5e', '#f43f5e', '#38bdf8'] }} transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.3, 0.5, 0.85, 1] }} />
      </div>
      <motion.div className="rounded-xl bg-white px-3 py-2 text-sm text-ink shadow-sm ring-1 ring-rose-200" animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.45, 0.52, 0.85, 1] }}>
        🔔 ห้องเย็น 2 อุณหภูมิสูงเกินกำหนด!
      </motion.div>
    </div>
  )
}

function SmartWarehouse() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(WH.length, STEP_MS + 400)
  const w = WH[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="เดินชมคลังสินค้าอัจฉริยะ ตั้งแต่ระบบค้นของจนของออกจากคลัง" live={inView}>
        <Tabs items={WH} active={active} onJump={jump} />
        <AnimatePresence mode="wait">
          <motion.div key={active} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
            <WarehouseScene active={active} />
          </motion.div>
        </AnimatePresence>
        <Detail k={active} icon={w.icon} title={w.title}>
          <Md text={w.md} />
        </Detail>
        <AutoTimeline n={WH.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => WH[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- กรอบเครื่องมือให้ลองเอง (หน้าตาเดียวกับ ev-charge) ----------
function ToolFrame({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="tq-raised my-5 overflow-hidden">
      <div className="tq-banner px-4 py-3 text-white sm:px-5">
        <p className="font-display text-lg">🕹️ {title}</p>
        <p className="text-sm text-brand-100">{hint}</p>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}
const btn = 'tq-press rounded-xl px-3 py-2 font-display transition disabled:cursor-not-allowed disabled:opacity-50'

// ---------- 5) เลขตรวจสอบบาร์โค้ด EAN-13 ----------
// ค่าตัวอย่างต่างจากโจทย์ในกล่องลองคิดดู (885123456789) เพื่อไม่ให้เฉลยไปในตัว
const PRESETS = [
  { label: '🍜 บะหมี่กึ่งสำเร็จรูป', digits: '885012345678' },
  { label: '🥤 น้ำดื่ม', digits: '885246813579' },
  { label: '🇯🇵 ขนมญี่ปุ่น', digits: '490123456789' },
]

export function eanCheck(d12: string) {
  const ds = d12.split('').map(Number)
  const odd = ds.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0)
  const evenRaw = ds.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0)
  const even = evenRaw * 3
  const total = odd + even
  const check = (10 - (total % 10)) % 10
  return { odd, evenRaw, even, total, check }
}

const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111']
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100']
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

// 95 โมดูล (1 = แถบดำ) ตามมาตรฐาน EAN-13
export function eanBits(d13: string) {
  const d = d13.split('').map(Number)
  const parity = EAN_PARITY[d[0] ?? 0]!
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (parity[i - 1] === 'L' ? EAN_L : EAN_G)[d[i] ?? 0]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += EAN_R[d[i] ?? 0]
  return bits + '101'
}

function Barcode({ d13 }: { d13: string }) {
  const bits = eanBits(d13)
  const guard = (i: number) => i < 3 || (i >= 45 && i < 50) || i >= 92
  return (
    <svg viewBox="-9 0 113 60" className="mx-auto h-28 w-full max-w-sm rounded-xl bg-white" role="img" aria-label={`บาร์โค้ด ${d13}`}>
      {bits.split('').map((b, i) => (b === '1' ? <rect key={i} x={i} y={4} width={1} height={guard(i) ? 46 : 40} fill="#0f172a" /> : null))}
      <text x={-4} y={54} fontSize={7} fontFamily="monospace" fill="#0f172a">
        {d13[0]}
      </text>
      <text x={24} y={54} fontSize={7} fontFamily="monospace" fill="#0f172a" textAnchor="middle" letterSpacing={1.2}>
        {d13.slice(1, 7)}
      </text>
      <text x={71} y={54} fontSize={7} fontFamily="monospace" fill="#0f172a" textAnchor="middle" letterSpacing={1.2}>
        {d13.slice(7)}
      </text>
    </svg>
  )
}

function BarcodeCheck() {
  const [digits, setDigits] = useState(PRESETS[0]!.digits)
  const [stage, setStage] = useState(0) // 0 = ยังไม่เริ่ม · 1–4 = เผยทีละขั้น
  const [misread, setMisread] = useState(false)
  const [run, setRun] = useState(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const play = () => {
    timers.current.forEach(clearTimeout)
    setRun((r) => r + 1)
    setStage(0)
    timers.current = [1, 2, 3, 4].map((s) => setTimeout(() => setStage(s), s * 700))
  }
  const { ref } = useAutoStart<HTMLDivElement>(play)
  const full = /^\d{12}$/.test(digits)
  const r = full ? eanCheck(digits) : null
  const d13 = r ? digits + r.check : ''
  // จำลองเครื่องอ่านหลักที่ 6 ผิด (+1)
  const bad = d13 && misread ? d13.slice(0, 5) + ((Number(d13[5]) + 1) % 10) + d13.slice(6) : ''
  const badSum = bad ? eanCheck(bad.slice(0, 12)).total + Number(bad[12]) : 0
  return (
    <div ref={ref}>
      <ToolFrame title="คิดเลขตรวจสอบบาร์โค้ด" hint="เลือกสินค้าหรือพิมพ์ 12 หลักเอง แล้วดูเครื่องคิดเลขตรวจสอบทีละขั้น">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.digits}
              type="button"
              aria-pressed={digits === p.digits}
              onClick={() => {
                setDigits(p.digits)
                setMisread(false)
                play()
              }}
              className={`${btn} text-sm ${digits === p.digits ? 'bg-action text-white' : 'bg-white text-ink ring-1 ring-slate-200'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="mt-3 block">
          <span className="font-display text-ink">เลข 12 หลักแรก</span>
          <input
            value={digits}
            inputMode="numeric"
            maxLength={12}
            onChange={(e) => {
              setDigits(e.target.value.replace(/\D/g, '').slice(0, 12))
              setMisread(false)
              if (e.target.value.replace(/\D/g, '').length === 12) play()
            }}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xl tracking-[0.3em] text-ink"
            aria-describedby="ean-hint"
          />
        </label>
        {!full && (
          <p id="ean-hint" className="mt-1 text-sm text-amber-700">
            พิมพ์ให้ครบ 12 หลัก (ตอนนี้ {digits.length} หลัก)
          </p>
        )}

        {r && (
          <>
            <div className="mt-3 flex flex-wrap justify-center gap-1" aria-hidden>
              {digits.split('').map((c, i) => (
                <span key={i} className={`grid h-10 w-7 place-items-center rounded-lg font-mono text-lg ${i % 2 === 0 ? 'bg-sky-100 text-sky-900' : 'bg-amber-100 text-amber-900'}`}>
                  {c}
                </span>
              ))}
              <motion.span
                key={`${run}-${r.check}`}
                className="grid h-10 w-7 place-items-center rounded-lg bg-mint-100 font-mono text-lg font-bold text-emerald-800 ring-2 ring-mint-400"
                initial={{ scale: 0.5, opacity: 0.3 }}
                animate={{ scale: stage >= 4 ? 1 : 0.8, opacity: stage >= 4 ? 1 : 0.3 }}
              >
                {stage >= 4 ? r.check : '?'}
              </motion.span>
            </div>
            <p className="mt-1 text-center text-sm text-slate-500">ฟ้า = หลักคี่ (1, 3, 5, …) · เหลือง = หลักคู่ (2, 4, 6, …) · เขียว = เลขตรวจสอบ</p>

            <ol aria-live="polite" className="mt-3 space-y-1 rounded-2xl bg-brand-50 p-3 text-ink">
              {stage >= 1 && <li>① หลักคี่รวมกัน = <b>{r.odd}</b></li>}
              {stage >= 2 && (
                <li>
                  ② หลักคู่รวมกัน = {r.evenRaw} × 3 = <b>{r.even}</b>
                </li>
              )}
              {stage >= 3 && (
                <li>
                  ③ รวม {r.odd} + {r.even} = <b>{r.total}</b>
                </li>
              )}
              {stage >= 4 && (
                <li className="tq-verdict font-display text-lg text-emerald-700">
                  ④ บวกอีก {r.check} ได้ {r.total + r.check} หาร 10 ลงตัว → เลขตรวจสอบ = {r.check}
                </li>
              )}
              {stage === 0 && <li className="text-slate-500">กำลังคิด…</li>}
            </ol>

            {stage >= 4 && (
              <div className="mt-4">
                <Barcode d13={misread ? bad : d13} />
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <button type="button" onClick={() => setMisread((m) => !m)} className={`${btn} text-sm ${misread ? 'bg-white text-ink ring-1 ring-slate-200' : 'bg-rose-600 text-white hover:bg-rose-700'}`}>
                    {misread ? '↩️ กลับเป็นเลขที่ถูกต้อง' : '🤖 จำลองเครื่องอ่านผิด 1 หลัก'}
                  </button>
                </div>
                {misread && (
                  <p className="tq-verdict mt-2 text-center font-display text-rose-700">
                    ❌ อ่านได้ {bad} → คิดผลรวมทั้ง 13 หลักได้ {badSum} หาร 10 ไม่ลงตัว เครื่องจึงรู้ว่าอ่านผิด ต้องสแกนใหม่
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </ToolFrame>
    </div>
  )
}

// ---------- 6) วางเส้นทางส่งของ ----------
type Stop = 'W' | 'A' | 'B' | 'C'
const POS: Record<Stop, { x: number; y: number; icon: string }> = {
  W: { x: 50, y: 86, icon: '🏭' },
  A: { x: 14, y: 46, icon: '🏠' },
  B: { x: 50, y: 12, icon: '🏠' },
  C: { x: 86, y: 46, icon: '🏠' },
}
// คีย์เรียงตัวอักษร (A < B < C < W) ให้ตรงกับ dist()
const DIST: Record<string, number> = { AW: 2, BW: 5, CW: 4, AB: 3, AC: 6, BC: 2 }

export function dist(a: Stop, b: Stop) {
  return DIST[[a, b].sort().join('')] ?? 0
}
export function routeLength(order: Stop[]) {
  const path: Stop[] = ['W', ...order, 'W']
  return path.slice(1).reduce((sum, s, i) => sum + dist(path[i]!, s), 0)
}

const DEMO: Stop[] = ['A', 'C', 'B'] // สาธิต 15 กม. (ไม่ใช่เส้นทางในโจทย์ลองคิดดู)

function RoutePlanner() {
  const [order, setOrder] = useState<Stop[]>([])
  const [tried, setTried] = useState<Record<string, number>>({})
  const [run, setRun] = useState(0)
  const finish = (o: Stop[]) => {
    setOrder(o)
    setTried((t) => ({ ...t, [o.join('')]: routeLength(o) }))
    setRun((r) => r + 1)
  }
  const { ref } = useAutoStart<HTMLDivElement>(() => {
    if (Object.keys(tried).length === 0) finish(DEMO)
  })
  const done = order.length === 3
  const pick = (s: Stop) => {
    const next = done ? [s] : order.includes(s) ? order : [...order, s]
    if (next.length === 3) finish(next)
    else setOrder(next)
  }
  const path: Stop[] = ['W', ...order, ...(done ? (['W'] as Stop[]) : [])]
  const best = Math.min(...Object.values(tried))
  const triedList = Object.entries(tried).sort((a, b) => a[1] - b[1])
  const allEdges = Object.keys(DIST)
  return (
    <div ref={ref}>
      <ToolFrame title="วางเส้นทางส่งของ" hint="แตะบ้านตามลำดับที่จะไปส่ง 3 หลัง รถจะวิ่งให้ดูและรวมระยะทางให้ ลองให้ครบหลายแบบ">
        <div className="relative mx-auto aspect-[4/3] w-full max-w-md rounded-2xl bg-mint-50 ring-1 ring-mint-200">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            {allEdges.map((e) => {
              const a = POS[e[0] as Stop]
              const b = POS[e[1] as Stop]
              const onPath = path.some((s, i) => i > 0 && [s, path[i - 1]].sort().join('') === e)
              return (
                <line key={e} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={onPath ? '#f97316' : '#cbd5e1'} strokeWidth={onPath ? 3 : 1.5} vectorEffect="non-scaling-stroke" />
              )
            })}
          </svg>
          {allEdges.map((e) => {
            const a = POS[e[0] as Stop]
            const b = POS[e[1] as Stop]
            // เส้น W–B กับ A–C ตัดกันกลางภาพ: เลื่อนป้ายออกจากจุดตัดไม่ให้ทับกัน
            const t = e === 'BW' || e === 'AC' ? 0.3 : 0.5
            return (
              <span key={e} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-1.5 text-xs font-semibold text-ink shadow-sm" style={{ left: `${a.x + (b.x - a.x) * t}%`, top: `${a.y + (b.y - a.y) * t}%` }}>
                {DIST[e]} กม.
              </span>
            )
          })}
          {(Object.keys(POS) as Stop[]).map((s) => {
            const idx = order.indexOf(s)
            const isHouse = s !== 'W'
            return (
              <button
                key={s}
                type="button"
                disabled={!isHouse}
                onClick={() => isHouse && pick(s)}
                aria-label={isHouse ? `ไปบ้าน ${s}` : 'โกดัง W'}
                className={`absolute grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl text-2xl shadow-sm transition ${
                  idx >= 0 ? 'bg-amber-100 ring-2 ring-amber-400' : 'bg-white ring-1 ring-slate-200'
                } ${isHouse ? 'tq-press hover:ring-action' : 'cursor-default'}`}
                style={{ left: `${POS[s].x}%`, top: `${POS[s].y}%` }}
              >
                <span aria-hidden>{POS[s].icon}</span>
                <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-ink font-display text-xs text-white">{idx >= 0 ? idx + 1 : s}</span>
              </button>
            )
          })}
          {done && (
            <motion.span
              key={run}
              className="pointer-events-none absolute -ml-4 -mt-4 text-2xl"
              initial={{ left: `${POS.W.x}%`, top: `${POS.W.y}%` }}
              animate={{ left: path.map((s) => `${POS[s].x}%`), top: path.map((s) => `${POS[s].y}%`) }}
              transition={{ duration: 3.2, ease: 'easeInOut' }}
              aria-hidden
            >
              🚚
            </motion.span>
          )}
        </div>
        <p className="mt-1 text-center text-xs text-slate-500">ภาพไม่ได้วาดตามมาตราส่วน ดูระยะทางจากตัวเลขบนเส้น</p>

        <div aria-live="polite" className="mt-3 rounded-2xl bg-brand-50 p-3 text-ink">
          {order.length === 0 && <p>แตะบ้านหลังแรกที่จะไปส่ง</p>}
          {order.length > 0 && !done && (
            <p>
              W → {order.join(' → ')} → … (เลือกอีก {3 - order.length} หลัง)
            </p>
          )}
          {done && (
            <>
              <p>
                W → {order.join(' → ')} → W = {path.slice(1).map((s, i) => dist(path[i]!, s)).join(' + ')} = <b>{routeLength(order)} กม.</b>
              </p>
              <p className={`tq-verdict mt-1 font-display ${routeLength(order) === 11 ? 'text-emerald-700' : 'text-sky-800'}`}>
                {Object.keys(tried).length >= 6
                  ? `🏆 ลองครบทั้ง 6 เส้นทางแล้ว! สั้นที่สุดคือ ${best} กม.`
                  : `ลองแล้ว ${Object.keys(tried).length} จาก 6 เส้นทาง — แตะบ้านเพื่อลองแบบใหม่`}
              </p>
            </>
          )}
        </div>
        {triedList.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {triedList.map(([k, v]) => (
              <li key={k} className={`rounded-full px-3 py-1 text-sm ${v === best ? 'bg-mint-100 text-emerald-800 ring-1 ring-mint-400' : 'bg-white text-ink ring-1 ring-slate-200'}`}>
                W→{k.split('').join('→')}→W {v} กม.{v === best ? ' ⭐' : ''}
              </li>
            ))}
          </ul>
        )}
        {order.length > 0 && (
          <button type="button" onClick={() => setOrder([])} className={`${btn} mt-3 bg-white text-sm text-ink ring-1 ring-slate-200`}>
            ↺ เริ่มเลือกใหม่
          </button>
        )}
      </ToolFrame>
    </div>
  )
}

export const LOGISTICS_WIDGETS = {
  'parcel-journey': ParcelJourney,
  'transport-modes': TransportModes,
  'tracking-tech': TrackingTech,
  'smart-warehouse': SmartWarehouse,
  'barcode-check': BarcodeCheck,
  'route-planner': RoutePlanner,
}
