import { describe, expect, it } from 'vitest'
import { atDistance, C2_GRAPH, CLOSING_GRAPH, countShortestPaths, distances, FRIENDS, graphOfLinks, linksText, neighbors, P2_GRAPH, P5_GRAPH, parseDoc, parseLinks, Q4_GRAPH, shortestPath } from './graph'

const names = (g: { nodes: string[] }, ids: number[]) => ids.map((i) => g.nodes[i])

describe('โมเดลแบบกราฟ', () => {
  it('เพื่อนของมิว: ระยะ 1 = นุ่น ต้น · ระยะ 2 = ปลา ฟ้า · ระยะ 3 = เก่ง', () => {
    expect(names(FRIENDS, neighbors(FRIENDS, 0))).toEqual(['นุ่น', 'ต้น'])
    expect(names(FRIENDS, atDistance(FRIENDS, 0, 2))).toEqual(['ปลา', 'ฟ้า'])
    expect(names(FRIENDS, atDistance(FRIENDS, 0, 3))).toEqual(['เก่ง'])
    expect(distances(FRIENDS, 0)).toEqual([0, 1, 1, 2, 2, 3])
  })

  it('การ์ด 2: ต้า → โอ๊ค ต้องผ่าน 3 เส้น ผ่านนิว แพท', () => {
    const p = shortestPath(C2_GRAPH, 0, 3)!
    expect(names(C2_GRAPH, p)).toEqual(['ต้า', 'นิว', 'แพท', 'โอ๊ค'])
    expect(p.length - 1).toBe(3)
  })

  it('ฝึก 2: เพื่อนของเพื่อนของมิ้นท์ = ปอ กับ เบล (ปอนับครั้งเดียว ฟิล์มห่าง 3 เส้น)', () => {
    expect(names(P2_GRAPH, neighbors(P2_GRAPH, 0))).toEqual(['เจ', 'อาร์ม'])
    expect(names(P2_GRAPH, atDistance(P2_GRAPH, 0, 2))).toEqual(['ปอ', 'เบล'])
    expect(atDistance(P2_GRAPH, 0, 2)).toHaveLength(2)
    expect(distances(P2_GRAPH, 0)[5]).toBe(3)
  })

  it('ฝึก 5: ทางสั้นสุดจากบ้านไปห้องสมุดมีทางเดียว ผ่านป้ายรถ ตลาด', () => {
    expect(names(P5_GRAPH, shortestPath(P5_GRAPH, 0, 3)!)).toEqual(['บ้าน', 'ป้ายรถ', 'ตลาด', 'ห้องสมุด'])
    expect(countShortestPaths(P5_GRAPH, 0, 3)).toBe(1)
    // ทางอ้อมผ่านวัด สวน สระ ยาวกว่า (4 เส้น)
    expect(distances(P5_GRAPH, 0)[3]).toBe(3)
  })

  it('สอบข้อ 4: ก → ง ผ่าน จ ใช้ 2 เส้น', () => {
    expect(distances(Q4_GRAPH, 0)[3]).toBe(2)
    expect(names(Q4_GRAPH, shortestPath(Q4_GRAPH, 0, 3)!)).toEqual(['ก', 'จ', 'ง'])
  })

  it('ปิดคาบ: ฝ้าย → ภู ทางเดียว (กล้า บีม) · เพื่อนของเพื่อนของภู = 1 คน (กล้า)', () => {
    expect(names(CLOSING_GRAPH, shortestPath(CLOSING_GRAPH, 0, 4)!)).toEqual(['ฝ้าย', 'กล้า', 'บีม', 'ภู'])
    expect(countShortestPaths(CLOSING_GRAPH, 0, 4)).toBe(1)
    expect(names(CLOSING_GRAPH, atDistance(CLOSING_GRAPH, 4, 2))).toEqual(['กล้า'])
  })

  it('ไม่มีทาง = null และระยะ -1', () => {
    const g = { nodes: ['ก', 'ข', 'ค'], edges: [[0, 1]] as [number, number][] }
    expect(shortestPath(g, 0, 2)).toBeNull()
    expect(distances(g, 0)).toEqual([0, 1, -1])
    expect(countShortestPaths(g, 0, 2)).toBe(0)
  })
})

describe('อ่านข้อความในใบงาน', () => {
  it('เส้นของกราฟ: หนึ่งบรรทัดหนึ่งเส้น ไม่นับซ้ำ ไม่นับเส้นเข้าตัวเอง', () => {
    const links = parseLinks('มิว - นุ่น\nนุ่น – มิว\nมิว — ต้น\nต้น - ต้น\nข้อความมั่ว\nปลา, ฟ้า')
    expect(links).toEqual([
      ['มิว', 'นุ่น'],
      ['มิว', 'ต้น'],
      ['ปลา', 'ฟ้า'],
    ])
    const g = graphOfLinks(links)
    expect(g.nodes).toEqual(['มิว', 'นุ่น', 'ต้น', 'ปลา', 'ฟ้า'])
    expect(g.edges).toHaveLength(3)
  })

  it('ข้อความเส้นที่สร้างจากกราฟอ่านกลับได้เท่าเดิม', () => {
    expect(graphOfLinks(parseLinks(linksText(FRIENDS).join('\n'))).edges).toHaveLength(FRIENDS.edges.length)
  })

  it('เอกสาร: ชื่อ: ค่า ไม่นับชื่อซ้ำหรือบรรทัดไม่มีค่า', () => {
    expect(parseDoc('ชื่อ: ดาวเหนือ\nราคา = 120\nชื่อ: ซ้ำ\nไม่มีค่า:\nแท็ก: ดาราศาสตร์, เด็ก')).toEqual([
      ['ชื่อ', 'ดาวเหนือ'],
      ['ราคา', '120'],
      ['แท็ก', 'ดาราศาสตร์, เด็ก'],
    ])
  })
})
