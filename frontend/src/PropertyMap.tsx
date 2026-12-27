import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import { createMap, DEFAULT_BOUNDS } from './createMap'
import { useApi, useLocale, type Price } from './api'

interface Marker extends Price {
  id: number
  title: string
  latitude: number
  longitude: number
}

interface Props {
  // The filters from the URL
  query: URLSearchParams
  onSearchArea: (area: Record<string, string>) => void
}

const AREA_KEYS = ['south', 'west', 'north', 'east']

// Listings in the same building share one marker
function groupByPlace(items: Marker[]) {
  const groups = new Map<string, Marker[]>()
  for (const item of items) {
    const place = item.latitude + ',' + item.longitude
    const group = groups.get(place)
    if (group) group.push(item)
    else groups.set(place, [item])
  }
  return groups
}

export default function PropertyMap({ query, onSearchArea }: Props) {
  const { ar, t, money } = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map>()
  const [tilesFailed, setTilesFailed] = useState(false)
  const [selectedPlace, setSelectedPlace] = useState('')
  // The area already on screen, so the map does not jump after a search
  const shownArea = useRef('')

  // Page and order change the cards, but not the markers
  const filters = new URLSearchParams(query)
  for (const key of ['page', 'limit', 'sort']) filters.delete(key)
  const markers = useApi<Marker[]>('properties/map/markers?' + filters)
  const items = markers.data
  const total = markers.meta?.total || 0
  const area = query.has('west') ? AREA_KEYS.map((key) => query.get(key)).join(',') : ''

  // Create the map once and remove it when the visitor leaves
  useEffect(() => {
    const newMap = createMap(
      container.current!,
      { zoomIn: t('Zoom in', 'تكبير'), zoomOut: t('Zoom out', 'تصغير') },
      () => setTilesFailed(true),
    )
    setMap(newMap)
    return () => {
      newMap.remove()
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the map is created only once
  }, [])

  // Draw one price button for each place
  useEffect(() => {
    if (!map || !items) return
    const layer = L.layerGroup().addTo(map)

    for (const [place, group] of groupByPlace(items)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'pricePin'
      button.dataset.place = place
      // textContent keeps a title or price from being read as HTML
      button.textContent = money(group[0]) + (group.length > 1 ? ' · ×' + group.length : '')
      button.title = group.map((item) => item.title).join('\n')

      L.marker([group[0].latitude, group[0].longitude], {
        icon: L.divIcon({ html: button, className: '', iconSize: [0, 0] }),
        keyboard: false, // the button inside already works with the keyboard
        riseOnHover: true,
      })
        .on('click', () => setSelectedPlace(place))
        .addTo(layer)
    }

    return () => {
      layer.remove()
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- money changes only with the language
  }, [map, items, ar])

  // Highlight the selected price
  useEffect(() => {
    container.current?.querySelectorAll<HTMLElement>('.pricePin').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.place === selectedPlace))
    })
  }, [selectedPlace, map, items, ar])

  // Move to the searched area, or show every marker when there is no area
  useEffect(() => {
    if (!map || !items) return
    if (area) {
      if (area === shownArea.current) return
      const [south, west, north, east] = area.split(',').map(Number)
      map.fitBounds([
        [south, west],
        [north, east],
      ])
    } else if (items.length) {
      const points = items.map((item) => L.latLng(item.latitude, item.longitude))
      map.fitBounds(L.latLngBounds(points), { padding: [70, 70], maxZoom: 14 })
    } else {
      map.fitBounds(DEFAULT_BOUNDS)
    }
    shownArea.current = area
  }, [map, items, area])

  function searchThisArea() {
    if (!map) return
    const bounds = map.getBounds()
    const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value)).toFixed(6)
    const next: Record<string, string> = {
      south: limit(bounds.getSouth(), 90),
      west: limit(bounds.getWest(), 180),
      north: limit(bounds.getNorth(), 90),
      east: limit(bounds.getEast(), 180),
    }
    // The visitor moved past the edge of the world map
    if (Number(next.west) >= Number(next.east)) return

    shownArea.current = AREA_KEYS.map((key) => next[key]).join(',')
    onSearchArea(next)
  }

  const selected = groupByPlace(items || []).get(selectedPlace) || []

  return (
    <div className="mapBox">
      <div className="mapFrame">
        <div
          className="mapCanvas"
          ref={container}
          dir="ltr"
          role="region"
          aria-label={t('Property map', 'خريطة العقارات')}
        />
        <button className="areaButton" onClick={searchThisArea}>
          {t('Search this area', 'ابحث في هذه المنطقة')}
        </button>
      </div>
      {selected.map((item) => (
        <Link className="chosen" key={item.id} to={'/properties/' + item.id}>
          <span dir="auto">{item.title}</span> · {money(item)}
        </Link>
      ))}
      {items && total > items.length && (
        <small>
          {t(
            `Showing ${items.length} of ${total} properties. Zoom in and search the area to see the rest.`,
            `عرض ${items.length} من ${total} عقار. كبّر الخريطة وابحث في المنطقة لرؤية الباقي.`,
          )}
        </small>
      )}
      {markers.error && (
        <small role="alert">{t('Markers could not be loaded.', 'تعذر تحميل المؤشرات.')}</small>
      )}
      {tilesFailed && (
        <small>
          {t(
            'Street map unavailable. Property positions are still shown.',
            'خلفية الخريطة غير متاحة. مواقع العقارات ظاهرة.',
          )}
        </small>
      )}
    </div>
  )
}
