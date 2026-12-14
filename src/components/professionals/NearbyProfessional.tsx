import { MapPin, MessageSquareMore, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { categories } from '../../mocks/data'
import type { Professional } from '../../types'
import './NearbyProfessional.css'

const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function NearbyProfessional({ p }: { p: Professional }) {
  const column = p.portrait % 3
  const row = Math.floor(p.portrait / 3)
  return (
    <article className="nearby">
      <Link className="nearby-profile" to={'/profissionais/' + p.id}>
        <span className="nearby-photo" style={{ backgroundPosition: column * 50 + '% ' + row * 50 + '%' }} />
        <span>
          <strong>{p.name}</strong>
          <small>{categories.find(c => c.id === p.categoryId)?.name}</small>
        </span>
      </Link>
      <div className="nearby-stats">
        <span>
          <Star size={16} fill="currentColor" aria-label="Nota" />
          {decimal.format(p.rating)} <span title="Avaliações">({p.reviewCount})</span>
        </span>
        <span><MapPin size={16} aria-hidden="true" />{decimal.format(p.distance)} km</span>
      </div>
      <span className="nearby-status">{p.available ? 'Disponível agora' : 'Disponível hoje'}</span>
      <div className="nearby-actions">
        <Link className="button secondary" to={'/conversas?id=' + p.id} aria-label={'Conversar com ' + p.name}>
          <MessageSquareMore size={21} />
        </Link>
        <Link className="button" to={'/solicitar-servico/' + p.id}>Solicitar</Link>
      </div>
    </article>
  )
}
