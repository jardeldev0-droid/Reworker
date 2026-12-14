import { useEffect, useRef, useState } from 'react'
import { LocateFixed, Maximize2 } from 'lucide-react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { caruaru, categories } from '../mocks/data'
import type { Professional } from '../types'
import './ProfessionalMap.css'

function frameResults(map: L.Map, list: Professional[]) {
  if (!list.length) {
    map.setView(caruaru, 13)
    return
  }
  map.fitBounds(list.map(p => p.position), {
    padding: [44, 42], maxZoom: 15, animate: false,
  })
}

export function ProfessionalMap({ list }: { list: Professional[] }) {
  const container = useRef<HTMLDivElement>(null)
  const instance = useRef<L.Map | null>(null)
  const [failed, setFailed] = useState(false)
  const [locating, setLocating] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const map = L.map(container.current!, { scrollWheelZoom: false, zoomControl: false })
    instance.current = map
    L.control.zoom({ zoomInTitle: 'Ampliar', zoomOutTitle: 'Reduzir' }).addTo(map)
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map)
    tiles.on('tileerror', () => setFailed(true))
    tiles.on('tileload', () => setFailed(false))

    let user: L.CircleMarker | undefined
    map.on('locationfound', ({ latlng }) => {
      user?.remove()
      user = L.circleMarker(latlng, {
        radius: 9, color: 'white', fillColor: '#1965D8', fillOpacity: 1,
      }).addTo(map).bindTooltip('Sua localização')
      map.setView(latlng, 15)
      setMessage('Sua localização aproximada está marcada em azul.')
      setLocating(false)
    })
    map.on('locationerror', () => {
      setMessage('Localização indisponível. Confira a permissão do navegador.')
      setLocating(false)
    })
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(container.current!)
    return () => {
      observer.disconnect()
      tiles.off('tileerror').off('tileload')
      map.remove()
      instance.current = null
    }
  }, [])

  useEffect(() => {
    const map = instance.current!
    const markers = L.layerGroup().addTo(map)
    for (const p of list) {
      const popup = document.createElement('div')
      const name = document.createElement('strong')
      name.textContent = p.name
      const details = document.createElement('small')
      details.textContent = categories.find(c => c.id === p.categoryId)?.name ?? ''
      const link = document.createElement('a')
      link.href = '/profissionais/' + encodeURIComponent(p.id)
      link.textContent = 'Ver perfil'
      popup.append(name, details, link)
      const initials = document.createElement('span')
      initials.textContent = p.name.split(' ').map(word => word[0]).join('').slice(0, 2)
      const icon = L.divIcon({
        className: 'professional-marker',
        html: initials,
        iconSize: [32, 32],
      })
      L.marker(p.position, { icon, title: p.name })
        .bindPopup(popup, { offset: [0, -12] }).addTo(markers)
    }
    frameResults(map, list)
    return () => { markers.remove() }
  }, [list])

  return (
    <>
      <div className="map-toolbar">
        <div>
          <strong>Caruaru, PE</strong>
          <small>{list.length ? 'Localizações fictícias dos profissionais' : 'Nenhum profissional com esses filtros'}</small>
        </div>
        <div>
          <button type="button" className="secondary" title="Mostrar resultados" aria-label="Mostrar resultados"
            onClick={() => { setMessage(''); frameResults(instance.current!, list) }}>
            <Maximize2 size={18} />
          </button>
          <button type="button" title="Minha localização" aria-label="Minha localização" disabled={locating}
            onClick={() => {
              setLocating(true)
              setMessage('Buscando sua localização…')
              instance.current!.locate({ timeout: 10000 })
            }}>
            <LocateFixed size={19} />
          </button>
        </div>
      </div>
      <div className="professional-map" ref={container} role="region" aria-label="Mapa de profissionais" />
      <small role="status">{message}</small>
      {failed && <small role="alert">Não foi possível carregar o mapa completo. Confira sua conexão.</small>}
    </>
  )
}
