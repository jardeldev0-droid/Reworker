import {expireDue} from './bookings/service.js'
import {media} from './professional/media.js'
﻿import { startChat } from './chat/realtime.js'
import { db } from './db.js'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 3333)
try {
  await db.$connect()
  const server = createApp(db).listen(port, process.env.HOST || 'localhost', () => console.log('Reworker API na porta', port))
  startChat(server, db)
  const expire=()=>expireDue(db).catch(()=>console.warn('Falha ao expirar solicitações'))
  expire()
  const timer=setInterval(expire,60000)
  server.once('close',()=>clearInterval(timer))
  const cleanup=setInterval(()=>media(db).clean().catch(()=>console.warn('Falha na limpeza de imagens')),300000)
  server.once('close',()=>clearInterval(cleanup))
} catch (error) {
  console.error('Falha ao iniciar a API', error.errorCode || error.name)
  process.exitCode = 1
  await db.$disconnect()
}
