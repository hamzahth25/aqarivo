import { Outlet } from 'react-router-dom'
import DashboardLayout from './components/layout/DashboardLayout'
import { useLocale } from './api'

// Owner listing pages inside the shared dashboard. ProtectedRoute has already checked the role.
export default function Owner() {
  const { t } = useLocale()
  return (
    <DashboardLayout role="owner" title={t('My Listings', 'عقاراتي')} hideHeading>
      <div className="market embedded">
        <div className="workspace">
          <Outlet />
        </div>
      </div>
    </DashboardLayout>
  )
}
