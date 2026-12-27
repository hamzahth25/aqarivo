import { Link } from 'react-router-dom'
import { useLocale, type SmartSearchInfo } from './api'

// Tells the visitor how the search was understood
export function SmartSearchStatus({ search }: { search?: SmartSearchInfo }) {
  const { t } = useLocale()

  if (!search) {
    return (
      <p>
        {t(
          'Describe the property you want in English or Arabic, for example: “3 bedroom villa in Dubai with parking”.',
          'صف العقار الذي تريده بالعربية أو الإنجليزية، مثلاً: «فيلا ٣ غرف نوم في دبي مع موقف».',
        )}
      </p>
    )
  }

  if (search.ai_used) {
    return (
      <p>
        {t('AI turned your words into search filters.', 'حوّل الذكاء الاصطناعي كلماتك إلى فلاتر بحث.')}{' '}
        <Link className="outline" to={'/properties?' + new URLSearchParams(search.filters)}>
          {t('See and edit the filters', 'عرض الفلاتر وتعديلها')}
        </Link>
      </p>
    )
  }

  const reasons: Record<string, string> = {
    provider_not_configured: t('AI search is not active.', 'البحث بالذكاء الاصطناعي غير مفعّل.'),
    rate_limited: t('AI search is busy. Try again in a minute.', 'البحث الذكي مشغول. حاول بعد دقيقة.'),
    timeout: t('AI search took too long.', 'استغرق البحث الذكي وقتاً طويلاً.'),
    invalid_response: t('AI could not understand this search.', 'لم يتمكن الذكاء الاصطناعي من فهم البحث.'),
  }
  const reason =
    reasons[search.fallback_reason || ''] ||
    t('AI search is unavailable right now.', 'البحث بالذكاء الاصطناعي غير متاح حالياً.')

  return (
    <p>
      {reason}{' '}
      {t(
        'These results match your words only. Use the filters for price, rooms and location.',
        'هذه النتائج تطابق كلماتك فقط. استخدم الفلاتر للسعر والغرف والموقع.',
      )}
    </p>
  )
}
