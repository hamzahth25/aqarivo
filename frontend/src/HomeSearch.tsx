import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { House, Layers, MapPin, Search } from 'lucide-react'
import { Notice, Options } from './shared'
import { useLocale, useOptions } from './api'

export function HomeSearch() {
  const { t } = useLocale()
  const options = useOptions()
  const navigate = useNavigate()
  const [listingType, setListingType] = useState('sale')
  const renting = listingType === 'rent'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new URLSearchParams({ listing_type: listingType })
    new FormData(event.currentTarget).forEach((value, key) => {
      if (value) query.set(key, String(value))
    })

    // The API compares prices only within one currency and rental period
    if (query.has('max_price')) {
      query.set('currency', 'USD')
      if (renting) query.set('rent_period', 'monthly')
    }
    navigate('/properties?' + query)
  }

  return (
    <form className="heroForm" onSubmit={submit}>
      <div className="searchbar">
        <div className="segment">
          {['sale', 'rent'].map((type) => (
            <button
              type="button"
              key={type}
              aria-pressed={listingType === type}
              className={listingType === type ? 'primary' : ''}
              onClick={() => setListingType(type)}
            >
              {type === 'rent' ? t('Rent', 'إيجار') : t('Buy', 'شراء')}
            </button>
          ))}
        </div>
        <label className="searchField">
          <MapPin />
          <span>
            {t('Location', 'الموقع')}
            <select name="city_id">
              <option value="">{t('Beirut, Dubai, or any city', 'بيروت، دبي أو أي مدينة')}</option>
              <Options items={options.cities} />
            </select>
          </span>
        </label>
        <label className="searchField">
          <House />
          <span>
            {t('Property Type', 'نوع العقار')}
            <select name="property_type_id">
              <option value="">{t('All Property Types', 'جميع الأنواع')}</option>
              <Options items={options.types} />
            </select>
          </span>
        </label>
        <div className="searchField">
          <Layers />
          <label>
            {renting ? t('USD / month', 'دولار / شهر') : t('Max price · USD', 'أقصى سعر · دولار')}
            <input type="number" name="max_price" min="0" step=".001" placeholder={t('Any', 'الكل')} />
          </label>
        </div>
        <button className="primary">
          <Search />
          {t('Search', 'بحث')}
        </button>
      </div>
      <Notice error={options.error} loading={options.loading} />
    </form>
  )
}
