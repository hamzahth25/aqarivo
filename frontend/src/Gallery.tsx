import { useState } from 'react'
import { ChevronLeft, ChevronRight, Expand } from 'lucide-react'
import { Picture } from './shared'
import { SmallPhoto } from './SmallPhoto'
import { useLocale, type Photo } from './api'

export function Gallery({ images }: { images: Photo[] }) {
  const { t } = useLocale()
  // Panoramas are shown in VirtualTour
  const photos = images.filter((image) => image.image_type === 'standard')
  const coverIndex = photos.findIndex((image) => image.is_cover)
  const [index, setIndex] = useState(Math.max(0, coverIndex))
  // The selected image may have just been deleted by the owner
  const photo = photos[index] || photos[0]
  if (!photo) return <Picture alt="" />
  const shown = photos.indexOf(photo) + 1

  // The remainder makes the gallery continue from the last image to the first
  const showNext = (step: number) => setIndex((index + step + photos.length) % photos.length)

  return (
    <div className="gallery">
      <div className="stage">
        <Picture
          src={photo.image_url}
          alt={t(`Property photo ${shown} of ${photos.length}`, `صورة العقار ${shown} من ${photos.length}`)}
        />
        {document.fullscreenEnabled && (
          <button
            className="expand"
            aria-label={t('Fullscreen', 'ملء الشاشة')}
            onClick={(event) => {
              if (document.fullscreenElement) void document.exitFullscreen()
              else void event.currentTarget.parentElement?.requestFullscreen()
            }}
          >
            <Expand />
          </button>
        )}
        {photos.length > 1 && (
          <>
            <button className="prev" aria-label={t('Previous', 'السابق')} onClick={() => showNext(-1)}>
              <ChevronLeft />
            </button>
            <button className="next" aria-label={t('Next', 'التالي')} onClick={() => showNext(1)}>
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      <div className="thumbs">
        {photos.map((image, position) => (
          <button key={image.id} aria-pressed={photo.id === image.id} onClick={() => setIndex(position)}>
            <SmallPhoto src={image.image_url} alt={t(`Show photo ${position + 1}`, `عرض الصورة ${position + 1}`)} />
          </button>
        ))}
      </div>
    </div>
  )
}
