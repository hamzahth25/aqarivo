import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { SmallPhoto } from './SmallPhoto'
import { useLocale, type Photo } from './api'

const MAX_IMAGES = 20

interface Props {
  images: Photo[]
  // Sends a change to the API and then reloads the property
  onChange: (path: string, method: string, body?: object) => Promise<void>
}

export function ImageManager({ images, onChange }: Props) {
  const { t } = useLocale()

  function move(index: number, step: number) {
    const ids = images.map((image) => image.id)
    const [movedId] = ids.splice(index, 1)
    ids.splice(index + step, 0, movedId)
    void onChange('/images/order', 'PATCH', { image_ids: ids })
  }

  function remove(image: Photo) {
    if (confirm(t('Remove this image?', 'إزالة الصورة؟'))) {
      void onChange('/images/' + image.id, 'DELETE')
    }
  }

  return (
    <>
      <h2>
        {t('Property images', 'صور العقار')} · {images.length}/{MAX_IMAGES}
      </h2>
      <p>
        {t(
          'Photo changes return the listing to draft. JPEG, PNG or WebP up to 10 MB. Panoramas must be 2:1 and at least 1024 px wide.',
          'تعديل الصور يعيد العقار للمسودة. JPEG أو PNG أو WebP حتى ١٠ ميغابايت. البانوراما بنسبة ٢:١ وعرض ١٠٢٤ بكسل على الأقل.',
        )}
      </p>
      {images.length < MAX_IMAGES && (
        <form
          className="grid"
          onSubmit={(event) => {
            event.preventDefault()
            void onChange('/images', 'POST', new FormData(event.currentTarget))
          }}
        >
          <label>
            {t('Image type', 'نوع الصورة')}
            <select name="image_type">
              <option value="standard">{t('Photo', 'صورة')}</option>
              <option value="panorama">{t('360° panorama', 'بانوراما ٣٦٠°')}</option>
            </select>
          </label>
          <label>
            {t('Image', 'الصورة')}
            <input type="file" name="image" required accept="image/jpeg,image/png,image/webp" />
          </label>
          <button className="primary">{t('Upload', 'رفع')}</button>
        </form>
      )}
      {images.map((image, index) => (
        <div className="between imageRow" key={image.id}>
          <SmallPhoto src={image.image_url} alt={String(index + 1)} />
          {image.is_cover && t('Cover', 'الغلاف')}
          {image.image_type === 'panorama' && '360°'}
          {image.image_type === 'standard' && !image.is_cover && (
            <button onClick={() => onChange('/images/' + image.id + '/cover', 'PATCH')}>
              {t('Make cover', 'تعيين غلاف')}
            </button>
          )}
          <div className="row">
            <button
              disabled={index === 0}
              aria-label={t('Move up', 'للأعلى')}
              onClick={() => move(index, -1)}
            >
              <ArrowUp />
            </button>
            <button
              disabled={index === images.length - 1}
              aria-label={t('Move down', 'للأسفل')}
              onClick={() => move(index, 1)}
            >
              <ArrowDown />
            </button>
            <button aria-label={t('Remove', 'إزالة')} onClick={() => remove(image)}>
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
    </>
  )
}
