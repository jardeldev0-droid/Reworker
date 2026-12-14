import { PrismaClient } from '@prisma/client'
import { fileURLToPath } from 'node:url'

const url = new URL(process.env.DATABASE_URL)
url.searchParams.set('sslmode', 'require')
url.searchParams.set('sslaccept', 'strict')
url.searchParams.set('sslcert', fileURLToPath(new URL('./supabase.crt', import.meta.url)))
export const db = new PrismaClient({ datasourceUrl: url.href })
