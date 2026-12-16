# Reworker | Revisão de publicação de 16/12/2026

Branch `release/demo-escolar`, base `79598a2`. Trabalho local. Sem push, deploy, edição da configuração remota ou aplicação de migration no Supabase.

## 1. Diagnóstico e decisão

A demonstração pode ser ensaiada localmente. A versão hospedada depende de homologação do proxy e dos fluxos reais. A abertura a usuários reais continua bloqueada.

- Crítico. O pacote apontava para localhost e o fallback da SPA não separava a API. Os clientes podiam depender de cookies entre sites. Esta era uma possível causa do retorno ao login. Não foi reproduzida com uma conta publicada.
- Alto. A recuperação era demonstrativa, o cadastro aceitava termos de teste e faltava um procedimento auditável de revisão profissional.
- Alto. A versão anterior dependia da API para começar a apresentação. Chat e agenda eram restritos a contas sintéticas fora de produção. As restrições foram preservadas.
- Operacional. O comando npm start exigia .env. O Render já usava node server.js na raiz backend e a branch esperada, sem caminho de health check configurado. O projeto Vercel consultado usa Vite e a implantação anterior aparecia como READY.

## 2. Código e arquivos

- Publicação e execução em `vercel.json`, `vite.config.ts`, `.gitignore`, ambos os `.env.example` e `package.json`, `backend/server.js`. Proxy antes da SPA, produção fixa em /api/v1, porta do provedor, health e encerramento. O proxy do Vite atende o caminho relativo em desenvolvimento. Uma variável local antiga pode continuar selecionando a API direta em dev.
- Conta em `backend/{app,linkedin,validation,recovery}.js`, `src/services/api.ts`, `src/layouts/MainLayout.tsx` e `src/pages/{Auth,Recovery,Settings,Privacy}.tsx`. Cookies host-only HttpOnly, Secure em produção, SameSite=Lax para retorno OAuth, Path=/api/v1. A API confere Origin exato em escritas e usa CORS com credenciais. /me e /auth/me consultam a sessão. A renovação compartilha a promessa e usa Web Locks quando disponível. Uma falha temporária permite tentar novamente. A conta pública da demonstração não passa na validação de e-mail da API.
- Simulação em `src/services/{demo,localProfessional,preferencesService}.ts`, `src/components/useNearby.ts`, `src/components/layout/{Header,Sidebar}.tsx`, `src/pages/{School,Catalog,Requests}.tsx`, `src/routes/index.tsx` e `src/styles/global.css`. Sessão por aba, sem JWT, mensagens predefinidas e uma solicitação ativa por vez. A simulação de cliente inclui ações do profissional. O painel profissional real continua protegido. Os mapas usam marcadores fictícios, com fundo cartográfico dependente do provedor de tiles.
- Revisão em `backend/prisma/schema.prisma`, `backend/professional/{repository,routes,validation,fixture,api.test,ui.test}.js` e `src/pages/professional/Professional.tsx`. Estados de rascunho, análise, aprovação, rejeição e suspensão. Testes adicionais em `school.test.mjs`, `backend/session.test.js` e ajuste da URL em `backend/browser.test.js`.
- O relatório preliminar foi preservado. Este documento atualiza as conclusões anteriores.

## 3. Supabase e migration

A consulta de metadados confirmou as cinco migrations do repositório e quatro versões anteriores ausentes localmente. Em public (13 tabelas), rw_pro (1), rw_chat (12) e rw_booking (7), todas as 33 tabelas tinham RLS e nenhuma concedia SELECT, INSERT, UPDATE ou DELETE diretamente a anon ou authenticated. Os quatro buckets consultados eram privados. Esses resultados não cobrem todas as funções privilegiadas, URLs assinadas ou políticas futuras. O papel reworker_backend tinha permissões para recuperação e não podia editar verification_status.

1. Recuperar a base das quatro versões anteriores para reproduzir um banco vazio. Em homologação, confirmar PostGIS, btree_gist, backups, restore e papel de aplicação sem BYPASSRLS. Conferir TLS, certificado, pool por instância e limites do plano.
2. Validar `supabase/migrations/20261216180000_review_privacy.sql` em uma cópia descartável com as mesmas permissões. Testada apenas em PGlite. Aplicar antes de ativar as novas funções. Conferir se o executor pode criar o papel e se a função tem proprietário restrito. A migration adiciona suspended_at, uma fila de privacidade e o histórico de decisões.
3. O papel reworker_reviewer não tem login. Conceder somente a operadores individuais autorizados, nunca à API. Uma sessão identificada usa rw_pro.review com UUID, decisão approve/reject/suspend e justificativa mínima sem dados pessoais. A aprovação exige pedido, perfil pronto, verificação e aprovação de segurança prévias. O histórico registra session_user. Não usar login compartilhado. Recursos e reversão de suspensão exigem procedimento administrativo ainda pendente.
4. Manter account-avatars, professional-portfolios, chat-attachments e service-request-attachments privados. Testar acesso entre contas, limpeza e expiração de links com dados de homologação.

## 4. Publicação após autorização

**Render** — raiz backend, Node 24 usado localmente, build `npm ci --include=dev && npm run generate && npm run build`, início `node server.js`, health `/api/v1/health`. PORT vem do Render. Usar NODE_ENV=production, HOST=0.0.0.0, FRONTEND_URL=https://reworker-gold.vercel.app sem barra final, CHAT_MODE=disabled, BOOKINGS_MODE=disabled e REALTIME_ENABLED=false. O health indica processo ativo após conexão inicial e não testa continuamente o banco.

Proteger DATABASE_URL, DIRECT_URL, JWT_ACCESS_SECRET e JWT_REFRESH_SECRET (distintos, aleatórios, pelo menos 32 caracteres). Configurar SUPABASE_URL e SUPABASE_SECRET_KEY somente no servidor, GEOCODING_BASE_URL conforme provedor. Definir TRUSTED_PROXY_CIDRS somente com redes de proxies verificadas e separadas por vírgula. Sem isso o limitador pode agregar usuários por IP. Validar a cadeia Vercel/Render e os limites antes do lançamento. Não confiar globalmente em X-Forwarded-For.

**Vercel** — raiz do repositório, Vite, npm ci, npm run build, dist, VITE_API_URL=/api/v1. Conferir branch de produção, variáveis e eventuais overrides no painel. O primeiro rewrite aponta para https://reworker-api.onrender.com/api/v1/:path* e o segundo para /index.html. Rever VITE_MAP_TILE_URL, VITE_MAP_ATTRIBUTION e VITE_DEFAULT_SEARCH_RADIUS_KM. Usar uma API de homologação com FRONTEND_URL correspondente ao domínio de preview para testar escritas. Não usar wildcard com cookies.

**LinkedIn** — definir LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET e LINKEDIN_REDIRECT_URI no servidor. Cadastrar o callback https://reworker-gold.vercel.app/api/v1/auth/linkedin/callback no provedor para manter o cookie de estado na mesma origem. Testar cancelamento, duplicidade e retorno. Login social não aprova o profissional.

**E-mail** — MAIL_ENDPOINT HTTPS, MAIL_TOKEN e MAIL_FROM verificado. O provedor deve aceitar POST JSON com from, to em lista, subject e text e autenticação Bearer. Sem configuração, resposta 503. Com ela, 202 confirma recebimento da solicitação. O processamento assíncrono não garante entrega. Token aleatório em fragmento, hash SHA-256 no banco, uso único e validade de 15 minutos. Testar entrega, expiração, revogação e falhas. Antes de escalar, prever fila persistente, monitoramento e limpeza.

**Privacidade** — deixar PRIVACY_REQUESTS e VITE_PRIVACY_REQUESTS em disabled até aplicar a migration e designar a equipe responsável. Usar enabled nos dois lados somente após testar a fila rw_pro.privacy_requests. O pedido é registrado por usuário e tipo. Nenhuma exclusão automática ocorre. Confirmar identidade pelo canal cadastrado, avaliar a solicitação, registrar decisão e comunicar o resultado. Restringir os operadores, definir prazos e prever como concluir e arquivar pedidos. Para a demonstração, sair da aba pelo botão limpa o estado da simulação. Para contas de teste, definir expurgo ao fim do projeto com autorização. Para dados reais, documentar finalidade, base legal, retenção por categoria, tratamento de backups, incidentes e canal do controlador antes da coleta. Os termos school-v2 são escolares e não certificam conformidade com a LGPD.

## 5. Evidências e limites

| Verificação | Resultado |
|---|---|
| npm ci e npm --prefix backend ci | Instalações em cópia temporária dos manifests e locks. Arquivos de instalação presentes nos dois projetos |
| Build Vite/TypeScript, lint, geração e validação Prisma e build da API | Passaram. O pacote dist não apresentou localhost:3333 nem os nomes de segredos pesquisados |
| Inicialização e localização | Prisma conectado, health local 200, encerramento por sinal simulado. EXPLAIN ANALYZE de proximidade e Photon passaram |
| Geocoder, LinkedIn, mapa, chat, painel profissional API/UI e bookings | 10 passaram, 1 pulado, 0 falhas |
| npm run test:school | Chrome, Edge e Firefox em 390, 820 e 1366 px, toque emulado no menor tamanho. Nove combinações passaram com API bloqueada, sem cookies, recarga, catálogo, mapa Leaflet, solicitação, orçamento, agenda, histórico, conversas, avisos, temas e saída |
| npm --prefix backend run test:session | Passou nos três navegadores. Express, proxy Vite, persistência simulada em memória. Cobriu cadastro, origem inválida, cookies, rota protegida, 503, login, refresh, logout, recuperação com entrega simulada e uso único. Chromium iniciado com flag de restrição de terceiros |
| npm audit | Frontend sem alertas na consulta resumida. Backend com quatro alertas altos incluindo deepmerge-ts e effect na cadeia do Prisma, inclusive com --omit=dev. A correção automática sugeria Prisma 7.10.1 com quebra de compatibilidade. Nenhum --force aplicado |

Para repetir com cada navegador, definir RW_BROWSER como chrome, msedge ou firefox. Instalar o Firefox compatível com o Playwright e indicar PLAYWRIGHT_BROWSERS_PATH se estiver fora do local padrão. Executar o build antes dos testes de navegador. O teste de sessão usa as portas locais 4195 e uma porta efêmera. A demonstração usa 4192.

**Fora da cobertura** — os testes legados integration.test.js e browser.test.js escrevem no banco configurado, ainda que prevejam rollback. Não foram executados contra o Supabase ativo. Falta PostgreSQL descartável com PostGIS, inclusive para o teste de concorrência que requer RW_TEST_CLUSTER=isolated na porta 55705. Não definir esse sinalizador em produção. Faltam aparelhos físicos, teste real do provedor OAuth e de e-mail, acessibilidade completa, confirmação visual de tiles, carga, anexos e verificação do proxy publicado. Os testes da demonstração bloqueiam recursos de rede externos. O próprio frontend precisa estar disponível.

## 6. Checklist de apresentação

- [ ] Gerar o build e iniciar a prévia local com `npm run build` e `npm exec -- vite preview`. Abrir /login no endereço informado. Para a escola, reservar esse endereço local como alternativa ao site.
- [ ] Selecionar **Acessar demonstração** ou informar **professor@reworker.demo** e **ReworkerDemo2026**. São atalhos públicos para Professor — Demonstração, sem conta real. Conferir o aviso de dados fictícios.
- [ ] Mostrar mapa de Caruaru, catálogo, perfil, solicitação, orçamento e agenda. Escolher uma data futura. Simular conclusão, abrir histórico, conversa, avisos e alternar temas. Recarregar e sair.
- [ ] Em homologação, abrir diretamente /dashboard e /profissionais, atualizar, verificar arquivos estáticos e confirmar /api/v1/health como JSON. Confirmar que erros da API não retornam index.html.
- [ ] Testar login de homologação, retorno OAuth, recarga, renovação, logout, upload multipart e redirecionamentos com cookies de terceiros bloqueados. Inspecionar Origin e Set-Cookie sem copiar valores. Não apresentar dados reais.

## 7. Checklist de abertura pública

- [ ] Validar as correções das dependências em branch separada e repetir testes completos, inclusive isolamento entre contas e abas, concorrência, fuso e conflitos de horários.
- [ ] Configurar e testar recuperação real, confirmação de e-mail, alteração de conta e atendimento dos direitos de privacidade. Revisar necessidade de CPF e telefone, acessibilidade, textos e política de retenção.
- [ ] Validar elegibilidade etária, identidade, segurança, moderação, denúncias, bloqueios, aprovação e suspensão com operadores treinados. Conferir permissões e auditoria. Definir fluxo de recurso.
- [ ] Manter chat e contratações reais desligados. A simulação não valida a máquina de estados real. Antes de mudar os bloqueios, testar participantes, anexos, reconexão, histórico, limites, notificações e processos de expiração em isolamento. Planejar transporte WebSocket com autenticação própria compatível com o domínio. O rewrite HTTP não comprova suporte a WebSocket.
- [ ] Verificar planos de mapas e geocodificação, métricas, logs sem segredos, alertas, backup restaurado, plano de incidentes e revisão jurídica. Obter autorização explícita de publicação.

## 8. Rollback

Registrar antes do deploy os IDs das versões estáveis, parâmetros e backup verificado. Em caso de falha, suspender o tráfego afetado, desativar as flags novas e restaurar o par anterior de frontend e API pelos painéis. Revalidar health, sessão e catálogo. Não reverter automaticamente colunas, papéis ou históricos. Manter a migration aditiva e decidir correção incremental após diagnóstico. Se o domínio de autenticação mudar, pedir novo login e validar novamente o callback. Sem deploy nesta revisão, nenhuma reversão remota é necessária.
