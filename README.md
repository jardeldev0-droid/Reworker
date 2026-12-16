# Reworker · Etapa 04

## Execução local

Use Node 22.12 ou mais recente. O projeto foi testado com Node 24. Na raiz, instale as dependências com `npm ci` e `npm --prefix backend ci`.

Quando os arquivos locais ainda não existirem, copie cada `.env.example` para `.env` na mesma pasta. O frontend recebe apenas configurações públicas. No backend, configure os dois endereços PostgreSQL do Supabase com TLS, a origem exata do frontend e dois segredos JWT aleatórios e diferentes de pelo menos 32 caracteres cada. O arquivo backend/supabase.crt é o certificado raiz público usado pelo Prisma Client. Não publique os arquivos .env.

1. Gere o cliente com `npm --prefix backend run generate`.
2. Inicie a API com `npm --prefix backend start`.
3. Em outro terminal, execute `npm run dev` e abra http://localhost:5173.

A API usa http://localhost:3333/api/v1. Use o mesmo nome de host no navegador e na configuração. As operações de escrita exigem a origem configurada em FRONTEND_URL. As sessões usam cookies HttpOnly, com Secure em produção.

## Banco existente

O esquema local foi obtido por introspecção com `prisma db pull` dentro de backend. O comando atualiza o arquivo local. Revise as diferenças antes de gerar o cliente novamente. Não é necessário executar migrations ou db push. O Supabase mantém as políticas RLS, restrições CHECK, índices por expressão e gatilhos que o Prisma não representa integralmente.

| Tabela | Uso na etapa |
| --- | --- |
| users | Cadastro, senha com bcrypt, login por e-mail ou CPF, telefone e aceite de teste |
| client_profiles | Perfil vinculado ao cliente na criação da conta |
| professional_profiles | Apresentação, disponibilidade e estado da verificação |
| professional_services | Associação das categorias selecionadas ao profissional |
| service_categories | Catálogo de categorias ativas |
| refresh_tokens | Hash, validade, rotação e revogação de sessões |
| user_preferences | Registro inicial com padrões do banco. As opções visuais continuam locais |
| addresses | Estrutura preservada para uso futuro |
| password_reset_tokens | Estrutura preservada para recuperação futura |

## Fluxos

- POST /auth/register e /auth/login iniciam uma sessão. POST /auth/refresh renova os cookies. POST /auth/logout encerra a sessão.
- GET /me e PATCH /me consultam e alteram o perfil do usuário conectado. O telefone exige DDD. O CPF é opcional e precisa ser válido quando informado.
- GET /categories e GET /professionals alimentam o catálogo autenticado. Em Configurações, profissionais podem selecionar serviços. Perfis publicados com conta, serviço e categoria ativos aparecem no catálogo, exceto os rejeitados. O detalhe indica se a verificação está pendente.
- Solicitações, agenda e conversas continuam demonstrativas. Google, Facebook e recuperação de senha ainda não estão integrados.

## Testes

Execute `npm run lint`, `npm run build` e `npm --prefix backend test`. Para testar o build no Edge, execute `npm --prefix backend run test:browser` com a URL de API padrão. EDGE_PATH pode indicar outro executável do Edge. O teste usa portas locais temporárias.

Os testes de integração precisam de conexão com o Supabase. Usam registros fictícios dentro de uma transação revertida ao final. O teste da API confere a ausência das contas após a reversão.

## Antes de publicar

O aceite demo-v1 é provisório. Use apenas dados fictícios. Defina termos definitivos e a política de publicação de perfis, substitua as credenciais compartilhadas durante o desenvolvimento e configure um usuário de banco com as permissões necessárias para a aplicação. A verificação de e-mail ainda não está implementada.

## Mapa e busca geográfica

O dashboard e /profissionais?nearby=1 usam o mesmo componente. O React Leaflet é carregado sob demanda. Cada página tem os mesmos resultados no mapa e na lista. Arraste o mapa e clique em **Buscar nesta área** para mudar a origem. Em telas pequenas alterne entre Mapa e Lista. A distância em linha reta até o centro comercial é aproximada. Não representa deslocamento, residência ou posição atual.

### Supabase e PostGIS

A migration `supabase/migrations/20261215035513_reworker_service_areas.sql` já foi aplicada em `ychtjkibkypfixcvymfn`. Confira o histórico remoto antes de qualquer implantação. Não reaplique o arquivo. Os quatro registros anteriores de migration são mantidos no servidor. O arquivo depende das tabelas existentes, de reworker_touch_updated_at e da role reworker_backend.

O [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis) está no schema gis. O repositório geoRepository.js usa SQL parametrizado pelo Prisma 6 para consultar geography(Point,4326). As colunas geradas recebem longitude antes da latitude. A tabela professional_service_areas tem RLS para o backend, unicidade por profissional e centro, índice GiST parcial service_centers_gist nas regiões ativas e atualização automática de updated_at. O índice único também atende buscas por professional_id. A origem precisa satisfazer ST_DWithin com ambos os raios. ST_Distance seleciona a região mais próxima por perfil e ordena por metros e UUID. A paginação usa um registro adicional para calcular hasNext.

### Provedores e privacidade

- VITE_MAP_TILE_URL e VITE_MAP_ATTRIBUTION definem a camada raster e o crédito visível. Configure apenas conteúdo confiável. VITE_DEFAULT_SEARCH_RADIUS_KM aceita 1, 3, 5, 10, 20 ou 50. O padrão é 10.
- GEOCODING_BASE_URL fica no backend. O adaptador em geocoder.js usa [Photon](https://github.com/komoot/photon) para o Brasil sem chave, com timeout de 6 segundos. Sugestões aguardam 400 ms e usam cache em memória de até 128 consultas por 60 segundos. A consulta reversa não entra no cache.
- Os [dados do OpenStreetMap](https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ) permitem uso comercial sob a ODbL, com [atribuição e obrigações de licença](https://www.openstreetmap.org/copyright). A [política dos tiles públicos](https://operations.osmfoundation.org/policies/tiles/) exige atribuição visível, Referer válido e respeito ao cache. Proíbe pré-carregamento em massa e acesso offline por download antecipado. O serviço pode bloquear acesso sem aviso. Para produção com disponibilidade contratada, configure um provedor compatível com a demanda ou hospede os tiles e atualize o crédito conforme a licença.
- O [servidor de demonstração Photon](https://github.com/komoot/photon#usage) admite buscas muito ocasionais e não garante disponibilidade. Autocomplete regular em produção requer instância própria ou serviço contratado compatível com a API. Configure GEOCODING_BASE_URL antes de liberar tráfego comercial e coordene os limites de requisição entre réplicas.
- Em localhost ou HTTPS, o mapa consulta a posição uma vez ao abrir se a permissão já estiver concedida. Para autorizar pela primeira vez, use o botão de localização. O app arredonda a origem para três casas e não salva novas áreas no dispositivo. Áreas antigas podem ser removidas. O armazenamento local é acessível no mesmo navegador. O Photon recebe a consulta digitada ou o ponto arredondado. Os servidores de tiles recebem o IP e a área visualizada. Desabilite logs de query strings em proxies e monitoramento.
- Antes da publicação, revise idade mínima, consentimento, proteção de dados e segurança dos encontros presenciais.

### Contratos autenticados em /api/v1

| Método e rota | Entrada e retorno |
| --- | --- |
| GET /location/search | q de 3 a 150 caracteres. Até cinco objetos com label, latitude e longitude |
| GET /location/geocode | Mesmo q. Primeiro resultado ou null |
| GET /location/reverse | latitude e longitude. Objeto com label aproximado ou null |
| GET /professionals/nearby e GET /professionals/map | Mesmos filtros. Retornam items, page, limit e hasNext |
| GET /professionals/me/service-areas | Lista das regiões próprias, inclusive inativas |
| POST /professionals/me/service-areas | Cria e retorna região com id UUID, HTTP 201 |
| PATCH /professionals/me/service-areas/:id | Altera um ou mais campos da região, inclusive isActive |
| DELETE /professionals/me/service-areas/:id | Remove somente região própria, HTTP 204 |
| PATCH /addresses/:id/location | Endereço próprio. Envie consent true com latitude e longitude para salvar ou apenas consent false para limpar. HTTP 204 |

Exemplo de consulta de teste

```http
GET /api/v1/professionals/nearby?latitude=-8.01&longitude=-35&radiusKm=10&page=1&limit=20
```

Latitude de −90 a 90 e longitude de −180 a 180. page de 1 a 1000 e limit de 1 a 50. Filtros opcionais incluem category (UUID), minPrice e maxPrice em reais, experience em anos mínimos, city, state (UF) e availability (AVAILABLE, BUSY ou OFFLINE). Cada item contém id, name, categories, experience, availability, startingPrice, city, state, latitude, longitude, radiusKm e distanceMeters arredondado a 100 m. Preços ausentes permanecem nulos. Erros incluem 400 para parâmetros inválidos, 401 para sessão inválida, 403 para papel indevido, 404 para recurso inacessível, 409 para centro duplicado, 429 para excesso de consultas e 503 para geocodificador indisponível.

### Integração da etapa 03

A interface profissional deve usar uma conta PROFESSIONAL e enviar um centro comercial escolhido pelo profissional. Exemplo sintético de corpo de criação

```json
{"city":"Recife","state":"PE","latitude":-8.05,"longitude":-34.88,"radiusKm":10,"isActive":true}
```

O centro é arredondado no banco para duas casas. radiusKm da região é inteiro de 1 a 50. A ativação é opcional e começa ligada. A publicação depende de professional_profiles.is_published, conta ativa, perfil não rejeitado, serviço ativo e categoria ativa. A etapa 03 gerencia publicação, preços, nome público e disponibilidade. A busca utiliza availability_status, sem inferir agenda futura.

### Validação na raiz

```sh
npm run lint
npm --prefix backend run lint
npm run build
npm --prefix backend run build
npm --prefix backend test
npm --prefix backend run test:browser
npm --prefix backend run test:map
npm --prefix backend run test:geo
```

O backend executa JavaScript diretamente. Seu build verifica sintaxe e valida o schema Prisma. Os testes de cadastro e login usam rollback. Os testes de navegador requerem Edge instalado e dist atualizado. test:map usa Playwright com dados locais e simula falha de tiles. test:geo faz EXPLAIN ANALYZE somente de leitura e consulta o Photon real para Recife. Reavalie o plano com volume representativo antes de produção.

### Validação da etapa 04 em 15/12/2026

- No projeto existente, a migration 20261215035513 aparece uma vez. PostGIS 3.3.7 em gis, colunas geography(Point,4326) geradas, índices válidos, gatilho area_touch ativo e restrições de raio, coordenadas, unicidade e vínculo com o perfil confirmados. O plano usou service_centers_gist. A tabela sem registros não permite estimar desempenho em escala.
- A suíte usa dados sintéticos locais no navegador e transações com rollback no Supabase compartilhado. Não há um projeto separado de homologação configurado. Os testes com dois profissionais verificam isolamento por proprietário, publicação, conta e serviço ativos, seleção de região, paginação, limites e filtros combinados. A conferência posterior encontrou zero áreas, zero perfis publicados e zero contas de teste com o domínio example.invalid.
- A referência independente usa o raio equatorial WGS84 de 6.378.137 m. Os seis raios aceitam o ponto 1 m dentro e excluem o ponto 1 m fora. O banco aplica a cobertura e ordena antes de arredondar. A distância pública tem resolução de 100 m e erro de arredondamento de até 50 m em relação aos pontos utilizados. O arredondamento das coordenadas e a precisão do dispositivo também influenciam o resultado.
- A busca retorna os centros comerciais com duas casas decimais. O mapa e a lista usam a mesma formatação de distância. Os exemplos de conversas e solicitações não contêm mais coordenadas, avaliações ou distâncias de demonstração e não alimentam os marcadores.

### Pendência de acesso antes de produção

RLS está habilitada em addresses e professional_service_areas. Os papéis anon e authenticated não têm acesso direto. A política area_backend confia em reworker_backend para todas as linhas. A API deve sempre verificar a sessão, o papel e o proprietário. A política não distingue os usuários dos JWT próprios do Reworker.

A conexão local ainda usa postgres, que pode contornar RLS. A role reworker_backend é NOLOGIN e a associação atual não autoriza SET ROLE. Os testes verificaram a autorização da API e os privilégios do catálogo do PostgreSQL, sem executar a aplicação com um login restrito. Antes da publicação, provisionar um login dedicado sem BYPASSRLS, com privilégios herdados de reworker_backend e sem propriedade das tabelas. Separar as credenciais administrativas de migrations, atualizar o segredo DATABASE_URL da API e repetir a suíte com a nova conexão. Não guardar senhas no repositório.

## Etapa 06 — Conversas e notificações

A branch local `feat/etapa-06-realtime-chat-notifications` partiu da Etapa 04. O GitHub consultado tinha apenas essa base e main. A Etapa 05 passou a persistir solicitações, orçamentos, histórico e reservas em rw_booking e conecta a agenda à API em ambiente de testes autorizado. Nenhuma mensagem de demonstração é exibida pela aplicação.

### Instalação e teste local

Use Node 24 ou posterior compatível com as dependências e Edge para os testes visuais. Na raiz, execute os comandos abaixo. Os testes de chat usam PGlite descartável, chaves JWT aleatórias, dados sintéticos e Storage simulado. Não exigem login no Supabase.

```sh
npm ci
npm --prefix backend ci
npm run build
npm run lint
npm --prefix backend run lint
npm --prefix backend run test:chat
cd backend
node --test chat/ui.test.js map.test.js geocoder.test.js linkedin.test.js
```

Para iniciar a aplicação, configure os arquivos de ambiente locais a partir dos exemplos. Troque credenciais de banco e segredos JWT expostos antes de conectar. Preserve o Session pooler IPv4 com porta 5432 e validação de certificado. Use login dedicado que herde reworker_backend sem BYPASSRLS. Não coloque chaves em variáveis VITE_. Não execute as suítes legadas de integração com credenciais reais de produção.

```sh
npm --prefix backend run generate
npm --prefix backend run build
npm --prefix backend start
# Em outro terminal, na raiz
npm run dev
```

O padrão é CHAT_MODE=disabled. Produção nega o chat mesmo com a opção de testes. Em ambiente isolado, use CHAT_MODE=synthetic. Um administrador deve cadastrar somente contas sintéticas em rw_chat.synthetic_users e pares de teste em request_links(id,client_id,professional_id,service). O campo service é o nome público do serviço, sem detalhes privados. A API não tem permissão para cadastrar pares nem aprovar imagens. O arquivo backend/chat/chat.test.js contém o exemplo executável. Para comunicação real ainda faltam regras de idade, consentimento, moderação, suporte, retenção e segurança dos atendimentos. Não há criptografia ponta a ponta.

### Banco e arquivos privados

No projeto ychtjkibkypfixcvymfn, as migrations abaixo já estão aplicadas. Não as reaplique. O schema privado usa SQL parametrizado pelo Prisma. A estrutura pública ganhou user_preferences.chat_options, sem substituir as preferências existentes.

- `20261215195719_rw_chat.sql` cria synthetic_users, approved_images, request_links, conversations, conversation_participants, messages, message_attachments, orphan_queue, notifications, notification_outbox, user_blocks e message_reports. O par autorizado é validado por trigger. Uma conversa por vínculo, duas pessoas. Os cursores read_seq e delivered_seq guardam o avanço individual e dispensam uma tabela de recibos. Mensagens usam sequência, UUID e chave única por conversa, remetente e clientId.
- `20261215200540_rw_chat_bucket.sql` cria chat-attachments privado. Até três arquivos JPEG, PNG ou WebP de 5 MiB cada. Aprove apenas imagens sintéticas revisadas, sem documentos, gravando o SHA-256 hexadecimal dos bytes originais em approved_images. Sharp verifica e decodifica a imagem, limita pixels, remove metadados e converte para WebP. A chave usa conversa/mensagem/UUID.webp. A URL assinada vale 60 s e deve ser tratada como segredo temporário. A fila orphan_queue reserva objetos antes do envio e remove falhas após uma hora. Exclusão lógica preserva evidências, inclusive os objetos referenciados.
- RLS habilitada nas 12 tabelas. Sem acesso para anon ou authenticated. A política permite operações da role de servidor conforme os grants. A API confere o participante, remetente e dono de cada operação. A role não distingue usuários JWT. A função privada dispatch tem caminho de busca fixo e autorização limitada ao servidor. Não exponha rw_chat à Data API.

### Integração de contratação e área profissional

A [Etapa 05](ETAPA-05.md) registra as contratações no schema privado rw_booking. A FK composta de rw_chat.request_links valida os dois participantes. O serviço registra a transição e chama serviceEvent na mesma transação. O endpoint POST /api/v1/requests/:id/conversation recupera a conversa com autorização por participante.

Os eventos são REQUEST_EXPIRED, QUOTE_EXPIRED, RESCHEDULE_PROPOSED, RESCHEDULE_REJECTED, REQUEST_CREATED, REQUEST_ACCEPTED, REQUEST_REJECTED, QUOTE_RECEIVED, QUOTE_ACCEPTED, QUOTE_REJECTED, BOOKING_CREATED, BOOKING_RESCHEDULED, SERVICE_STARTED, COMPLETION_REQUESTED, SERVICE_COMPLETED, SERVICE_CANCELLED e SYSTEM. Só o serviço interno grava SYSTEM. A criação ou alteração da agenda programa BOOKING_REMINDER para 24 h e 1 h antes, se ainda houver tempo. Reagendamento, cancelamento, início e encerramento invalidam pendências. Lembretes podem ser desativados nas preferências. Recusa, conclusão e cancelamento encerram a conversa. Bloqueio não altera a contratação.

### Distribuição e confiabilidade

O navegador usa um WebSocket /api/v1/live por aba. O servidor valida Origin, cookie HttpOnly rw_access, assinatura, expiração, sessão e usuário ativo. Revalida a sessão durante a conexão. Use HTTPS e WSS. A autenticação própria não é repassada ao Supabase. Para usar o canal privado de servidor rw06:internal, configure SUPABASE_URL=https://ychtjkibkypfixcvymfn.supabase.co e uma nova SUPABASE_SECRET_KEY somente no backend, além de REALTIME_ENABLED=true. Verifique a restrição de canais públicos no painel antes da implantação. Nenhum navegador recebe a chave. Sem a chave, apenas o transporte local funciona, sem upload.

A gravação de mensagens e eventos usa outbox transacional. Cada worker retira linhas com FOR UPDATE SKIP LOCKED, persiste notificações deduplicadas e solicita Broadcast privado no mesmo commit. Os sinais internos sync identificam destinatário e evento. O cliente recebe invalidações sem texto e refaz consultas REST. Eventos internos abrangem NEW_MESSAGE, message.created, message.updated, message.deleted, message.delivered, message.read, notification.read e conversation.updated. Digitação usa {conversation,typing} com limitação e expiração, sem persistência. Não há Presence nem rastreamento de localização.

Em caso de falha, o worker aumenta o intervalo exponencialmente até oito tentativas. Para monitorar, consulte `select id,attempts,last_error from rw_chat.notification_outbox where processed_at is null and attempts>=8`. Investigue a causa antes de reprogramar os mesmos IDs. A reconexão usa espera progressiva até 30 s, renovação pela API, deduplicação e recuperação das páginas carregadas. Sem Realtime há sincronização REST a cada 20 s em aba visível. A leitura exige a conversa aberta, foco, visibilidade e fim do histórico em tela. Avisos locais são opcionais e genéricos. Web Push com aplicativo fechado continua pendente.

### Contratos REST

Todas as rotas abaixo têm prefixo /api/v1. Escritas exigem a origem configurada e sessão válida. GET communication informa enabled. Listas retornam até 40 itens. Respostas 401 indicam sessão inválida, 403 indisponibilidade ou restrição, 404 recurso ausente ou inacessível, 400 dados inválidos e 429 limite excedido.

| Método | Caminho | Entrada ou resultado |
| --- | --- | --- |
| GET | conversations, conversations/:id | Lista com after=UUID ou detalhe |
| POST | requests/:id/conversation | Retorna {id} de vínculo autorizado |
| POST | conversations/:id/archive, conversations/:id/unarchive | Arquivamento individual |
| PATCH | conversations/:id/preferences | {muted} |
| GET | conversations/:id/messages | before=seq, mais recentes primeiro |
| POST | conversations/:id/messages | {clientId,content,reply?}, máximo 4.000 caracteres, retorna {id} |
| POST | conversations/:id/attachments | multipart com clientId, content, reply opcional e images repetido |
| GET | messages/:id/attachments | Lista de URLs temporárias |
| PATCH, DELETE | messages/:id | {content} ou remoção lógica pelo autor |
| POST | messages/:id/delivered, conversations/:id/read | Sem corpo para entrega, {messageId} para leitura |
| GET | notifications, notifications/unread-count | before=seq ou {count} |
| POST | notifications/:id/read, notifications/read-all, notifications/:id/archive | Apenas do destinatário |
| GET, PATCH | notifications/preferences | Booleanos messages, requests, quotes, bookings, reminders e browser. Avisos essenciais permanecem ligados |
| GET | users/me/blocks | Bloqueios próprios |
| POST, DELETE | users/:id/block | Bloquear ou desbloquear um participante |
| POST | messages/:id/report | {reason,description?}. SPAM, HARASSMENT, FRAUD, INAPPROPRIATE_CONTENT, PRIVACY_VIOLATION ou OTHER |

A denúncia preserva o conteúdo em evidence, com status OPEN e referência à mensagem. A análise administrativa e o encaminhamento ao suporte dependem das Etapas 07 e 09. Não há endpoint de leitura de denúncias para participantes.

Referências de implementação incluem o [changelog](https://supabase.com/changelog.md), a [autorização Realtime](https://supabase.com/docs/guides/realtime/authorization), o [Broadcast](https://supabase.com/docs/guides/realtime/broadcast) e a [criação de buckets privados](https://supabase.com/docs/guides/storage/buckets/creating-buckets).

## Etapa 03 — Área profissional

Veja [ETAPA-03.md](ETAPA-03.md) para instalação, testes, endpoints, publicação, Storage e limites de integração. O cadastro profissional com senha requer CPF e confirmação. O painel está em /professional/dashboard e o assistente em /professional/onboarding. O catálogo exige aprovação de segurança, verificação e publicação. Solicitar revisão não publica o perfil. A agenda inclui as reservas quando bookingsEnabled está ativo.

A migration 20261215202125_professional_workspace já foi aplicada. Não reaplique. Antes de iniciar a API, substitua as credenciais expostas. Para verificar localmente com contas sintéticas, execute `npm run build`, `npm --prefix backend run test:professional` e `npm --prefix backend run test:professional:ui`.

## Etapa 05 — Contratação

Veja [ETAPA-05.md](ETAPA-05.md) para contratos, testes, migração aplicada e limites de homologação. Os modos de contratação e comunicação permanecem desativados por padrão. Os testes usam somente contas sintéticas isoladas. A implantação remota das tabelas não habilita o fluxo para usuários reais.
