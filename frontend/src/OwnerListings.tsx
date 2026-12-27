import { Link, useSearchParams } from 'react-router-dom'
import { Building2, Clock, Eye, Plus } from 'lucide-react'
import { Pager } from './Pager'
import { StatusBadge } from './StatusBadge'
import { SmallPhoto } from './SmallPhoto'
import { Notice } from './shared'
import { useApi, useLocale, type Listing } from './api'

interface OwnerListing extends Listing {
  city_name_en: string
  city_name_ar: string
  property_type_en: string
  property_type_ar: string
  cover_image_url?: string
  // Views in the last 30 days
  recent_views: number
}

interface OwnerSummary {
  total: number
  published: number
  pending: number
  // Only pending and approved listings count toward the plan limit
  used_listings: number
  total_views: number
  // Views in the last 30 days
  recent_views: number
  listing_limit: number | null
  plan_name_en: string | null
  plan_name_ar: string | null
}

function PlanUsage({ summary }: { summary: OwnerSummary }) {
  const { t } = useLocale()
  if (summary.listing_limit == null) return null
  return (
    <p>
      {t('Plan', 'الباقة')}: {t(summary.plan_name_en!, summary.plan_name_ar!)} ·{' '}
      {t('Listings used', 'العقارات المستخدمة')}: {summary.used_listings} {t('of', 'من')}{' '}
      {summary.listing_limit}
    </p>
  )
}

function OwnerRow({ item }: { item: OwnerListing }) {
  const { t, money } = useLocale()
  const link = '/owner/' + item.id
  return (
    <div className="ownerRow">
      <div className="mini">
        <SmallPhoto alt={item.title} src={item.cover_image_url} />
      </div>
      <div>
        <h3 dir="auto">{item.title}</h3>
        <p>
          {t(item.city_name_en, item.city_name_ar)} · {t(item.property_type_en, item.property_type_ar)}
        </p>
        <b>{money(item)}</b>
        <p className="views">
          <Eye />
          {item.recent_views} {t('views in 30 days', 'مشاهدة خلال 30 يوماً')}
        </p>
      </div>
      <div>
        <StatusBadge item={item} />
        <div className="row">
          {item.status !== 'archived' && (
            <Link className="outline" to={link + '/edit'}>
              {t('Edit', 'تعديل')}
            </Link>
          )}
          <Link className="outline" to={link}>
            {t('Manage', 'إدارة')}
          </Link>
        </div>
      </div>
    </div>
  )
}

export function OwnerListings() {
  const { t } = useLocale()
  const [params, setParams] = useSearchParams()
  const page = params.get('page') || '1'
  const listings = useApi<OwnerListing[]>('properties/mine?limit=6&page=' + encodeURIComponent(page))
  // The list holds one page only, so the totals come from the server
  const summary = useApi<OwnerSummary>('properties/mine/summary')
  const rows = listings.data || []
  return (
    <>
      <div className="between">
        <h1>{t('My Listings', 'عقاراتي')}</h1>
        <Link className="primary" to="/owner/new">
          <Plus />
          {t('Add Property', 'إضافة عقار')}
        </Link>
      </div>
      <Notice {...summary}>
        {summary.data && (
          <>
            <p>
              {summary.data.total} {t('listings in total', 'عقار إجمالاً')}
            </p>
            <PlanUsage summary={summary.data} />
            <div className="stats">
              <div>
                <Building2 />
                <strong>{summary.data.published}</strong>
                {t('Published', 'منشور')}
              </div>
              <div>
                <Clock />
                <strong>{summary.data.pending}</strong>
                {t('Pending review', 'قيد المراجعة')}
              </div>
              <div>
                <Eye />
                <strong>{summary.data.recent_views}</strong>
                <span>
                  {t('Views in 30 days', 'مشاهدات خلال 30 يوماً')}
                  <small>
                    {summary.data.total_views} {t('in total', 'إجمالاً')}
                  </small>
                </span>
              </div>
            </div>
          </>
        )}
      </Notice>
      <Notice {...listings}>
        {rows.map((item) => (
          <OwnerRow key={item.id} item={item} />
        ))}
        {!rows.length && <p>{t('No listings here.', 'لا توجد عقارات هنا.')}</p>}
        <Pager page={listings.meta} onChange={(next) => setParams({ page: String(next) })} />
      </Notice>
    </>
  )
}
