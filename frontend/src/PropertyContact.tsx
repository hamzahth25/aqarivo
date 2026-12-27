import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, MessageSquare } from 'lucide-react'
import ReportButton from './components/business/ReportButton'
import { useLocale } from './api'
import { useAuth } from './context/useAuth'
import { errorMessage } from './services/api'
import { requestAppointment, sendMessage, startConversation } from './services/community-service'

// The form <input type="datetime-local"> uses: the visitor's own time, without a time zone
function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

// Contact the owner, book a viewing, or report the listing
export function PropertyContact({ id }: { id: number }) {
  const { t } = useLocale()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [form, setForm] = useState<'message' | 'viewing'>()
  const [now] = useState(() => localTime(new Date()))
  const [busy, setBusy] = useState(false)
  const [booked, setBooked] = useState(false)
  const [error, setError] = useState('')

  if (!user) {
    return (
      <div className="contact">
        <Link className="primary" to="/login" state={{ from: pathname }}>
          {t('Sign in to contact the owner', 'سجّل الدخول للتواصل مع المالك')}
        </Link>
      </div>
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const text = String(values.get('text')).trim()
    setBusy(true)
    setError('')
    try {
      if (form === 'message') {
        const conversation = await startConversation(id)
        await sendMessage(conversation, text)
        navigate('/account/messages/' + conversation)
      } else {
        await requestAppointment(id, new Date(String(values.get('starts_at'))).toISOString(), text)
        setBooked(true)
        setForm(undefined)
      }
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  function open(next: 'message' | 'viewing') {
    setError('')
    setForm(form === next ? undefined : next)
  }

  return (
    <div className="contact">
      <div className="row">
        {user.role === 'customer' && (
          <>
            <button className="primary" aria-expanded={form === 'message'} onClick={() => open('message')}>
              <MessageSquare />
              {t('Contact owner', 'راسل المالك')}
            </button>
            <button aria-expanded={form === 'viewing'} onClick={() => open('viewing')}>
              <CalendarDays />
              {t('Book a viewing', 'احجز معاينة')}
            </button>
          </>
        )}
        {user.role !== 'admin' && <ReportButton propertyId={id} />}
      </div>
      {booked && (
        <p role="status">
          {t('Request sent. The owner will answer it.', 'أُرسل الطلب. سيرد عليه المالك.')}{' '}
          <Link to="/account/viewings">{t('My viewings', 'معايناتي')}</Link>
        </p>
      )}
      {form && (
        <form key={form} onSubmit={(event) => void submit(event)}>
          {form === 'viewing' && (
            <label>
              {t('Date and time (30 minutes)', 'التاريخ والوقت (30 دقيقة)')}
              <input type="datetime-local" name="starts_at" required min={now} />
            </label>
          )}
          <label>
            {form === 'message' ? t('Your message', 'رسالتك') : t('Note (optional)', 'ملاحظة (اختياري)')}
            <textarea name="text" dir="auto" required={form === 'message'} maxLength={form === 'message' ? 4000 : 500} />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {form === 'message' ? t('Send message', 'أرسل الرسالة') : t('Send request', 'أرسل الطلب')}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
