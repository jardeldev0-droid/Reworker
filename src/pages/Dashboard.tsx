import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { useAccount } from '../layouts/MainLayout'
import { Card, Avatar } from '../components/ui'
import { requests } from '../mocks/data'
import { RecentRequest } from '../components/RecentRequest'
import { useNearby, initial, radii, type Person } from '../components/useNearby'
import '../components/ProfessionalMap.css'
const ProfessionalMap = lazy(() => import('../components/ProfessionalMap'))
const empty: Person[] = []
export function Dashboard({ catalog = false, category = '' }: { catalog?: boolean; category?: string }) {
  const { user, categories } = useAccount()
  const m = useNearby(user.id, category)
  const { filters: f, update, suggestions: s, result: r, place } = m
  const items = r.data?.items || empty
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
              {items.map((p, i) => (
                <div className={'professional ' + (p.id === m.selected ? 'highlighted' : '')} key={p.id}>
                  <Avatar name={p.name} />
                  <div className="grow">
                    <strong>
                      {i + 1}. {p.name}
                    </strong>
                    <small>
                      {p.categories.join(' · ')} ·{' '}
                      {{ AVAILABLE: 'Disponível', BUSY: 'Ocupado', OFFLINE: 'Offline' }[p.availability]}
                    </small>
                    <small>
                      {p.city} / {p.state} ·{' '}
                      {p.distanceMeters === 0
                        ? 'menos de 100 m'
                        : (p.distanceMeters / 1000).toLocaleString('pt-BR') + ' km'}{' '}
                      até o centro da região
                    </small>
                    {p.startingPrice != null && (
                      <span>
                        A partir de{' '}
                        {p.startingPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    )}
                  </div>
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
                    Ver no mapa
                  </button>
                  <Link to={'/profissionais/' + p.id}>Perfil</Link>
                </div>
              ))}
              <div className="geo-actions">
                {m.page > 1 && <button onClick={() => m.go(m.page - 1)}>Anterior</button>}
                {r.data?.hasNext && <button onClick={() => m.go(m.page + 1)}>Próxima</button>}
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
              <small>Exemplos demonstrativos</small>
              <div className="recent-requests">
                {requests.map((r) => (
                  <RecentRequest key={r.id} request={r} />
                ))}
              </div>
              <Link to="/agenda">Ver todas as solicitações</Link>
            </Card>
          )}
        </div>{' '}
      </div>
    </section>
  )
}
