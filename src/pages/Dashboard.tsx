import {localId,nearbyLocal,localPreview} from '../services/localProfessional'
import { lazy, Suspense, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useAccount } from '../layouts/MainLayout'
import { Card } from '../components/ui'
import { MapPin, MapPinned, ChevronRight } from 'lucide-react'
import {RequestList} from './Requests'
import { useNearby, initial, radii, formatDistance, type Person } from '../components/useNearby'
import '../components/ProfessionalMap.css'
const ProfessionalMap = lazy(() => import('../components/ProfessionalMap'))
const empty: Person[] = []
const mobile = window.matchMedia('(max-width: 760px)')
function subscribeMobile(notify: () => void) {
  mobile.addEventListener('change', notify)
  return () => mobile.removeEventListener('change', notify)
}
const batchSize = 6
export function Dashboard({ catalog = false, category = '' }: { catalog?: boolean; category?: string }) {
  const { user, categories } = useAccount()
  const m = useNearby(user.id, category)
  const { filters: f, update, suggestions: s, result: r, place } = m
  const items = useMemo(()=>{
    const rows=r.data?.items||empty
    const preview=place && r.data && m.page===1 ? nearbyLocal(categories,place,f) : undefined
    return preview?[...rows,preview].sort((a,b)=>a.distanceMeters-b.distanceMeters):rows
  },[categories,place,f,m.page,r.data])
  const isMobile = useSyncExternalStore(subscribeMobile, () => mobile.matches)
  const [expanded, setExpanded] = useState<{ results: typeof r.data; count: number }>()
  const count = expanded && expanded.results === r.data ? expanded.count : batchSize
  const visible = isMobile && !catalog ? items.slice(0, count) : items
  const hasMore = visible.length < items.length
  const busy = m.gps === 'Buscando localização…'
  return (
    <section className={'geo ' + (m.showList ? 'list-view' : 'map-view')}>
      <div className="topgrid">
        <div className="geo-column">
          {' '}
          <Card>
            <div className="sectionhead">
              <h3>Localização</h3>
              <button className="mobile secondary" onClick={() => m.toggle(!m.showList)}>
                {m.showList ? 'Mapa' : 'Lista'}
              </button>
            </div>
            <label className="field">
              <input
                className="region-search"
                aria-label="Cidade, UF, bairro, CEP ou endereço"
                type="search"
                autoComplete="off"
                disabled={busy}
                value={m.query}
                onChange={(e) => m.type(e.target.value)}
                placeholder="Cidade, UF, bairro, CEP ou endereço"
              />
            </label>
            <div aria-live="polite">
              {s.error ||
                (m.query.trim().length >= 3 && !s.data
                  ? 'Buscando sugestões…'
                  : s.data?.length === 0
                    ? 'Nenhuma região encontrada.'
                    : '')}
            </div>
            {s.data?.map((p, i) => (
              <button className="secondary suggestion" key={i} onClick={() => m.choose(p)}>
                {p.label}
              </button>
            ))}
            {localPreview && !place && <button className="secondary" onClick={()=>m.choose({latitude:-8.285,longitude:-35.96,label:"Caruaru, PE"})}>Ver Caruaru no mapa</button>}
            {m.saved && (
              <div className="geo-actions">
                <button className="secondary" onClick={() => m.choose(m.saved!)}>
                  Usar área salva
                </button>
                <button className="secondary" onClick={m.removeSaved}>
                  Remover área salva
                </button>
              </div>
            )}
            <div role="status">{m.gps}</div>
            {place && (
              <div className="geo-actions">
                <strong>≈ {m.reverse.data?.label || place.label}</strong>
              </div>
            )}
            {m.reverse.error && <small>{m.reverse.error}</small>}
            <div className="map-box">
              <Suspense fallback={<p>Carregando mapa…</p>}>
                <ProfessionalMap
                  onLocate={m.gpsOnce}
                  locating={busy}
                  place={place}
                  radius={Number(f.radiusKm)}
                  items={items}
                  selected={m.selected}
                  select={m.select}
                  choose={m.choose}
                />
              </Suspense>
            </div>
          </Card>
          <div className="geo-results">
            <Card>
              <div className="sectionhead">
                <h3>Profissionais próximos</h3>
                <Link to="/profissionais">Ver catálogo</Link>
              </div>
              <p role="status">
                {!place
                  ? 'Escolha uma localização para começar.'
                  : r.error ||
                    (!r.data
                      ? 'Buscando profissionais…'
                      : items.length
                        ? items.length + ' nesta página · por proximidade'
                        : 'Nenhum profissional encontrado nessa área com estes filtros.')}
              </p>
              {r.error && <button onClick={r.again}>Tentar novamente</button>}
              {visible.map((p, i) => (
                <div className={'professional ' + (p.id === m.selected ? 'highlighted' : '')} key={p.id}>
                  <div className="nearbyAvatar" aria-hidden="true">
                    {p.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
                    <span>{i + 1}</span>
                  </div>
                  <div className="nearbyInfo">
                    <div className="nearbyName">
                      <strong>{p.name}</strong>
                      {p.id === localId && <span className="badge">Teste</span>}
                    </div>
                    <div className="nearbyMeta">
                      <span>{p.categories.join(' · ')}</span>
                      <span className="nearbyStatus" data-status={p.availability}>
                        {{ AVAILABLE: 'Disponível', BUSY: 'Ocupado', OFFLINE: 'Offline' }[p.availability]}
                      </span>
                    </div>
                  </div>
                  <div className="nearbyDetails">
                    <span className="nearbyLocation">
                      <MapPin size={15} aria-hidden />
                      <span>{p.city}, {p.state} · {formatDistance(p.distanceMeters)} até o centro da região</span>
                    </span>
                    {p.startingPrice != null && (
                      <span className="nearbyPrice">
                        A partir de{' '}
                        <strong>{p.startingPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                      </span>
                    )}
                  </div>
                  <div className="nearbyActions">
                  <button
                    className="secondary"
                    aria-pressed={m.selected === p.id}
                    onClick={() => {
                      m.select(p.id)
                      m.toggle(false)
                      requestAnimationFrame(() =>
                        document.querySelector('.map-box')?.scrollIntoView({ block: 'center' }),
                      )
                    }}
                  >
                    <MapPinned size={17} aria-hidden /> Ver no mapa
                  </button>
                  <Link className="button" to={'/profissionais/' + p.id}>Perfil <ChevronRight size={17} aria-hidden /></Link>
                  </div>
                </div>
              ))}
              <div className="geo-actions">
                {m.page > 1 && <button onClick={() => m.go(m.page - 1)}>Anterior</button>}
                {hasMore ? (
                  <button type="button" onClick={() => setExpanded({ results: r.data, count: count + batchSize })}>
                    Ver mais
                  </button>
                ) : r.data?.hasNext && <button onClick={() => m.go(m.page + 1)}>Próxima</button>}
              </div>
            </Card>
          </div>
        </div>
        <div className="geo-column">
          {' '}
          <Card>
            <h3>Filtro de profissionais</h3>
            <label className="field">
              Raio de busca
              <select value={f.radiusKm} onChange={(e) => update({ radiusKm: e.target.value })}>
                {radii.map((n) => (
                  <option key={n} value={n}>
                    {n} km
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Categoria
              <select value={f.category} onChange={(e) => update({ category: e.target.value })}>
                <option value="">Todas as categorias</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Disponibilidade
              <select value={f.availability} onChange={(e) => update({ availability: e.target.value })}>
                <option value="">Todas</option>
                <option value="AVAILABLE">Disponível agora</option>
                <option value="BUSY">Ocupado</option>
                <option value="OFFLINE">Offline</option>
              </select>
            </label>
            <details>
              <summary>Preço, experiência e região</summary>
              {(['minPrice', 'maxPrice', 'experience', 'city', 'state'] as const).map((key, i) => (
                <label className="field" key={key}>
                  {
                    [
                      'Mínimo (R$)',
                      'Máximo (R$)',
                      'Experiência mínima (anos)',
                      'Cidade da região',
                      'UF',
                    ][i]
                  }
                  <input
                    type={i < 3 ? 'number' : 'text'}
                    min="0"
                    maxLength={key === 'state' ? 2 : 100}
                    value={f[key]}
                    onChange={(e) =>
                      update({ [key]: key === 'state' ? e.target.value.toUpperCase() : e.target.value })
                    }
                  />
                </label>
              ))}
            </details>
            <div className="geo-actions">
              <button className="secondary" onClick={() => update(initial)}>
                Limpar filtros
              </button>
            </div>
          </Card>
          {!catalog && (
            <Card>
              <h3>Solicitações recentes</h3>
              <RequestList/>
            </Card>
          )}
        </div>{' '}
      </div>
    </section>
  )
}
