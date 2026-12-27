import { lazy, Suspense } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Filters } from './Filters'
import { ListingCard } from './ListingCard'
import { Pager } from './Pager'
import { SaveSearch } from './SaveSearch'
import { SmartSearchStatus } from './SmartSearchStatus'
import { Notice } from './shared'
import { useApi, useLocale, type Card } from './api'

// Leaflet is downloaded only on the pages that show a map
const PropertyMap = lazy(() => import('./PropertyMap'))

const endpoints: Record<string, string> = {
  map: 'properties/map',
  smart: 'properties/smart-search',
}

export function Explore() {
  const { t } = useLocale()
  const [params, setParams] = useSearchParams()
  const { key: visitKey } = useLocation()
  const view = params.get('view') || ''
  const isMap = view === 'map'
  const isSmart = view === 'smart'

  // The URL holds every filter, so a search can be shared or reopened
  const query = new URLSearchParams(params)
  query.delete('view')
  const needsText = isSmart && !query.get('q')
  const endpoint = endpoints[view] || 'properties'
  const result = useApi<Card[]>(needsText ? '' : endpoint + '?' + query)
  const properties = result.data || []
  const pagination = result.meta

  // Any change returns to page 1 unless it sets a page itself
  function updateUrl(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(next)
  }

  const canSortByPrice =
    query.get('currency') && (query.get('listing_type') === 'sale' || query.has('rent_period'))

  const views = [
    ['', t('List', 'قائمة')],
    ['map', t('Map', 'خريطة')],
    ['smart', t('Smart Search', 'البحث الذكي')],
  ]
  const sortOptions = [
    ['newest', t('Newest', 'الأحدث')],
    ['oldest', t('Oldest', 'الأقدم')],
    ['area_desc', t('Largest', 'الأكبر')],
    ['area_asc', t('Smallest', 'الأصغر')],
    ['price_asc', t('Price ↑', 'السعر ↑')],
    ['price_desc', t('Price ↓', 'السعر ↓')],
  ]

  return (
    <section>
      <div className="between">
        <h1>{isSmart ? t('Smart Search', 'البحث الذكي') : t('Explore Properties', 'استكشف العقارات')}</h1>
        <div className="segment">
          {views.map(([name, label]) => (
            <button
              key={name}
              className={view === name ? 'primary' : ''}
              onClick={() => updateUrl({ view: name, south: '', north: '', west: '', east: '' })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {isSmart && !result.loading && !result.error && (
        <SmartSearchStatus search={result.meta?.search} />
      )}
      {/* A new key resets the form when the user goes back or forward */}
      <Filters params={params} key={visitKey} />
      {!needsText && (
        <>
          <div className="between toolbar">
            <span>{pagination && pagination.total + ' ' + t('properties', 'عقارات')}</span>
            {!isSmart && <SaveSearch params={params} key={params.toString()} />}
            <label>
              {t('Sort by', 'الترتيب')}
              <select
                value={query.get('sort') || 'newest'}
                onChange={(event) => updateUrl({ sort: event.target.value })}
              >
                {sortOptions.map(([value, label]) => (
                  <option key={value} value={value} disabled={value.startsWith('price') && !canSortByPrice}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!canSortByPrice && (
            <small>
              {t(
                'To sort by price, filter by currency and sale or rental period.',
                'للترتيب بالسعر، حدد العملة والبيع أو مدة الإيجار.',
              )}
            </small>
          )}
          <div className={isMap ? 'split' : 'results'}>
            <div>
              <Notice {...result}>
                <div className="cards">
                  {properties.map((property) => (
                    <ListingCard key={property.id} item={property} />
                  ))}
                  {!properties.length && (
                    <p>
                      {pagination?.total
                        ? t('No properties on this page.', 'لا توجد عقارات في هذه الصفحة.')
                        : t('No matches. Try fewer filters.', 'لا نتائج. جرّب فلاتر أقل.')}
                    </p>
                  )}
                </div>
                <Pager page={pagination} onChange={(page) => updateUrl({ page: String(page) })} />
              </Notice>
            </div>
            {/* Outside Notice, so the map stays open while the cards reload */}
            {isMap && (
              <Suspense fallback={<p>{t('Loading map…', 'جارٍ تحميل الخريطة…')}</p>}>
                <PropertyMap query={query} onSearchArea={updateUrl} />
              </Suspense>
            )}
          </div>
        </>
      )}
    </section>
  )
}
