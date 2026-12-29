// ลำดับการแสดงของฉากครูอ๊อฟ: คุม DOM ที่ KruScene วาดไว้ (เอฟเฟกต์ canvas + ท่าทางสัตว์)
// ข้อความ คะแนน และรูปสัตว์ เป็นของ React — ที่นี่แจ้งกลับผ่าน events
export type SceneStatus = 'zero' | 'wait' | 'back' | 'done'

export interface SceneEvents {
  say: (text: string) => void
  row: (index: number) => void // คะแนนแถวนี้มาถึงตัวสัตว์แล้ว
  evolve: () => void // เปลี่ยนรูปสัตว์เป็นขั้นใหม่
  finish: () => void
}

export interface SceneOptions {
  status: SceneStatus
  animal: 'monkey' | 'buffalo'
  pops: string[] // ตัวเลขที่เด้งต่อแถว
  evolves: boolean
  events: SceneEvents
}

interface Point { x: number; y: number }
interface Part extends Point { vx: number; vy: number; life: number; size: number; color: string }
interface Ring extends Point { life: number; flat: number }
interface Food extends Point { a: Point; b: Point; rot: number; t: number; dur: number; lift: number; k: number }

type Frames = [Keyframe[], number, boolean?]
const T = (y = 0, r = 0, sx = 1, sy = 1, x = 0): Keyframe => ({ transform: `translate(${x}%,${y}%) rotate(${r}deg) scale(${sx},${sy})` })
const ACTS = {
  idle: [[T(), T(0, 0, 1.02, 0.975), T(), T(0, 4), T(0, 4), T(), T(0, 0, 1.02, 0.975), T()], 4200],
  wait: [[T(), T(-4, -3), T(), T(-4, 3), T()], 900],
  startle: [[T(), T(3, 0, 1.08, 0.9), T(-22, 0, 0.94, 1.08), T(0, 0, 1.08, 0.92), T(0, 7), T(0, 7)], 900, true],
  brace: [[T(3, 5, 1.06, 0.93), T(3, 5, 1.06, 0.93, 0.8), T(3, 5, 1.06, 0.93, -0.8)], 140],
  charged: [[T(-4, 3), T(-8, -3, 1.04, 1.04, 1), T(-6, 2, 1.02, 1.02, -1), T(-4, 3)], 260],
  joy: [[T(), T(4, 0, 1.1, 0.88), T(-28, -8, 0.95, 1.08), T(-30, 8, 0.95, 1.08), T(0, 0, 1.1, 0.9), T()], 850],
  // หมุนรอบแกนตั้ง (หมุนในระนาบจอจะจมพื้น เพราะจุดหมุนอยู่ที่เท้า)
  spin: [[0, -34, -20, 0].map((y, i) => ({ transform: `translate(0%,${y}%) rotateY(${[0, 180, 360, 360][i]}deg)` })), 900, true],
  walk: [[T(), T(-6, -5), T(), T(-6, 5), T()], 420],
  chomp: [[T(), T(9, -17, 1.02, 0.96), T(6, -11), T(9, -17, 1.02, 0.96), T(6, -11), T()], 900, true],
  ponder: [[T(), T(0, 9), T(0, 9), T(0, -6), T()], 2600],
  sad: [[T(6, -7, 1.04, 0.9), T(8, -8, 1.06, 0.87), T(6, -7, 1.04, 0.9)], 2800],
} satisfies Record<string, Frames>
type Act = keyof typeof ACTS

const MOUTH = {
  smile: 'M137 129q13 3 26 0-3 12-13 12t-13-12z',
  flat: 'M141 134q9-2 18 0-9 1-18 0z',
  shout: 'M140 128q10-4 20 0 1 16-10 16t-10-16z',
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

class Stopped extends Error {}

// คืนฟังก์ชันหยุดฉาก
export function playScene(root: HTMLElement, { status, animal, pops, evolves, events }: SceneOptions): () => void {
  const q = <E extends Element = HTMLElement>(name: string) => root.querySelector(`[data-ks="${name}"]`) as E
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const canMove = !calm && typeof root.animate === 'function'
  const scene = root
  const box = q('box')
  const move = q('move')
  const canvas = q<HTMLCanvasElement>('fx')
  const ctx = canvas.getContext('2d')
  const made: Element[] = []
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let stopped = false
  let parts: Part[] = []
  let rings: Ring[] = []
  let food: Food[] = []
  let power: 'charge' | 'beam' | null = null
  let powerTime = 0
  let at = 0 // ระยะที่สัตว์เดินออกจากจุดยืน (px)

  const wait = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        timers.delete(t)
        if (stopped) reject(new Stopped())
        else resolve()
      }, calm ? 0 : ms)
      timers.add(t)
    })

  const face = (m: keyof typeof MOUTH) => q('mouth').setAttribute('d', MOUTH[m])
  const arm = (deg: number) => {
    q<SVGGElement>('arm').style.transform = `rotate(${deg}deg)`
  }
  const act = (name: Act) => {
    const el = box.querySelector('.art')
    if (!el || !canMove) return
    el.getAnimations().forEach((a) => a.cancel())
    const [frames, duration, once] = ACTS[name] as Frames
    el.animate(frames, { duration, iterations: once ? 1 : Infinity, easing: 'ease-in-out', fill: once ? 'forwards' : 'none' })
  }
  const walkTo = async (x: number, ms: number) => {
    const from = at
    at = x
    if (canMove) {
      move.animate([{ translate: `${from}px 0` }, { translate: `${x}px 0` }], { duration: ms, fill: 'forwards' })
      await wait(ms)
    }
  }
  const add = (parent: Element, cls: string, text: string, style: Partial<CSSStyleDeclaration> = {}) => {
    const el = document.createElement('span')
    el.className = cls
    el.textContent = text
    Object.assign(el.style, style)
    parent.appendChild(el)
    made.push(el)
    return el
  }
  const spot = (el: Element, fx: number, fy: number): Point => {
    const s = scene.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return { x: r.left - s.left + r.width * fx, y: r.top - s.top + r.height * fy }
  }
  const burst = (p: Point, n: number, color: string, speed: number) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283)
      const v = rnd(speed * 0.3, speed)
      parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, size: rnd(1.5, 4.5), color })
    }
  }

  // ---------- วาด canvas ----------
  const glow = (c: CanvasRenderingContext2D, p: Point, r: number, inner: string, outer: string) => {
    const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
    g.addColorStop(0, inner)
    g.addColorStop(0.35, outer)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.beginPath()
    c.arc(p.x, p.y, r, 0, 7)
    c.fill()
  }
  const bolt = (c: CanvasRenderingContext2D, a: Point, b: Point, j: number, color: string, w: number) => {
    c.strokeStyle = color
    c.lineWidth = w
    c.beginPath()
    c.moveTo(a.x, a.y)
    for (let i = 1; i < 9; i++) c.lineTo(a.x + ((b.x - a.x) * i) / 9 + rnd(-j, j), a.y + ((b.y - a.y) * i) / 9 + rnd(-j, j))
    c.lineTo(b.x, b.y)
    c.stroke()
  }
  const drawFood = (c: CanvasRenderingContext2D, f: Food) => {
    const k = f.k
    c.save()
    c.translate(f.x, f.y)
    c.rotate(f.rot)
    if (animal === 'monkey') {
      c.beginPath()
      c.moveTo(-30 * k, -8 * k)
      c.quadraticCurveTo(0, 30 * k, 32 * k, -14 * k)
      c.quadraticCurveTo(4 * k, 10 * k, -30 * k, -8 * k)
      c.closePath()
      c.fillStyle = '#ffd93b'
      c.strokeStyle = '#a9770a'
      c.lineWidth = 2.5 * k
      c.fill()
      c.stroke()
      c.fillStyle = '#6b4a12'
      c.fillRect(29 * k, -20 * k, 6 * k, 9 * k)
    } else {
      c.lineCap = 'round'
      for (let i = -5; i <= 5; i++) {
        c.strokeStyle = i % 2 ? '#3f8f2b' : '#6fbf3a'
        c.lineWidth = 4 * k
        c.beginPath()
        c.moveTo(i * 2 * k, 18 * k)
        c.quadraticCurveTo(i * 4 * k, -6 * k, i * 7 * k, (-28 + Math.abs(i) * 2) * k)
        c.stroke()
      }
      c.fillStyle = '#c9a45c'
      c.fillRect(-13 * k, 7 * k, 26 * k, 7 * k)
    }
    c.restore()
  }

  let last = performance.now()
  let raf = 0
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
    last = now
    if (!ctx) return
    const r = canvas.getBoundingClientRect()
    const d = window.devicePixelRatio || 1
    if (canvas.width !== Math.round(r.width * d)) {
      canvas.width = Math.round(r.width * d)
      canvas.height = Math.round(r.height * d)
    }
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.clearRect(0, 0, r.width, r.height)
    ctx.globalCompositeOperation = 'lighter'
    if (power) {
      powerTime += dt
      const t0 = powerTime
      const h = spot(q('hand'), 0.5, 0.5)
      const tg = spot(box, 0.45, 0.55)
      const u = r.width / 900
      if (power === 'charge') {
        const c = Math.min(1, t0 / 1.3)
        for (let i = 0; i < 4; i++) {
          const a = rnd(0, 6.283)
          const dist = rnd(60, 150) * u
          parts.push({ x: h.x + Math.cos(a) * dist, y: h.y + Math.sin(a) * dist, vx: -Math.cos(a) * dist * 2.6, vy: -Math.sin(a) * dist * 2.6, life: 0.38, size: rnd(1.5, 3.5), color: '#9fe8ff' })
        }
        glow(ctx, h, (25 + 75 * c) * u, '#ffffff', 'rgba(80,190,255,.85)')
        for (let i = 0; i < 3; i++) {
          const a = rnd(0, 6.283)
          bolt(ctx, h, { x: h.x + Math.cos(a) * 80 * c * u, y: h.y + Math.sin(a) * 80 * c * u }, 9 * u, '#bff0ff', 1.6)
        }
      } else {
        const reach = Math.min(1, t0 / 0.22)
        const end = { x: h.x + (tg.x - h.x) * reach, y: h.y + (tg.y - h.y) * reach }
        const pulse = 1 + 0.14 * Math.sin(t0 * 45)
        ctx.lineCap = 'round'
        const layers: [number, string][] = [[78, 'rgba(40,120,255,.28)'], [46, 'rgba(70,200,255,.55)'], [24, 'rgba(255,224,120,.9)'], [10, '#ffffff']]
        for (const [w, color] of layers) {
          ctx.strokeStyle = color
          ctx.lineWidth = w * u * pulse
          ctx.beginPath()
          ctx.moveTo(h.x, h.y)
          ctx.lineTo(end.x, end.y)
          ctx.stroke()
        }
        const dx = end.x - h.x
        const dy = end.y - h.y
        const len = Math.hypot(dx, dy) || 1
        for (const ph of [0, 3.14]) {
          ctx.strokeStyle = ph ? '#ffd45a' : '#9fe8ff'
          ctx.lineWidth = 3 * u
          ctx.beginPath()
          for (let i = 0; i <= 50; i++) {
            const t = i / 50
            const o = Math.sin(t * 22 - t0 * 28 + ph) * 36 * u * Math.sin(t * 3.14)
            ctx.lineTo(h.x + dx * t - (dy / len) * o, h.y + dy * t + (dx / len) * o)
          }
          ctx.stroke()
        }
        bolt(ctx, h, end, 18 * u, '#e8fbff', 2)
        glow(ctx, h, 85 * u, '#ffffff', 'rgba(80,190,255,.8)')
        glow(ctx, end, (120 + 22 * Math.sin(t0 * 30)) * u, '#ffffff', 'rgba(255,200,60,.75)')
        burst(end, 5, Math.random() < 0.5 ? '#ffe27a' : '#9fe8ff', 320 * u)
      }
    }
    rings = rings.filter((g) => (g.life -= dt * 1.5) > 0)
    for (const g of rings) {
      ctx.strokeStyle = `rgba(255,230,140,${g.life})`
      ctx.lineWidth = 8 * g.life
      ctx.beginPath()
      ctx.ellipse(g.x, g.y, (1 - g.life) * 170 + 10, (1 - g.life) * g.flat + 6, 0, 0, 7)
      ctx.stroke()
    }
    parts = parts.filter((p) => (p.life -= dt * 1.1) > 0)
    for (const p of parts) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      ctx.globalAlpha = Math.min(1, p.life * 1.6)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, 7)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    for (const f of food) {
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / f.dur)
        f.x = f.a.x + (f.b.x - f.a.x) * f.t
        f.y = f.a.y + (f.b.y - f.a.y) * f.t - Math.sin(f.t * 3.14) * f.lift
        f.rot += dt * 9
        if (f.t === 1) f.rot = rnd(-0.3, 0.3)
      }
      drawFood(ctx, f)
    }
  }
  if (!calm) raf = requestAnimationFrame(frame)

  // ---------- ลำดับฉาก ----------
  const waiting = async () => {
    const w = () => scene.clientWidth
    add(move, 'mood', '💭', { right: '8%', top: '-4%' })
    act('wait')
    while (canMove) {
      act('walk')
      await walkTo(-w() * 0.14, 1700)
      act('ponder')
      await wait(1800)
      act('walk')
      await walkTo(0, 1700)
      act('wait')
      await wait(1400)
    }
  }

  const returned = async () => {
    const thing = animal === 'monkey' ? 'กล้วย' : 'หญ้า'
    act('idle')
    await wait(1100)
    act('startle')
    await wait(900)
    face('shout')
    events.say(`รับ${thing}ไปก่อน แล้วกลับไปแก้งานนะ! ${animal === 'monkey' ? '🍌' : '🌿'}`)
    if (canMove) {
      const mouth = animal === 'monkey' ? 0.5 : 0.18
      for (let i = 0; i < 3; i++) {
        arm(-105)
        await wait(420)
        arm(12)
        await wait(140)
        const a = spot(q('hand'), 0.5, 0.5)
        const k = (scene.clientWidth / 900) * 1.25
        food.push({ a, b: spot(box, mouth - 0.5 + i * 0.25, 0.93), x: a.x, y: a.y, rot: 0, t: 0, dur: 0.8, lift: 130 * k, k })
        await wait(380)
      }
      arm(68)
      face('smile')
      await wait(500)
      events.say('ง่ำ ๆ… กินก่อนค่อยแก้')
      for (const f of [...food].sort((a, b) => a.b.x - b.b.x)) {
        act('walk')
        await walkTo(f.b.x - (spot(box, mouth, 0).x - at), 700)
        act('chomp')
        const k = f.k
        for (const part of [0.65, 0.35, 0]) {
          await wait(280)
          f.k = k * part
          burst(f, 6, animal === 'monkey' ? '#ffe27a' : '#8ce06a', 110)
        }
        food = food.filter((o) => o !== f)
      }
      act('walk')
      await walkTo(0, 800)
    }
    face('smile')
    act('joy')
    events.say('แก้แล้วส่งใหม่ ครูจะส่งพลังให้ 💪')
    events.finish()
    await wait(1700)
    act('idle')
  }

  const graded = async () => {
    act('idle')
    await wait(1100)
    act('startle')
    await wait(900)
    events.say('รวบรวมพลัง…')
    act('brace')
    arm(-8)
    face('flat')
    if (!calm) power = 'charge'
    await wait(1500)
    events.say('รับพลังไปเลย! ⚡')
    face('shout')
    act('charged')
    if (!calm) {
      power = 'beam'
      powerTime = 0
      scene.classList.add('shake')
    }
    for (let i = 0; i < pops.length; i++) {
      await wait(520)
      events.row(i)
      q('pet').classList.add('charged')
      if (!calm) {
        rings.push({ ...spot(box, 0.5, 0.55), life: 1, flat: 120 })
        const p = spot(box, rnd(0.2, 0.8), 0.05)
        const el = add(scene, 'burst-text', pops[i] ?? '', { left: `${p.x}px`, top: `${p.y}px` })
        el.onanimationend = () => el.remove()
      }
    }
    await wait(500)
    power = null
    scene.classList.remove('shake')
    arm(68)
    face('smile')
    act('joy')
    if (evolves) {
      q('flash').classList.add('on')
      await wait(380)
      events.evolve()
      await wait(60)
      act('spin')
      rings.push({ ...spot(box, 0.5, 0.85), life: 1, flat: 45 })
      burst(spot(box, 0.5, 0.5), 130, '#ffe27a', 380)
      await wait(950)
      act('joy')
    }
    events.finish()
  }

  const run = async () => {
    face(status === 'zero' ? 'flat' : 'smile')
    arm(68)
    if (status === 'wait') return waiting()
    if (status === 'back') return returned()
    if (status === 'done') return graded()
    act('sad')
    add(move, 'mood', '🌧️', { left: '34%', top: '0' })
    add(move, 'tear', '💧')
  }
  run().catch((e: unknown) => {
    if (!(e instanceof Stopped)) console.warn('kru scene', e)
  })

  return () => {
    stopped = true
    cancelAnimationFrame(raf)
    timers.forEach(clearTimeout)
    made.forEach((el) => el.remove())
    scene.classList.remove('shake')
    q('flash').classList.remove('on')
    q('pet').classList.remove('charged')
    for (const el of [move, box.querySelector('.art')]) el?.getAnimations?.().forEach((a) => a.cancel())
  }
}
