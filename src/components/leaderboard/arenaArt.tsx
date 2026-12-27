import { useId } from 'react'
import type { World } from '@/components/evolution/journeyScenery'

// ฉากและแท่นของหน้าอันดับ วาดเป็นภาพเวกเตอร์ทั้งหมด: ม.3 ป่า · ม.5 ทุ่งนายามเย็น

// เลขสุ่มแบบคงที่ ฉากหน้าตาเดิมทุกครั้งที่เปิด
function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i)

// พุ่มใบ = ใบกลมหลายใบซ้อนกัน ด้านล่างเข้ม ด้านบนรับแสง
function Foliage({ cx, cy, rx, ry, seed, tones, n = 40 }: { cx: number; cy: number; rx: number; ry: number; seed: number; tones: [string, string, string]; n?: number }) {
  const rnd = seeded(seed)
  return (
    <g>
      <ellipse cx={cx} cy={cy + ry * 0.12} rx={rx * 0.86} ry={ry * 0.82} fill={tones[0]} />
      {range(n).map((i) => {
        const layer = Math.floor((i / n) * 3)
        const a = rnd() * Math.PI * 2
        const d = Math.sqrt(rnd())
        const x = cx + Math.cos(a) * d * rx * (0.95 - layer * 0.12)
        const y = cy + Math.sin(a) * d * ry * (0.9 - layer * 0.1) - layer * ry * 0.14
        const r = Math.min(rx, ry) * (0.2 + rnd() * 0.12)
        return <ellipse key={i} cx={x} cy={y} rx={r * 1.15} ry={r * 0.85} fill={tones[layer]} transform={`rotate(${Math.round(rnd() * 70 - 35)} ${x} ${y})`} />
      })}
    </g>
  )
}

// ต้นไม้ (แท่นของลิง): ลำต้นมีเปลือกและรากยืดตามความสูง + พุ่มใบด้านบนที่ลิงเหยียบ
export function TreeStand({ height, width, seed }: { height: number; width: number; seed: number }) {
  const id = useId()
  const crown = Math.round(Math.min(width * 0.55, Math.max(20, height * 0.62)))
  return (
    <span aria-hidden className="relative block w-full" style={{ height }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 w-full" style={{ height: height - crown * 0.3 }}>
        <defs>
          <linearGradient id={`${id}t`} x1="0" x2="1">
            <stop offset="0" stopColor="#4a2a12" />
            <stop offset="0.35" stopColor="#9a6434" />
            <stop offset="0.6" stopColor="#7c4a22" />
            <stop offset="1" stopColor="#35190a" />
          </linearGradient>
        </defs>
        <path d="M36 0 H64 C62 30 63 62 68 80 C72 90 84 93 96 100 H72 C66 96 60 93 56 100 H44 C40 93 34 96 28 100 H4 C16 93 28 90 32 80 C37 62 38 30 36 0 Z" fill={`url(#${id}t)`} />
        <path
          d="M43 6 C41 30 45 46 42 72 M52 0 C55 22 49 40 53 62 M58 30 C57 50 61 68 60 86 M38 80 C34 90 26 94 18 98 M63 80 C68 90 76 94 84 98"
          fill="none"
          stroke="#2b1407"
          strokeOpacity="0.6"
          strokeWidth="1.6"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {/* กิ่งแตกข้าง */}
        <path d="M38 34 C28 30 22 22 14 20 M62 46 C72 42 76 32 86 30" fill="none" stroke="#6b3f1c" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="absolute inset-x-0 top-0 w-full" style={{ height: crown }}>
        <Foliage cx={14} cy={40} rx={13} ry={11} seed={seed + 3} tones={['#14532d', '#166534', '#22a04a']} n={16} />
        <Foliage cx={86} cy={44} rx={13} ry={11} seed={seed + 5} tones={['#14532d', '#166534', '#22a04a']} n={16} />
        <Foliage cx={50} cy={29} rx={45} ry={28} seed={seed} tones={['#14532d', '#1b7a3a', '#35b558']} />
      </svg>
    </span>
  )
}

// เนินดิน (แท่นของควาย): ยอดเรียบให้ยืน ฐานบานออก มีชั้นดิน ก้อนกรวด และหญ้า
export function MoundStand({ height, seed }: { height: number; seed: number }) {
  const id = useId()
  const rnd = seeded(seed + 11)
  return (
    <span aria-hidden className="relative block w-full" style={{ height }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id={`${id}s`} x1="0" x2="1">
            <stop offset="0" stopColor="#8a5a22" />
            <stop offset="0.38" stopColor="#c08a43" />
            <stop offset="0.66" stopColor="#99662a" />
            <stop offset="1" stopColor="#57320f" />
          </linearGradient>
        </defs>
        <path d="M0 100 C10 92 8 62 10 34 C11 12 16 2 28 1 C40 4 58 -1 72 1 C86 3 90 14 91 36 C93 64 90 92 100 100 Z" fill={`url(#${id}s)`} />
        <path d="M12 34 C34 42 62 28 90 40 M9 66 C36 58 60 76 92 64" fill="none" stroke="#4a2a0c" strokeOpacity="0.45" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path d="M30 6 C24 30 30 52 22 80 M68 10 C74 34 66 60 78 88" fill="none" stroke="#4a2a0c" strokeOpacity="0.35" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {range(14).map((i) => (
          <ellipse key={i} cx={14 + rnd() * 72} cy={12 + rnd() * 82} rx={1.2 + rnd() * 2.6} ry={0.8 + rnd() * 1.8} fill={i % 3 ? '#e7c58a' : '#43260b'} opacity="0.65" />
        ))}
      </svg>
      {/* หญ้าบนยอดเนิน บังปลายกีบนิดเดียว = ยืนอยู่ในหญ้า */}
      <svg viewBox="0 0 100 16" preserveAspectRatio="none" className="absolute inset-x-0 -top-1.5 h-3 w-full">
        <path d="M10 16 C18 7 28 10 34 9 C50 6 66 12 76 8 C84 8 88 12 90 16 Z" fill="#4d7c0f" />
        <path
          d={range(17)
            .map((i) => `M${14 + i * 4.5} 12 l${(rnd() - 0.5) * 6} ${-4 - rnd() * 7}`)
            .join(' ')}
          stroke="#84cc16"
          strokeWidth="1.6"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  )
}

function SugarPalm({ x, y, h }: { x: number; y: number; h: number }) {
  const top = y - h
  return (
    <g className="tq-arena-sway" style={{ animationDelay: `${-x % 5}s` }}>
      <path d={`M${x} ${y} C${x - 3} ${y - h * 0.4} ${x + 6} ${y - h * 0.7} ${x + 2} ${top}`} stroke="#3b2410" strokeWidth={h * 0.06} fill="none" strokeLinecap="round" />
      {range(11).map((i) => {
        const a = -Math.PI + (i * Math.PI) / 8 - 0.25
        const l = h * 0.34
        const ex = x + 2 + Math.cos(a) * l
        const ey = top + Math.sin(a) * l * 0.75 + 6
        return <path key={i} d={`M${x + 2} ${top} Q${(x + 2 + ex) / 2} ${ey - l * 0.45} ${ex} ${ey + l * 0.18} Q${(x + 2 + ex) / 2} ${ey - l * 0.18} ${x + 2} ${top + 3}`} fill={i % 2 ? '#1f4d2b' : '#2f6b37'} />
      })}
      <circle cx={x - 3} cy={top + 6} r={h * 0.035} fill="#2b1a0a" />
      <circle cx={x + 8} cy={top + 7} r={h * 0.035} fill="#2b1a0a" />
    </g>
  )
}

// นกกระพือปีก บินจากขวาไปซ้ายข้ามฉาก
function Birds({ y, delay, color }: { y: number; delay: number; color: string }) {
  return (
    <g className="tq-arena-fly" style={{ animationDelay: `${delay}s` }}>
      {[
        [0, 0],
        [34, -16],
        [62, 6],
      ].map(([dx, dy]) => (
        <g key={dx} transform={`translate(${dx} ${y + dy!})`}>
          <path className="tq-arena-flap" d="M0 0 q7 -8 13 0 q6 -8 13 0" stroke={color} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
      ))}
    </g>
  )
}

function ForestScene({ id }: { id: string }) {
  const rnd = seeded(7)
  return (
    <>
      <rect width="800" height="600" fill={`url(#${id}sky)`} />
      <circle cx="610" cy="110" r="150" fill={`url(#${id}sun)`} />
      {/* ภูเขาไกลในหมอก */}
      <path d="M0 300 L90 210 L150 250 L260 150 L350 250 L430 205 L540 290 L640 190 L720 250 L800 215 V600 H0 Z" fill="#6d9f9a" />
      <path d="M0 340 Q100 260 200 310 T400 300 T600 320 T800 285 V600 H0 Z" fill="#3f7a63" />
      {/* หมอกลอยช้า ๆ ตามลม */}
      <g className="tq-arena-mist">
        <rect x="-200" y="270" width="1200" height="110" fill={`url(#${id}mist)`} />
      </g>
      <Birds y={205} delay={-4} color="#12343a" />
      {/* แนวป่ากลาง */}
      {range(15).map((i) => (
        <g key={i}>
          <rect x={i * 58 - 8 + rnd() * 20} y="330" width="7" height="90" fill="#3b2a18" opacity="0.8" />
          <Foliage cx={i * 58 + rnd() * 18} cy={318 + rnd() * 40} rx={38 + rnd() * 18} ry={46 + rnd() * 26} seed={i * 31 + 5} tones={['#14452b', '#1d5c36', '#2b7743']} n={18} />
        </g>
      ))}
      {/* ลำแสงลอดเรือนยอด */}
      <g fill="#fef9c3" className="tq-arena-ray">
        <path d="M520 0 L600 0 L430 600 L300 600 Z" />
        <path d="M660 0 L700 0 L640 600 L560 600 Z" />
        <path d="M200 0 L240 0 L120 600 L60 600 Z" />
      </g>
      <path d="M0 440 Q200 410 400 438 T800 430 V600 H0 Z" fill={`url(#${id}ground)`} />
      {/* ต้นใหญ่ขนาบสองข้าง + เรือนยอดด้านบน */}
      <path d="M-10 600 C40 520 30 260 8 0 H70 C62 250 66 480 130 600 Z" fill="#3a2412" />
      <path d="M810 600 C760 520 772 260 790 0 H730 C742 250 738 480 668 600 Z" fill="#3a2412" />
      <g className="tq-arena-sway-top">
        <Foliage cx={40} cy={20} rx={190} ry={80} seed={101} tones={['#0f3d24', '#175232', '#23703f']} n={70} />
      </g>
      <g className="tq-arena-sway-top" style={{ animationDelay: '-3s' }}>
        <Foliage cx={770} cy={10} rx={200} ry={90} seed={203} tones={['#0f3d24', '#175232', '#23703f']} n={70} />
      </g>
      {/* เถาวัลย์แกว่ง */}
      {['M150 0 C170 90 130 140 150 230', 'M655 0 C640 70 680 130 660 200'].map((d, i) => (
        <path key={d} className="tq-arena-vine" style={{ animationDelay: `${i * -2}s` }} d={d} stroke="#2f6b37" strokeWidth="4" fill="none" />
      ))}
      {/* ใบไม้ร่วง */}
      {range(12).map((i) => (
        <g key={i} className="tq-arena-leaf" style={{ animationDuration: `${9 + (i % 5) * 1.7}s`, animationDelay: `${-i * 1.9}s` }}>
          <ellipse cx={30 + ((i * 137) % 740)} cy={-10} rx="7" ry="3.5" fill={i % 3 ? '#a3c94a' : '#e0a93b'} />
        </g>
      ))}
      {/* พุ่มและหญ้าหน้าฉาก */}
      {range(46).map((i) => {
        const x = rnd() * 800
        const y = 480 + rnd() * 110
        return <path key={i} d={`M${x} ${y} q-4 -22 -16 -28 q14 2 18 20 q0 -30 10 -38 q4 22 -4 38 q8 -18 22 -20 q-12 10 -18 28 Z`} fill={i % 2 ? '#2f7d32' : '#1c5a27'} />
      })}
    </>
  )
}

function FieldScene({ id }: { id: string }) {
  const rnd = seeded(19)
  return (
    <>
      <rect width="800" height="600" fill={`url(#${id}sky)`} />
      <circle cx="560" cy="250" r="170" fill={`url(#${id}sun)`} />
      <circle cx="560" cy="262" r="40" fill="#ffedb0" />
      {/* เมฆยามเย็น */}
      {(
        [
          [140, 90, 90],
          [420, 60, 60],
          [690, 130, 80],
          [280, 170, 70],
        ] as const
      ).map(([x, y, w], i) => (
        <g key={x} fill="#fff1e0" opacity="0.55" className="tq-arena-cloud" style={{ animationDelay: `${i * -17}s` }}>
          <ellipse cx={x} cy={y} rx={w} ry={w * 0.16} />
          <ellipse cx={x - w * 0.3} cy={y - w * 0.12} rx={w * 0.45} ry={w * 0.18} />
          <ellipse cx={x + w * 0.25} cy={y - w * 0.08} rx={w * 0.4} ry={w * 0.15} />
        </g>
      ))}
      <Birds y={215} delay={-2} color="#43202a" />
      <Birds y={150} delay={-15} color="#43202a" />
      <path d="M0 310 Q90 230 190 300 T420 285 T640 305 T800 260 V600 H0 Z" fill="#8c6a86" />
      <path d="M0 330 Q140 296 300 326 T600 322 T800 318 V600 H0 Z" fill="#4f6b45" />
      {/* แนวต้นตาลและยุ้งข้าว */}
      <SugarPalm x={70} y={352} h={170} />
      <SugarPalm x={128} y={348} h={120} />
      <SugarPalm x={712} y={350} h={185} />
      <SugarPalm x={664} y={345} h={105} />
      <g>
        <path d="M196 318 L232 288 L268 318 Z" fill="#7a2e17" />
        <rect x="204" y="316" width="56" height="30" fill="#a8753f" />
        <rect x="225" y="326" width="14" height="20" fill="#43260b" />
        <path d="M208 346 v14 M256 346 v14 M232 346 v14" stroke="#43260b" strokeWidth="3" />
      </g>
      {/* ผืนนาไล่ระยะ: ผืนน้ำสะท้อนแสง คันนา และแถวข้าว */}
      <rect y="356" width="800" height="244" fill={`url(#${id}ground)`} />
      <path d="M0 372 H800 M0 408 H800 M0 462 H800" stroke="#6b4a1d" strokeWidth="6" />
      <path d="M400 356 L-160 600 M400 356 L150 600 M400 356 L650 600 M400 356 L960 600" stroke="#6b4a1d" strokeWidth="5" />
      <ellipse className="tq-arena-shimmer" cx="560" cy="392" rx="110" ry="9" fill="#ffd98a" />
      {(
        [
          [386, 46, 7],
          [426, 34, 12],
          [486, 26, 20],
          [560, 20, 30],
        ] as const
      ).map(([y, n, h], row) => (
        <path
          key={y}
          // รวงข้าวเอนตามลม ทีละแถว
          className="tq-arena-wind"
          style={{ animationDelay: `${row * -0.6}s` }}
          d={range(n)
            .map((i) => {
              const x = (i * 800) / (n - 1) + (rnd() - 0.5) * 12
              return `M${x} ${y} q-2 ${-h * 0.7} ${-h * 0.45} ${-h} M${x} ${y} q0 ${-h} 1 ${-h * 1.25} M${x} ${y} q2 ${-h * 0.7} ${h * 0.5} ${-h * 0.95}`
            })
            .join(' ')}
          stroke="#d9b23a"
          strokeWidth={h * 0.11 + 0.6}
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </>
  )
}

export function ArenaScene({ world }: { world: World }) {
  const id = useId()
  const forest = world === 'forest'
  return (
    <svg aria-hidden data-scene={world} viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" x2="0" y1="0" y2="1">
          {(forest
            ? [['0', '#1f6f78'], ['0.45', '#9fd3c7'], ['0.7', '#e8f4d9']]
            : [['0', '#38306b'], ['0.25', '#a8476b'], ['0.45', '#f08a4b'], ['0.62', '#fde3a0']]
          ).map(([o, c]) => (
            <stop key={o} offset={o} stopColor={c} />
          ))}
        </linearGradient>
        <radialGradient id={`${id}sun`}>
          <stop offset="0" stopColor="#fff7c2" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff7c2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}mist`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e6f4ea" stopOpacity="0" />
          <stop offset="0.5" stopColor="#e6f4ea" stopOpacity="0.5" />
          <stop offset="1" stopColor="#e6f4ea" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}ground`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={forest ? '#3f6b2a' : '#9c8a3a'} />
          <stop offset="1" stopColor={forest ? '#1d2f12' : '#4a3512'} />
        </linearGradient>
      </defs>
      {forest ? <ForestScene id={id} /> : <FieldScene id={id} />}
    </svg>
  )
}
