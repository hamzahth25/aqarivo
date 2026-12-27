import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { Gallery } from './Gallery'
import { PropertyFacts } from './ListingCard'
import { PropertyContact } from './PropertyContact'
import { SaveButtons } from './SaveButtons'
import { PriceHistory } from './PriceHistory'
import { VirtualTour } from './VirtualTour'
import { Notice } from './shared'
import { recordView, useApi, useLocale, type Property } from './api'
import './Details.css'

// Public facts only. The API never sends the owner's name, email or phone.
interface PublicOwner {
  business_name: string | null
  member_since: string
  published_listings: number
}

interface PropertyDetails extends Property {
  country_name_en: string
  country_name_ar: string
  owner: PublicOwner
}

function OwnerInfo({ owner }: { owner: PublicOwner }) {
  const { ar, t } = useLocale()
  const memberSince = new Intl.DateTimeFormat(ar ? 'ar-LB' : 'en-US', {
    year: 'numeric',
    month: 'long',
  }).format(new Date(owner.member_since))

  return (
    <div className="ownerInfo">
      <h3>{t('Listed by', 'المعلن')}</h3>
      <b dir="auto">{owner.business_name || t('Private owner', 'مالك خاص')}</b>
      <small>
        {t('Member since', 'عضو منذ')} {memberSince} · {t('Published properties', 'العقارات المنشورة')}:{' '}
        {owner.published_listings}
      </small>
    </div>
  )
}

export function Details() {
  const { id } = useParams()
  const { t, name, money } = useLocale()
  const validId = /^[1-9]\d*$/.test(id || '')
  const result = useApi<PropertyDetails>(validId ? 'properties/' + id : '')
  const property = result.data
  const shownId = property?.id

  useEffect(() => {
    if (shownId) recordView(shownId)
  }, [shownId])

  return (
    <section>
      <Link to="/properties">{t('Explore Properties', 'استكشف العقارات')}</Link>
      {!validId && <p>{t('Listing unavailable', 'العقار غير متاح')}</p>}
      <Notice {...result}>
        {property && (
          <>
            <div className="detail">
              <Gallery images={property.images} />
              <div>
                <small>
                  {t(property.property_type_en, property.property_type_ar)} ·{' '}
                  {property.listing_type === 'sale' ? t('For sale', 'للبيع') : t('For rent', 'للإيجار')}
                </small>
                <h1 dir="auto">{property.title}</h1>
                <p>
                  <MapPin /> {property.address} · {t(property.city_name_en, property.city_name_ar)}
                  {t(', ', '، ')}
                  {t(property.country_name_en, property.country_name_ar)}
                </p>
                <h2>{money(property)}</h2>
                <SaveButtons id={property.id} />
                <PropertyFacts item={property} />
                <p className="description" dir="auto">
                  {property.description}
                </p>
                <p>{property.amenities.map(name).join(' · ')}</p>
                <OwnerInfo owner={property.owner} />
                <PropertyContact id={property.id} />
                {property.latitude != null && (
                  <Link className="outline" to={'/properties?view=map&city_id=' + property.city_id}>
                    {t('Explore city map', 'استكشف خريطة المدينة')}
                  </Link>
                )}
              </div>
            </div>
            <VirtualTour images={property.images} />
            <PriceHistory path={'properties/' + id} />
          </>
        )}
      </Notice>
    </section>
  )
}
