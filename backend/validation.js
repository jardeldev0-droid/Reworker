import { z } from 'zod'

function validCpf(value) {
  if (!/^\d{11}$/.test(value) || /^(\d)\1+$/.test(value)) return false
  return [9, 10].every(n => {
    const sum = [...value.slice(0,n)].reduce((s,d,i) => s + Number(d)*(n+1-i), 0)
    return (sum*10 % 11) % 10 === Number(value[n])
  })
}

export const cpf = z.string().trim().transform(v => v.replace(/[.\- ]/g, '')).refine(validCpf)
export const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).refine(value=>value!=='professor@reworker.demo')
const phone = z.string().trim().transform(v => v.replace(/[() -]/g, ''))
  .transform(v => /^\d{10,11}$/.test(v) ? '+55' + v : v)
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/))
const contact = { name: z.string().trim().min(2).max(100), phone }
export const registrationFields = z.strictObject({
  ...contact, email, cpf: cpf.optional(),
  password: z.string().min(8).refine(v => Buffer.byteLength(v) <= 72),
  confirmPassword: z.string().optional(),
  role: z.enum(['CLIENT','PROFESSIONAL']),
  terms: z.literal(true),
})
export const registration=registrationFields.refine(v=>v.role!=='PROFESSIONAL'||(!!v.cpf&&v.confirmPassword===v.password)).transform(v=>{delete v.confirmPassword;return v})
export const login = z.strictObject({
  identifier: z.union([email, cpf, z.string().trim().toLowerCase().pipe(z.literal('senac@aluno')).transform(() => 'senac@aluno.invalid')]),
  password: z.string().min(1).refine(v => Buffer.byteLength(v) <= 72),
})
export const profile = z.strictObject({
  ...contact,
  bio: z.string().trim().max(1500).optional(),
  availability: z.enum(['AVAILABLE','BUSY','OFFLINE']).optional(),
  categories: z.array(z.uuid()).max(100).optional(),
})
