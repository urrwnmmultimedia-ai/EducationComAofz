import { AnimatePresence, motion } from 'framer-motion'
import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { Detail, Md, Tabs } from './EvAnimations'

// สื่อประกอบเนื้อหาคาบ 6 (สรุปหน่วยที่ 1: เทคโนโลยีเปลี่ยนโลก)
// ภาพเคลื่อนไหวเล่นเองวนไปเมื่ออยู่บนจอ ไม่มีปุ่มเล่น/หยุด · แตะแท็บ/จุด = ไปฉากนั้นแล้วเล่นต่อ
//   factor-web      เทคโนโลยี 1 อย่าง ปัจจัยหลายด้านผลักดันพร้อมกัน (5G · รถยนต์ไฟฟ้า · พัสดุ)
//   music-eras      การฟังเพลงเปลี่ยนไปอย่างไร อดีต → อนาคต พร้อมปัจจัยของแต่ละยุค
//   solar-payback   สิ่งที่ผิดพลาด: ซื้อโซลาร์เซลล์โดยไม่ดูเศรษฐกิจ ค่าไฟกี่บาทถึงคุ้ม (คำนวณจริง)

const STEP_MS = 3800

// ---------- 1) เทคโนโลยีหนึ่งอย่าง ปัจจัยหลายด้าน ----------
export const FACTOR_LABELS: Record<string, { icon: string; label: string }> = {
  need: { icon: '🙋', label: 'ความต้องการ' },
  science: { icon: '🔬', label: 'วิทย์-คณิต' },
  economy: { icon: '💰', label: 'เศรษฐกิจ' },
  society: { icon: '👥', label: 'สังคม' },
  env: { icon: '🌏', label: 'สิ่งแวดล้อม' },
  policy: { icon: '📜', label: 'นโยบาย' },
}

export const WEB = [
  {
    icon: '📡',
    label: '5G',
    center: '📡 5G',
    on: ['need', 'science', 'economy'],
    md: '**5G** เกิดจาก **ความต้องการ** ดูวิดีโอและเล่นเกมโดยไม่กระตุก · **วิทย์-คณิต** คลื่นความถี่สูงและการเข้ารหัสข้อมูล · **เศรษฐกิจ** ธุรกิจอยากเชื่อมอุปกรณ์จำนวนมาก (IoT)',
  },
  {
    icon: '🔋',
    label: 'รถยนต์ไฟฟ้า',
    center: '🔋 รถยนต์ไฟฟ้า',
    on: ['need', 'economy', 'env', 'policy'],
    md: '**รถยนต์ไฟฟ้า** เกิดจาก **เศรษฐกิจ** น้ำมันแพง ค่าไฟต่อกิโลเมตรถูกกว่า · **สิ่งแวดล้อม** ลดควันและฝุ่น · **นโยบาย** รัฐส่งเสริมด้วยสิทธิประโยชน์ · **ความต้องการ** ขับเงียบ ไม่ต้องไปปั๊ม',
  },
  {
    icon: '📦',
    label: 'ตู้รับพัสดุ',
    center: '📦 ตู้รับพัสดุ',
    on: ['need', 'economy', 'society'],
    md: '**ตู้รับพัสดุ** เกิดจาก **ความต้องการ** รับของได้เวลาที่สะดวก · **เศรษฐกิจ** ลดต้นทุนส่งซ้ำหลายรอบ · **สังคม** คนสั่งของออนไลน์กันเป็นปกติ',
  },
]

const FACTOR_KEYS = Object.keys(FACTOR_LABELS)

function FactorWeb() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(WEB.length, STEP_MS)
  const s = WEB[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="เทคโนโลยี 1 อย่าง เกิดจากปัจจัยกี่ด้าน?" live={inView}>
        <Tabs items={WEB} active={active} onJump={jump} />
        <div className="rounded-2xl bg-gradient-to-br from-white to-sky-50 p-4 ring-1 ring-sky-100">
          <div className="mb-3 flex justify-center">
            <motion.span key={active} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-2xl bg-brand-600 px-5 py-2 font-display text-xl text-white shadow-lg">
              {s.center}
            </motion.span>
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FACTOR_KEYS.map((k) => {
              const f = FACTOR_LABELS[k]!
              const lit = s.on.includes(k)
              return (
                <motion.li
                  key={`${active}-${k}`}
                  animate={lit ? { scale: [1, 1.08, 1], opacity: 1 } : { opacity: 0.35 }}
                  transition={{ delay: lit ? 0.3 + s.on.indexOf(k) * 0.35 : 0, duration: 0.5 }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-center font-display text-sm ring-2 ${lit ? 'bg-sun-300/50 text-ink ring-amber-400' : 'bg-white text-slate-500 ring-slate-200'}`}
                >
                  <span aria-hidden>{f.icon}</span> {f.label}
                </motion.li>
              )
            })}
          </ul>
          <p className="mt-3 text-center font-display text-sm text-amber-800">ปัจจัยที่ผลักดัน {s.on.length} ด้าน (ไม่ใช่เหตุเดียว)</p>
        </div>
        <Detail k={active} icon={s.icon} title={s.label}>
          <Md text={s.md} />
        </Detail>
        <AutoTimeline n={WEB.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => WEB[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 2) การฟังเพลงเปลี่ยนไปอย่างไร ----------
export const MUSIC = [
  { icon: '📻', label: 'อดีต', era: 'แผ่นเสียง · วิทยุ', scene: ['💿', '📻'], factors: ['เครื่องเล่นใหญ่และแพง'], md: '**แผ่นเสียงและวิทยุ** เครื่องเล่นใหญ่ ราคาแพง ฟังได้เฉพาะที่บ้านหรือในร้าน' },
  { icon: '💽', label: 'ต่อมา', era: 'เทปคาสเซ็ต · ซีดี', scene: ['📼', '💽'], factors: ['🙋 อยากพกพา', '🔬 เลเซอร์ + ดิจิทัล'], md: '**เทปและซีดี** เกิดจาก **ความต้องการ** พกพาฟังเพลงได้ กับ **วิทยาศาสตร์** เรื่องเลเซอร์และสัญญาณดิจิทัล' },
  { icon: '🎧', label: 'ไม่นานมานี้', era: 'ไฟล์ MP3', scene: ['🎧', '💻'], factors: ['🔢 บีบอัดข้อมูล', '🌐 อินเทอร์เน็ตบ้าน'], md: '**MP3** เล็กลงได้เพราะ **คณิตศาสตร์** บีบอัดข้อมูล และอินเทอร์เน็ตบ้านทำให้ดาวน์โหลดได้' },
  { icon: '📱', label: 'ปัจจุบัน', era: 'สตรีมมิง + AI แนะนำเพลง', scene: ['📱', '🤖'], factors: ['📡 4G/5G', '💰 จ่ายรายเดือนถูกกว่าซื้อทีละแผ่น'], md: '**สตรีมมิง** ใช้ **เครือข่าย 4G/5G** และ **เศรษฐกิจ** จ่ายรายเดือนคุ้มกว่าซื้อทีละแผ่น AI ช่วยแนะนำเพลงที่ชอบ' },
  { icon: '🔮', label: 'อนาคต?', era: 'AI แต่งเพลงเฉพาะตัว', scene: ['🤖', '🎼'], factors: ['🤖 ความก้าวหน้า AI', '📜 ลิขสิทธิ์'], md: '**AI แต่งเพลง** มาจากความก้าวหน้าของ AI แต่มีคำถามเรื่อง **ลิขสิทธิ์** (กฎหมาย) ว่าเพลงเป็นของใคร' },
]

function MusicEras() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(MUSIC.length, STEP_MS)
  const s = MUSIC[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="การฟังเพลงเปลี่ยนไปอย่างไร: อะไรทำให้เปลี่ยน?" live={inView}>
        <Tabs items={MUSIC} active={active} onJump={jump} />
        <div className="grid gap-3 rounded-2xl bg-gradient-to-br from-white to-mint-400/10 p-4 ring-1 ring-sky-100 sm:grid-cols-2">
          <div className="flex flex-col items-center justify-center gap-2">
            <span className="rounded-full bg-brand-50 px-3 py-0.5 font-display text-sm text-brand-700">{s.era}</span>
            <div className="flex items-center gap-2 text-5xl" aria-hidden>
              {s.scene.map((e, i) => (
                <motion.span key={`${active}-${i}`} initial={{ opacity: 0, y: 16, scale: 0.6 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.2 + i * 0.45, type: 'spring' }}>
                  {e}
                </motion.span>
              ))}
            </div>
          </div>
          <div className="flex flex-col justify-center gap-1.5">
            <p className="font-display text-sm text-slate-500">ปัจจัยที่ทำให้เปลี่ยน</p>
            {s.factors.map((f, i) => (
              <motion.span key={`${active}-${f}`} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.4 }} className="rounded-xl bg-white px-3 py-1.5 text-base text-ink shadow-sm ring-1 ring-mint-400">
                {f}
              </motion.span>
            ))}
          </div>
        </div>
        <Detail k={active} icon={s.icon} title={`${s.label}: ${s.era}`}>
          <Md text={s.md} />
        </Detail>
        <AutoTimeline n={MUSIC.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => MUSIC[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 3) สิ่งที่ผิดพลาด: โซลาร์เซลล์คุ้มเมื่อไร ----------
// แบบจำลองอย่างง่าย: ติดตั้ง 90,000 บาท ผลิตไฟใช้แทนได้ 360 หน่วยต่อเดือน (สมมุติ)
export const SOLAR = { cost: 90000, kwhPerMonth: 360 }
export const SOLAR_RATES = [3, 4, 5]
export function paybackMonths(cost: number, kwhPerMonth: number, ratePerKwh: number) {
  return cost / (kwhPerMonth * ratePerKwh)
}
export const paybackYears = (rate: number) => paybackMonths(SOLAR.cost, SOLAR.kwhPerMonth, rate) / 12

function SolarPayback() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(SOLAR_RATES.length, STEP_MS)
  const rate = SOLAR_RATES[active]!
  const years = paybackYears(rate)
  const saveMonth = SOLAR.kwhPerMonth * rate
  const max = paybackYears(SOLAR_RATES[0]!)
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="สิ่งที่ผิดพลาด: ติดโซลาร์เซลล์แล้วไม่คุ้ม เพราะอะไร?" live={inView}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {SOLAR_RATES.map((r, i) => (
            <button
              key={r}
              type="button"
              onClick={() => jump(i)}
              aria-current={i === active ? 'step' : undefined}
              className={`tq-press inline-flex min-h-10 items-center rounded-full px-3 font-display text-sm transition ${i === active ? 'bg-action text-white shadow-action' : 'bg-white text-ink ring-1 ring-sky-200 hover:bg-sky-50'}`}
            >
              ⚡ ค่าไฟหน่วยละ {r} บาท
            </button>
          ))}
        </div>
        <div className="rounded-2xl bg-gradient-to-b from-white to-amber-50 p-4 ring-1 ring-amber-100">
          <p className="text-center text-5xl" aria-hidden>
            ☀️🏠
          </p>
          <p className="mt-2 text-center font-display text-lg text-brand-900">
            ลงทุน {SOLAR.cost.toLocaleString('en-US')} บาท · ประหยัดเดือนละ {saveMonth.toLocaleString('en-US')} บาท
          </p>
          <div className="mt-3 h-8 overflow-hidden rounded-full bg-slate-100" aria-hidden>
            <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-mint-400" animate={{ width: `${(years / max) * 100}%` }} transition={{ duration: 0.9, ease: 'easeInOut' }} />
          </div>
          <AnimatePresence mode="wait">
            <motion.p key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 text-center font-display text-2xl text-amber-900">
              คืนทุนใน ≈ {years.toFixed(1)} ปี
            </motion.p>
          </AnimatePresence>
        </div>
        <Detail k={active} icon="💰" title={`ค่าไฟหน่วยละ ${rate} บาท`}>
          <Md text={`ใช้ไฟจากแผงแทนไฟบ้านได้ **${SOLAR.kwhPerMonth} หน่วยต่อเดือน** ประหยัด ${SOLAR.kwhPerMonth} × ${rate} = **${saveMonth.toLocaleString('en-US')} บาท** ต่อเดือน คืนทุนเมื่อประหยัดครบ ${SOLAR.cost.toLocaleString('en-US')} บาท ⇒ ${SOLAR.cost.toLocaleString('en-US')} ÷ ${saveMonth.toLocaleString('en-US')} ≈ **${(years * 12).toFixed(0)} เดือน** (≈ ${years.toFixed(1)} ปี) ${active === 0 ? 'ค่าไฟถูก คืนทุนช้า คนส่วนใหญ่ยังไม่รีบติด' : active === SOLAR_RATES.length - 1 ? 'ค่าไฟแพง คืนทุนเร็ว คนจึงแห่ติดตั้ง' : 'ค่าไฟขยับขึ้น คืนทุนเร็วขึ้น'}`} />
        </Detail>
        <AutoTimeline n={SOLAR_RATES.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => `${SOLAR_RATES[i]} บาท`} />
      </AutoFrame>
    </div>
  )
}

export const FACTOR_WIDGETS = {
  'factor-web': FactorWeb,
  'music-eras': MusicEras,
  'solar-payback': SolarPayback,
}
