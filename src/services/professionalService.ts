import { api } from './api'
export type ProfessionalProfile = {
  id: string
  bio: string | null
  availability_status: 'AVAILABLE' | 'BUSY' | 'OFFLINE'
  verification_status: 'VERIFIED' | 'PENDING' | 'REJECTED'
  professional_services: { category_id: string }[]
}
export type PublicProfile = ProfessionalProfile & { users: { name: string } }
export const professionalService = { list: () => api<PublicProfile[]>('/professionals') }
