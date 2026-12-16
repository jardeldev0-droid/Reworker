# Relatório da Etapa 06

Branch local `feat/etapa-06-realtime-chat-notifications`. Sem push, merge, reset ou alteração de arquivos .env reais. A implementação está restrita a testes sintéticos e não deve ser liberada para contas reais.

## Entrega

- Conversas privadas de duas contas previamente autorizadas, histórico paginado, resposta, edição, remoção lógica, reenvio idempotente e recibos por cursor. A interface só mostra envio confirmado depois de consultar o histórico persistido.
- Busca local por nome ou serviço nas páginas carregadas. Arquivamento, silenciamento, bloqueio, desbloqueio, denúncia com evidência e orientação de segurança.
- Comunicação por WebSocket autenticado, renovação de sessão via REST, reconexão, eventos efêmeros de digitação, invalidações deduplicadas e fallback. A ponte do Supabase usa Broadcast privado. A comunicação real continua desligada.
- Sino, menu, central, contagem, leitura, arquivamento, filtros, preferências e avisos opcionais do navegador com conteúdo genérico. Outbox com retentativas, integração transacional disponível para eventos de contratação e lembretes persistentes.
- Anexos privados com aprovação prévia para testes, validação, remoção de metadados, prévia, URLs de curta duração e limpeza de falhas. Bucket verificado no Supabase.
- O [README](README.md#etapa-06--conversas-e-notificações) descreve o catálogo REST, eventos, tabelas, migrações, autenticação, políticas, variáveis e comandos de execução.

## Arquivos

| Ação | Local |
| --- | --- |
| Criados | backend/chat/events.js, routes.js, realtime.js, storage.js, chat.test.js e ui.test.js |
| Criados | src/components/chat/Communication.tsx e communication.css |
| Criados e aplicados | supabase/migrations/20261215195719_rw_chat.sql e 20261215200540_rw_chat_bucket.sql |
| Modificados | backend/app.js, backend/server.js, backend/prisma/schema.prisma, backend/.env.example, backend/package.json e backend/package-lock.json |
| Modificados | src/pages/Conversations.tsx, src/components/layout/Header.tsx, src/layouts/MainLayout.tsx, src/routes/index.tsx e src/services/api.ts |
| Documentação | README.md e ETAPA-06.md |

Dependências adicionadas no backend incluem @supabase/supabase-js, ws, cookie, multer, sharp e @electric-sql/pglite para testes. Git não estava no PATH. A branch foi criada com isomorphic-git instalado fora do projeto. As alterações locais preexistentes foram mantidas.

## Verificações

- Build Vite e TypeScript, build do backend, validação do schema Prisma e lint do frontend e backend aprovados.
- PostgreSQL isolado com a role restrita, rotas Express, Supertest e sockets locais. Testes de associação, idempotência, isolamento, origem, expiração, revogação, ordenação, mensagens inválidas, denúncias, bloqueio, entregas, leitura, reconexão, preferências, cancelamento de lembretes e limite de envios. Os dados de sessão no banco são simulados. O teste injeta uma falha de publicação para verificar rollback e recuperação. A advertência de outbox durante esse teste é esperada.
- Sharp real e Storage simulado para validação de formato e tamanho, assinatura com TTL de 60 segundos, restrição de acesso e limpeza de objetos órfãos. O teste verifica o TTL enviado ao adaptador, sem aguardar expiração remota.
- Playwright no Edge com respostas sintéticas em 390 e 1366 pixels. Abertura da conversa, renderização de texto semelhante a HTML, envio por teclado, ausência de transbordamento horizontal, retorno à lista, abertura da central e leitura em lote. Regressão do mapa, geocodificação e LinkedIn com dados de teste.
- No Supabase, as 12 tabelas privadas têm RLS. Nenhuma permite leitura por anon ou authenticated. Nenhuma conta está autorizada no banco remoto. A inspeção de segurança após as migrations retornou zero alertas. O bucket privado possui limite de 5 MiB e aceita somente JPEG, PNG e WebP.
- Durante os testes foi removido um bloqueio SQL que exigia permissão excessiva na tabela de vínculos. Também foram corrigidos o tipo do callback de digitação, a codificação de textos e a sincronização do teste com a abertura do servidor.

## Pendências para homologação

1. Rotacionar a senha de banco e os dois segredos JWT expostos, revogar sessões afetadas, configurar uma nova chave exclusivamente no servidor e garantir login de privilégio mínimo. A configuração antiga não foi usada para executar a suíte nova. O servidor anterior não foi reiniciado.
2. Validar upload, expiração real das URLs e Broadcast entre duas instâncias com credenciais novas, em ambiente de teste. A configuração remota do canal não foi exercitada. Executar regressão completa de cadastro, login, perfis, temas e PostGIS em ambiente apropriado. As suítes legadas dependentes do banco remoto não foram executadas.
3. A [Etapa 05](ETAPA-05.md) vincula as solicitações por FK composta e registra eventos no serviço transacional. Validar a entrega remota após autorização. Hoje os lembretes de 24 h e 1 h podem ser desligados em conjunto. Os filtros e a busca atuam nas páginas carregadas. Ainda não há virtualização, presença, Web Push com aplicativo fechado ou painel de moderação.
4. Definir e validar idade, consentimento, prevenção de assédio, autorização, retenção de evidências e suporte. Manter o bloqueio de comunicação real até concluir essas verificações.
