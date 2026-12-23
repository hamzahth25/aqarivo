import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './maps.css'

// Shown when there is nothing to zoom to: the Middle East
export const DEFAULT_BOUNDS = L.latLngBounds([12, 25], [42, 60])

interface MapText {
  zoomIn: string
  zoomOut: string
}

// The shared starting point for the discovery map and the location picker
export function createMap(container: HTMLElement, text: MapText, onTileError: () => void) {
  const map = L.map(container, { zoomControl: false, minZoom: 2 })

  L.control
    .zoom({ position: 'bottomright', zoomInTitle: text.zoomIn, zoomOutTitle: text.zoomOut })
    .addTo(map)

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  })
    .on('tileerror', onTileError)
    .addTo(map)

  map.fitBounds(DEFAULT_BOUNDS)
  return map
}
