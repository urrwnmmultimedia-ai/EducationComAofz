import { useState } from 'react'
import { LeaderboardList } from '@/components/leaderboard/LeaderboardList'
import { EvolutionArtM3 } from '@/features/student/EvolutionArtM3'
import { M3_STAGES } from '@/features/student/evolutionM3'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { useAsync } from '@/lib/useAsync'
import { supabase } from '@/lib/supabase'
import { useViewer } from '@/features/student/viewer'
import { fetchLeaderboard } from '@/features/games/gamesApi'
import { useLive } from '@/lib/useLive'

export function LeaderboardPage() {
  const [scope, setScope] = useState<'class' | 'all'>('class')
  const { isPreview } = useViewer()
  // ครูดูตัวอย่างไม่มีห้องของตัวเอง: เลือกห้องเอง (ค่าเริ่ม = ห้องแรก) ไม่งั้นอันดับห้องจะกลายเป็นรวมทุกห้อง
  const rooms = useAsync(async () => {
    if (!isPreview) return []
    const { data, error } = await supabase.from('classrooms').select('*').order('sort_order').order('name')
    if (error) throw error
    return data.filter((c) => (c.course ?? 'design_m3') === 'design_m3')
  }, [isPreview])
  const [picked, setPicked] = useState<string | null>(null)
  const roomList = rooms.status === 'success' ? rooms.data : []
  const roomId = isPreview ? (picked ?? roomList[0]?.id ?? null) : null
  const state = useAsync(() => fetchLeaderboard(scope, roomId), [scope, roomId])
  useLive(state.reload, 'all')

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl text-ink sm:text-2xl">🏆 อันดับ ม.3</h1>
          <p className="hidden text-sm text-ink-2 sm:block">อันดับตามคะแนนเก็บ 0–100 · แสดง 10 อันดับแรก · 🟢 อัปเดตสด</p>
        </div>
        <div className="flex rounded-2xl bg-white p-1 ring-1 ring-brand-100" role="tablist">
          {(
            [
              ['class', 'อันดับห้อง'],
              ['all', 'อันดับรวม'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={scope === k}
              onClick={() => setScope(k)}
              className={`rounded-xl px-4 py-1.5 font-display ${scope === k ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {isPreview && scope === 'class' && roomList.length > 0 && (
        <label className="flex items-center gap-2 self-end text-sm font-semibold text-ink-2">
          ห้อง
          <select value={roomId ?? ''} onChange={(e) => setPicked(e.target.value)} className="min-h-11 rounded-xl bg-white px-3 ring-1 ring-brand-100">
            {roomList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {state.status === 'loading' && <LoadingBlock />}
      {state.status === 'error' && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.status === 'success' &&
        (state.data.length === 0 && !isPreview ? (
          <EmptyBlock>ครูปิดการแสดงอันดับไว้</EmptyBlock>
        ) : (
          <LeaderboardList rows={state.data} showRoom={scope === 'all'} world="forest" art={EvolutionArtM3} stages={M3_STAGES} />
        ))}
    </div>
  )
}
