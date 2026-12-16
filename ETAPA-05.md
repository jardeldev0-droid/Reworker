# Etapa 05 — Contratação de serviços

## Resultado e limites

A branch local `feat/etapa-05-service-bookings` partiu de 39a81de. As branches locais 03, 04 e 06 apontavam para esse commit, com alterações ainda sem commit na árvore de trabalho. No GitHub, a consulta de heads encontrou main e a branch 04. A execução preservou essas alterações, sem merge, reset, commit ou push. O código precisa seguir junto com as dependências locais das etapas 03, 04 e 06.

Em 15/12/2026, horário de Fortaleza, o projeto Supabase `ychtjkibkypfixcvymfn` recebeu a migração **20261216003746_service_bookings** após validação em PostgreSQL descartável. O nome local acompanha o identificador registrado pelo Supabase. Não reaplique as migrações. Nenhuma conta foi autorizada remotamente. Na conferência pós-migração havia zero solicitações e zero usuários sintéticos no projeto remoto. O Session pooler, as credenciais e os arquivos .env reais foram preservados.

O fluxo permanece restrito à homologação. Antes de qualquer abertura real, validar idade, identidade, consentimento, moderação, suporte, revisão de segurança e rotação dos segredos sinalizados no README. Nenhum pagamento, avaliação, rastreamento físico ou publicação automática foi incluído. O processo de API iniciado antes da implementação continua usando o código anterior até reinício com credenciais válidas.

## Execução

Para uma instalação já provisionada, use Node.js 24 e as dependências do projeto. Em uma cópia nova com os arquivos locais das etapas anteriores, execute na raiz

```powershell
npm.cmd ci
npm.cmd --prefix backend ci
npm.cmd --prefix backend exec -- prisma generate --schema prisma/schema.prisma
npm.cmd run build
npm.cmd --prefix backend run build
```

Configure os segredos no ambiente do backend com valores novos. Preserve DATABASE_URL no pooler de sessão, DIRECT_URL, FRONTEND_URL e os segredos JWT distintos. O frontend recebe somente VITE_API_URL. O modo padrão usa BOOKINGS_MODE=disabled e CHAT_MODE=disabled. REALTIME_ENABLED controla o transporte do Supabase já usado pela Etapa 06. SUPABASE_URL e SUPABASE_SECRET_KEY são exclusivas do servidor para Storage e Realtime.

Inicie o servidor com `npm.cmd --prefix backend start` e o frontend em outro terminal com `npm.cmd run dev`. O modo de teste exige simultaneamente BOOKINGS_MODE=synthetic, CHAT_MODE=synthetic, NODE_ENV diferente de production e associação prévia dos dois participantes a rw_chat.synthetic_users. A autorização é administrativa em ambiente isolado. A API de aplicação não concede essa associação. O cadastro demo comum não concede acesso. Os testes abaixo criam os dados sintéticos locais necessários. Não há um modo de contratação real.

O teste de contratação com PostgreSQL requer um **cluster local descartável e exclusivo** em 127.0.0.1, porta 55705, com PostgreSQL 17, PostGIS e btree_gist disponíveis. Informe PGPASSWORD apenas no processo de teste para o administrador postgres desse cluster. O teste cria um banco e login aleatórios, usa o papel reworker_backend para as ações, abre duas conexões Prisma independentes e remove o banco e login criados ao terminar. Os papéis básicos de fixture ficam no cluster descartável. RW_BROWSER requer Microsoft Edge e o build da raiz.

```powershell
npm.cmd run lint
npm.cmd --prefix backend run lint
npm.cmd run build
$env:RW_TEST_CLUSTER='isolated'
$env:RW_BROWSER='1'
npm.cmd --prefix backend run test:bookings
npm.cmd --prefix backend run test:professional
npm.cmd --prefix backend run test:professional:ui
npm.cmd --prefix backend run test:chat
npm.cmd --prefix backend run test:map
```

Sem RW_TEST_CLUSTER=isolated, a suíte de contratação executa PGlite e a máquina de estados, pulando o teste de PostgreSQL. Sem RW_BROWSER=1, a parte Playwright dessa suíte não é executada. O teste usa URLs locais explícitas e não lê DATABASE_URL do projeto para criar o cluster.

## Fluxo e dados

O formulário em /solicitar-servico ou /solicitar-servico/:id usa o ID do perfil. A seleção exige serviço ativo, categoria ativa, perfil publicado, verificado e aprovado para segurança, usuário profissional ativo e endereço cadastrado do cliente com localização. A API compara a localização com os raios de atendimento via PostGIS. Não há criação automática de endereço. Dados de teste devem ser fictícios. O texto livre não deve conter documentos, contato ou endereço. Ele é visível aos dois participantes.

As rotas /solicitacoes, /solicitacoes/:id, /agenda e /historico atendem o cliente. /professional/requests, /professional/requests/:id, /professional/calendar e /professional/history atendem o profissional. A página de agenda profissional reaproveita os períodos diários, semanais e mensais existentes. A agenda do cliente é uma lista. A atualização ocorre após ações locais e invalidações da comunicação. O dashboard e RecentRequest perderam a dependência de solicitações, categorias e profissionais fictícios. O sistema não usa mocks como alternativa quando a API falha.

A camada de persistência utiliza SQL parametrizado pelo Prisma no schema privado rw_booking, conforme o padrão de rw_pro e rw_chat. O schema Prisma público permanece compatível. A migração é a fonte das constraints e permissões privadas.

| Tabela | Responsabilidade |
| --- | --- |
| service_requests | Participantes, perfil, serviço, categoria, endereço, preferência, expiração, chave idempotente e snapshot privado |
| service_quotes | Versões e valores NUMERIC em BRL, total gerado no banco, duração, validade e decisão |
| service_bookings | Instantes timestamptz, FK composta para proposta aprovada e perfil, exclusão GiST e índice único parcial |
| reschedules | Autor, horário proposto e decisão, uma proposta pendente por reserva |
| service_status_history | Evento único por transição, autor, data, motivo e estados. Expirações automáticas têm autor nulo |
| service_cancellations | Responsável, motivo, estado anterior e reserva quando existente |
| service_attachments | Metadados e caminho privado da imagem WebP processada |

Todas as sete tabelas têm RLS. O papel do backend pode consultar e inserir conforme o serviço e atualizar apenas colunas de estado e decisão. Apenas anexos permitem exclusão pela aplicação. O histórico não tem permissão de UPDATE ou DELETE para reworker_backend. As políticas isolam o schema dos clientes diretos. A API faz o controle por participante usando a sessão JWT e o papel da conta. O papel backend é privilegiado e deve ficar restrito ao servidor. Os detalhes fornecem o endereço completo ao profissional apenas durante SCHEDULED, IN_PROGRESS e AWAITING_CONFIRMATION. Os snapshots não alimentam o catálogo. Serviços vinculados ficam protegidos por FK e podem ser desativados em vez de excluídos.

## Estados, regras e concorrência

O servidor aceita ações específicas. Status enviados diretamente são rejeitados. Cada alteração grava recurso, histórico, mensagem SYSTEM e outbox na mesma transação.

| Ação | Origem | Destino e responsável |
| --- | --- | --- |
| create | inicial | PENDING pelo cliente |
| accept ou reject | PENDING | ACCEPTED ou REJECTED pelo profissional |
| expire | PENDING | EXPIRED pelo servidor em 72 h |
| quotes | ACCEPTED ou QUOTE_SENT | QUOTE_SENT pelo profissional. Uma revisão substitui a versão pendente |
| quote-accept | QUOTE_SENT | QUOTE_ACCEPTED pelo cliente |
| quote-reject ou quote-expire | QUOTE_SENT | ACCEPTED para nova proposta, por recusa ou prazo |
| booking | QUOTE_ACCEPTED | SCHEDULED pelo cliente |
| reschedule e decisão | SCHEDULED | SCHEDULED com proposta de um participante e decisão do outro |
| start | SCHEDULED | IN_PROGRESS pelo profissional durante o intervalo confirmado |
| request-completion | IN_PROGRESS | AWAITING_CONFIRMATION pelo profissional |
| confirm-completion | AWAITING_CONFIRMATION | COMPLETED pelo cliente |
| cancel | PENDING, ACCEPTED, QUOTE_SENT, QUOTE_ACCEPTED, SCHEDULED | CANCELLED por participante, com motivo obrigatório |

A preferência não bloqueia a agenda. A expiração é verificada em ações e em lotes de 50 a cada minuto pelo servidor. A aprovação exige a versão pendente vigente. O histórico da reserva anterior é preservado como RESCHEDULED. As regras de produto adotadas são blocos de início de 15 minutos, oferta de sete dias por consulta, horizonte de 180 dias e duração entre 15 e 720 minutos. A disponibilidade usa America/Recife, períodos semanais e extras unidos, menos bloqueios e reservas ativas. Instantes usam UTC e intervalos semiabertos [início, fim). Dois atendimentos podem ser consecutivos.

Escritas de agenda e reserva bloqueiam a mesma linha de professional_profiles. A disponibilidade é recalculada sob bloqueio. A GiST rejeita sobreposição mesmo se outra transação disputar o horário. Alterações de turnos e exceções incompatíveis retornam 409. Só ao aceitar o reagendamento a API revalida o horário, substitui a reserva e atualiza os lembretes. Falha reverte a transação e preserva a anterior. Após o início não há cancelamento unilateral ou conclusão automática. A tela orienta o usuário a procurar suporte em caso de divergência. Não existe painel de disputas.

## API autenticada

Todos os caminhos abaixo têm prefixo /api/v1. Envie cookies e Origin válida nas escritas. Os IDs são UUID. As escritas de negócio respondem com id e status. Datas de preferência usam YYYY-MM-DD e instantes exigem ISO 8601 com offset. Campos monetários são strings decimais não negativas com até duas casas.

| Método e caminho | Contrato |
| --- | --- |
| GET /booking-access | enabled conforme modo e conta |
| GET /requests/options | services e addresses do fluxo de teste para cliente |
| POST /requests | profileId, serviceId, addressId, title, description, key UUID e opcionais day e period. Mesma chave e conteúdo devolvem a solicitação anterior |
| GET /requests | page, q, status, view (all, history, agenda, recent), order (asc, desc). Retorna rows, more e overview para recent. Páginas de 12 |
| GET /requests/:id | Snapshot filtrado, participantes, ações, versões, reservas, proposta e histórico |
| POST /requests/:id/accept ou /reject | Profissional. Recusa admite reason opcional |
| POST /requests/:id/cancel | Participante, reason de 3 a 350 caracteres |
| POST /requests/:id/start ou /request-completion ou /confirm-completion | Sem campos. A confirmação final é do cliente |
| GET /requests/:id/history ou /quotes | Histórico ou versões por participante |
| POST /requests/:id/quotes | description, labor, materials, extra, duration, validUntil e previous igual ao UUID da versão anterior ou null |
| GET /quotes/:id | Versão autorizada |
| POST /quotes/:id/accept ou /reject | Decisão do cliente, sem campos |
| GET /professionals/:id/available-slots | ID de perfil, query requestId e day, retorna starts_at e ends_at disponíveis |
| POST /requests/:id/booking | Cliente envia startsAt |
| GET /bookings e /bookings/:id | Lista de agenda paginada e reserva individual |
| POST /bookings/:id/reschedule | Participante envia startsAt alternativo |
| POST /bookings/:id/reschedule/accept ou /reject | Outra parte envia proposal com o UUID da proposta |
| GET e POST /requests/:id/attachments | Participantes consultam URLs temporárias. Cliente envia multipart image durante PENDING |
| DELETE /requests/:id/attachments/:file | Cliente remove durante PENDING |
| POST /requests/:id/conversation | Recupera a conversa da Etapa 06 para o participante |
| GET /professionals/me/dashboard, /statistics e /calendar | Contrato BookingSummary, com appointments e totals se autorizado. statistics aceita days |

Erros comuns incluem 400 para dados inválidos, 401 para sessão ausente ou revogada, 403 para modo, origem ou ação sem autorização, 404 para recurso privado não disponível, 409 para estado, versão ou horário em conflito, 422 para serviço ou cobertura incompatível, 429 para limite de requisições e 503 para Storage indisponível. A tela recarrega os horários após conflito.

## Métricas e comunicação

A coorte contém solicitações recebidas desde a meia-noite de Recife no primeiro dia do período escolhido, incluindo hoje. Os períodos são 1, 7, 30 ou 90 dias. Uma solicitação aceita conta uma vez mesmo após avanço do fluxo. Aceitação divide aceites por aceites mais recusas. Aprovação divide versões aprovadas por aprovadas mais recusadas, excluindo pendentes, expiradas e substituídas. Conclusão divide as concluídas pelas solicitações que tiveram reserva e terminaram em conclusão ou cancelamento. Reagendamento não multiplica o denominador. Divisão sem base retorna null e a tela informa indisponibilidade. Valores de orçamento não são receita.

O vínculo rw_chat.request_links tem FK composta para id e os dois usuários da contratação. A migração preserva eventuais registros legados com NOT VALID e valida a constraint quando não há vínculos anteriores. A FK foi validada no projeto remoto. serviceEvent usa o UUID do histórico como chave de deduplicação. A Etapa 06 reutiliza a mesma conversa, outbox, preferências, central de notificações e invalidações. A fila cria lembretes futuros de 24 h e 1 h, invalida os antigos ao reagendar, iniciar ou encerrar e publica após commit. A API não habilita comunicação real.

O bucket privado service-request-attachments aceita o resultado WebP de até 5 MiB. A entrada admite JPEG, PNG e WebP de até 5 MiB, cinco arquivos por pedido, somente com SHA-256 previamente autorizado em rw_chat.approved_images. Sharp valida, limita dimensões e remove metadados. O banco guarda o caminho, nunca os bytes dos anexos. As URLs assinadas vencem em dez minutos. rw_pro.media_cleanup reserva a limpeza de órfãos antes do upload. A reserva de limpeza é removida no commit. Arquivos excluídos entram na mesma fila. O pedido é criado antes do envio opcional de fotos. Se uma foto falhar, a interface mantém o pedido e indica como revisar os anexos.

## Arquivos e validação

- Criados em backend/bookings os módulos routes.js, repository.js, service.js, stateMachine.js, availability.js, bookings.test.js e browser.js. Criados também src/pages/Requests.tsx, RequestDetails.tsx, requests.css, esta documentação e a migration em supabase/migrations.
- Integrados backend/app.js, server.js, chat/events.js, professional/{routes,repository,media,fixture}.js, .env.example, package.json e package-lock.json. Adicionado pg 8.16.3 como dependência de desenvolvimento. Prisma, Sharp, Zod, PGlite e Playwright já faziam parte do ambiente.
- Atualizados src/routes/index.tsx, src/pages/{Dashboard,Catalog}.tsx, src/pages/professional/{Agenda,Professional}.tsx e model.ts, src/components/RecentRequest.tsx e layout/Sidebar.tsx, src/services/requestService.ts, src/mocks/data.ts, .gitignore, README.md, ETAPA-03.md e ETAPA-06.md.
- O ambiente não tinha PostgreSQL no PATH. PostgreSQL 17.10 e PostGIS 3.7 foram preparados fora do repositório em um cluster local restrito a loopback com senha temporária. A CLI Supabase gerou o arquivo e o conector aplicou somente a nova migração.
- Passaram os builds frontend e backend, TypeScript, Prisma validate, ambos os lints e git diff --check. A rodada final executou 11 testes de contratação, comunicação, perfil, geocodificação, LinkedIn e mapa, mais 2 testes de integração e navegador com rollback. Todos passaram. A falha de outbox injetada na suíte de chat é intencional para testar recuperação.
- PGlite testou a migração com vínculo legado e isolamento. PostgreSQL com PostGIS testou a máquina de estados, expiração, idempotência, propriedade, orçamento, concorrência por duas conexões, exceções, horários consecutivos, rollback do reagendamento, cancelamento, confirmação e métricas. O cenário concorrente retornou 200 e 409. Anexos foram testados com Storage em memória e Sharp real.
- Playwright usou a API de contratação local e identidades sintéticas de teste, verificando pedido, orçamento, aprovação, agendamento e agendas. A checagem de largura abrangeu 390, 820 e 1366 px nos temas claro e escuro. Não constitui auditoria visual exaustiva. Os dois testes de regressão de autenticação usaram adaptador temporário que apontou o Prisma para o cluster local, sem alterar o módulo de conexão do projeto. Uma conferência adicional com createApp e JWT reais no cluster descartável confirmou o bloqueio sem autorização, o vínculo único do chat, as notificações e a recusa do cookie após logout.
- No Supabase, a inspeção confirmou sete tabelas com RLS, bucket privado de 5 MiB, ausência de USAGE para anon e authenticated, histórico sem DELETE para o backend e zero alertas do Security Advisor. A inspeção não substitui homologação. Não foram testados upload, URLs assinadas, concorrência entre sessões ou entrega Realtime no projeto remoto. Permanecem pendentes contas sintéticas autorizadas, credenciais renovadas, validação do Storage e da comunicação no ambiente integrado e revisão de segurança. Nenhum deploy da aplicação foi realizado.

Referências consultadas para a configuração do Supabase incluem o [changelog](https://supabase.com/changelog), a [documentação de RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e as [regras de buckets privados](https://supabase.com/docs/guides/storage/buckets/fundamentals).
