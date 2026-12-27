import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLocale } from './api'
import { useAuth } from './context/useAuth'
import { errorMessage } from './services/api'
import { saveSearch } from './services/community-service'

// Part of the page address, but not of the search itself
const NOT_FILTERS = ['view', 'page', 'limit', 'south', 'north', 'west', 'east']

// Lets a customer keep the current filters and get an alert for new matches
export function SaveSearch({ params }: { params: URLSearchParams }) {
  const { t } = useLocale()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const filters = Object.fromEntries([...params].filter(([name, value]) => value && !NOT_FILTERS.includes(name)))

  if (user?.role !== 'customer' || !Object.keys(filters).some((name) => name !== 'sort')) return null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await saveSearch(String(new FormData(event.currentTarget).get('name')).trim(), filters)
      setSaved(true)
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  if (saved) {
    return (
      <span role="status">
        {t('Search saved.', 'حُفظ البحث.')}{' '}
        <Link to="/account/searches">{t('My searches', 'عمليات البحث')}</Link>
      </span>
    )
  }
  if (!open) return <button onClick={() => setOpen(true)}>{t('Save this search', 'احفظ هذا البحث')}</button>
  return (
    <form className="row" onSubmit={(event) => void submit(event)}>
      <label>
        {t('Name', 'الاسم')}
        <input name="name" required maxLength={100} dir="auto" autoFocus />
      </label>
      <button className="primary" type="submit">
        {t('Save', 'حفظ')}
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  )
}
