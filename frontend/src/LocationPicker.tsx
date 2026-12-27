import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { createMap } from './createMap'
import { useLocale } from './api'

interface Props {
  latitude: string
  longitude: string
  onChange: (latitude: string, longitude: string) => void
}

// Returns undefined while a coordinate is missing or outside the world
function readPosition(latitude: string, longitude: string) {
  if (latitude === '' || longitude === '') return undefined
  const lat = Number(latitude)
  const lng = Number(longitude)
  const isValid = Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  return isValid ? L.latLng(lat, lng) : undefined
}

export default function LocationPicker({ latitude, longitude, onChange }: Props) {
  const { t } = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map>()
  const [tilesFailed, setTilesFailed] = useState(false)

  // Create the map once and remove it when the owner leaves
  useEffect(() => {
    const newMap = createMap(
      container.current!,
      { zoomIn: t('Zoom in', 'تكبير'), zoomOut: t('Zoom out', 'تصغير') },
      () => setTilesFailed(true),
    )
    // The first click of a double click would also move the marker
    newMap.doubleClickZoom.disable()
    const start = readPosition(latitude, longitude)
    if (start) newMap.setView(start, 15)
    setMap(newMap)
    return () => {
      newMap.remove()
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the map is created only once
  }, [])

  // Keep the marker and the two number fields the same
  useEffect(() => {
    if (!map) return

    function choose(point: L.LatLng) {
      // wrap() keeps the longitude between -180 and 180
      const { lat, lng } = point.wrap()
      // Six decimals (about 10 cm) match the database column
      onChange(lat.toFixed(6), lng.toFixed(6))
    }
    const handleClick = (event: L.LeafletMouseEvent) => choose(event.latlng)
    map.on('click', handleClick)

    const position = readPosition(latitude, longitude)
    let marker: L.Marker | undefined
    if (position) {
      const icon = L.divIcon({ className: 'placePin', iconSize: [26, 26], iconAnchor: [13, 34] })
      const newMarker = L.marker(position, { draggable: true, keyboard: false, icon })
      newMarker.on('dragend', () => choose(newMarker.getLatLng()))
      marker = newMarker.addTo(map)
      if (!map.getBounds().contains(position)) map.panTo(position)
    }

    return () => {
      map.off('click', handleClick)
      marker?.remove()
    }
  }, [map, latitude, longitude, onChange])

  return (
    <div className="locationPicker">
      <p>
        {t(
          'Click the map to place the marker, then drag it to adjust. You can also type the coordinates.',
          'اضغط على الخريطة لوضع المؤشر ثم اسحبه للتعديل. يمكنك أيضاً كتابة الإحداثيات.',
        )}
      </p>
      <div
        className="mapCanvas"
        ref={container}
        dir="ltr"
        role="region"
        aria-label={t('Choose the property location', 'اختر موقع العقار')}
      />
      {(latitude || longitude) && (
        <button type="button" onClick={() => onChange('', '')}>
          {t('Clear location', 'مسح الموقع')}
        </button>
      )}
      {tilesFailed && (
        <small>
          {t(
            'Street map unavailable. Type the coordinates instead.',
            'خلفية الخريطة غير متاحة. اكتب الإحداثيات بدلاً من ذلك.',
          )}
        </small>
      )}
    </div>
  )
}
