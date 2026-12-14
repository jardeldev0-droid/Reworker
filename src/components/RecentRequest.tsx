import { ChevronRight, PlugZap, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { categories, professionals } from '../mocks/data'
import type { ServiceRequest } from '../types'
import { statusLabels } from '../utils/status'
import './RecentRequest.css'

function Faucet() {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5h14M9 4v3m14-3v3m-7-2v7M2 14v13m0-10h9v-3q0-2 2-2h6q2 0 2 2v3h2a7 7 0 0 1 7 7v2h-6v-2q0-1-1-1h-3q-4 5-8 0H2" />
    </svg>
  )
}

export function RecentRequest({ request }: { request: ServiceRequest }) {
  const professional = professionals.find(p => p.id === request.professionalId)
  const category = categories.find(c => c.id === professional?.categoryId)
  const Icon = category?.id === '0' ? Faucet : category?.id === '1' ? PlugZap : Wrench

  return (
    <details className="recent-request">
      <summary>
        <span className="request-icon" aria-hidden="true"><Icon /></span>
        <span className="request-info">
          <strong>{request.title}</strong>
          <small>{category?.name ?? 'Serviço'} · {request.date}</small>
        </span>
        <span className="request-status" data-status={request.status}>
          {statusLabels[request.status]}
        </span>
        <ChevronRight className="request-arrow" size={18} aria-hidden="true" />
      </summary>
      <div className="request-details">
        <span>{professional?.name ?? 'Sem profissional atribuído'}</span>
        {professional && <Link to={'/conversas?id=' + professional.id}>Conversar</Link>}
      </div>
    </details>
  )
}
