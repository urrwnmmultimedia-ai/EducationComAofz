import { useContext, useId, type ReactNode } from 'react'
import { DepthDefs } from '@/components/evolution/depth'
import { ArtGender, Bow, BOW, Lashes } from '@/components/evolution/gender'

// ภาพวิวัฒนาการ 8 ขั้นหลัก + 4 ขั้นย่อย (SVG ในโค้ด สไตล์เดียวกัน): เจ้าทุยน้อย → … → มนุษย์ฐานข้อมูล

const C = {
  hide: '#7b8aa3',
  hideDark: '#56647d',
  belly: '#a9b5c8',
  horn: '#f3e6c8',
  hornLine: '#cdb88f',
  nose: '#d5c3bb',
  eye: '#0f1f3d',
  skin: '#f2c9a0',
  skinShade: '#e0b088',
  hair: '#24253a',
  shirt: '#ffffff',
  line: '#22397a',
  shorts: '#22397a',
  gold: '#e7b62a',
  goldDark: '#a67a00',
  book: '#1f56d6',
  sky: '#1c8bdf',
  suit: '#1d2b63',
  // สีระหว่างทางจากหนังควายเป็นผิวคน
  mid1: '#a99ca3',
  mid2: '#dcb59c',
}

// ความยาวเขา: ลูกควายเขางอกยาวขึ้น (0–40) แล้วสั้นลงเรื่อย ๆ เมื่อกลายเป็นคน (50–75)
const HORN = { calf: 0.45, walk: 0.62, ears: 0.78, pencil: 0.92, rise: 1.05, ask: 1.05, read: 0.96, note: 0.86, stand: 0.76, key: 0.62, half: 0.44 }

// เขาหนึ่งข้าง: โคนอยู่ที่ (x, y) ต้องวาดก่อนหัว ให้หัวทับโคนจะได้ติดกับตัว · dir -1 = ซ้าย, 1 = ขวา
function Horn({ x, y, dir, size }: { x: number; y: number; dir: 1 | -1; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${dir * size} ${size})`} stroke={C.hornLine} strokeLinecap="round" strokeLinejoin="round">
      <path d="M-6 0C2-1 10-5 12-19C19-10 18 5 4 8C-1 9-5 6-6 0Z" fill={C.horn} strokeWidth="1.3" />
      <path d="M4 -1q2 3 2 7M9 -5q3 3 4 7M12 -10q3 2 4.5 4" fill="none" strokeWidth="0.9" />
    </g>
  )
}

// หัวตัวเดียวกันทุกขั้น: m = 0 หัวควาย → 1 หน้าคน (ปากยื่นหด หูเล็กลง สีผิวเปลี่ยน มีผม)
function Head({ cy, horn, m = 0, skin = C.hide, glasses = false }: { cy: number; horn: number; m?: number; skin?: string; glasses?: boolean }) {
  const rx = 20 - 4 * m
  const ear = 60 - rx - 2
  const female = useContext(ArtGender)
  return (
    <g className="ev-head">
      {female && m >= 0.8 && (
        // ผมยาวของร่างหญิง (อยู่หลังหน้า)
        <path d={`M${60 - rx - 1} ${cy - 6}Q${60 - rx - 7} ${cy + 16} ${60 - rx - 2} ${cy + 24}Q${60 - rx + 8} ${cy + 22} ${60 - rx + 5} ${cy + 6}H${60 + rx - 5}Q${60 + rx - 8} ${cy + 22} ${60 + rx + 2} ${cy + 24}Q${60 + rx + 7} ${cy + 16} ${60 + rx + 1} ${cy - 6}Q60 ${cy - 30} ${60 - rx - 1} ${cy - 6}Z`} fill={C.hair} />
      )}
      {horn > 0 && <Horn x={60 - rx + 7} y={cy - 11} dir={-1} size={horn} />}
      {horn > 0 && <Horn x={60 + rx - 7} y={cy - 11} dir={1} size={horn} />}
      {m < 1 ? (
        <>
          <ellipse cx={ear} cy={cy - 3} rx={7 - 2 * m} ry={4 - m} fill={skin} transform={`rotate(-20 ${ear} ${cy - 3})`} />
          <ellipse cx={120 - ear} cy={cy - 3} rx={7 - 2 * m} ry={4 - m} fill={skin} transform={`rotate(20 ${120 - ear} ${cy - 3})`} />
        </>
      ) : (
        // คนเต็มตัว: หูกลมข้างหัว
        [60 - rx, 60 + rx].map((x) => <ellipse key={x} cx={x} cy={cy + 1} rx="3.4" ry="4.6" fill={skin} />)
      )}
      <ellipse cx="60" cy={cy} rx={rx} ry={18 - 2 * m} fill={skin} />
      {m > 0 && <path d={`M${60 - rx + 2} ${cy - 7}q${rx - 2} ${-14 - 6 * m} ${2 * rx - 4} 0q${-rx + 2} ${-3 - 2 * m} ${-2 * rx + 4} 0z`} fill={C.hair} />}
      <ellipse cx="60" cy={cy + 9 - m} rx={13 - 9 * m} ry={8 - 5.4 * m} fill={m > 0.5 ? C.skinShade : C.nose} />
      <circle cx={60 - 5 + 3 * m} cy={cy + 9 - m} r={1.8 - m} fill={C.hideDark} />
      <circle cx={60 + 5 - 3 * m} cy={cy + 9 - m} r={1.8 - m} fill={C.hideDark} />
      {m > 0 && <path d={`M55 ${cy + 12}q5 ${2 + 2 * m} 10 0`} stroke={C.eye} strokeWidth="1.5" fill="none" strokeLinecap="round" />}
      {[52, 68].map((x) => (
        <g key={x}>
          <circle cx={x} cy={cy - 2} r="2.6" fill={C.eye} />
          <circle cx={x + 0.8} cy={cy - 2.8} r="0.9" fill="#fff" />
        </g>
      ))}
      {female && (
        <>
          <Lashes x={52} y={cy - 2} r={glasses ? 5.5 : 3} side={-1} />
          <Lashes x={68} y={cy - 2} r={glasses ? 5.5 : 3} side={1} />
        </>
      )}
      {glasses && (
        <g fill="none" stroke={C.line} strokeWidth="1.8">
          <circle cx="52" cy={cy - 2} r="6" />
          <circle cx="68" cy={cy - 2} r="6" />
          <path d={`M58 ${cy - 2}h4`} />
        </g>
      )}
      {female && <Bow x={60 + rx - 7} y={cy - 16 + m * 2} s={0.95} />}
    </g>
  )
}

function Shadow({ rx = 30, cy = 106 }: { rx?: number; cy?: number }) {
  return <ellipse cx="60" cy={cy} rx={rx} ry="4.5" fill="#0f1f3d" opacity=".1" />
}

function StageAsk() {
  // ทุยช่างสงสัย: นั่งกับพื้น ยกมือเกาคาง มีเครื่องหมายคำถาม
  return (
    <>
      <Shadow />
      <ellipse cx="60" cy="90" rx="23" ry="15" fill={C.hide} />
      <ellipse cx="60" cy="93" rx="13" ry="9" fill={C.belly} opacity=".7" />
      <ellipse cx="42" cy="102" rx="10" ry="5" fill={C.hideDark} />
      <ellipse cx="78" cy="102" rx="10" ry="5" fill={C.hideDark} />
      <Head cy={60} horn={HORN.ask} />
      <path d="M82 92q4-10-9-14" stroke={C.hide} strokeWidth="8" fill="none" strokeLinecap="round" />
      <circle cx="73" cy="78" r="4.5" fill={C.hideDark} />
      <g transform="translate(103 24)">
        <circle r="11" fill={C.gold} />
        <path d="M-3.5-3c0-4 7-4 7 0 0 3-3.5 3-3.5 6" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cy="7" r="1.6" fill="#fff" />
      </g>
    </>
  )
}

function StageRead() {
  // ทุยหัดอ่าน: คุกเข่าตัวสูงขึ้น ใส่แว่น อ่านตาราง
  return (
    <>
      <Shadow />
      <ellipse cx="60" cy="85" rx="22" ry="19" fill={C.hide} />
      <ellipse cx="45" cy="102" rx="12" ry="5.5" fill={C.hideDark} />
      <ellipse cx="75" cy="102" rx="12" ry="5.5" fill={C.hideDark} />
      <Head cy={52} horn={HORN.read} glasses />
      <path d="M38 76l22 5 22-5v19l-22 5-22-5z" fill={C.book} />
      <path d="M60 81v19" stroke="#fff" strokeWidth="1.5" />
      <path d="M43 83l12 2.6M43 89l12 2.6M65 85.6l12-2.6M65 91.6l12-2.6" stroke="#fff" strokeWidth="1.3" opacity=".85" />
      <circle cx="38" cy="86" r="5.5" fill={C.hideDark} />
      <circle cx="82" cy="86" r="5.5" fill={C.hideDark} />
    </>
  )
}

function StageNote() {
  // ทุยนักจดบันทึก: ย่อเข่ากำลังจะลุก สะพายกระเป๋า จดลงตาราง
  return (
    <>
      <Shadow rx={26} />
      <path d="M50 86q-14 6-4 18M70 86q14 6 4 18" stroke={C.hideDark} strokeWidth="10" fill="none" strokeLinecap="round" />
      <ellipse cx="60" cy="77" rx="20" ry="19" fill={C.hide} />
      <path d="M46 62l24 26" stroke={C.shorts} strokeWidth="4" />
      <rect x="68" y="82" width="15" height="13" rx="4" fill={C.shorts} />
      <Head cy={46} horn={HORN.note} glasses />
      <rect x="34" y="68" width="30" height="27" rx="3" fill="#b07a45" />
      <rect x="37" y="72" width="24" height="21" rx="1.5" fill="#fff" />
      <rect x="44" y="66" width="10" height="5" rx="1.5" fill="#8d9cb6" />
      <rect x="37" y="72" width="24" height="6" fill={C.book} opacity=".3" />
      <path d="M37 78h24M37 84h24M37 89h24M45 72v21M53 72v21" stroke={C.book} strokeWidth="1" opacity=".75" />
      <circle cx="35" cy="84" r="5" fill={C.hideDark} />
      <g transform="rotate(35 68 80)">
        <rect x="66" y="68" width="4.5" height="18" rx="1" fill={C.gold} stroke={C.goldDark} strokeWidth=".8" />
        <path d="M66 86h4.5l-2.25 5z" fill="#f3e6c8" />
      </g>
      <circle cx="69" cy="80" r="5" fill={C.hideDark} />
    </>
  )
}

// ร่างยืนสองขา (65–75): ยิ่งคะแนนสูง ตัวยิ่งสูง · skin = สีแขนขาที่ค่อย ๆ เป็นสีผิวคน
function Standing({ top, skin, hoof }: { top: number; skin: string; hoof: string }) {
  const hip = top + 27
  const female = useContext(ArtGender)
  return (
    <>
      <Shadow rx={24} cy={108} />
      {[48, 63].map((x) => (
        <g key={x}>
          <rect x={x} y={hip + 6} width="9" height={101 - hip} rx="3" fill={skin} />
          <rect x={x - 1.5} y="102" width="12" height="6" rx="3" fill={hoof} />
        </g>
      ))}
      {female ? (
        <path data-skirt d={`M43 ${hip}h34l6 16q-23 5-46 0z`} fill={C.shorts} />
      ) : (
        <rect x="42" y={hip} width="36" height="11" rx="3" fill={C.shorts} />
      )}
      <Shirt y={top} h={29} />
    </>
  )
}

function StageStand() {
  // ทุยยืนสองขา: ยืนตรงครั้งแรก ใส่เสื้อนักเรียน ถือแผนผังความสัมพันธ์ของตาราง
  return (
    <>
      <Standing top={58} skin={C.hide} hoof={C.hideDark} />
      <path d="M41 65L32 82M79 65l9 14" stroke={C.hide} strokeWidth="8.5" fill="none" strokeLinecap="round" />
      <circle cx="32" cy="83" r="5" fill={C.hideDark} />
      <rect x="80" y="72" width="28" height="24" rx="3" fill="#fff" stroke={C.book} strokeWidth="1.6" />
      <g fill={C.book}>
        <rect x="84" y="76" width="9" height="7" rx="1" />
        <rect x="96" y="76" width="9" height="7" rx="1" />
        <rect x="90" y="87" width="9" height="6" rx="1" />
      </g>
      <path d="M88.500 83v2.500h12v-2.500M94.500 85.500v2" stroke={C.book} strokeWidth="1.2" fill="none" />
      <circle cx="82" cy="84" r="5" fill={C.hideDark} />
      <Head cy={40} horn={HORN.stand} glasses />
    </>
  )
}

function StageKey() {
  // ทุยถือกุญแจ: สูงขึ้น หน้าเริ่มเป็นคน ผูกเนกไท ชูกุญแจทอง (คีย์หลัก)
  return (
    <>
      <Standing top={54} skin={C.mid1} hoof={C.hideDark} />
      <path d="M60 60l-4 6 4 16 4-16z" fill={C.book} />
      <path d="M41 61L31 80" stroke={C.mid1} strokeWidth="8.5" fill="none" strokeLinecap="round" />
      <circle cx="31" cy="81" r="4.5" fill={C.mid1} />
      <path d="M79 61q12-2 13-19" stroke={C.mid1} strokeWidth="8.5" fill="none" strokeLinecap="round" />
      <g transform="translate(97 20) rotate(20)">
        <circle r="8" fill={C.gold} stroke={C.goldDark} strokeWidth="1.4" />
        <circle r="3.2" fill="#fff7dc" stroke={C.goldDark} strokeWidth="1" />
        <rect x="-2" y="7" width="4" height="18" rx="1" fill={C.gold} stroke={C.goldDark} strokeWidth="1" />
        <rect x="2" y="17" width="5" height="3" rx="1" fill={C.gold} stroke={C.goldDark} strokeWidth=".8" />
        <rect x="2" y="21" width="4" height="3" rx="1" fill={C.gold} stroke={C.goldDark} strokeWidth=".8" />
      </g>
      <circle cx="92" cy="42" r="4.5" fill={C.mid1} />
      <text x="105" y="58" textAnchor="middle" fontSize="8" fontWeight="800" fill={C.goldDark}>
        PK
      </text>
      <Head cy={36} horn={HORN.key} m={0.4} skin={C.mid1} glasses />
    </>
  )
}

function StageHalf() {
  // ครึ่งทุยครึ่งคน: หน้าคนแล้ว ยังมีเขาและหูทุยเล็ก ๆ พิมพ์ SQL บนแท็บเล็ต
  return (
    <>
      <Standing top={50} skin={C.mid2} hoof={C.suit} />
      <path d="M60 56l-4 6 4 15 4-15z" fill={C.book} />
      <path d="M41 57q-13 8-2 24M79 57q13 8 2 24" stroke={C.mid2} strokeWidth="8" fill="none" strokeLinecap="round" />
      <rect x="39" y="66" width="42" height="26" rx="3.5" fill={C.line} />
      <rect x="42" y="69" width="36" height="20" rx="1.5" fill={C.sky} />
      <text x="60" y="77" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#fff">
        SELECT *
      </text>
      <path d="M45 81h30M45 85h30M55 81v8M66 81v8" stroke="#fff" strokeWidth=".9" opacity=".85" />
      <circle cx="39" cy="82" r="4.5" fill={C.mid2} />
      <circle cx="81" cy="82" r="4.5" fill={C.mid2} />
      <Head cy={32} horn={HORN.half} m={0.8} skin={C.mid2} glasses />
    </>
  )
}

function Shirt({ y = 62, h = 30 }: { y?: number; h?: number }) {
  return (
    <>
      <path d={`M40 ${y + 4}c4-4 10-4 20-4s16 0 20 4l4 ${h}H36z`} fill={C.shirt} stroke={C.line} strokeWidth="1.6" />
      <path d={`M52 ${y}l8 8 8-8`} fill="none" stroke={C.line} strokeWidth="1.6" />
      <rect x="66" y={y + 12} width="8" height="6" rx="1" fill="none" stroke={C.line} strokeWidth="1.2" />
    </>
  )
}

function Stage5() {
  const female = useContext(ArtGender)
  // มนุษย์ฐานข้อมูล: คนเดิมจากร่างก่อนหน้า (หัว ชุด แว่น สัดส่วนเดียวกัน) โตเต็มที่ ใส่เสื้อสูท ชูฐานข้อมูล
  return (
    <>
      <Standing top={48} skin={C.skin} hoof={C.suit} />
      {/* ขายาว + เสื้อสูททับเสื้อนักเรียน */}
      {female ? <path data-skirt d="M41 80h38l6 17q-25 5-50 0z" fill={C.shorts} /> : <path d="M48 82h9v20h-9zM63 82h9v20h-9z" fill={C.shorts} />}
      <path d="M40 52c3-3 7-4 12-4l8 20 8-20c5 0 9 1 12 4l4 33H36z" fill={C.suit} />
      <path d="M52 48l8 8 8-8-8 20z" fill={C.shirt} stroke={C.line} strokeWidth="1" />
      <path d="M60 55l-3.5 5 3.5 13 3.5-13z" fill={C.book} />
      <g transform="translate(70 66)">
        <circle r="5" fill={C.gold} stroke={C.goldDark} strokeWidth=".8" />
        <path d="M-2.6-1.8v3.6c0 1.6 5.2 1.6 5.2 0v-3.6M-2.6 0c0 1.6 5.2 1.6 5.2 0" stroke="#fff" strokeWidth=".8" fill="none" />
        <ellipse cy="-1.8" rx="2.6" ry="1" fill="#fff" />
      </g>
      <path d="M41 56q-12 9-5 24" stroke={C.suit} strokeWidth="8.5" fill="none" strokeLinecap="round" />
      <circle cx="36" cy="82" r="4.5" fill={C.skin} />
      <path d="M79 56q12 2 17-11" stroke={C.suit} strokeWidth="8.5" fill="none" strokeLinecap="round" />
      <circle cx="96.500" cy="43" r="4.5" fill={C.skin} />
      <g transform="translate(98 17)" stroke={C.line} strokeWidth="1">
        {[14, 7, 0].map((y) => (
          <g key={y} transform={`translate(0 ${y})`}>
            <path d="M-11 0v5c0 2 5 3.4 11 3.4s11-1.4 11-3.4V0z" fill={C.sky} />
            <ellipse rx="11" ry="3.4" fill="#b8e4ff" />
          </g>
        ))}
      </g>
      <Head cy={30} horn={0} m={1} skin={C.skin} glasses />
      <Sparkle x={20} y={24} s={1.2} />
      <Sparkle x={32} y={9} s={0.7} fill={C.sky} />
      <Sparkle x={108} y={66} s={0.9} />
    </>
  )
}

function Stage0() {
  // เจ้าทุยน้อย: ลูกควายตัวเล็กที่สุด เขาเพิ่งโผล่
  return (
    <>
      <ellipse cx="62" cy="102" rx="30" ry="4.5" fill="#0f1f3d" opacity=".1" />
      <Calf size={0.72} horn={HORN.calf} />
    </>
  )
}

// ---------- วิวัฒนาการย่อยช่วงเกรด 0 (10/20/30/40 คะแนน): ลูกควายค่อย ๆ โตและลุกขึ้น ----------
// ตัวลูกควายเดินสี่ขา (ใช้ร่วม) — tilt = ยกตัวด้านหน้าขึ้น (หมุนรอบขาหลัง) · step = ก้าวขาหน้า · earsUp = หูผึ่ง
function Calf({ size = 1, tilt = 0, step = 0, earsUp = false, horn, children }: { tilt?: number; step?: number; earsUp?: boolean; horn: number; size?: number; children?: ReactNode }) {
  const female = useContext(ArtGender)
  return (
    <g transform={`translate(64 100) scale(${size}) translate(-64 -100) rotate(${tilt} 88 100)`}>
      <path d="M95 70c8 2 10 10 6 16" stroke={C.hideDark} strokeWidth="3" fill="none" strokeLinecap="round" />
      {[78, 88].map((x) => (
        <rect key={x} x={x - 4} y="76" width="8" height="24" rx="3" fill={C.hideDark} />
      ))}
      <g transform={`rotate(${step} 54 78)`}>
        <rect x="50" y="76" width="8" height="24" rx="3" fill={C.hideDark} />
      </g>
      <g transform={`rotate(${-step * 0.6} 44 78)`}>
        <rect x="40" y="76" width="8" height="24" rx="3" fill={C.hideDark} />
      </g>
      <ellipse cx="68" cy="70" rx="30" ry="18" fill={C.hide} />
      <ellipse cx="62" cy="64" rx="18" ry="7" fill="#fff" opacity=".12" />
      <ellipse cx="66" cy="78" rx="18" ry="8" fill={C.belly} opacity=".6" />
      <Horn x={32} y={47} dir={-1} size={horn} />
      <Horn x={45} y={47} dir={1} size={horn} />
      {earsUp ? (
        <>
          <ellipse cx="26" cy="46" rx="4" ry="9" fill={C.hideDark} transform="rotate(-35 26 46)" />
          <ellipse cx="26" cy="46" rx="2" ry="5.5" fill="#e8b4b0" transform="rotate(-35 26 46)" />
          <ellipse cx="51" cy="47" rx="4" ry="9" fill={C.hideDark} transform="rotate(35 51 47)" />
          <ellipse cx="51" cy="47" rx="2" ry="5.5" fill="#e8b4b0" transform="rotate(35 51 47)" />
        </>
      ) : (
        <ellipse cx="50" cy="52" rx="7" ry="3.5" fill={C.hideDark} transform="rotate(25 50 52)" />
      )}
      <ellipse cx="38" cy="58" rx="16" ry="14" fill={C.hide} />
      <ellipse cx="34" cy="53" rx="8" ry="5" fill="#fff" opacity=".14" />
      <ellipse cx="28" cy="64" rx="9" ry="7" fill={C.nose} />
      <circle cx="25" cy="64" r="1.5" fill={C.hideDark} />
      <circle cx="40" cy="54" r="2.8" fill={C.eye} />
      <circle cx="41" cy="53" r="1.1" fill="#fff" />
      {female && (
        <>
          <Lashes x={40} y={54} r={3.2} side={1} />
          <Bow x={39} y={45} s={0.9} />
        </>
      )}
      {children}
    </g>
  )
}

function Sparkle({ x, y, s = 1, fill = C.gold }: { x: number; y: number; s?: number; fill?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-6C1-1 1-1 6 0 1 1 1 1 0 6-1 1-1 1-6 0-1-1-1-1 0-6z" fill={fill} />
}

function StageWalk() {
  // ทุยน้อยหัดเดิน: ก้าวขาหน้า ฝุ่นฟุ้งด้านหลัง
  return (
    <>
      <ellipse cx="62" cy="102" rx="40" ry="5" fill="#0f1f3d" opacity=".1" />
      <g fill="#c7d0dd">
        <circle cx="104" cy="98" r="4" />
        <circle cx="111" cy="94" r="3" />
        <circle cx="113" cy="100" r="2.4" />
      </g>
      <path d="M100 80h10M103 86h8" stroke="#a9b5c8" strokeWidth="2" strokeLinecap="round" />
      <Calf size={0.8} horn={HORN.walk} step={-22} />
    </>
  )
}

function StageEars() {
  // ทุยน้อยหูผึ่ง: หูตั้งฟัง มีโน้ตเสียงลอยมา
  return (
    <>
      <ellipse cx="62" cy="102" rx="40" ry="5" fill="#0f1f3d" opacity=".1" />
      <Calf size={0.87} horn={HORN.ears} earsUp step={-8} />
      <g fill={C.sky} transform="translate(-4 -9)">
        <path d="M10 26v-12l9-3v12" stroke={C.sky} strokeWidth="1.8" fill="none" />
        <circle cx="8" cy="27" r="3" />
        <circle cx="17" cy="24" r="3" />
      </g>
      <path d="M8 40q-4 6 0 12M3 37q-6 9 0 18" stroke={C.sky} strokeWidth="1.8" fill="none" strokeLinecap="round" opacity=".7" />
    </>
  )
}

function StagePencil() {
  // ทุยน้อยคาบดินสอ: คาบดินสอ ข้าง ๆ มีกระดาษจดข้อมูล
  return (
    <>
      <ellipse cx="62" cy="102" rx="40" ry="5" fill="#0f1f3d" opacity=".1" />
      <g transform="rotate(-8 104 92)">
        <rect x="94" y="80" width="20" height="22" rx="2" fill="#fff" stroke="#c3cfe1" />
        <path d="M97 86h14M97 91h14M97 96h10" stroke={C.book} strokeWidth="1.2" opacity=".7" />
      </g>
      <Calf size={0.94} horn={HORN.pencil} earsUp step={-6}>
        <g transform="rotate(-12 22 68)">
          <rect x="4" y="66" width="26" height="5" rx="1" fill={C.gold} stroke={C.goldDark} strokeWidth=".8" />
          <path d="M4 66l-5 2.5 5 2.5z" fill="#f3e6c8" />
          <rect x="27" y="66" width="4" height="5" rx="1" fill="#f39a8f" />
        </g>
      </Calf>
    </>
  )
}

function StageRise() {
  // ทุยน้อยใกล้ผ่าน: ยกตัวด้านหน้าขึ้น เกือบนั่ง/ยืนได้ มีประกายรอบตัว
  return (
    <>
      <ellipse cx="66" cy="102" rx="34" ry="5" fill="#0f1f3d" opacity=".1" />
      <Calf horn={HORN.rise} earsUp tilt={18} step={-30} />
      <Sparkle x={18} y={24} s={1.2} />
      <Sparkle x={36} y={10} s={0.8} />
      <Sparkle x={102} y={34} s={0.9} fill={C.sky} />
      <path d="M96 18v-10M91 13l5-5 5 5" stroke={C.gold} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
}

// สีที่ได้เฉดนูน (สีตา/ดำเล็ก ๆ ไม่ต้อง)
const SHADED = [C.hide, C.hideDark, C.belly, C.horn, C.nose, C.skin, C.hair, C.shirt, C.shorts, C.gold, C.book, C.sky, C.suit, C.mid1, C.mid2, C.skinShade, '#b07a45', '#c3cfe1', BOW]

// ลำดับภาพ = ลำดับขั้นทั้งหมด (EVO_STAGES): ขั้นแรก + ขั้นย่อย 4 ภาพ + ขั้นหลัก 7 ภาพ
const STAGES = [Stage0, StageWalk, StageEars, StagePencil, StageRise, StageAsk, StageRead, StageNote, StageStand, StageKey, StageHalf, Stage5]

export function EvolutionArt({ stage, className = 'size-24', title, female }: { stage: number; className?: string; title?: string; female?: boolean }) {
  const own = useContext(ArtGender)
  const Art = STAGES[Math.max(0, Math.min(STAGES.length - 1, stage))] ?? Stage0
  const id = `ev${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg id={id} viewBox="0 0 120 120" className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <DepthDefs id={id} colors={SHADED} />
      <ellipse cx="62" cy="106" rx="46" ry="10" fill={`url(#${id}floor)`} />
      <g filter={`url(#${id}body)`}>
        <ArtGender.Provider value={female ?? own}>
          <Art />
        </ArtGender.Provider>
      </g>
    </svg>
  )
}
