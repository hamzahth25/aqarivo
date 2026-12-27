import { Link, NavLink, Outlet } from 'react-router-dom'
import { Building2, Layers, Map } from 'lucide-react'
import { Brand, LocaleControls } from './MarketLayout'
import { useDocumentLocale, useLocale } from './api'
import { useAuth } from './context/useAuth'

// Owner pages. ProtectedRoute has already checked that the user is a signed-in owner.
export default function Owner() {
  const { t } = useLocale()
  const { user } = useAuth()
  useDocumentLocale()
  return (
    <div className="market">
      <div className="dashboard">
        <a className="skip" href="#content">
          {t('Skip to content', 'انتقل إلى المحتوى')}
        </a>
        <aside aria-label={t('Owner menu', 'قائمة المالك')}>
          <Brand />
          <NavLink to="/owner" end className={({ isActive }) => (isActive ? 'current' : '')}>
            <Building2 />
            {t('My Listings', 'عقاراتي')}
          </NavLink>
          <Link to="/owner/subscription">
            <Layers />
            {t('Subscription', 'الاشتراك')}
          </Link>
          <Link to="/properties">
            <Map />
            {t('Explore Properties', 'استكشف العقارات')}
          </Link>
        </aside>
        <div className="workspace">
          <div className="row ownerbar">
            <LocaleControls />
            {user?.full_name}
          </div>
          <main id="content">
            <section>
              <Outlet />
            </section>
          </main>
        </div>
      </div>
    </div>
  )
}
