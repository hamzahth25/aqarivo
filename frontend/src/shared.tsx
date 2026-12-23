import { useState, type ReactNode } from 'react'
import { useLocale, type Option, type ApiError } from './api'
export function Options({ items }: { items: Option[] }) {
  const { name } = useLocale()
  return items.map((item) => (
    <option key={item.id} value={item.id}>
      {name(item)}
    </option>
  ))
}

export function Notice({
  error,
  loading,
  children,
}: {
  error?: ApiError
  loading?: boolean
  children?: ReactNode
}) {
  const { t } = useLocale()
  if (error)
    return (
      <p role="alert">
        {error.status === 404
          ? t('Listing unavailable', 'العقار غير متاح')
          : error.status === 400
            ? t('Check your filters and price ranges.', 'تحقق من الفلاتر ونطاق الأسعار.')
            : t('Unable to load this section.', 'تعذر تحميل هذا القسم.')}{' '}
        <button onClick={() => location.reload()}>{t('Retry', 'إعادة المحاولة')}</button>
      </p>
    )
  if (loading) return <p role="status">{t('Loading…', 'جارٍ التحميل…')}</p>
  return children
}

export function Picture({ src, alt }: { src?: string; alt: string }) {
  const [failed, set] = useState('')
  const { t } = useLocale()
  return src && failed !== src ? (
    <img src={src} alt={alt} onError={() => set(src)} />
  ) : (
    <div className="missing">{t('Photo unavailable', 'الصورة غير متاحة')}</div>
  )
}
