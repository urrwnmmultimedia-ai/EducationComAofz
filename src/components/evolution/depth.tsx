// เพิ่มมิติให้ภาพวิวัฒนาการ (ลิง ม.3 / ทุย ม.5) จากจุดเดียว: สีพื้นแบน → ไล่แสงจากซ้ายบน + เงาใต้ตัวและหัว

// amount > 0 = ผสมขาว, < 0 = ผสมดำ
export function tone(hex: string, amount: number): string {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex
  const to = amount > 0 ? 255 : 0
  const mix = (i: number) => {
    const v = parseInt(full.slice(i, i + 2), 16)
    return Math.round(v + (to - v) * Math.abs(amount))
      .toString(16)
      .padStart(2, '0')
  }
  return `#${mix(1)}${mix(3)}${mix(5)}`
}

// ใส่ใน <svg id={id}> : ทุกชิ้นที่ fill เป็นสีในรายการจะได้เฉดนูนเอง (CSS ชนะ attribute fill)
export function DepthDefs({ id, colors }: { id: string; colors: string[] }) {
  const unique = [...new Set(colors.map((c) => c.toLowerCase()))]
  const gid = (c: string) => `${id}c${c.slice(1)}`
  const css = unique.map((c) => `#${id} [fill="${c}" i]{fill:url(#${gid(c)})}`).join('')
  return (
    <>
      <defs>
        {unique.map((c) => (
          <radialGradient key={c} id={gid(c)} cx="34%" cy="28%" r="80%">
            <stop offset="0%" stopColor={tone(c, 0.42)} />
            <stop offset="50%" stopColor={c.length === 4 ? tone(c, 0) : c} />
            <stop offset="100%" stopColor={tone(c, -0.3)} />
          </radialGradient>
        ))}
        <radialGradient id={`${id}floor`}>
          <stop offset="0%" stopColor="#0f1f3d" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#0f1f3d" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}body`} x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0.8" dy="2" stdDeviation="1.8" floodColor="#0f1f3d" floodOpacity="0.32" />
        </filter>
        <filter id={`${id}head`} x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow dx="0.4" dy="2.4" stdDeviation="1.6" floodColor="#0f1f3d" floodOpacity="0.3" />
        </filter>
      </defs>
      <style>{`${css}#${id} .ev-head{filter:url(#${id}head)}`}</style>
    </>
  )
}
