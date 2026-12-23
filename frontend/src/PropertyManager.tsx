import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Gallery } from './Gallery'
import { ImageManager } from './ImageManager'
import { PriceHistory } from './PriceHistory'
import { PropertyEditor } from './PropertyEditor'
import { StatusBadge } from './StatusBadge'
import { VirtualTour } from './VirtualTour'
import { Notice } from './shared'
import { mutate, useApi, useLocale, type Property } from './api'

export function PropertyManager({ edit = false }: { edit?: boolean }) {
  const { id } = useParams()
  const { t, money } = useLocale()
  // Increasing the revision makes useApi load the property again
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const validId = /^[1-9]\d*$/.test(id || '')
  const result = useApi<Property>(validId ? 'properties/mine/' + id : '', revision)
  const property = result.data

  async function change(path: string, method: string, body?: object) {
    setBusy(true)
    setError('')
    try {
      await mutate('properties/' + id + path, method, body)
      setRevision((current) => current + 1)
    } catch (err) {
      setError(
        t((err as Error).message, 'تعذر تنفيذ العملية. تحقق من حالة العقار وشروط الصور.'),
      )
    } finally {
      setBusy(false)
    }
  }

  if (!validId) return <Link to="/owner">{t('My Listings', 'عقاراتي')}</Link>
  if (!property) return <Notice {...result} />

  const isArchived = property.status === 'archived'
  if (edit && !isArchived) return <PropertyEditor property={property} />

  const isAvailable = property.availability === 'available'
  const isSale = property.listing_type === 'sale'
  const hasCover = property.images.some((image) => image.is_cover)
  const canSubmit = hasCover && property.latitude != null && isAvailable

  function toggleAvailability() {
    const closed = isSale ? 'sold' : 'rented'
    void change('/availability', 'PATCH', { availability: isAvailable ? closed : 'available' })
  }

  function archive() {
    const message = t(
      'Archive permanently? You cannot edit this listing again.',
      'أرشفة نهائية؟ لن تتمكن من التعديل لاحقاً.',
    )
    if (confirm(message)) void change('', 'DELETE')
  }

  return (
    <>
      <div className="between">
        <Link to="/owner">{t('My Listings', 'عقاراتي')}</Link>
        <StatusBadge item={property} />
      </div>
      <h1 dir="auto">{property.title}</h1>
      <p>
        {money(property)} · {property.address}
      </p>
      {property.review_note && <p>{property.review_note}</p>}
      {property.images.length > 0 && <Gallery images={property.images} />}
      {!isArchived && (
        // A disabled fieldset blocks every button while a change is saving
        <fieldset disabled={busy}>
          <div className="row">
            <Link className="outline" to={'/owner/' + id + '/edit'}>
              {t('Edit', 'تعديل')}
            </Link>
            {(property.status === 'approved' || !isAvailable) && (
              <button onClick={toggleAvailability}>
                {!isAvailable && t('Mark available', 'متاح مجدداً')}
                {isAvailable && isSale && t('Mark sold', 'تحديد كمباع')}
                {isAvailable && !isSale && t('Mark rented', 'تحديد كمؤجر')}
              </button>
            )}
            {['draft', 'rejected'].includes(property.status) && (
              <button
                className="primary"
                disabled={!canSubmit}
                onClick={() => change('/submit', 'POST')}
              >
                {t('Submit for review', 'إرسال للمراجعة')}
              </button>
            )}
            <button onClick={archive}>{t('Archive', 'أرشفة')}</button>
          </div>
          {!canSubmit && (
            <p>
              {t(
                'Submission requires an available listing, coordinates and a standard cover photo.',
                'يلزم توفر العقار وإحداثيات وصورة غلاف عادية للإرسال.',
              )}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {busy && <p role="status">{t('Saving…', 'جارٍ الحفظ…')}</p>}
          <ImageManager images={property.images} onChange={change} />
        </fieldset>
      )}
      <VirtualTour images={property.images} />
      <PriceHistory path={'properties/mine/' + id} />
    </>
  )
}
