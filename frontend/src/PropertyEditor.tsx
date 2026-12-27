import { lazy, Suspense, useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Notice, Options } from './shared'
import { mutate, useLocale, useOptions, type Property } from './api'

// Leaflet is downloaded only on the pages that show a map
const LocationPicker = lazy(() => import('./LocationPicker'))

export function PropertyEditor({ property }: { property?: Property }) {
  const { t, name } = useLocale()
  const options = useOptions()
  const navigate = useNavigate()
  const [renting, setRenting] = useState(property?.listing_type === 'rent')
  const [latitude, setLatitude] = useState(String(property?.latitude ?? ''))
  const [longitude, setLongitude] = useState(String(property?.longitude ?? ''))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // The map and the two number fields share these values
  const changeLocation = useCallback((newLatitude: string, newLongitude: string) => {
    setLatitude(newLatitude)
    setLongitude(newLongitude)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const fields = Object.fromEntries(form)
    // An empty optional field is sent as null, not as zero
    const number = (key: string) => (fields[key] === '' ? null : Number(fields[key]))
    if ((fields.latitude === '') !== (fields.longitude === '')) {
      setError(t('Enter both coordinates.', 'أدخل الإحداثيين معاً.'))
      return
    }
    // Number inputs also allow values like 1e5, which the API refuses
    const isPlainNumber = (value: unknown) => /^[\d.]+$/.test(String(value))
    if (!isPlainNumber(fields.price) || !isPlainNumber(fields.area_sqm)) {
      setError(t('Enter price and area as plain numbers.', 'أدخل السعر والمساحة كأرقام عادية.'))
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await mutate(property ? 'properties/' + property.id : 'properties', property ? 'PUT' : 'POST', {
        ...fields,
        city_id: number('city_id'),
        property_type_id: number('property_type_id'),
        bedrooms: number('bedrooms'),
        bathrooms: number('bathrooms'),
        latitude: number('latitude'),
        longitude: number('longitude'),
        rent_period: renting ? fields.rent_period : null,
        amenity_ids: form.getAll('amenity_ids').map(Number),
      })
      navigate('/owner/' + result.data.id, { replace: true })
    } catch (err) {
      setError(t((err as Error).message, 'تعذّر الحفظ. تحقق من البيانات وحد العقارات المسموح به.'))
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <h1>{property ? t('Edit Property', 'تعديل العقار') : t('Add Property', 'إضافة عقار')}</h1>
      <p>
        {t(
          'Saving creates a draft. Add photos and submit for review on the next screen.',
          'الحفظ ينشئ مسودة. أضف الصور وأرسل للمراجعة في الصفحة التالية.',
        )}
      </p>
      <Notice {...options}>
        <form className="editor" onSubmit={submit}>
          <label>
            {t('Title', 'العنوان')}
            <input required name="title" minLength={3} maxLength={180} defaultValue={property?.title} />
          </label>
          <div className="grid">
            <label>
              {t('City', 'المدينة')}
              <select name="city_id" required defaultValue={property?.city_id || ''}>
                <option value="">—</option>
                {options.countries.map((country) => (
                  <optgroup key={country.id} label={name(country)}>
                    <Options items={options.cities.filter((city) => city.country_id === country.id)} />
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              {t('Property type', 'نوع العقار')}
              <select name="property_type_id" required defaultValue={property?.property_type_id || ''}>
                <option value="">—</option>
                <Options items={options.types} />
              </select>
            </label>
            <label>
              {t('Listing type', 'نوع العرض')}
              <select
                name="listing_type"
                value={renting ? 'rent' : 'sale'}
                onChange={(event) => setRenting(event.target.value === 'rent')}
              >
                <option value="sale">{t('Sale', 'بيع')}</option>
                <option value="rent">{t('Rent', 'إيجار')}</option>
              </select>
            </label>
            {renting && (
              <label>
                {t('Rental period', 'مدة الإيجار')}
                <select name="rent_period" defaultValue={property?.rent_period || 'monthly'}>
                  <option value="monthly">{t('Monthly', 'شهري')}</option>
                  <option value="yearly">{t('Yearly', 'سنوي')}</option>
                </select>
              </label>
            )}
          </div>
          <label>
            {t('Description', 'الوصف')}
            <textarea
              required
              name="description"
              minLength={10}
              maxLength={10000}
              defaultValue={property?.description}
            />
          </label>
          <div className="grid">
            <label>
              {t('Price', 'السعر')}
              <input
                required
                name="price"
                type="number"
                min=".001"
                max="9999999999999.999"
                step=".001"
                defaultValue={property?.price}
              />
            </label>
            <label>
              {t('Currency', 'العملة')}
              <select name="currency" defaultValue={property?.currency || 'USD'}>
                {options.currencies.map((currency) => (
                  <option key={currency}>{currency}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Area (m²)', 'المساحة (م²)')}
              <input
                required
                name="area_sqm"
                type="number"
                min=".01"
                max="9999999999.99"
                step=".01"
                defaultValue={property?.area_sqm}
              />
            </label>
            <label>
              {t('Bedrooms', 'غرف النوم')}
              <input
                name="bedrooms"
                type="number"
                min="0"
                max="32767"
                defaultValue={property?.bedrooms ?? ''}
              />
            </label>
            <label>
              {t('Bathrooms', 'الحمامات')}
              <input
                name="bathrooms"
                type="number"
                min="0"
                max="32767"
                defaultValue={property?.bathrooms ?? ''}
              />
            </label>
          </div>
          <label>
            {t('Street address', 'عنوان الشارع')}
            <input required name="address" minLength={3} maxLength={1000} defaultValue={property?.address} />
          </label>
          <h3>{t('Location on the map', 'الموقع على الخريطة')}</h3>
          <Suspense fallback={<p role="status">{t('Loading…', 'جارٍ التحميل…')}</p>}>
            <LocationPicker latitude={latitude} longitude={longitude} onChange={changeLocation} />
          </Suspense>
          <div className="grid">
            <label>
              {t('Latitude', 'خط العرض')}
              <input
                type="number"
                name="latitude"
                min="-90"
                max="90"
                step="any"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
              />
            </label>
            <label>
              {t('Longitude', 'خط الطول')}
              <input
                type="number"
                name="longitude"
                min="-180"
                max="180"
                step="any"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
              />
            </label>
          </div>
          <h3>{t('Amenities', 'المزايا')}</h3>
          <div className="checks">
            {options.amenities.map((amenity) => (
              <label key={amenity.id}>
                <input
                  type="checkbox"
                  name="amenity_ids"
                  value={amenity.id}
                  defaultChecked={property?.amenities.some((selected) => selected.id === amenity.id)}
                />
                {name(amenity)}
              </label>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button disabled={saving} className="primary">
              {saving ? t('Saving…', 'جارٍ الحفظ…') : t('Save draft', 'حفظ المسودة')}
            </button>
            <Link to={property ? '/owner/' + property.id : '/owner'}>{t('Cancel', 'إلغاء')}</Link>
          </div>
        </form>
      </Notice>
    </>
  )
}
