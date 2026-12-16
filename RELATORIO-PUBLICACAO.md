# Reworker · Revisão para publicação

16/12/2026 · Base local 79598a2, com alterações em .gitignore e vercel.json.

**Recomendação** — adiar a abertura ao público. Para uma apresentação com dados fictícios, corrigir o deploy e validar os fluxos anunciados. Para usuários reais, concluir também os pontos de conta, privacidade e operação.

## 1. Corrigir o deploy

- [ ] Definir VITE_API_URL com a URL HTTPS da API terminando em /api/v1 antes de gerar o frontend. O pacote local contém http://localhost:3333/api/v1 (src/services/api.ts:2). Impedir builds de publicação sem a variável. Confirmar no navegador que as requisições chegam ao servidor publicado.
- [ ] Incluir vercel.json e a alteração de .gitignore no próximo commit. O rewrite para index.html atende às rotas do React. Recarregar /login e /dashboard diretamente e conferir os arquivos estáticos. A regra não encaminha chamadas à API.
- [ ] Em hospedagem com variáveis injetadas, permitir iniciar com node server.js sem exigir o arquivo .env (backend/package.json). Configurar HOST=0.0.0.0 se o provedor exigir acesso externo ao processo. O padrão em backend/server.js é localhost. Validar instalação limpa, geração do Prisma Client e conexão ao banco.
- [ ] Configurar NODE_ENV=production e FRONTEND_URL com a origem exata do site, sem barra final. Em backend/app.js, os cookies usam Secure e SameSite=None em produção. Validar cadastro, login, recarga, renovação e logout em celular e desktop, inclusive com cookies de terceiros bloqueados. Se necessário, hospedar site e API sob o mesmo domínio base.

## 2. Definir o que entra na primeira versão

- [ ] Chat e contratações recusam produção explicitamente (backend/chat/routes.js, backend/chat/realtime.js e backend/bookings/stateMachine.js). Para lançar um catálogo, ocultar ações indisponíveis e testar a navegação. Para oferecer contratações, implementar autorização para contas reais, testar acesso entre contas, mensagens, agendamento, cancelamento e expiração. Manter as restrições de teste até concluir essa validação.
- [ ] Confirmar o processo de aprovação de profissionais. O endpoint /publish registra o pedido e mantém is_published=false (backend/professional/routes.js:123). Validar quem aprova, como o profissional recebe a decisão e quando o perfil aparece na busca e no mapa.

## 3. Finalizar antes de aceitar dados reais

- [ ] Substituir termos de teste, revisar os dados solicitados, publicar aviso de privacidade e definir canais para correção e exclusão. Gravar a versão efetivamente aceita no cadastro e conferir o fluxo do LinkedIn. Hoje o cadastro usa demo-v1 (backend/app.js e src/pages/Auth.tsx).
- [ ] Implementar recuperação de senha. O formulário em src/pages/Auth.tsx:274 só mostra um aviso. Validar envio, expiração, uso único do link e acesso com a nova senha.
- [ ] Conferir a estrutura inicial do banco, migrações do Supabase, permissões e armazenamento em homologação. Testar restauração de backup, registrar falhas da API e definir como reverter a versão. Conferir a identificação de IP pelo limitador de login atrás do proxy da hospedagem.

## 4. Evidências e limites

Build do frontend, lint da raiz e build do backend com validação do Prisma passaram. Nas suítes de geocodificação, LinkedIn, mapa, chat, API profissional e contratações, 9 testes passaram e 1 foi pulado. O teste de contratações exige RW_TEST_CLUSTER=isolated e infraestrutura isolada.

As suítes legadas de integração e navegador usam o banco configurado e ficaram fora da execução. Rodá-las em ambiente descartável. A revisão foi local e não confirmou configurações remotas, migrações aplicadas ou funcionamento dos domínios publicados.
