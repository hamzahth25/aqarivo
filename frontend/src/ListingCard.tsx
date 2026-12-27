import { Link } from 'react-router-dom'
import { BadgeCheck, Bath, BedDouble, MapPin, Square } from 'lucide-react'
import { SaveButtons } from './SaveButtons'
import { SmallPhoto } from './SmallPhoto'
import { useLocale, type Card } from './api'

export function PropertyFacts({ item }: { item: Card }) {
  const { t } = useLocale()
  return (
    <div className="facts">
      {item.bedrooms != null && (
        <span>
          <BedDouble />
          {item.bedrooms} {t('Beds', 'غرف')}
        </span>
      )}
      {item.bathrooms != null && (
        <span>
          <Bath />
          {item.bathrooms} {t('Baths', 'حمامات')}
        </span>
      )}
      <span>
        <Square />
        {Number(item.area_sqm)} {t('m²', 'م²')}
      </span>
    </div>
  )
}

export function ListingCard({ item }: { item: Card }) {
  const { t, money } = useLocale()
  return (
    <div className="cardBox">
      <Link className="card" id={'card-' + item.id} to={'/properties/' + item.id}>
        <div className="photo">
          <SmallPhoto src={item.cover_image_url} alt={item.title} />
          <small>{item.listing_type === 'sale' ? t('For sale', 'للبيع') : t('For rent', 'للإيجار')}</small>
        </div>
        <div className="caption">
          <h3 dir="auto">{item.title}</h3>
          <b>{money(item)}</b>
          <div className="row">
            <MapPin />
            {t(item.city_name_en, item.city_name_ar)}
            {item.is_verified && <BadgeCheck aria-label={t('Verified', 'موثق')} />}
          </div>
          <PropertyFacts item={item} />
        </div>
      </Link>
      {/* Beside the link, because a button may not be inside one */}
      <SaveButtons id={item.id} />
    </div>
  )
}
