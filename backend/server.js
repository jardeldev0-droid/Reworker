import { db } from './db.js'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 3333)
try {
  await db.$connect()
  createApp(db).listen(port, process.env.HOST || 'localhost', () => console.log('Reworker API na porta', port))
} catch (error) {
  console.error('Falha ao iniciar a API', error.errorCode || error.name)
  process.exitCode = 1
  await db.$disconnect()
}
