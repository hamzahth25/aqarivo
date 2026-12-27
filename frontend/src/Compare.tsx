import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SmallPhoto } from './SmallPhoto'
import { Notice } from './shared'
import { useCompare } from './compareList'
import { ApiError, request, useLocale, type Property } from './api'

export function Compare() {
  const { t, name, money } = useLocale()
  const { ids, toggle, clear } = useCompare()
  const [items, setItems] = useState<Property[]>([])
  const [missing, setMissing] = useState<number[]>([])
  const [error, setError] = useState<ApiError>()
  const key = ids.join(',')

  useEffect(() => {
    let current = true
    const wanted = key ? key.split(',').map(Number) : []
    void Promise.allSettled(wanted.map((id) => request<Property>('properties/' + id))).then((results) => {
      if (!current) return
      const failed = results.map((result) => (result.status === 'rejected' ? (result.reason as ApiError) : null))
      setItems(results.flatMap((result) => (result.status === 'fulfilled' ? [result.value.data] : [])))
      // 404: the listing was sold, archived or removed
      setMissing(wanted.filter((_, index) => failed[index]?.status === 404))
      setError(failed.find((reason) => reason && reason.status !== 404) ?? undefined)
    })
    return () => {
      current = false
    }
  }, [key])

  const shown = items.filter((item) => ids.includes(item.id))
  const loading = shown.length + missing.filter((id) => ids.includes(id)).length < ids.length
  const none = '–'
  const rows: [string, (item: Property) => string | number][] = [
    [t('Price', 'السعر'), money],
    [
      t('Price per m²', 'سعر المتر المربع'),
      (item) => money({ ...item, price: String(Math.round(Number(item.price) / Number(item.area_sqm))) }),
    ],
    [t('Offer', 'العرض'), (item) => (item.listing_type === 'sale' ? t('For sale', 'للبيع') : t('For rent', 'للإيجار'))],
    [t('Type', 'النوع'), (item) => t(item.property_type_en, item.property_type_ar)],
    [t('City', 'المدينة'), (item) => t(item.city_name_en, item.city_name_ar)],
    [t('Size', 'المساحة'), (item) => Number(item.area_sqm) + ' ' + t('m²', 'م²')],
    [t('Bedrooms', 'غرف النوم'), (item) => item.bedrooms ?? none],
    [t('Bathrooms', 'الحمامات'), (item) => item.bathrooms ?? none],
    [t('Amenities', 'المرافق'), (item) => item.amenities.map(name).join(t(', ', '، ')) || none],
    [t('Verified', 'موثّق'), (item) => (item.is_verified ? t('Yes', 'نعم') : t('No', 'لا'))],
  ]

  return (
    <section>
      <div className="between">
        <h1>{t('Compare Properties', 'مقارنة العقارات')}</h1>
        {ids.length > 0 && <button onClick={clear}>{t('Clear all', 'مسح الكل')}</button>}
      </div>
      {ids.length < 2 && (
        <p>
          {t('Choose Compare on two or three properties.', 'اختر «قارن» على عقارين أو ثلاثة.')}{' '}
          <Link to="/properties">{t('Explore Properties', 'استكشف العقارات')}</Link>
        </p>
      )}
      {missing.length > 0 && (
        <p role="status">
          {t('A property you chose is no longer available.', 'أحد العقارات المختارة لم يعد متاحاً.')}{' '}
          <button onClick={clear}>{t('Start again', 'ابدأ من جديد')}</button>
        </p>
      )}
      <Notice error={error} loading={loading}>
        {shown.length > 0 && (
          <div className="compare">
            <table>
              <thead>
                <tr>
                  <td />
                  {shown.map((item) => (
                    <th key={item.id} scope="col">
                      <div className="photo">
                        <SmallPhoto src={item.images.find((image) => image.is_cover)?.image_url} alt={item.title} />
                      </div>
                      <Link to={'/properties/' + item.id} dir="auto">
                        {item.title}
                      </Link>
                      <button className="plain" onClick={() => toggle(item.id)}>
                        {t('Remove', 'إزالة')}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {shown.map((item) => (
                      <td key={item.id}>{value(item)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Notice>
    </section>
  )
}
