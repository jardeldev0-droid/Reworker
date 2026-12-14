import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CategoryCard } from '../components/services/CategoryCard'
import { Avatar, Card, EmptyState } from '../components/ui'
import { professionals as demo, categories as demoCategories } from '../mocks/data'
import { useAccount } from '../layouts/MainLayout'
import { professionalService, type PublicProfile } from '../services/professionalService'

export function Catalog({ services = false }: {services?: boolean}) {
  const { categories } = useAccount()
  const [params, setParams] = useSearchParams()
  const {id} = useParams()
  const cat = params.get('category')
  const q = (params.get('q') || '').toLowerCase()
  const [people, setPeople] = useState<PublicProfile[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!services) professionalService.list().then(setPeople).catch(e => setError(e.message))
  }, [services])
  const list = people?.filter(p => {
    if (id) return p.id === id
    return p.professional_services.some(s => (!cat || s.category_id === cat) &&
      (p.users.name + ' ' + categories.find(c => c.id === s.category_id)?.name).toLowerCase().includes(q))
  })
  const example = demo.find(p => p.id === id)
  if (example) return <Card>
    <h1>{example.name}</h1>
    <p>{demoCategories.find(c => c.id === example.categoryId)?.name} · Perfil demonstrativo</p>
    <Link to="/dashboard">Voltar ao mapa</Link>
  </Card>
  return <>
    <h1>{services ? 'Serviços' : id ? 'Perfil profissional' : 'Profissionais'}</h1>
    {id ? <Link to="/profissionais">Voltar ao catálogo</Link> : <div className="tabs">
      {[{id:'',name:'Todos'}, ...categories].map(c =>
        <button key={c.id} className={(cat || '') === c.id ? '' : 'secondary'}
          onClick={() => setParams(c.id ? {category:c.id} : {})}>{c.name}</button>)}
    </div>}
    {services ? <div className="catalog">
      {categories.filter(c => !cat || c.id === cat).map(c => <CategoryCard key={c.id} c={c} />)}
    </div> : error ? <p role="alert">{error}</p> : !list ? <p>Carregando…</p> :
      list.length ? list.map(p => <Card key={p.id}>
        <div className="professional">
          <Avatar name={p.users.name}/>
          <div className="grow">
            <strong>{p.users.name}</strong>
            <small>{categories.filter(c => p.professional_services.some(s => s.category_id === c.id))
              .map(c => c.name).join(' · ')}</small>
          </div>
          <span>{{AVAILABLE:'Disponível', BUSY:'Ocupado', OFFLINE:'Offline'}[p.availability_status]}</span>
          {!id && <Link to={'/profissionais/' + p.id}>Perfil</Link>}
        </div>
        {id && <>
          <p>{p.bio || 'Sem apresentação.'}</p>
          <small>{p.verification_status === 'VERIFIED' ? 'Perfil verificado' : 'Verificação pendente'}</small>
        </>}
      </Card>) : <EmptyState>Nenhum perfil encontrado.</EmptyState>}
  </>
}
