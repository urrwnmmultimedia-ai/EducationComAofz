/* eslint-disable react-refresh/only-export-components */
import { motion } from 'framer-motion'

// ฉากหลังของการเดินทาง: ลิงเริ่มจากป่า · ควายเริ่มจากทุ่งนา แล้วเปลี่ยนที่ตามขั้นหลัก 0–7
export type World = 'forest' | 'field'

type Kind = 'jungle' | 'savanna' | 'cave' | 'farm' | 'paddy' | 'ripe' | 'village' | 'town' | 'city'

const PLACES: Record<World, [string, Kind][]> = {
  forest: [
    ['ป่าลึก', 'jungle'],
    ['ป่าโปร่ง', 'jungle'],
    ['ทุ่งชายป่า', 'savanna'],
    ['หน้าถ้ำ', 'cave'],
    ['ไร่แรกของมนุษย์', 'farm'],
    ['หมู่บ้านนักประดิษฐ์', 'village'],
    ['เมืองนักออกแบบ', 'town'],
    ['เมืองเทคโนโลยี', 'city'],
  ],
  field: [
    ['ทุ่งนาบ้านเกิด', 'paddy'],
    ['คันนายามเช้า', 'paddy'],
    ['นาข้าวเขียวขจี', 'paddy'],
    ['นาข้าวออกรวง', 'ripe'],
    ['ลานข้าวข้างยุ้ง', 'farm'],
    ['หมู่บ้านกลางทุ่ง', 'village'],
    ['ตลาดในเมือง', 'town'],
    ['เมืองฐานข้อมูล', 'city'],
  ],
}

export const placeOf = (world: World, main: number): string => PLACES[world][main]?.[0] ?? PLACES[world][0]![0]

const LAND: Record<Kind, { sky: [string, string]; far: string; ground: string }> = {
  jungle: { sky: ['#0f766e', '#bbf7d0'], far: '#166534', ground: '#3f6212' },
  savanna: { sky: ['#0284c7', '#fef3c7'], far: '#65a30d', ground: '#a16207' },
  cave: { sky: ['#7c2d12', '#fed7aa'], far: '#78716c', ground: '#57534e' },
  farm: { sky: ['#0369a1', '#e0f2fe'], far: '#4d7c0f', ground: '#92400e' },
  paddy: { sky: ['#1d4ed8', '#fde68a'], far: '#15803d', ground: '#4d7c0f' },
  ripe: { sky: ['#c2410c', '#fef9c3'], far: '#a16207', ground: '#b45309' },
  village: { sky: ['#2563eb', '#fce7f3'], far: '#16a34a', ground: '#854d0e' },
  town: { sky: ['#4338ca', '#fbcfe8'], far: '#6366f1', ground: '#475569' },
  city: { sky: ['#020617', '#4c1d95'], far: '#312e81', ground: '#1e293b' },
}

const W = 800
const xs = (n: number) => Array.from({ length: n }, (_, i) => i)

function Tree({ x, h, leaf }: { x: number; h: number; leaf: string }) {
  return (
    <g>
      <path d={`M${x} 345 Q${x + 8} ${345 - h / 2} ${x} ${345 - h}`} stroke="#713f12" strokeWidth="16" fill="none" strokeLinecap="round" />
      <circle cx={x} cy={345 - h} r="46" fill={leaf} />
      <circle cx={x - 34} cy={368 - h} r="32" fill={leaf} />
      <circle cx={x + 36} cy={366 - h} r="34" fill={leaf} />
    </g>
  )
}

// ต้นข้าวเป็นแถว (เขียว / ออกรวงเหลือง)
function Rice({ y, color, grain }: { y: number; color: string; grain?: string }) {
  return (
    <g stroke={color} strokeWidth="3" strokeLinecap="round" fill="none">
      {xs(20).map((i) => {
        const x = i * 40 + (y % 3) * 9
        return (
          <g key={i}>
            <path d={`M${x} ${y} q-2 -14 -10 -20 M${x} ${y} q1 -16 2 -26 M${x} ${y} q4 -12 12 -18`} />
            {grain && <circle cx={x + 13} cy={y - 18} r="3.5" fill={grain} stroke="none" />}
          </g>
        )
      })}
    </g>
  )
}

function House({ x, wall, roof }: { x: number; wall: string; roof: string }) {
  return (
    <g>
      <path d={`M${x + 8} 345 V318 M${x + 82} 345 V318`} stroke="#57341a" strokeWidth="7" />
      <rect x={x} y="268" width="90" height="56" fill={wall} />
      <path d={`M${x - 14} 272 L${x + 45} 226 L${x + 104} 272 Z`} fill={roof} />
      <rect x={x + 34} y="288" width="22" height="36" fill="#451a03" />
    </g>
  )
}

function Tower({ x, w, h, fill, light }: { x: number; w: number; h: number; fill: string; light: string }) {
  return (
    <g>
      <rect x={x} y={345 - h} width={w} height={h} rx="4" fill={fill} />
      {xs(Math.floor((h - 20) / 26)).map((r) =>
        xs(Math.floor((w - 10) / 18)).map((c) => <rect key={`${r}-${c}`} x={x + 9 + c * 18} y={357 - h + r * 26} width="9" height="13" fill={light} opacity={(r * 3 + c) % 4 ? 0.9 : 0.25} />),
      )}
    </g>
  )
}

// ของประกอบฉาก 1 แผ่นกว้าง 800 (วางต่อกันสองแผ่นให้เลื่อนวนได้)
function Props({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'jungle':
      return (
        <>
          <Tree x={60} h={200} leaf="#15803d" />
          <Tree x={230} h={130} leaf="#16a34a" />
          <Tree x={520} h={230} leaf="#166534" />
          <Tree x={700} h={150} leaf="#22c55e" />
          <path d="M130 0 Q160 90 125 160 M610 0 Q585 70 620 130" stroke="#4ade80" strokeWidth="5" fill="none" />
          <text x="330" y="335" fontSize="34">🌿</text>
          <text x="620" y="340" fontSize="30">🍌</text>
        </>
      )
    case 'savanna':
      return (
        <>
          <Tree x={110} h={140} leaf="#4d7c0f" />
          <Tree x={580} h={170} leaf="#65a30d" />
          <text x="300" y="338" fontSize="34">🪨</text>
          <text x="710" y="340" fontSize="30">🌾</text>
        </>
      )
    case 'cave':
      return (
        <>
          <path d="M80 345 Q110 160 240 170 Q370 165 400 345 Z" fill="#a8a29e" />
          <path d="M170 345 Q175 245 240 245 Q305 245 312 345 Z" fill="#1c1917" />
          <Tree x={600} h={140} leaf="#4d7c0f" />
          <text x="420" y="338" fontSize="44">🔥</text>
        </>
      )
    case 'paddy':
    case 'ripe': {
      const ripe = kind === 'ripe'
      return (
        <>
          <Tree x={90} h={110} leaf="#166534" />
          <House x={560} wall="#d6a35c" roof="#92400e" />
          <rect x="0" y="312" width={W} height="34" fill="#7dd3fc" opacity="0.6" />
          <Rice y={318} color={ripe ? '#eab308' : '#4ade80'} grain={ripe ? '#fde047' : undefined} />
          <Rice y={343} color={ripe ? '#ca8a04' : '#22c55e'} grain={ripe ? '#facc15' : undefined} />
          <text x="330" y="160" fontSize="30">🕊️</text>
        </>
      )
    }
    case 'farm':
      return (
        <>
          <House x={90} wall="#fbbf24" roof="#b91c1c" />
          <Tree x={680} h={130} leaf="#15803d" />
          <Rice y={340} color="#a3e635" />
          <text x="420" y="330" fontSize="40">🌽</text>
          <text x="520" y="335" fontSize="40">🧺</text>
        </>
      )
    case 'village':
      return (
        <>
          <House x={60} wall="#fde68a" roof="#c2410c" />
          <House x={300} wall="#e7e5e4" roof="#0f766e" />
          <House x={610} wall="#fecaca" roof="#7c2d12" />
          <Tree x={510} h={130} leaf="#16a34a" />
          <text x="200" y="338" fontSize="38">⚙️</text>
        </>
      )
    case 'town':
      return (
        <>
          <Tower x={50} w={90} h={150} fill="#f59e0b" light="#fef9c3" />
          <Tower x={180} w={110} h={110} fill="#ec4899" light="#fdf2f8" />
          <Tower x={480} w={90} h={190} fill="#14b8a6" light="#ecfeff" />
          <Tower x={640} w={120} h={130} fill="#8b5cf6" light="#f5f3ff" />
          <text x="350" y="335" fontSize="42">🎨</text>
        </>
      )
    case 'city':
      return (
        <>
          <Tower x={30} w={90} h={230} fill="#1e1b4b" light="#67e8f9" />
          <Tower x={150} w={70} h={170} fill="#312e81" light="#fde047" />
          <Tower x={500} w={100} h={260} fill="#1e1b4b" light="#a5b4fc" />
          <Tower x={640} w={110} h={190} fill="#312e81" light="#67e8f9" />
          <path d="M120 130 Q310 60 500 100" stroke="#67e8f9" strokeWidth="3" strokeDasharray="4 12" fill="none" />
          <text x="300" y="120" fontSize="34">🛰️</text>
          <text x="390" y="338" fontSize="36">💾</text>
        </>
      )
  }
}

// sun 0–1 = เดินมาไกลแค่ไหนแล้ว ดวงอาทิตย์ยิ่งลอยสูง
export function Scenery({ world, main, sun, still }: { world: World; main: number; sun: number; still: boolean }) {
  const kind = PLACES[world][main]?.[1] ?? PLACES[world][0]![1]
  const land = LAND[kind]
  return (
    <svg aria-hidden data-scene={kind} viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" style={{ background: `linear-gradient(${land.sky[0]}, ${land.sky[1]} 80%)` }}>
      <circle cx="560" cy={230 - sun * 140} r="34" fill={kind === 'city' ? '#e2e8f0' : '#fde047'} opacity="0.95" />
      <path d="M0 290 Q100 200 230 270 T480 250 T800 270 V400 H0 Z" fill={land.far} opacity="0.75" />
      <rect y="340" width="800" height="60" fill={land.ground} />
      {/* ฉากเลื่อนผ่าน = กำลังเดินทาง (ควายในภาพหันซ้าย ฉากจึงเลื่อนไปทางขวา) */}
      <motion.g key={kind} animate={still ? undefined : { x: world === 'field' ? [-W, 0] : [0, -W] }} transition={{ duration: 26, repeat: Infinity, ease: 'linear' }}>
        <Props kind={kind} />
        <g transform={`translate(${W} 0)`}>
          <Props kind={kind} />
        </g>
      </motion.g>
      <path d="M0 372 H800" stroke="#fff" strokeOpacity="0.35" strokeWidth="5" strokeDasharray="3 26" strokeLinecap="round" />
    </svg>
  )
}
