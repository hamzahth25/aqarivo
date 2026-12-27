import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { House, Layers, Search, SlidersHorizontal } from 'lucide-react'
import { Notice, Options } from './shared'
import { useLocale, useOptions } from './api'

// Filters inside "More Filters". Open that part when the URL uses one of them.
const advancedFilters = [
  'country_id',
  'min_price',
  'min_area',
  'max_area',
  'max_bedrooms',
  'min_bathrooms',
  'max_bathrooms',
  'verified',
  'amenity_ids',
]

// These have no input in the form, so submitting must copy them from the URL
const keptParams = ['view', 'sort', 'south', 'north', 'west', 'east', 'limit']

export function Filters({ params }: { params: URLSearchParams }) {
  const { t, name } = useLocale()
  const options = useOptions()
  const navigate = useNavigate()
  const current = (key: string) => params.get(key) || ''
  const [listingType, setListingType] = useState(current('listing_type'))
  const [country, setCountry] = useState(current('country_id'))
  const [showAdvanced, setShowAdvanced] = useState(advancedFilters.some((key) => params.get(key)))
  const [showOnMobile, setShowOnMobile] = useState(false)
  const [priceError, setPriceError] = useState(false)
  const isSmart = current('view') === 'smart'
  const any = t('Any', 'الكل')
  const cities = options.cities.filter((city) => !country || city.country_id === Number(country))
  const selectedAmenities = current('amenity_ids').split(',')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = new URLSearchParams()

    form.forEach((value, key) => {
      const text = String(value).trim()
      if (text) next.set(key, text)
    })
    const amenities = form.getAll('amenity_ids')
    if (amenities.length) next.set('amenity_ids', amenities.join(','))
    if (listingType) next.set('listing_type', listingType)
    for (const key of keptParams) {
      if (current(key)) next.set(key, current(key))
    }

    // Prices are comparable only in one currency and one kind of payment
    const comparesPrices =
      next.has('min_price') || next.has('max_price') || current('sort').startsWith('price')
    const hasPriceContext =
      listingType && next.has('currency') && (listingType === 'sale' || next.has('rent_period'))

    if (comparesPrices && !hasPriceContext) {
      setPriceError(true)
      return
    }
    navigate('/properties?' + next)
  }

  function numberInput(key: string, label: string, step = '1') {
    return (
      <label>
        {label}
        <input
          type="number"
          name={key}
          defaultValue={current(key)}
          min="0"
          step={step}
          placeholder={any}
        />
      </label>
    )
  }

  return (
    <form
      className={showOnMobile ? 'filters expanded' : 'filters'}
      onSubmit={submit}
      onInvalid={() => {
        // The browser cannot show an error on a hidden field
        setShowOnMobile(true)
        setShowAdvanced(true)
      }}
    >
      <button
        type="button"
        className="compactFilters"
        aria-expanded={showOnMobile}
        onClick={() => setShowOnMobile(!showOnMobile)}
      >
        <SlidersHorizontal />
        {showOnMobile ? t('Close filters', 'إغلاق الفلاتر') : t('Filters', 'الفلاتر')}
      </button>
      <div className="searchbar">
        <div className="segment">
          {[
            ['', any],
            ['sale', t('Buy', 'شراء')],
            ['rent', t('Rent', 'إيجار')],
          ].map(([type, label]) => (
            <button
              type="button"
              key={type}
              aria-pressed={listingType === type}
              className={listingType === type ? 'primary' : ''}
              onClick={() => setListingType(type)}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          {isSmart ? t('Smart Search', 'البحث الذكي') : t('Keywords', 'كلمات البحث')}
          <input
            name="q"
            type="search"
            maxLength={120}
            required={isSmart}
            defaultValue={current('q')}
            placeholder={t('City, address or keyword', 'المدينة أو العنوان أو كلمة')}
          />
        </label>
        <label className="searchField">
          <House />
          <span>
            {t('Property Type', 'نوع العقار')}
            {/* The key applies the URL value again after the options load */}
            <select
              name="property_type_id"
              key={options.types.length}
              defaultValue={current('property_type_id')}
            >
              <option value="">{t('All Property Types', 'جميع الأنواع')}</option>
              <Options items={options.types} />
            </select>
          </span>
        </label>
        <div className="searchField">
          <Layers />
          {numberInput('max_price', t('Max price', 'السعر الأعلى'), '.001')}
        </div>
        <button className="primary">
          <Search />
          {t('Search', 'بحث')}
        </button>
      </div>
      <div className="grid extra">
        <label>
          {t('City', 'المدينة')}
          <select
            key={country + options.cities.length}
            name="city_id"
            defaultValue={current('city_id')}
          >
            <option value="">{any}</option>
            <Options items={cities} />
          </select>
        </label>
        {numberInput('min_bedrooms', t('Min bedrooms', 'أقل عدد غرف نوم'))}
        <label>
          {t('Currency', 'العملة')}
          <select name="currency" key={options.currencies.length} defaultValue={current('currency')}>
            <option value="">{any}</option>
            {options.currencies.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </select>
        </label>
        {listingType === 'rent' && (
          <label>
            {t('Rent period', 'مدة الإيجار')}
            <select name="rent_period" defaultValue={current('rent_period')}>
              <option value="">{any}</option>
              <option value="monthly">{t('Monthly', 'شهري')}</option>
              <option value="yearly">{t('Yearly', 'سنوي')}</option>
            </select>
          </label>
        )}
        <button
          type="button"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced(!showAdvanced)}
        >
          <SlidersHorizontal />
          {t('More Filters', 'فلاتر إضافية')}
        </button>
        <button
          type="button"
          onClick={() => navigate('/properties' + (current('view') ? '?view=' + current('view') : ''))}
        >
          {t('Reset', 'مسح')}
        </button>
      </div>
      <div hidden={!showAdvanced} className="extra">
        <div className="grid">
          <label>
            {t('Country', 'الدولة')}
            <select
              name="country_id"
              value={country}
              onChange={(event) => setCountry(event.target.value)}
            >
              <option value="">{any}</option>
              <Options items={options.countries} />
            </select>
          </label>
          {numberInput('min_price', t('Min price', 'السعر الأدنى'), '.001')}
          {numberInput('min_area', t('Min m²', 'المساحة من'), '.01')}
          {numberInput('max_area', t('Max m²', 'المساحة إلى'), '.01')}
          {numberInput('max_bedrooms', t('Max bedrooms', 'أقصى غرف نوم'))}
          {numberInput('min_bathrooms', t('Min baths', 'أقل حمامات'))}
          {numberInput('max_bathrooms', t('Max baths', 'أقصى حمامات'))}
          <label>
            {t('Verification', 'التوثيق')}
            <select name="verified" defaultValue={current('verified')}>
              <option value="">{any}</option>
              <option value="true">{t('Verified', 'موثق')}</option>
              <option value="false">{t('Unverified', 'غير موثق')}</option>
            </select>
          </label>
        </div>
        <div className="checks">
          {options.amenities.map((amenity) => (
            <label key={amenity.id}>
              <input
                type="checkbox"
                name="amenity_ids"
                value={amenity.id}
                defaultChecked={selectedAmenities.includes(String(amenity.id))}
              />
              {name(amenity)}
            </label>
          ))}
        </div>
      </div>
      {priceError && (
        <p role="alert">
          {t(
            'For price comparisons choose Buy or Rent, currency and rental period if renting.',
            'حدد شراء أو إيجار والعملة ومدة الإيجار لمقارنة الأسعار.',
          )}
        </p>
      )}
      <Notice error={options.error} loading={options.loading} />
    </form>
  )
}
