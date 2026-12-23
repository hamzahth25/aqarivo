import { useLocale, type Listing } from './api'

const arabicLabels: Record<string, string> = {
  draft: 'مسودة',
  pending: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
  archived: 'مؤرشف',
  available: 'متاح',
  sold: 'مباع',
  rented: 'مؤجر',
}

export function StatusBadge({ item }: { item: Listing }) {
  const { t } = useLocale()
  const label = (value: string) => t(value, arabicLabels[value])
  return (
    <span className={'status ' + item.status}>
      {label(item.status)} · {label(item.availability)}
    </span>
  )
}
