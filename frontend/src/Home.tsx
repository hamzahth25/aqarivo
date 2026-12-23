import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { HomeSearch } from './HomeSearch'
import { ListingCard } from './ListingCard'
import { Notice } from './shared'
import { useApi, useLocale, type Card } from './api'
import './Home.css'

export function Home() {
  const { t } = useLocale()
  const featured = useApi<Card[]>('properties/featured')
  const latest = useApi<Card[]>('properties?limit=3&sort=newest')
  return (
    <>
      <div className="hero">
        <h1>
          {t('Your next home', 'منزلك القادم')}
          <br />
          {t('has no borders.', 'بلا حدود.')}
        </h1>
        <div className="tag">{t('Beyond Real Estate', 'أبعد من العقارات')}</div>
        <HomeSearch />
      </div>
      {/* Hidden while no owner has a promoted listing */}
      {!!featured.data?.length && (
        <section className="latest">
          <h2>{t('Featured Properties', 'عقارات مميزة')}</h2>
          {featured.data.map((property) => (
            <ListingCard item={property} key={property.id} />
          ))}
        </section>
      )}
      <section className="latest">
        <div>
          <h2>{t('Latest Properties', 'أحدث العقارات')}</h2>
          <Link className="row" to="/properties">
            {t('Explore all properties', 'تصفح جميع العقارات')}
            <ArrowRight />
          </Link>
        </div>
        <Notice {...latest}>
          {latest.data?.length ? (
            latest.data.map((property) => <ListingCard item={property} key={property.id} />)
          ) : (
            <p>{t('No published properties yet.', 'لا توجد عقارات منشورة حالياً.')}</p>
          )}
        </Notice>
      </section>
    </>
  )
}
