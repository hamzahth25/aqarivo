import { useEffect, useRef, useState } from 'react'
import { Rotate3d } from 'lucide-react'
import 'pannellum/build/pannellum.css'
import './VirtualTour.css'
import { useLocale, type Photo } from './api'

function TourViewer({ src }: { src: string }) {
  const { ar, t } = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let viewer: PannellumViewer | undefined
    let closed = false

    async function open() {
      // Download the viewer only on pages that have a tour
      await import('pannellum/build/pannellum.js')
      if (closed) return

      viewer = window.pannellum.viewer(container.current!, {
        type: 'equirectangular',
        panorama: src,
        preview: src + '?size=small',
        autoLoad: false, // panoramas are large, so wait for a click
        strings: {
          loadButtonLabel: t('Start 360° tour', 'ابدأ جولة ٣٦٠°'),
          loadingLabel: t('Loading…', 'جارٍ التحميل…'),
          fileAccessError: t('The tour could not be loaded.', 'تعذر تحميل الجولة.'),
          genericWebGLError: t('This browser cannot show the tour.', 'هذا المتصفح لا يدعم عرض الجولة.'),
          noWebGLError: t('This browser cannot show the tour.', 'هذا المتصفح لا يدعم عرض الجولة.'),
        },
      })
      viewer.on('error', () => setFailed(true))
    }
    open().catch(() => setFailed(true))

    // Free the graphics memory when the visitor leaves
    return () => {
      closed = true
      viewer?.destroy()
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the text changes only with the language
  }, [src, ar])

  return (
    <>
      <div className="tourViewer" ref={container} dir="ltr" />
      {failed && (
        <a href={src}>{t('Open the 360° image instead', 'افتح صورة ٣٦٠° بدلاً من ذلك')}</a>
      )}
    </>
  )
}

export function VirtualTour({ images }: { images: Photo[] }) {
  const { t } = useLocale()
  const [selectedId, setSelectedId] = useState<number>()
  const panoramas = images.filter((image) => image.image_type === 'panorama')
  const selected = panoramas.find((image) => image.id === selectedId) || panoramas[0]

  return (
    <div className="virtualTour">
      <h2>{t('360° virtual tour', 'جولة افتراضية ٣٦٠°')}</h2>
      {selected ? (
        <TourViewer key={selected.id} src={selected.image_url} />
      ) : (
        <div className="tourEmpty">
          <Rotate3d />
          {t('No virtual tour for this property yet.', 'لا توجد جولة افتراضية لهذا العقار بعد.')}
        </div>
      )}
      {panoramas.length > 1 && (
        <div className="row">
          {panoramas.map((image, index) => (
            <button
              key={image.id}
              aria-pressed={image === selected}
              className={image === selected ? 'primary' : ''}
              onClick={() => setSelectedId(image.id)}
            >
              {t('View', 'مشهد')} {index + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
