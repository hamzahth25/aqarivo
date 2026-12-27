import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Heart, Scale } from 'lucide-react'
import { useLocale } from './api'
import { useCompare } from './compareList'
import { useMember } from './context/member-context'
import { useAuth } from './context/useAuth'

// Save and compare. Only customers have saved properties; visitors are asked to sign in first.
export function SaveButtons({ id }: { id: number }) {
  const { t } = useLocale()
  const { user } = useAuth()
  const { favorites, toggleFavorite } = useMember()
  const { ids, full, toggle } = useCompare()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const saved = favorites.has(id)
  const compared = ids.includes(id)

  async function save() {
    if (!user) return navigate('/login', { state: { from: pathname + search } })
    setBusy(true)
    setFailed(false)
    try {
      await toggleFavorite(id)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="saveButtons">
      {(!user || user.role === 'customer') && (
        <button aria-pressed={saved} disabled={busy} onClick={() => void save()}>
          <Heart fill={saved ? 'currentColor' : 'none'} />
          {saved ? t('Saved', 'محفوظ') : t('Save', 'حفظ')}
        </button>
      )}
      <button
        aria-pressed={compared}
        disabled={full && !compared}
        title={full && !compared ? t('You can compare up to three', 'يمكنك مقارنة ثلاثة كحد أقصى') : undefined}
        onClick={() => toggle(id)}
      >
        <Scale />
        {compared ? t('Comparing', 'في المقارنة') : t('Compare', 'قارن')}
      </button>
      {failed && <small role="alert">{t('Could not save. Try again.', 'تعذر الحفظ. حاول مجدداً.')}</small>}
    </div>
  )
}
