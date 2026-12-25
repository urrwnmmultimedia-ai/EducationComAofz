import { motion } from 'framer-motion'

// ฉากท้องทุ่งหลังตัวละคร: สอบผ่าน = ทุ่งหญ้าเขียว ดอกไม้บาน ผีเสื้อ (คะแนนสูงมีรุ้ง)
// ยังไม่ผ่าน = ทุ่งแห้ง ดินแตก ฝุ่นปลิว แต่มีต้นอ่อนหนึ่งต้นรอฝน (ไม่ซ้ำเติม ให้มีหวัง)
// ก่อนพลังระเบิดเป็นทุ่งยามมืด แล้วค่อยเผยเมื่อ reveal

// กระจายแบบคงที่แต่ไม่เรียงเป็นแถว (mod ใช้เป็นเมล็ดคนละชุด)
const spread = (i: number, mod: number) => {
  const v = Math.sin((i + 1) * 12.9898 + mod * 78.233) * 43758.5453
  return v - Math.floor(v)
}

const LOOK = {
  lush: { sky: 'linear-gradient(#1e3a8a 0%, #38bdf8 45%, #fde68a 68%)', far: '#4ade80', mid: '#22c55e', near: '#15803d', blade: '#86efac' },
  dry: { sky: 'linear-gradient(#292524 0%, #78716c 45%, #d6a35c 68%)', far: '#b08a55', mid: '#92683a', near: '#6b4a2b', blade: '#d9b76f' },
}

const FLOWERS = ['#f472b6', '#fde047', '#ffffff', '#c084fc', '#fb7185']

export function Meadow({ passed, ratio, reveal, still }: { passed: boolean; ratio: number; reveal: boolean; still: boolean }) {
  const look = passed ? LOOK.lush : LOOK.dry
  const live = reveal && !still
  const flowers = passed ? 10 + Math.round(ratio * 34) : 0

  return (
    <div aria-hidden data-meadow={passed ? 'lush' : 'dry'} className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 transition-opacity duration-1000" style={{ background: look.sky, opacity: reveal ? 1 : 0 }} />

      {/* ดวงอาทิตย์: ทุ่งเขียวสว่างสดใส · ทุ่งแห้งแดดแรงสีส้มหม่น */}
      <motion.div
        className="absolute right-[10%] size-[14vmin] rounded-full"
        style={{ background: passed ? '#fef08a' : '#f59e0b', boxShadow: `0 0 8vmin 3vmin ${passed ? '#fde047aa' : '#ea580c66'}` }}
        initial={{ top: still ? '26%' : '62%' }}
        animate={{ top: reveal ? '26%' : '62%' }}
        transition={{ duration: still ? 0 : 1.6, ease: 'easeOut' }}
      />

      {passed && ratio >= 0.75 && reveal && (
        <motion.div
          className="absolute left-1/2 top-[30%] aspect-square w-[130vmax] -translate-x-1/2 rounded-full"
          style={{ background: 'radial-gradient(closest-side, transparent 80%, #a855f7 82%, #3b82f6 85%, #22c55e 88%, #fde047 91%, #fb923c 94%, #ef4444 97%, transparent 99%)' }}
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 0.55 }}
          transition={{ delay: still ? 0 : 0.8, duration: 1.5 }}
        />
      )}

      <div className="absolute inset-0 transition-[filter] duration-1000" style={{ filter: reveal ? 'none' : 'brightness(0.22) saturate(0.3)' }}>
        <svg viewBox="0 0 400 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[46%] w-full">
          <path d="M0 62 Q70 10 150 52 T300 40 T400 46 V200 H0 Z" fill={look.far} />
          <path d="M0 96 Q90 46 200 88 T400 76 V200 H0 Z" fill={look.mid} />
          <path d="M0 132 Q120 98 240 128 T400 120 V200 H0 Z" fill={look.near} />
          {!passed && (
            // รอยดินแตก
            <g stroke="#3f2a17" strokeWidth="1.2" fill="none" vectorEffect="non-scaling-stroke">
              <path d="M40 200 L58 170 L50 152 M58 170 L80 162" />
              <path d="M160 200 L150 176 L168 160 L162 142 M150 176 L128 168" />
              <path d="M300 200 L318 172 L308 150 M318 172 L346 164 L352 146" />
            </g>
          )}
        </svg>

        {!passed && (
          // ต้นไม้แห้ง
          <svg viewBox="0 0 60 80" className="absolute bottom-[30%] left-[6%] h-[18vmin]">
            <path d="M30 80 V34 M30 52 L14 34 L12 20 M14 34 L4 30 M30 42 L46 26 L48 10 M46 26 L57 22 M30 34 L24 18 L28 6" stroke="#44301c" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          </svg>
        )}

        {/* กอหญ้า: เขียวตั้งตรงไหวเบา ๆ · แห้งเอนล้ม */}
        {Array.from({ length: passed ? 44 : 24 }, (_, i) => (
          <motion.svg
            key={i}
            viewBox="0 0 24 30"
            className="absolute"
            style={{ left: `${spread(i, 101) * 100}%`, bottom: `${spread(i, 67) * 24}%`, height: `${2.4 + spread(i, 13) * (passed ? 4 : 2.4)}vmin`, transformOrigin: '50% 100%', rotate: passed ? 0 : (spread(i, 31) - 0.5) * 70 }}
            animate={live && passed ? { rotate: [-6, 6, -6] } : undefined}
            transition={{ duration: 2.4 + spread(i, 17), repeat: Infinity, ease: 'easeInOut' }}
          >
            <path d="M12 30 Q10 14 3 6 M12 30 Q12 12 13 1 M12 30 Q15 16 22 9" stroke={look.blade} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </motion.svg>
        ))}

        {/* ดอกไม้บานตามคะแนน */}
        {reveal &&
          Array.from({ length: flowers }, (_, i) => (
            <motion.svg
              key={i}
              viewBox="-10 -10 20 20"
              className="absolute"
              style={{ left: `${spread(i, 89) * 97}%`, bottom: `${2 + spread(i, 47) * 24}%`, width: `${2 + spread(i, 11) * 2.2}vmin` }}
              initial={still ? false : { scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: still ? 0 : 0.2 + spread(i, 53) * 1.4, type: 'spring', stiffness: 200, damping: 10 }}
            >
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx="0" cy="-5" rx="3.4" ry="5" fill={FLOWERS[i % FLOWERS.length]} transform={`rotate(${a})`} />
              ))}
              <circle r="3" fill="#f59e0b" />
            </motion.svg>
          ))}

        {!passed && reveal && (
          // ต้นอ่อนแห่งความหวัง
          <motion.svg
            viewBox="0 0 40 40"
            className="absolute bottom-[24%] left-[68%] h-[9vmin]"
            style={{ transformOrigin: '50% 100%', filter: 'drop-shadow(0 0 6px #86efac)' }}
            initial={still ? false : { scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: still ? 0 : 1.4, duration: 1.2, ease: 'backOut' }}
          >
            <path d="M20 40 V18" stroke="#4ade80" strokeWidth="3" strokeLinecap="round" />
            <path d="M20 22 Q6 22 4 10 Q18 8 20 22 Z M20 18 Q22 4 36 4 Q36 18 20 18 Z" fill="#4ade80" />
          </motion.svg>
        )}
      </div>

      {/* ผีเสื้อ (ผ่าน) · ฝุ่นและหญ้าแห้งกลิ้งตามลม (ยังไม่ผ่าน) */}
      {live &&
        passed &&
        Array.from({ length: 3 + Math.round(ratio * 5) }, (_, i) => (
          <motion.span
            key={i}
            className="absolute text-[4vmin]"
            style={{ left: `${8 + spread(i, 79) * 80}%`, top: `${42 + spread(i, 37) * 30}%` }}
            animate={{ x: [0, 30, -20, 0], y: [0, -40, -10, 0], scaleX: [1, 0.4, 1, 0.4, 1] }}
            transition={{ duration: 5 + spread(i, 23) * 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            🦋
          </motion.span>
        ))}
      {live && !passed && (
        <>
          {Array.from({ length: 16 }, (_, i) => (
            <motion.span
              key={i}
              className="absolute left-0 size-1.5 rounded-full bg-amber-200/60"
              style={{ top: `${45 + spread(i, 41) * 45}%` }}
              initial={{ x: '-5vw' }}
              animate={{ x: '105vw', y: [0, -18, 6, -10] }}
              transition={{ duration: 4 + spread(i, 19) * 4, delay: spread(i, 29) * 3, repeat: Infinity, ease: 'linear' }}
            />
          ))}
          <motion.svg
            viewBox="-20 -20 40 40"
            className="absolute bottom-[14%] left-0 size-[9vmin]"
            animate={{ x: ['-15vw', '110vw'], y: [0, -30, 0, -18, 0, -26, 0], rotate: 1440 }}
            transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
          >
            <g fill="none" stroke="#c99a55" strokeWidth="1.6">
              <circle r="15" />
              <ellipse rx="16" ry="7" transform="rotate(30)" />
              <ellipse rx="16" ry="7" transform="rotate(95)" />
              <ellipse rx="16" ry="7" transform="rotate(150)" />
            </g>
          </motion.svg>
        </>
      )}

      {/* เงาบน-ล่าง ให้ตัวหนังสืออ่านง่าย */}
      <div className="absolute inset-x-0 top-0 h-[34%] bg-gradient-to-b from-black/75 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-black/85 via-black/50 to-transparent" />
    </div>
  )
}
