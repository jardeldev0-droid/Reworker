# Reworker · Etapa 02

## Execução local

Use Node 22.12 ou mais recente. O projeto foi testado com Node 24. Na raiz, instale as dependências com `npm ci` e `npm --prefix backend ci`.

Quando os arquivos locais ainda não existirem, copie cada `.env.example` para `.env` na mesma pasta. Apenas a URL pública da API fica no frontend. No backend, configure os dois endereços PostgreSQL do Supabase com TLS, a origem exata do frontend e dois segredos JWT aleatórios e diferentes de pelo menos 32 caracteres cada. O arquivo backend/supabase.crt é o certificado raiz público usado pelo Prisma Client. Não publique os arquivos .env.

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
- GET /categories e GET /professionals alimentam o catálogo autenticado. Em Configurações, profissionais podem selecionar serviços. Perfis ativos com categoria ativa aparecem no catálogo, exceto os rejeitados. O detalhe indica se a verificação está pendente.
- A lista de proximidade e os marcadores do mapa são exemplos porque o banco não contém coordenadas. Solicitações, agenda e conversas continuam demonstrativas. Google, Facebook e recuperação de senha ainda não estão integrados.

## Testes

Execute `npm run lint`, `npm run build` e `npm --prefix backend test`. Para testar o build no Edge, execute `npm --prefix backend run test:browser` com a URL de API padrão. EDGE_PATH pode indicar outro executável do Edge. O teste usa portas locais temporárias.

Os testes de integração precisam de conexão com o Supabase. Usam registros fictícios dentro de uma transação revertida ao final. O teste da API confere a ausência das contas após a reversão.

## Antes de publicar

O aceite demo-v1 é provisório. Use apenas dados fictícios. Defina termos definitivos e a política de publicação de perfis, substitua as credenciais compartilhadas durante o desenvolvimento e configure um usuário de banco com as permissões necessárias para a aplicação. A verificação de e-mail ainda não está implementada.
