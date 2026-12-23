import { useState } from 'react'
import { useLocale } from './api'

// For cards, thumbnails and rows: asks for the small copy of a photo,
// and downloads it only when it is close to the visible part of the page
export function SmallPhoto({ src, alt }: { src?: string; alt: string }) {
  const { t } = useLocale()
  const [failedSrc, setFailedSrc] = useState('')

  if (!src || failedSrc === src) {
    return <div className="missing">{t('Photo unavailable', 'الصورة غير متاحة')}</div>
  }
  return (
    <img
      src={src + '?size=small'}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  )
}
