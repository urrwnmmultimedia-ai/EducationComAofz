import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReturnedNote } from './DbqLessonPage'

describe('ครูส่งใบงานคืนให้แก้ (ม.5)', () => {
  it('ป้ายส่งคืนบอกคอมเมนต์ครูและวิธีส่งใหม่', () => {
    const html = renderToString(<ReturnedNote feedback="เพิ่มเหตุผลของคีย์หลัก" />).replace(/<!-- -->/g, '')
    expect(html).toContain('ครูส่งใบงานคืนให้แก้')
    expect(html).toContain('เพิ่มเหตุผลของคีย์หลัก')
    expect(html).toContain('ส่งฉบับแก้ไข')
  })
})
