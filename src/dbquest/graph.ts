// ตรรกะโมเดลแบบกราฟ (คาบ 6 ม.5): จุด (Node) กับเส้น (Edge) ใช้คำนวณคำตอบของเนื้อหา/เกม/ใบงาน แล้วให้เทสต์ยืนยัน
// กราฟในวิชานี้ไม่มีทิศทาง: เส้น ก–ข = เป็นเพื่อนกัน/ถนนสองทาง

export type Graph = { nodes: string[]; edges: [number, number][] }

export function neighbors(g: Graph, i: number): number[] {
  const out: number[] = []
  for (const [a, b] of g.edges) {
    if (a === i) out.push(b)
    else if (b === i) out.push(a)
  }
  return out.sort((x, y) => x - y)
}

// ระยะ (จำนวนเส้นน้อยที่สุด) จากจุด from ไปทุกจุด · ไปไม่ถึง = -1
export function distances(g: Graph, from: number): number[] {
  const d = g.nodes.map(() => -1)
  d[from] = 0
  const queue = [from]
  for (let q = 0; q < queue.length; q++) {
    const cur = queue[q]!
    for (const n of neighbors(g, cur)) {
      if (d[n] === -1) {
        d[n] = d[cur]! + 1
        queue.push(n)
      }
    }
  }
  return d
}

// ทางสั้นที่สุด (นับจำนวนเส้น) · ไม่มีทาง = null · ถ้ามีหลายทางเท่ากัน เลือกทางที่ลำดับจุดน้อยกว่าก่อน
export function shortestPath(g: Graph, from: number, to: number): number[] | null {
  const prev = g.nodes.map(() => -1)
  const seen = g.nodes.map(() => false)
  seen[from] = true
  const queue = [from]
  for (let q = 0; q < queue.length; q++) {
    const cur = queue[q]!
    for (const n of neighbors(g, cur)) {
      if (!seen[n]) {
        seen[n] = true
        prev[n] = cur
        queue.push(n)
      }
    }
  }
  if (!seen[to]) return null
  const path = [to]
  while (path[0] !== from) path.unshift(prev[path[0]!]!)
  return path
}

// มีทางสั้นที่สุดกี่ทาง (ใช้ยืนยันว่าโจทย์เรียงลำดับมีคำตอบเดียว)
export function countShortestPaths(g: Graph, from: number, to: number): number {
  const d = distances(g, from)
  if (d[to] === -1) return 0
  const ways = g.nodes.map(() => 0)
  ways[from] = 1
  const order = g.nodes.map((_, i) => i).filter((i) => d[i]! >= 0).sort((a, b) => d[a]! - d[b]!)
  for (const cur of order) for (const n of neighbors(g, cur)) if (d[n] === d[cur]! + 1) ways[n]! += ways[cur]!
  return ways[to]!
}

// จุดที่ห่างพอดี k เส้น (k = 2 → "เพื่อนของเพื่อน" ที่ไม่ใช่เพื่อนตรง ๆ และไม่ใช่ตัวเอง)
export function atDistance(g: Graph, from: number, k: number): number[] {
  const d = distances(g, from)
  return d.map((v, i) => (v === k ? i : -1)).filter((i) => i >= 0)
}

// ---------- อ่านข้อความที่นักเรียนพิมพ์ในใบงาน ----------

export const MIN_LINKS = 3
export const MIN_DOC_FIELDS = 3

const SEP = /\s*(?:—|–|↔|⇄|→|-|,|=>)\s*/

// 1 บรรทัด = 1 เส้น "ก - ข" (ชื่อไม่ซ้ำกันเอง และไม่นับเส้นซ้ำ ก-ข = ข-ก)
export function parseLinks(text: string): [string, string][] {
  const out: [string, string][] = []
  const seen = new Set<string>()
  for (const line of text.split(/\n|;/)) {
    const parts = line
      .trim()
      .split(SEP)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length !== 2 || parts[0] === parts[1]) continue
    const key = [parts[0]!, parts[1]!].sort().join('\u0000')
    if (seen.has(key)) continue
    seen.add(key)
    out.push([parts[0]!, parts[1]!])
  }
  return out
}

export function graphOfLinks(links: [string, string][]): Graph {
  const nodes: string[] = []
  const idx = (n: string) => {
    let i = nodes.indexOf(n)
    if (i < 0) i = nodes.push(n) - 1
    return i
  }
  const edges = links.map(([a, b]) => [idx(a), idx(b)] as [number, number])
  return { nodes, edges }
}

// 1 บรรทัด = 1 เขตข้อมูลของเอกสาร "ชื่อ: ค่า" (ชื่อเขตข้อมูลไม่ซ้ำ)
export function parseDoc(text: string): [string, string][] {
  const out: [string, string][] = []
  const seen = new Set<string>()
  for (const line of text.split('\n')) {
    const m = /^\s*([^:=：]+?)\s*[:=：]\s*(.+?)\s*$/.exec(line)
    if (!m) continue
    const key = m[1]!.trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push([key, m[2]!])
  }
  return out
}

// ---------- ข้อมูลที่ใช้ซ้ำในเนื้อหา/ตัวช่วย (เทสต์ตรวจว่าตรงกับโจทย์) ----------

// ตัวอย่างในสื่อบทเรียน (เพื่อนของมิว)
export const FRIENDS: Graph = {
  nodes: ['มิว', 'นุ่น', 'ต้น', 'ปลา', 'ฟ้า', 'เก่ง'],
  edges: [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 5],
  ],
}

// ด่านฝึก 2: เพื่อนของเพื่อนของมิ้นท์ (ตอบ 2: ปอ กับ เบล · ปอไปได้ 2 ทางแต่นับครั้งเดียว · ฟิล์มห่าง 3 เส้น)
export const P2_GRAPH: Graph = {
  nodes: ['มิ้นท์', 'เจ', 'อาร์ม', 'ปอ', 'เบล', 'ฟิล์ม'],
  edges: [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [2, 4],
    [3, 5],
  ],
}

// ด่านฝึก 5: เส้นทางบ้าน → ห้องสมุด (ทางสั้นสุด บ้าน ป้ายรถ ตลาด ห้องสมุด)
export const P5_GRAPH: Graph = {
  nodes: ['บ้าน', 'ป้ายรถ', 'ตลาด', 'ห้องสมุด', 'วัด', 'สวน', 'สระ'],
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 4],
    [4, 5],
    [5, 6],
    [6, 3],
  ],
}

// การ์ด 2 (ตรวจความเข้าใจ): ต้า → โอ๊ค ต้องผ่านกี่เส้น
export const C2_GRAPH: Graph = {
  nodes: ['ต้า', 'นิว', 'แพท', 'โอ๊ค', 'มาย', 'เฟิร์น'],
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 4],
    [4, 5],
  ],
}

// สอบข้อ 4: ก → ง
export const Q4_GRAPH: Graph = {
  nodes: ['ก', 'ข', 'ค', 'ง', 'จ'],
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 4],
    [4, 3],
  ],
}

// ภารกิจปิดคาบ: เพื่อนร่วมค่าย
export const CLOSING_GRAPH: Graph = {
  nodes: ['ฝ้าย', 'กล้า', 'ไอซ์', 'บีม', 'ภู', 'แนน', 'ปอนด์'],
  edges: [
    [0, 1],
    [0, 2],
    [1, 3],
    [3, 4],
    [4, 5],
    [2, 6],
  ],
}

export function linksText(g: Graph): string[] {
  return g.edges.map(([a, b]) => `${g.nodes[a]} – ${g.nodes[b]}`)
}
