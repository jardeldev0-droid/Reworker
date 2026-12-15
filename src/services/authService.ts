import { api } from './api'
import type { ProfessionalProfile } from './professionalService'

export type Account = {
  id: string
  name: string
  avatar_url: string | null
  phone: string
  email: string
  role: 'CLIENT' | 'PROFESSIONAL'
  professional_profiles: ProfessionalProfile | null
}

export const authService = {
  linkedin: async (phone?: FormDataEntryValue | null, terms?: boolean) => {
    const { url } = await api<{url: string}>('/auth/linkedin/start', 'POST',
      phone === undefined ? {} : { phone, terms })
    window.location.assign(url)
  },
  submit: (register: boolean, form: FormData) => {
    const data = Object.fromEntries(form)
    if (!data.cpf) delete data.cpf
    return register
      ? api<void>('/auth/register', 'POST', { ...data, terms: form.has('terms') })
      : api<void>('/auth/login', 'POST', data)
  },
  me: () => api<Account>('/me'),
  setAvatar: (avatar_url: string) => api<void>('/me/avatar', 'PATCH', { avatar_url }),
  update: (data: object) => api<Account>('/me', 'PATCH', data),
  logout: () => api<void>('/auth/logout', 'POST'),
}
