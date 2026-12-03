import { AnimatePresence, motion } from 'framer-motion'
import { AutoFrame, AutoTimeline } from '@/components/diagram/AutoBits'
import { useAutoCycle } from '@/lib/useAutoPlay'
import { Detail, Md, Tabs } from './EvAnimations'

// สื่อประกอบเนื้อหาคาบ 5 (กิจกรรมท้าทายความคิด: ข้าวมันไก่แสนอร่อย)
// ภาพเคลื่อนไหวเล่นเองวนไปเมื่ออยู่บนจอ ไม่มีปุ่มเล่น/หยุด · แตะแท็บ/จุด = ไปฉากนั้นแล้วเล่นต่อ
//   rice-journey   จานข้าวมันไก่ 1 จานเดินทาง 6 จุด เทคโนโลยีของแต่ละจุดเด้งขึ้นมา
//   rice-cooker    หม้อหุงข้าวไฟฟ้าตัดไฟเองได้อย่างไร: น้ำเดือดค้าง 100 °C → น้ำหมด อุณหภูมิขึ้น → แม่เหล็กหมดแรง สวิตช์ดีด
//   pay-evolution  การจ่ายเงินที่ร้าน อดีต → อนาคต พร้อมปัจจัยที่ทำให้เปลี่ยน (สังคม เศรษฐกิจ วิทยาศาสตร์ นโยบาย)
//   queue-rush     สิ่งที่ผิดพลาด: คิวเที่ยงของร้านป้าศรี แบบเดิม (ลูกค้าเดินกลับ) เทียบกับ สั่งล่วงหน้า + สแกน QR

const STEP_MS = 3600

// ---------- 1) เส้นทางข้าวมันไก่ ----------
const JOURNEY = [
  { icon: '🐔', label: 'ฟาร์ม', techs: ['🌀 พัดลม + ม่านน้ำ', '💧 ให้น้ำ/อาหารอัตโนมัติ', '🌡️ เซนเซอร์อุณหภูมิ'], md: 'โรงเรือน **ระบบปิด** ใช้พัดลมดูดอากาศผ่าน **ม่านน้ำ** ให้เย็นลง เซนเซอร์สั่งเปิด-ปิดเอง ไก่จึงโตดี ป่วยน้อย' },
  { icon: '🌾', label: 'นาข้าว', techs: ['🚜 รถเกี่ยวข้าว', '🚁 โดรนพ่นปุ๋ย', '🧬 พันธุ์ข้าวที่พัฒนาแล้ว'], md: 'ข้าวสารในหม้อมาจากนาที่ใช้ **รถเกี่ยวข้าว** และ **โดรนพ่นปุ๋ย** พันธุ์ข้าวที่พัฒนาแล้วให้ผลผลิตมากขึ้น ทนโรคขึ้น' },
  { icon: '🏭', label: 'โรงงาน', techs: ['⚙️ สายพาน + เครื่องถอนขน', '❄️ ห้องเย็น', '🏷️ ฉลาก + บาร์โค้ด'], md: 'ไก่ผ่าน **สายพานและเครื่องอัตโนมัติ** แล้วเก็บใน **ห้องเย็น** ทันที ความเย็นทำให้เชื้อโรคเพิ่มจำนวนช้าลง' },
  { icon: '🚚', label: 'ขนส่ง', techs: ['🧊 รถห้องเย็น', '🛰️ GPS', '⚖️ เครื่องชั่งดิจิทัล'], md: '**รถห้องเย็น** พาไก่สดไปตลาด ระบบ **GPS** บอกว่ารถอยู่ไหน ที่ตลาดชั่งด้วย **เครื่องชั่งดิจิทัล** คิดราคาแม่น' },
  { icon: '🍳', label: 'ร้านป้าศรี', techs: ['🍚 หม้อหุงข้าวไฟฟ้า', '🔥 หม้อต้มก๊าซ', '🧊 ตู้แช่'], md: 'ป้าศรีหุงข้าวมันด้วย **หม้อหุงข้าวไฟฟ้า** ต้มไก่ด้วย **หม้อต้มก๊าซ** เก็บวัตถุดิบใน **ตู้แช่** ทุกอย่างช่วยให้ทำได้เร็วและรสชาติเหมือนเดิมทุกวัน' },
  { icon: '🙋', label: 'ลูกค้า', techs: ['🔳 สแกน QR จ่ายเงิน', '🛵 แอปเดลิเวอรี', '📦 กล่องเก็บความร้อน'], md: 'ลูกค้า **สแกน QR** จ่ายเงิน หรือสั่งผ่าน **แอปเดลิเวอรี** อาหารเดินทางใน **กล่องเก็บความร้อน** ถึงมือยังอุ่น' },
]

function RiceJourney() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(JOURNEY.length, STEP_MS)
  const s = JOURNEY[active]!
  const step = 100 / JOURNEY.length
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="ข้าวมันไก่ 1 จาน ผ่านเทคโนโลยีกี่อย่าง?" live={inView}>
        <div className="rounded-2xl bg-gradient-to-b from-white to-amber-50 p-3 ring-1 ring-amber-100">
          <div className="relative pt-10">
            <div className="absolute top-[3.85rem] h-1.5 rounded-full bg-amber-100 sm:top-[4rem]" style={{ left: `${step / 2}%`, right: `${step / 2}%` }} aria-hidden>
              <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-action" animate={{ width: `${(active / (JOURNEY.length - 1)) * 100}%` }} transition={{ duration: 0.9, ease: 'easeInOut' }} />
            </div>
            <motion.span
              className="absolute top-0 -ml-4 text-3xl"
              animate={{ left: `${step / 2 + active * step}%`, y: [0, -6, 0] }}
              transition={{ left: { duration: 0.9, ease: 'easeInOut' }, y: { duration: 0.6, repeat: Infinity } }}
              aria-hidden
            >
              🍛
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
                      i === active ? 'scale-110 bg-white shadow-md ring-2 ring-action' : i < active ? 'bg-white ring-2 ring-amber-300' : 'bg-slate-100 opacity-60'
                    }`}
                  >
                    <span aria-hidden>{st.icon}</span>
                  </button>
                  <span className="text-center font-display text-[11px] leading-tight text-ink sm:text-xs">{st.label}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-3 flex min-h-9 flex-wrap justify-center gap-1.5" aria-live="polite">
            <AnimatePresence mode="popLayout">
              {s.techs.map((t, i) => (
                <motion.span
                  key={`${active}-${t}`}
                  initial={{ opacity: 0, y: 10, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: 0.25 + i * 0.3, type: 'spring', stiffness: 300 }}
                  className="rounded-full bg-white px-3 py-1 text-sm text-ink shadow-sm ring-1 ring-amber-200"
                >
                  {t}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          <p className="mt-2 text-center font-display text-sm text-amber-800">
            นับเทคโนโลยีแล้ว {(active + 1) * 3} อย่าง {active === JOURNEY.length - 1 ? '— และยังมีอีกมากที่ไม่ได้นับ!' : '…'}
          </p>
        </div>
        <Detail k={active} icon={s.icon} title={`จุดที่ ${active + 1}: ${s.label}`}>
          <Md text={s.md} />
        </Detail>
        <AutoTimeline n={JOURNEY.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => JOURNEY[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 2) หม้อหุงข้าวไฟฟ้า ----------
// ตัวเลขโดยประมาณ: น้ำเดือดที่ 100 °C · แม่เหล็กหมดแรงดูดเมื่อก้นหม้อร้อนราว 103 °C
export const COOKER = [
  { icon: '💧', label: 'ใส่ข้าว + น้ำ', temp: 30, water: 3, heat: true, warm: false, md: 'กดสวิตช์ลง **แม่เหล็กดูดสวิตช์ไว้** ไฟไหลเข้าแผ่นความร้อนใต้หม้อ น้ำเริ่มร้อนขึ้น' },
  { icon: '♨️', label: 'น้ำเดือด', temp: 100, water: 2, heat: true, warm: false, md: 'น้ำเดือดที่ **100 °C** ตราบใดที่ยังมีน้ำ อุณหภูมิจะ **ค้างอยู่ที่ 100 °C** เพราะความร้อนถูกใช้ทำให้น้ำกลายเป็นไอ' },
  { icon: '🍚', label: 'ข้าวดูดน้ำ', temp: 100, water: 1, heat: true, warm: false, md: 'เมล็ดข้าว **ดูดน้ำจนพองนุ่ม** น้ำในหม้อเหลือน้อยลงเรื่อย ๆ แต่ยังค้างที่ 100 °C' },
  { icon: '🌡️', label: 'น้ำหมด', temp: 103, water: 0, heat: true, warm: false, md: 'น้ำหมด ไม่มีอะไรดึงความร้อนไว้ ก้นหม้อจึง **ร้อนเกิน 100 °C** ทันที นี่คือสัญญาณว่า "ข้าวสุกแล้ว"' },
  { icon: '🧲', label: 'สวิตช์ดีด', temp: 103, water: 0, heat: false, warm: true, md: 'ที่ราว **103 °C** แม่เหล็กพิเศษ **หมดแรงดูด** สวิตช์ดีดขึ้น ตัดไฟหุง เหลือแค่ไฟอุ่น — หม้อ "รู้" ว่าข้าวสุกโดยไม่ต้องมีคนเฝ้า' },
  { icon: '🔆', label: 'อุ่นข้าว', temp: 70, water: 0, heat: false, warm: true, md: 'เหลือไฟอุ่นเล็กน้อย รักษาข้าวไว้ราว **65–70 °C** ข้าวมันของป้าศรีจึงร้อนพร้อมขายทั้งวัน' },
]

function RiceCooker() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(COOKER.length, STEP_MS)
  const s = COOKER[active]!
  const pct = Math.min(100, (s.temp / 110) * 100)
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="หม้อหุงข้าว 'รู้' ได้อย่างไรว่าข้าวสุกแล้ว" live={inView}>
        <Tabs items={COOKER} active={active} onJump={jump} />
        <div className="grid items-end gap-4 rounded-2xl bg-gradient-to-b from-sky-50 to-white p-4 ring-1 ring-sky-100 sm:grid-cols-[1fr_auto]">
          {/* หม้อ: ไอน้ำ น้ำ ข้าว แผ่นความร้อน สวิตช์ */}
          <div className="relative mx-auto h-44 w-56">
            <AnimatePresence>
              {s.water > 0 && s.temp >= 100 && (
                <motion.div className="absolute -top-2 left-1/2 flex -translate-x-1/2 gap-3 text-2xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <motion.span key={i} animate={{ y: [0, -14, 0], opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.3 }}>
                      ♨️
                    </motion.span>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
            <div className="absolute inset-x-4 bottom-6 top-8 overflow-hidden rounded-b-[2.5rem] rounded-t-xl border-4 border-slate-400 bg-white">
              <motion.div className="absolute inset-x-0 bottom-0 bg-sky-300/70" animate={{ height: `${s.water * 22}%` }} transition={{ duration: 0.9 }} aria-hidden />
              <motion.div className="absolute inset-x-0 bottom-0 grid place-items-center bg-amber-50 text-xl" animate={{ height: `${30 + (3 - s.water) * 6}%` }} transition={{ duration: 0.9 }} aria-hidden>
                🍚🍚🍚
              </motion.div>
            </div>
            <motion.div
              className="absolute inset-x-8 bottom-2 h-3 rounded-full"
              animate={{ backgroundColor: s.heat ? '#f97316' : s.warm ? '#fbbf24' : '#cbd5e1', opacity: s.heat ? [0.7, 1, 0.7] : 1 }}
              transition={{ duration: 0.8, repeat: s.heat ? Infinity : 0 }}
              aria-hidden
            />
            <motion.div
              className="absolute -right-1 bottom-4 rounded-lg bg-slate-700 px-2 py-1 font-display text-xs text-white"
              animate={{ y: s.heat ? 0 : -14, backgroundColor: s.heat ? '#334155' : '#16a34a' }}
              transition={{ type: 'spring', stiffness: 260, damping: 12 }}
            >
              {s.heat ? '🧲 หุง' : '🔆 อุ่น'}
            </motion.div>
          </div>
          {/* เทอร์โมมิเตอร์ */}
          <div className="flex items-end justify-center gap-3">
            <div className="relative h-40 w-6 overflow-hidden rounded-full bg-slate-100 ring-2 ring-slate-300" role="img" aria-label={`อุณหภูมิก้นหม้อประมาณ ${s.temp} องศาเซลเซียส`}>
              <motion.div className={`absolute inset-x-0 bottom-0 ${s.temp > 100 ? 'bg-rose-500' : 'bg-amber-400'}`} animate={{ height: `${pct}%` }} transition={{ duration: 0.9 }} />
              <div className="absolute inset-x-0 border-t-2 border-dashed border-sky-600" style={{ bottom: `${(100 / 110) * 100}%` }} aria-hidden />
            </div>
            <div className="pb-2 text-left">
              <motion.p key={s.temp} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className={`font-display text-3xl ${s.temp > 100 ? 'text-rose-600' : 'text-brand-900'}`}>
                {s.temp} °C
              </motion.p>
              <p className="text-sm text-sky-700">เส้นประ = 100 °C (น้ำเดือด)</p>
            </div>
          </div>
        </div>
        <Detail k={active} icon={s.icon} title={`ขั้นที่ ${active + 1}: ${s.label}`}>
          <Md text={s.md} />
        </Detail>
        <AutoTimeline n={COOKER.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => COOKER[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 3) วิวัฒนาการการจ่ายเงิน ----------
const PAY = [
  { icon: '💵', label: 'เงินสด', era: 'อดีต', scene: ['💵', '🤲', '🪙'], factors: [], md: 'จ่าย **เงินสด** แม่ค้าทอนเงินด้วยมือ ช้าเมื่อคนเยอะ ทอนผิดได้ และต้องเตรียมเหรียญไว้ทอนทุกวัน' },
  { icon: '🏦', label: 'โอนผ่านแอป', era: 'ไม่กี่ปีก่อน', scene: ['📱', '⌨️', '🔢'], factors: ['👥 สังคม: สมาร์ตโฟนแพร่หลาย'], md: '**โอนผ่านแอปธนาคาร** ไม่ต้องทอน แต่ต้อง **พิมพ์เลขบัญชีเอง** ช้าและพิมพ์ผิดได้ ปัจจัย: คนมีสมาร์ตโฟนกันมากขึ้น' },
  {
    icon: '🔳',
    label: 'สแกน QR',
    era: 'ปัจจุบัน',
    scene: ['📱', '🔳', '✅'],
    factors: ['🏛️ นโยบาย: ระบบชำระเงินของประเทศ', '🙋 ความต้องการ: สะดวก ไม่ต้องทอน', '😷 สังคม/สุขภาพ: ลดการจับเงิน'],
    md: '**สแกน QR จ่ายทันที** ไม่ต้องพิมพ์ ไม่ต้องทอน เปลี่ยนเพราะ **หลายปัจจัยพร้อมกัน** ทั้งนโยบายรัฐ ความต้องการ และช่วงโรคระบาด',
  },
  { icon: '🙂', label: 'จ่ายด้วยใบหน้า', era: 'อนาคต', scene: ['🙂', '📷', '🔐'], factors: ['🔬 วิทยาศาสตร์: AI จดจำใบหน้า', '🔐 ความปลอดภัยของข้อมูล'], md: 'อนาคตอาจ **จ่ายด้วยใบหน้าหรือนาฬิกา** ต้องอาศัยความรู้ด้าน **AI** และ **ความปลอดภัยของข้อมูล** ไม่ให้ใครปลอมใบหน้าเราได้' },
]

function PayEvolution() {
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(PAY.length, STEP_MS + 600)
  const s = PAY[active]!
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว" title="จ่ายค่าข้าวมันไก่ จากอดีตถึงอนาคต: อะไรทำให้เปลี่ยน?" live={inView}>
        <Tabs items={PAY} active={active} onJump={jump} />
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
            {s.factors.length === 0 ? (
              <p className="text-base text-slate-500">— จุดเริ่มต้น —</p>
            ) : (
              s.factors.map((f, i) => (
                <motion.span key={`${active}-${f}`} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.4 }} className="rounded-xl bg-white px-3 py-1.5 text-base text-ink shadow-sm ring-1 ring-mint-400">
                  {f}
                </motion.span>
              ))
            )}
          </div>
        </div>
        <Detail k={active} icon={s.icon} title={`${s.era}: ${s.label}`}>
          <Md text={s.md} />
        </Detail>
        <AutoTimeline n={PAY.length} active={active} tick={tick} wait={wait} live={inView} onJump={jump} labelOf={(i) => PAY[i]?.label ?? ''} />
      </AutoFrame>
    </div>
  )
}

// ---------- 4) คิวเที่ยงของร้านป้าศรี (สิ่งที่ผิดพลาด) ----------
// แบบจำลองอย่างง่าย: ลูกค้า 20 คน มาทุก 1 นาทีตั้งแต่ 12:00 ร้านทำได้ทีละคน
// ใครต้องรอเกิน 8 นาทีจะเดินกลับ · ตัวเลขสมมุติเพื่อให้เห็นภาพ
export interface QueueResult {
  arrive: number
  start: number | null // null = เดินกลับ
  end: number | null
}

export function simulateQueue(customers: number, gapMin: number, serviceMin: number, patienceMin: number): QueueResult[] {
  let free = 0
  return Array.from({ length: customers }, (_, i) => {
    const arrive = i * gapMin
    const start = Math.max(arrive, free)
    if (start - arrive > patienceMin) return { arrive, start: null, end: null }
    free = start + serviceMin
    return { arrive, start, end: free }
  })
}

export const QUEUE_SETUP = { customers: 20, gapMin: 1, patienceMin: 8 }
export const QUEUE_MODES = [
  { icon: '📝', label: 'แบบเดิม', serviceMin: 2, md: 'จดออเดอร์บนกระดาษ ทำทีละจาน ทอนเงินสด ใช้ **2 นาทีต่อคน** แต่ลูกค้ามา **ทุก 1 นาที** คิวจึงยาวขึ้นเรื่อย ๆ' },
  { icon: '📱', label: 'สั่งล่วงหน้า + QR', serviceMin: 1, md: 'ลูกค้าสั่งทางแชทก่อนมาถึง ป้าศรีจัดจานรอไว้ จ่ายด้วย **สแกน QR** ไม่ต้องทอน เหลือ **1 นาทีต่อคน** ทันกับลูกค้าที่มาพอดี' },
]
// นาทีที่ 0, 5, … 30 แล้วค้างฉากสรุปอีก 1 ช่วง (ฉากสุดท้ายของแต่ละแบบ)
const FRAMES = [0, 5, 10, 15, 20, 25, 30, 30]

function queueAt(rs: QueueResult[], t: number, patience: number) {
  const arrived = rs.filter((r) => r.arrive <= t)
  const left = arrived.filter((r) => r.start === null && r.arrive + patience <= t).length
  const served = arrived.filter((r) => r.end !== null && r.end <= t).length
  const waiting = arrived.filter((r) => (r.start === null ? r.arrive + patience > t : r.start > t)).length
  return { arrived: arrived.length, left, served, waiting, cooking: arrived.length - left - served - waiting }
}

function QueueRush() {
  const n = QUEUE_MODES.length * FRAMES.length
  const { ref, inView, active, jump, wait, tick } = useAutoCycle<HTMLDivElement>(n, 1800, 3600)
  const mi = Math.floor(active / FRAMES.length)
  const fi = active % FRAMES.length
  const t = FRAMES[fi]!
  const mode = QUEUE_MODES[mi]!
  const rs = simulateQueue(QUEUE_SETUP.customers, QUEUE_SETUP.gapMin, mode.serviceMin, QUEUE_SETUP.patienceMin)
  const q = queueAt(rs, t, QUEUE_SETUP.patienceMin)
  const clock = `12:${String(t).padStart(2, '0')}`
  const end = fi === FRAMES.length - 1
  return (
    <div ref={ref}>
      <AutoFrame badge="🎬 ภาพเคลื่อนไหว · สิ่งที่ผิดพลาด" title="เที่ยงวันที่ร้านป้าศรี: ลูกค้า 20 คน มาทุก 1 นาที" live={inView}>
        <Tabs items={QUEUE_MODES} active={mi} onJump={(i) => jump(i * FRAMES.length)} />
        <div className={`rounded-2xl p-4 ring-1 ${mi === 0 ? 'bg-rose-50/60 ring-rose-100' : 'bg-emerald-50/60 ring-emerald-100'}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white px-3 py-1 font-display text-lg text-brand-900 shadow-sm">🕛 {clock}</span>
            <span className="font-display text-sm text-slate-600">{mode.serviceMin} นาที/คน · รอเกิน {QUEUE_SETUP.patienceMin} นาทีแล้วเดินกลับ</span>
          </div>
          <div className="flex min-h-16 items-center gap-2 overflow-hidden rounded-xl bg-white/80 p-2 ring-1 ring-slate-200">
            <span className="shrink-0 text-3xl" aria-hidden>
              🏪
            </span>
            {q.cooking > 0 && (
              <span className="shrink-0 rounded-full bg-amber-100 px-2 text-2xl" aria-label="กำลังทำ">
                🍳🙂
              </span>
            )}
            <div className="flex flex-wrap gap-0.5 text-2xl" aria-label={`รอคิว ${q.waiting} คน`}>
              <AnimatePresence>
                {Array.from({ length: q.waiting }, (_, i) => (
                  <motion.span key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} aria-hidden>
                    {i > 4 ? '😣' : '🧍'}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat icon="😋" label="ได้กินแล้ว" value={q.served} tone="text-emerald-700" />
            <Stat icon="🧍" label="ยืนรอ" value={q.waiting} tone="text-brand-800" />
            <Stat icon="😤" label="เดินกลับ" value={q.left} tone="text-rose-600" />
          </div>
        </div>
        <Detail k={`${mi}-${end}`} icon={mode.icon} title={end ? `จบช่วงเที่ยง: เดินกลับ ${q.left} คน` : mode.label}>
          <Md text={end && q.left > 0 ? `ลูกค้า **${q.left} คน** รอไม่ไหวเดินกลับ ถ้าจานละ 50 บาท ร้านเสียรายได้ราว **${q.left * 50} บาท ต่อวัน** (ตัวเลขสมมุติ) ปัญหาไม่ได้อยู่ที่ฝีมือ แต่อยู่ที่ **ขั้นตอนรับออเดอร์และจ่ายเงินช้า**` : mode.md} />
        </Detail>
        <AutoTimeline
          n={FRAMES.length}
          active={fi}
          tick={tick}
          wait={wait}
          live={inView}
          onJump={(i) => jump(mi * FRAMES.length + i)}
          labelOf={(i) => (i === FRAMES.length - 1 ? 'สรุป' : `12:${String(FRAMES[i]).padStart(2, '0')}`)}
        />
      </AutoFrame>
    </div>
  )
}

function Stat({ icon, label, value, tone }: { icon: string; label: string; value: number; tone: string }) {
  return (
    <div className="rounded-xl bg-white px-2 py-2 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm text-slate-600">
        <span aria-hidden>{icon}</span> {label}
      </p>
      <motion.p key={value} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className={`font-display text-2xl ${tone}`}>
        {value}
      </motion.p>
    </div>
  )
}

export const RICE_WIDGETS = {
  'rice-journey': RiceJourney,
  'rice-cooker': RiceCooker,
  'pay-evolution': PayEvolution,
  'queue-rush': QueueRush,
}
