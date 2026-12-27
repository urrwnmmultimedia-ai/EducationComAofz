import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { BookOpen, BookText, ClipboardList, House, LogOut, Moon, Sun, Trophy, UserRound } from 'lucide-react'
import { useAuth } from '@/app/AuthContext'
import { PhotoReminder } from '@/components/avatar/PhotoReminder'
import { Avatar } from '@/components/characters/Characters'
import { Backdrop, BottomNav, BrandMark, BackToAdmin, TopBar, TopNav, type NavItem } from '@/components/shell/Shell'
import { useTheme } from './useTheme'

// ฝึก SQL ยังไม่พร้อม: ไม่แสดงในเมนู (เส้นทาง /db/sql ยังอยู่) — พร้อมเมื่อไรค่อยเพิ่มกลับ
const NAV: NavItem[] = [
  { to: '/db/home', label: 'หน้าหลัก', icon: House },
  { to: '/db/map', label: 'บทเรียน', icon: BookOpen },
  { to: '/db/assignments', label: 'งาน', icon: ClipboardList },
  { to: '/db/glossary', label: 'ศัพท์', icon: BookText },
  { to: '/db/leaderboard', label: 'อันดับ', icon: Trophy },
  { to: '/db/me', label: 'ฉัน', icon: UserRound },
]

// กรอบหน้าของ DB Quest (ม.5) ใต้แบรนด์ TechQuest — โหมดมืดได้ ตัวอักษรเนื้อหา 18px
export function DbqLayout() {
  const { identity, logout } = useAuth()
  const navigate = useNavigate()
  const { theme, toggle } = useTheme()
  const [leaving, setLeaving] = useState(false)
  const isAdminPreview = identity.role === 'admin'
  const { pathname } = useLocation()

  useEffect(() => {
    const prev = document.title
    document.title = 'ม.5 · TechQuest'
    return () => {
      document.title = prev
    }
  }, [])

  const onLogout = async () => {
    setLeaving(true)
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className={`${theme === 'dark' ? 'dark' : ''} min-h-dvh pb-28 lg:pb-0 text-lg text-ink dark:text-dq-50`}>
      <Backdrop variant={pathname === '/db/home' ? 'band' : 'soft'} />
      <TopBar left={<BrandMark course="db" to={isAdminPreview ? '/db/admin' : '/db/home'} />}>
        <TopNav items={NAV} />
        {isAdminPreview && <BackToAdmin to="/db/admin" />}
        <button
          type="button"
          onClick={toggle}
          className="tq-press grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-white/70 dark:text-dq-200 dark:hover:bg-dq-900"
          aria-label={theme === 'dark' ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
        >
          {theme === 'dark' ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
        </button>
        {!isAdminPreview && identity.student && (
          <Link to="/db/me?tab=avatar" className="tq-press grid size-11 shrink-0 place-items-center rounded-full" aria-label="เปลี่ยนรูปประจำตัว">
            <Avatar name={identity.student.avatar} className="size-9 rounded-full bg-surface ring-2 ring-gold-400" />
          </Link>
        )}
        {!isAdminPreview && (
          <button
            type="button"
            onClick={() => void onLogout()}
            disabled={leaving}
            className="tq-press grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-white/70 disabled:opacity-50 dark:text-dq-200 dark:hover:bg-dq-900"
            aria-label="ออกจากระบบ"
          >
            <LogOut className="size-5" aria-hidden />
          </button>
        )}
      </TopBar>

      <main className="mx-auto max-w-[110rem] px-3 lg:px-8 py-5 sm:px-4 sm:py-6">
        <PhotoReminder />
        <Outlet />
      </main>

      <BottomNav items={NAV} />
    </div>
  )
}
