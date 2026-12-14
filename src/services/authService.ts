import { api } from './api'
import type { ProfessionalProfile } from './professionalService'

export type Account = {
  id: string
  name: string
  phone: string
  email: string
  role: 'CLIENT' | 'PROFESSIONAL'
  professional_profiles: ProfessionalProfile | null
}

export const authService = {
  submit: (register: boolean, form: FormData) => {
    const data = Object.fromEntries(form)
    if (!data.cpf) delete data.cpf
    return register
      ? api<void>('/auth/register', 'POST', { ...data, terms: form.has('terms') })
      : api<void>('/auth/login', 'POST', data)
  },
  me: () => api<Account>('/me'),
  update: (data: object) => api<Account>('/me', 'PATCH', data),
  logout: () => api<void>('/auth/logout', 'POST'),
}
