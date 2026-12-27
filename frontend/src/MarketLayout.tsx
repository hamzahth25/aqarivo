import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Menu, X } from 'lucide-react'
import { useLocale } from './api'
import { useCompare } from './compareList'
import { useMember } from './context/member-context'
import { useAuth } from './context/useAuth'
import { ThemeToggle } from './ThemeToggle'
import './App.css'

export function Brand() {
  return (
    <Link to="/" className="brand" dir="ltr">
      <svg
        width="43"
        height="48"
        viewBox="0 0 48 50"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden
      >
        <path d="M3 46h42M6 46V24l18-9v31M16 46V5l13 7v34M24 22l14 6v18" />
      </svg>
      <span>
        AQARIVO<small>BEYOND REAL ESTATE</small>
      </span>
    </Link>
  )
}

export function LocaleControls() {
  const { ar, t, i18n } = useLocale()
  return (
    <>
      <button className="plain" lang={ar ? 'en' : 'ar'} onClick={() => i18n.changeLanguage(ar ? 'en' : 'ar')}>
        {t('العربية', 'English')}
      </button>
      <ThemeToggle />
    </>
  )
}

// Signed-out visitors see "Sign in"; signed-in users see their dashboard and "Sign out"
function AccountLinks() {
  const { t } = useLocale()
  const { user, isAuthenticated, logout } = useAuth()
  const { unread } = useMember()
  const navigate = useNavigate()
  if (!isAuthenticated) {
    return (
      <Link className="outline" to="/login">
        {t('Sign in', 'تسجيل الدخول')}
      </Link>
    )
  }
  async function signOut() {
    try {
      await logout()
    } finally {
      navigate('/', { replace: true })
    }
  }
  return (
    <>
      {user?.role !== 'admin' && (
        <Link to="/account/notifications" aria-label={t('Notifications', 'الإشعارات')}>
          <Bell /> {unread.notifications > 0 && <span className="unread">{unread.notifications}</span>}
        </Link>
      )}
      <Link className="outline" to="/dashboard">
        {t('Dashboard', 'لوحة التحكم')}
      </Link>
      <button className="plain" onClick={() => void signOut()}>
        {t('Sign out', 'تسجيل الخروج')}
      </button>
    </>
  )
}

// Public marketplace pages: home, search, map and property details
export default function MarketLayout() {
  const { t } = useLocale()
  const { ids } = useCompare()
  const [menuKey, setMenuKey] = useState<string>()
  const location = useLocation()
  const open = menuKey === location.key
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location])
  return (
    <div className="market">
      <a className="skip" href="#content">
        {t('Skip to content', 'انتقل إلى المحتوى')}
      </a>
      <header>
        <Brand />
        <nav className={open ? 'open' : ''}>
          <Link to="/properties?listing_type=sale">{t('Buy', 'شراء')}</Link>
          <Link to="/properties?listing_type=rent">{t('Rent', 'إيجار')}</Link>
          <Link to="/properties">{t('Explore Properties', 'استكشف العقارات')}</Link>
          <Link to="/properties?view=map">{t('Map', 'الخريطة')}</Link>
          <Link to="/properties?view=smart">{t('Smart Search', 'البحث الذكي')}</Link>
          {ids.length > 0 && (
            <Link to="/compare">
              {t('Compare', 'المقارنة')} <span className="unread">{ids.length}</span>
            </Link>
          )}
        </nav>
        <div className="row">
          <LocaleControls />
          <AccountLinks />
          <button
            className="menu plain"
            aria-expanded={open}
            aria-label={t('Menu', 'القائمة')}
            onClick={() => setMenuKey(open ? undefined : location.key)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main id="content">
        <Outlet />
      </main>
      <footer>
        <Brand />
        <Link to="/properties">{t('Explore Properties', 'استكشف العقارات')}</Link>
        <Link to="/calculators/mortgage">{t('Mortgage calculator', 'حاسبة الرهن العقاري')}</Link>
        <Link to="/calculators/investment">{t('Investment calculator', 'حاسبة الاستثمار')}</Link>
        <Link to="/owner">{t('Owner dashboard', 'لوحة المالك')}</Link>
      </footer>
    </div>
  )
}
