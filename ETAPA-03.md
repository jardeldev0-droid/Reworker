# Etapa 03 — Área profissional do Reworker

## Situação da entrega

Branch local `feat/etapa-03-professional-dashboard`. Criada no mesmo commit da branch local da Etapa 06. O diretório já continha alterações das etapas anteriores e trabalho visual sem commit. Os arquivos locais continuam no diretório de trabalho. Não houve reset, commit, push ou merge. A lista remota consultada tinha main e feat/etapa-04-maps-geolocation. A integração da Etapa 06 depende dos arquivos locais. Ao preparar uma revisão, inclua as dependências dessas etapas.

O painel e o catálogo usam a API autenticada. Nenhum perfil real foi aprovado, publicado ou habilitado para contratação. O modo de comunicação real permanece desativado. A Etapa 05 está integrada em modo sintético. Não existem dados para calcular vendas, avaliações, taxas de aceitação ou histórico de serviços.

## Como executar

Na raiz, com Node compatível com o projeto (por exemplo Node 24), npm e Microsoft Edge instalado, use os comandos abaixo. As suítes profissionais iniciam PostgreSQL descartável com PGlite e contas sintéticas. Elas não precisam de senha do projeto.

```sh
npm ci
npm --prefix backend ci
npm run build
npm run lint
npm --prefix backend run lint
npm --prefix backend run test:professional
npm --prefix backend run test:professional:ui
```

Para iniciar a API, primeiro substitua as credenciais expostas e revogue sessões afetadas. Configure backend/.env a partir do exemplo com uma conta de banco dedicada, privilégios de reworker_backend, sem BYPASSRLS e segredos JWT novos e diferentes. Use o Session pooler IPv4 na porta 5432, com TLS e o certificado do projeto. Mantenha FRONTEND_URL alinhado com a origem do Vite. A configuração real não foi alterada. Não envie segredos pelo chat.

```sh
npm --prefix backend run generate
npm --prefix backend run build
npm --prefix backend start
# Em outro terminal, na raiz
npm run dev
```

Use /cadastro com a opção Profissional apenas em ambiente de teste. No cadastro local, preencha CPF sintético válido, telefone, nome, e-mail de teste, senha, confirmação e termos. O LinkedIn conserva o fluxo OAuth independente e não concede verificação profissional. Contas profissionais são direcionadas ao painel após login. O novo cadastro abre o onboarding.

## Fluxo e interface

- /professional/dashboard usa Professional, Dashboard e usePanel. Mostra foto, saudação, status manual, contagem de serviços e regiões ativos, mensagens não lidas quando autorizadas, progresso e atalhos. A disponibilidade manual não altera os horários e não é presença de chat.
- /professional/onboarding permite navegar por sete passos. Salve cada formulário antes de avançar. A API registra onboarding_step quando ocorre mudança de passo. Há retorno pelo painel. O passo final mostra prévia e pedido de revisão.
- /professional/profile usa Profile, AvatarEditor e Review. Dados privados da conta ficam em /configuracoes. O nome público é independente do nome cadastral.
- /professional/services usa Services. Uma categoria ativa do catálogo por serviço e profissional. As especialidades adicionais correspondem às categorias dos serviços ativos. O preço usa numeric(12,2) em BRL, enviado como texto decimal, com modalidade STARTING, FIXED, HOURLY ou QUOTE. QUOTE usa preço nulo. Não há pagamentos.
- /professional/portfolio usa Portfolio e Gallery com edição, exclusão, ordem e ampliação. /professional/service-areas usa Areas e o mapa Leaflet compartilhado. O centro é comercial, escolhido no mapa ou por busca. A área privada usa coordenadas próprias e a busca pública arredonda o centro para duas casas decimais. A distância é aproximada em centenas de metros. Não há rastreamento.
- /professional/availability e /professional/calendar usam Availability, Calendar e periods. A agenda diária, semanal e mensal calcula a união dos turnos e dos horários extras, retirando bloqueios. Datas e horários civis são interpretados em America/Recife. Não há reservas duplicadas ou geradas localmente. As reservas chegam em UTC pela Etapa 05.
- /professional/messages, /professional/notifications e /professional/settings encaminham às telas compartilhadas /conversas, /notificacoes e /configuracoes. A central, o sino, as preferências, os WebSockets, a moderação e a renovação de sessão pertencem à Etapa 06.
- /profissionais e /profissionais/:id preservam a lista horizontal de categorias. A API filtra por texto, categoria, cidade, UF, disponibilidade, preço e experiência. Ordenação por nome, preço ou experiência. O mapa usa PostGIS e ordena por proximidade. O perfil inclui horários semanais e galeria, sem contato privado, documentos ou coordenadas.

### Completude, publicação e privacidade

São somados 10 pontos por foto, 10 pelo nome de exibição, 15 pela biografia, 10 pela experiência informada, 15 pela especialidade principal ativa, 15 pelo serviço descrito com preço ou sob orçamento, 10 por região ativa, 10 por horários e 5 por portfólio. Foto e portfólio são opcionais para solicitar revisão. A pontuação não verifica identidade.

A API exige usuário ativo e papel PROFESSIONAL no painel, deriva o proprietário da sessão e restringe operações por proprietário e UUID. Escritas exigem Origin válido. Dados são validados com Zod. Senhas, sessão, papel e aprovação ficam fora dos campos editáveis do perfil. O pedido de publicação registra review_requested_at. O catálogo e o mapa exigem is_published, VERIFIED, safety_approved_at, ausência de desativação, usuário profissional ativo, dados obrigatórios, categoria principal e serviços, horários e região ativos. O profissional não recebe autorização para validar sua própria segurança. Desativar o perfil interrompe novas buscas sem apagar o histórico. Não há processo de aprovação administrativa nesta etapa.

## Banco e armazenamento

A migration `supabase/migrations/20261215202125_professional_workspace.sql` foi validada em banco descartável e aplicada no projeto ychtjkibkypfixcvymfn. Não reaplique. O projeto já tinha sete migrations, incluindo stage03_professional_catalog, reworker_service_areas e as duas de comunicação.

- Reuso de users, professional_profiles, professional_services, service_categories, professional_portfolios, professional_availability, professional_service_areas, refresh_tokens, user_preferences e estruturas de comunicação. As outras tabelas da conta foram preservadas.
- Em professional_profiles foram acrescentados primary_category_id, onboarding_step, review_requested_at, disabled_at e safety_approved_at. Em professional_services foi acrescentado pricing. O Prisma representa os campos de perfil e serviço usados pelo projeto. Horários, portfólio, exceções e áreas usam SQL parametrizado via Prisma, com a migration como referência de integridade.
- professional_availability_exceptions guarda day, start_time, end_time, type e reason privado. A semana usa domingo 0 a sábado 6. Turnos contíguos são válidos. Restrições GiST com btree_gist impedem sobreposição semanal e entre exceções. A substituição da semana ocorre dentro de transação, com bloqueio do perfil. Requisições sucessivas válidas substituem a semana completa.
- rw_pro.media_cleanup registra objetos pendentes. O servidor verifica a fila a cada cinco minutos, com uma hora de tolerância. Objetos associados precisam sair da fila no mesmo commit. A exclusão lógica da referência do usuário agenda remoção física posterior.
- professional-portfolios foi reutilizado. account-avatars foi criado para fotos. Ambos foram verificados como privados, até 5 MiB e MIME JPEG, PNG e WebP. Limites definidos em backend/professional/media.js, até 20 trabalhos por perfil. Sharp decodifica, confere o tipo, corrige orientação, limita pixels, remove metadados e gera WebP de até 1440 px ou 384 px para avatar. URLs assinadas por 600 segundos. Reabra a página para renovar URLs expiradas. A API mantém compatibilidade com o envio anterior de avatar JPEG, converte antes de armazenar e não grava novas imagens Base64. Registros legados não foram migrados.
- Configure SUPABASE_URL=https://ychtjkibkypfixcvymfn.supabase.co e uma nova SUPABASE_SECRET_KEY no servidor para Storage. Sem a chave, o envio falha de forma explícita. A chave nunca deve entrar no Vite. Conserve CHAT_MODE=disabled para contas reais. Consulte a documentação da Etapa 06 para testes sintéticos.
- As duas novas tabelas têm RLS. anon e authenticated não têm permissão de leitura. A role reworker_backend pode inserir o vínculo do profissional, mas não alterar verification_status ou safety_approved_at. O controle individual é responsabilidade da API e de suas consultas. O verificador de segurança remoto retornou zero alertas após a migration. Isso não substitui homologação.

## API

Prefixo /api/v1. Na tabela, P representa /professionals/me. Coleções do proprietário usam GET. Escritas válidas podem retornar o identificador do recurso ou 204. Erros de validação usam 400, sessão inválida 401, papel incorreto 403, recurso inacessível 404, conflito 409 e limite 429.

| Método | Caminho | Dados |
| --- | --- | --- |
| POST | /auth/register | Para PROFESSIONAL, cpf e confirmPassword além dos campos de cadastro |
| GET | P, P/dashboard | Perfil, semana, exceções, áreas, serviços, galeria, progresso, integração e mensagens |
| GET | P/statistics, P/completeness | unread e bookingsEnabled, ou percent, pending, ready e state |
| PATCH | P | display_name, bio, primary_category_id, experience_years, hourly_rate e onboarding_step |
| PATCH | P/status | status AVAILABLE, BUSY ou OFFLINE |
| POST | P/publish, P/unpublish | Solicitar análise ou desativar |
| GET, POST | P/services | category_id, description, pricing, base_price, is_active |
| PATCH, DELETE | P/services/:id | Alterar campos ou remover |
| GET, POST | P/portfolio | multipart image, title e description |
| PATCH, DELETE | P/portfolio/:id | title, description ou exclusão |
| PATCH | P/portfolio/order | ids de todos os trabalhos na ordem desejada |
| PATCH, DELETE | /me/avatar | multipart image ou remoção |
| GET, PUT | P/availability | Lista de weekday, start e end no formato HH:mm |
| GET, POST | P/availability/exceptions | day ISO, start, end, type e reason opcional |
| PATCH, DELETE | P/availability/exceptions/:id | Substituir dados da exceção ou remover |
| GET | P/calendar | week, exceptions, timeZone e bookingsEnabled |
| GET, POST, PATCH, DELETE | P/service-areas e P/service-areas/:id | Contrato da Etapa 04 |
| GET | /professionals | q, category, city, state, availability, minPrice, maxPrice, experience, sort, page e limit. Padrão 12, máximo 40 |
| GET | /professionals/:id, /services e /portfolio sob o perfil | Dados públicos de perfil elegível |
| GET | /professionals/nearby, /professionals/map | Busca da Etapa 04 |

## Arquivos e dependências

Criados em backend/professional os arquivos routes.js, repository.js, validation.js, media.js, fixture.js, api.test.js e ui.test.js. Em src/pages/professional foram criados Professional.tsx, Editors.tsx, Agenda.tsx, model.ts e panel.css. Foram adicionados a migration acima e este relatório.

Modificados no backend app.js, server.js, validation.js, linkedin.js, geo.js, geoRepository.js, chat/routes.js, prisma/schema.prisma, package.json, .env.example, integration.test.js, browser.test.js e linkedin.test.js. No frontend foram modificados src/routes/index.tsx, layouts/MainLayout.tsx, components/layout/Header.tsx e Sidebar.tsx, components/ProfessionalMap.tsx, services/professionalService.ts, pages/Auth.tsx, Catalog.tsx, ProfileForm.tsx, Settings.tsx e Conversations.tsx. README atualizado.

Nenhum pacote npm novo. Reutilizados Prisma, Express, Zod, Supabase JS, Sharp, Multer, React, Leaflet, Playwright, PGlite e bibliotecas existentes. Habilitada a extensão PostgreSQL btree_gist. O Git não estava no PATH e a branch foi criada com isomorphic-git já disponível fora do projeto.

## Testes e limites

Build Vite/TypeScript, build do backend, validação Prisma e lints aprovados. A execução abaixo passou com nove testes.

```sh
cd backend
node --test --test-concurrency=2 professional/api.test.js professional/ui.test.js chat/chat.test.js chat/ui.test.js geocoder.test.js linkedin.test.js map.test.js
```

- Validação de cadastro e confirmação de senha. Rotas de cadastro, login, cookie, acesso profissional, bloqueio de clientes e edição indevida. O banco profissional roda em PGlite, com adaptadores de conta e sessão simulados. Catálogo testado antes e após aprovação administrativa sintética e depois de desativação.
- Serviços, preço, duplicidade, alteração de status, horários, duas gravações locais, rejeição de sobreposição no banco, exceções, cobertura, limites, galeria, ordenação, avatar e limpeza. Storage simulado com Sharp real e verificação do TTL solicitado. O teste não mede concorrência em duas conexões remotas.
- Edge com 390, 820 e 1366 pixels, modos claro e escuro, onboarding em sete passos, formulários, agenda, retorno após recarga, acesso por URL e perfil público. Regressão de mapa, geocodificação, chat, notificações e LinkedIn. A falha de outbox impressa no teste de chat é intencional. O planejador remoto aceitou EXPLAIN da consulta PostGIS.
- Corrigidos o compartilhamento de schema do LinkedIn, o adaptador de fragmentos Prisma na suíte geográfica e a referência do navegador em MainLayout. Os testes antigos de navegador e integração foram adaptados ao fluxo novo, mas não executados contra o banco remoto.

## Pendências

1. Rotacionar credenciais expostas, verificar privilégio mínimo do login usado pela aplicação, testar Prisma, Storage e expiração de URLs com credenciais novas, sem dados pessoais. A API antiga não foi reiniciada. Validar em ambiente conectado busca geográfica, concorrência real, cadastro e autenticação completos.
2. O contrato BookingSummary inclui appointments e totals quando bookingsEnabled está ativo. A agenda usa os mesmos horários, exceções e bloqueio do perfil nas alterações. Consulte [Etapa 05](ETAPA-05.md) para regras e fórmulas.
3. A Etapa 07 deverá fornecer revisão de identidade, atualizações de verificação, avaliações reais e moderação. Manter a contratação e a comunicação reais desativadas até validar idade, consentimento, privacidade e segurança. A entrega de eventos de contratação e verificação à central depende dessas etapas.
4. Validar retenção e moderação de imagens, migração dos avatares antigos, acessibilidade com leitores de tela e testes de volume antes da liberação.

Referências consultadas incluem [changelog do Supabase](https://supabase.com/changelog.md), [Storage privado](https://supabase.com/docs/guides/storage/serving/downloads), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis).
