import { PhotoReminder } from '@/components/avatar/PhotoReminder'
import { useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { LogOut } from 'lucide-react'
import { HomeIcon, MapIcon, TrophyIcon, HeroIcon } from '@/components/illustrations/GameIcons'
import { useAuth } from '@/app/AuthContext'
import { Avatar } from '@/components/characters/Characters'
import { Button } from '@/components/Button'
import { PageStage } from '@/components/shell/PageStage'
import { Backdrop, BottomNav, BrandMark, BackToAdmin, TopBar, TopNav, type NavItem } from '@/components/shell/Shell'
import { useViewer } from './viewer'

// คะแนนรวมอยู่ในหน้า "ฉัน" แล้ว · เกมเล่นจากในคาบเรียน
const NAV: NavItem[] = [
  { to: '/home', label: 'หน้าหลัก', icon: HomeIcon },
  { to: '/lessons', label: 'บทเรียน', icon: MapIcon },
  { to: '/leaderboard', label: 'อันดับ', icon: TrophyIcon },
  { to: '/profile', label: 'ฉัน · คะแนน', icon: HeroIcon },
]

export function StudentLayout() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  const { student, isPreview: isAdminPreview } = useViewer()
  const { pathname } = useLocation()

  const onLogout = async () => {
    setLeaving(true)
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-dvh pb-28 lg:pb-0">
      <Backdrop variant={pathname === '/home' ? 'band' : 'soft'} />
      <TopBar left={<BrandMark course="m3" to={isAdminPreview ? '/admin' : '/home'} />}>
        <TopNav items={NAV} />
        {isAdminPreview && <BackToAdmin to="/admin/sessions" />}
        {student && (
          // อวาตาร์ + ชื่อ → หน้าเปลี่ยนรูป
          <Link
            to="/profile?tab=avatar"
            className="tq-press group flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-b from-white to-surface py-1 pl-1 pr-1.5 shadow-[inset_0_1px_0_#fff,0_1px_2px_rgb(20_45_100/0.12),0_8px_18px_-10px_rgb(20_45_100/0.5)] ring-1 ring-line hover:-translate-y-px"
            aria-label="เปลี่ยนรูปประจำตัว"
          >
            <Avatar name={student.avatar} className="size-9 rounded-full bg-surface shadow-[inset_0_-2px_4px_rgb(20_45_100/0.15)] ring-2 ring-gold-400" />
            <span className="hidden max-w-28 truncate text-sm font-semibold text-ink xl:block">{student.nickname || student.first_name}</span>
          </Link>
        )}
        {!isAdminPreview && (
          <Button variant="ghost" className="min-h-11 px-3" onClick={() => void onLogout()} loading={leaving} loadingText="…" aria-label="ออกจากระบบ">
            <LogOut className="size-5" aria-hidden />
            <span className="hidden lg:inline">ออก</span>
          </Button>
        )}
      </TopBar>

      <main className="mx-auto max-w-[110rem] px-3 lg:px-8 py-5 sm:px-4 sm:py-6">
        <PageStage>
          <PhotoReminder />
          <Outlet />
        </PageStage>
      </main>

      <BottomNav items={NAV} />
    </div>
  )
}
