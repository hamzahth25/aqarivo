import { useLocale, type Page } from './api'

export function Pager({ page, onChange }: { page?: Page; onChange: (page: number) => void }) {
  const { t } = useLocale()
  if (!page) return null

  const lastPage = Math.max(1, page.total_pages)
  if (lastPage === 1 && page.page === 1) return null

  // An old link can point past the last page, so "Previous" returns to a real one
  const previousPage = Math.min(page.page - 1, lastPage)

  return (
    <nav className="pager row" aria-label={t('Pages', 'الصفحات')}>
      <button onClick={() => onChange(previousPage)} disabled={page.page <= 1}>
        {t('Previous', 'السابق')}
      </button>
      {page.page} / {lastPage}
      <button onClick={() => onChange(page.page + 1)} disabled={page.page >= lastPage}>
        {t('Next', 'التالي')}
      </button>
    </nav>
  )
}
