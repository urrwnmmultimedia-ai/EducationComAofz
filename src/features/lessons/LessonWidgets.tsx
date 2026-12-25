import { useState, type ComponentType, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useAutoStart } from '@/lib/useAutoPlay'
import { EV_WIDGETS } from './EvAnimations'
import { FACTOR_WIDGETS } from './FactorAnimations'
import { LOGISTICS_WIDGETS } from './LogisticsAnimations'
import { RICE_WIDGETS } from './RiceAnimations'

// สื่อโต้ตอบเฉพาะเรื่องในบทเรียน ม.3 — เรียกในเนื้อหาด้วยบรรทัด ":::widget ชื่อ"
//   latency-brake   คาบ 2  ความหน่วงของเครือข่ายกับระยะเบรกรถไร้คนขับ
//   ev-charge       คาบ 3  คำนวณเวลาชาร์จรถไฟฟ้า (ขนาดแบต · ช่วง % · กำลังเครื่องชาร์จ)
//   ev-vs-gas · ev-types · ev-powertrain · ev-cost-race   คาบ 3  ภาพเคลื่อนไหวเล่นเอง (ดู EvAnimations.tsx)
//   parcel-journey · transport-modes · tracking-tech · smart-warehouse   คาบ 4  ภาพเคลื่อนไหวเล่นเอง
//   barcode-check · route-planner   คาบ 4  เลขตรวจสอบ EAN-13 / วางเส้นทางส่งของ (ดู LogisticsAnimations.tsx)
//   rice-journey · rice-cooker · pay-evolution · queue-rush   คาบ 5  ภาพเคลื่อนไหวเล่นเอง (ดู RiceAnimations.tsx)
//   factor-web · music-eras · solar-payback   คาบ 6  ภาพเคลื่อนไหวเล่นเอง (ดู FactorAnimations.tsx)

function WidgetFrame({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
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

// ---------- คาบ 2: ความหน่วงกับระยะเบรก ----------
const LATENCIES = [100, 50, 20, 5, 1]
const HAZARD_M = 1 // คนข้ามถนนอยู่ห่างจุดที่ระบบตรวจเจอ 1 เมตร (สมมุติ)

function LatencyBrake() {
  const [speed, setSpeed] = useState(60)
  const [ms, setMs] = useState(100)
  const [run, setRun] = useState(0)
  // สาธิตเบรกให้ดูเองเมื่อเลื่อนมาเห็น และเล่นใหม่เองทุกครั้งที่ปรับความเร็ว/ความหน่วง
  const { ref } = useAutoStart<HTMLDivElement>(() => setRun((r) => r || 1))
  const mps = (speed * 1000) / 3600
  const dist = mps * (ms / 1000)
  const roadM = 4 // ถนนในภาพยาว 4 เมตร
  const pos = Math.min(dist / roadM, 1) * 100
  const hit = dist >= HAZARD_M
  return (
    <div ref={ref}>
    <WidgetFrame title="ความหน่วงกับรถไร้คนขับ" hint="ปรับความเร็วรถหรือความหน่วงของเครือข่าย แล้วดูรถเบรกให้ดูเองทันที">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="font-display text-ink">ความเร็วรถ: {speed} กม./ชม.</span>
          <input type="range" min={20} max={120} step={10} value={speed} onChange={(e) => {
              setSpeed(Number(e.target.value))
              setRun((r) => r + 1)
            }} className="mt-1 w-full accent-[var(--color-action)]" />
        </label>
        <div>
          <span className="font-display text-ink">ความหน่วงของเครือข่าย</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {LATENCIES.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={ms === l}
                onClick={() => {
                  setMs(l)
                  setRun((r) => r + 1)
                }}
                className={`${btn} text-sm ${ms === l ? 'bg-action text-white' : 'bg-white text-ink ring-1 ring-slate-200'}`}
              >
                {l} ms
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="relative mt-4 h-24 overflow-hidden rounded-2xl bg-slate-700">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fde68a_0_24px,transparent_24px_44px)]" aria-hidden />
        {/* ราง: ซ้ายสุด = จุดที่ระบบเห็นคนข้ามถนน ขวาสุด = 4 เมตร */}
        <div className="absolute inset-y-0 left-12 right-4">
          <div className="absolute inset-y-0 border-l-4 border-dashed border-rose-400" style={{ left: `${(HAZARD_M / roadM) * 100}%` }} aria-hidden />
          <span className="absolute top-1 text-2xl" style={{ left: `calc(${(HAZARD_M / roadM) * 100}% + 0.25rem)` }} aria-hidden>
            🚶
          </span>
          <motion.span
            key={run}
            className="absolute bottom-2 -ml-11 text-4xl"
            initial={{ left: '0%' }}
            animate={{ left: run ? `${pos}%` : '0%' }}
            transition={{ duration: run ? Math.max(0.4, ms / 60) : 0, ease: 'linear' }}
            aria-hidden
          >
            <span className="inline-block -scale-x-100">🚗</span>
          </motion.span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setRun((r) => r + 1)} className={`${btn} bg-rose-600 text-white hover:bg-rose-700`}>
          🛑 ส่งคำสั่งเบรก!
        </button>
        <p className="text-sm text-slate-500">ภาพช้าลงให้เห็นชัด · เส้นแดง = คนข้ามถนนห่าง {HAZARD_M} เมตร</p>
      </div>
      <div aria-live="polite" className="mt-3 rounded-2xl bg-brand-50 p-3">
        <p className="text-ink">
          ความเร็ว {speed} กม./ชม. = {speed.toLocaleString()} × 1,000 ÷ 3,600 ≈ <b>{mps.toFixed(1)} เมตร/วินาที</b>
        </p>
        <p className="text-ink">
          ระหว่างรอคำสั่ง {ms} ms ({(ms / 1000).toString()} วินาที) รถวิ่งไปอีก {mps.toFixed(1)} × {ms / 1000} ≈{' '}
          <b className={hit ? 'text-rose-700' : 'text-emerald-700'}>{dist < 0.1 ? `${(dist * 100).toFixed(1)} เซนติเมตร` : `${dist.toFixed(2)} เมตร`}</b>
        </p>
        {run > 0 && (
          <p className={`tq-verdict mt-1 font-display ${hit ? 'text-rose-700' : 'text-emerald-700'}`}>
            {hit ? '💥 รถไปถึงคนข้ามถนนก่อนได้รับคำสั่ง — อันตราย!' : '✅ รถได้รับคำสั่งทัน หยุดก่อนถึงคนข้ามถนน'}
          </p>
        )}
      </div>
    </WidgetFrame>
    </div>
  )
}

// ---------- คาบ 3: ชาร์จรถไฟฟ้านานแค่ไหน ----------
// ค่าเริ่มต้นต่างจากโจทย์ในกล่องลองคิดดู (60 kWh 10% → 80%) เพื่อไม่ให้เฉลยไปในตัว
const BATTERIES = [40, 50, 80]
const CHARGERS = [
  { kw: 7, label: '🏠 AC บ้าน 7 kW' },
  { kw: 50, label: '⚡ DC 50 kW' },
  { kw: 150, label: '⚡ DC 150 kW' },
]

function chargeTime(kwh: number, fromPct: number, toPct: number, kw: number) {
  const energy = Math.max(0, (kwh * (toPct - fromPct)) / 100)
  const hours = energy / kw
  return { energy, hours, minutes: Math.round(hours * 60) }
}

function fmtDuration(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} นาที`
  return m ? `${h} ชั่วโมง ${m} นาที` : `${h} ชั่วโมง`
}

function EvCharge() {
  const [kwh, setKwh] = useState(50)
  const [from, setFrom] = useState(20)
  const [to, setTo] = useState(80)
  const [kw, setKw] = useState(7)
  const [run, setRun] = useState(0)
  // สาธิตชาร์จให้ดูเองเมื่อเลื่อนมาเห็น และเล่นใหม่เองทุกครั้งที่ปรับค่า
  const { ref } = useAutoStart<HTMLDivElement>(() => setRun((r) => r || 1))
  const replay = () => setRun((r) => r + 1)
  const { energy, hours, minutes } = chargeTime(kwh, from, to, kw)
  const fast = kw >= 50
  return (
    <div ref={ref}>
      <WidgetFrame title="ชาร์จรถไฟฟ้านานแค่ไหน" hint="ปรับขนาดแบต ช่วงที่จะชาร์จ และเครื่องชาร์จ แล้วดูแบตเติมให้ดูเองทันที">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="font-display text-ink">ขนาดแบตเตอรี่</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {BATTERIES.map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={kwh === b}
                  onClick={() => {
                    setKwh(b)
                    replay()
                  }}
                  className={`${btn} text-sm ${kwh === b ? 'bg-action text-white' : 'bg-white text-ink ring-1 ring-slate-200'}`}
                >
                  {b} kWh
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="font-display text-ink">เครื่องชาร์จ</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {CHARGERS.map((c) => (
                <button
                  key={c.kw}
                  type="button"
                  aria-pressed={kw === c.kw}
                  onClick={() => {
                    setKw(c.kw)
                    replay()
                  }}
                  className={`${btn} text-sm ${kw === c.kw ? 'bg-action text-white' : 'bg-white text-ink ring-1 ring-slate-200'}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="font-display text-ink">แบตเหลือตอนเริ่ม: {from}%</span>
            <input
              type="range"
              min={0}
              max={90}
              step={10}
              value={from}
              onChange={(e) => {
                const v = Number(e.target.value)
                setFrom(v)
                if (to <= v) setTo(v + 10)
                replay()
              }}
              className="mt-1 w-full accent-[var(--color-action)]"
            />
          </label>
          <label className="block">
            <span className="font-display text-ink">ชาร์จถึง: {to}%</span>
            <input
              type="range"
              min={10}
              max={100}
              step={10}
              value={to}
              onChange={(e) => {
                const v = Number(e.target.value)
                setTo(v)
                if (from >= v) setFrom(v - 10)
                replay()
              }}
              className="mt-1 w-full accent-[var(--color-action)]"
            />
          </label>
        </div>

        {/* ภาพแบตเตอรี่: ส่วนเทา = ไฟที่มีอยู่แล้ว ส่วนเขียว = ไฟที่เติมเข้าไป */}
        <div className="mt-5 flex items-center gap-2">
          <div className="relative h-16 flex-1 overflow-hidden rounded-2xl bg-slate-100 ring-4 ring-slate-300" role="img" aria-label={`แบต ${kwh} kWh ชาร์จจาก ${from}% ถึง ${to}%`}>
            <div className="absolute inset-y-0 left-0 bg-slate-400" style={{ width: `${from}%` }} />
            <motion.div
              key={run}
              className="absolute inset-y-0 bg-gradient-to-r from-mint-400 to-mint-500"
              style={{ left: `${from}%` }}
              initial={{ width: '0%' }}
              animate={{ width: run ? `${to - from}%` : '0%' }}
              transition={{ duration: run ? Math.min(4, 0.8 + hours * 0.4) : 0, ease: 'easeOut' }}
            />
            <span className="absolute inset-0 flex items-center justify-center font-display text-lg text-ink drop-shadow-sm">
              {from}% → {to}%
            </span>
          </div>
          <div className="h-7 w-2.5 rounded-r-md bg-slate-300" aria-hidden />
          <span className="text-3xl" aria-hidden>
            {fast ? '⚡' : '🔌'}
          </span>
        </div>

        <div aria-live="polite" className="mt-4 rounded-2xl bg-brand-50 p-3">
          <p className="text-ink">
            ① พลังงานที่ต้องเติม = {kwh} × ({to}% − {from}%) = <b>{energy.toLocaleString()} kWh</b>
          </p>
          <p className="text-ink">
            ② เวลาชาร์จ ≈ {energy.toLocaleString()} ÷ {kw} ≈ <b>{hours.toFixed(2)} ชั่วโมง</b>
          </p>
          {run > 0 && (
            <p className="tq-verdict mt-1 font-display text-lg text-emerald-700">
              ⏱️ ประมาณ {fmtDuration(minutes)} {fast ? '— เติมระหว่างแวะพักได้' : '— เหมาะกับชาร์จข้ามคืน'}
            </p>
          )}
        </div>
        <p className="mt-2 text-sm text-slate-500">ตัวเลขโดยประมาณ ของจริงช้ากว่านี้เล็กน้อย เพราะเมื่อใกล้เต็มระบบจะชาร์จช้าลงเพื่อถนอมแบต</p>
      </WidgetFrame>
    </div>
  )
}

export const LESSON_WIDGETS: Record<string, ComponentType> = {
  'latency-brake': LatencyBrake,
  'ev-charge': EvCharge,
  ...EV_WIDGETS,
  ...LOGISTICS_WIDGETS,
  ...RICE_WIDGETS,
  ...FACTOR_WIDGETS,
}
