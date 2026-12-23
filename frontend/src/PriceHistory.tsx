import { Notice } from './shared'
import { useApi, useLocale, type Price } from './api'

interface PriceRecord extends Price {
  changed_at: string
}

// Chart area inside the 600 x 160 SVG
const LEFT = 20
const WIDTH = 560
const TOP = 20
const HEIGHT = 120

export function PriceHistory({ path }: { path: string }) {
  const { t, money, ar } = useLocale()
  const history = useApi<PriceRecord[]>(path + '/price-history')
  const records = history.data || []

  // One line cannot mix USD with LBP, or monthly rent with a sale price
  const samePricing = records.every(
    (record) =>
      record.currency === records[0].currency &&
      record.listing_type === records[0].listing_type &&
      record.rent_period === records[0].rent_period,
  )

  const prices = records.map((record) => Number(record.price))
  const lowest = Math.min(...prices)
  const highest = Math.max(...prices)
  const points = prices.map((price, index) => ({
    x: LEFT + (WIDTH * index) / Math.max(1, prices.length - 1),
    // SVG measures y from the top, so the highest price has the smallest y
    y:
      lowest === highest
        ? TOP + HEIGHT / 2
        : TOP + HEIGHT - (HEIGHT * (price - lowest)) / (highest - lowest),
  }))

  const formatDate = (record: PriceRecord) =>
    new Date(record.changed_at).toLocaleDateString(ar ? 'ar-LB' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })

  return (
    <article className="history">
      <h2>{t('Price History', 'سجل الأسعار')}</h2>
      <Notice {...history}>
        {!records.length ? (
          <p>{t('No price changes recorded.', 'لا توجد أسعار مسجلة.')}</p>
        ) : (
          <>
            {samePricing ? (
              <svg
                viewBox="0 0 600 160"
                role="img"
                aria-label={t('Prices in chronological order', 'الأسعار حسب التاريخ')}
              >
                {[TOP, TOP + HEIGHT / 2, TOP + HEIGHT].map((y) => (
                  <path key={y} d={`M${LEFT} ${y}h${WIDTH}`} stroke="var(--line)" />
                ))}
                <polyline
                  points={points.map((point) => point.x + ',' + point.y).join(' ')}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth="3"
                />
                {points.map((point, index) => (
                  <circle key={index} cx={point.x} cy={point.y} r="5" fill="var(--gold)">
                    <title>
                      {formatDate(records[index])} · {money(records[index])}
                    </title>
                  </circle>
                ))}
              </svg>
            ) : (
              <p>
                {t(
                  'Pricing terms changed. See the individual records below.',
                  'تغيرت شروط التسعير. راجع السجلات أدناه.',
                )}
              </p>
            )}
            {records.map((record, index) => (
              <div className="between" key={index}>
                <time dateTime={record.changed_at}>{formatDate(record)}</time>
                <b>{money(record)}</b>
              </div>
            ))}
          </>
        )}
      </Notice>
    </article>
  )
}
