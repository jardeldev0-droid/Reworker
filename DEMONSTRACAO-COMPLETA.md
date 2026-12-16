# Reworker | Demonstração escolar ampliada

Revisão local de 16/12/2026 na branch `release/demo-escolar`. Esta expansão substitui a simulação de uma solicitação descrita em REVISAO-FINAL-PUBLICACAO.md. Não houve deploy, push, alteração no Supabase ou desbloqueio das operações reais.

## Como apresentar

1. Na raiz, execute `npm run build` e `npm exec -- vite preview`. Abra /login na URL local. Use **Acessar demonstração** ou **professor@reworker.demo** com **ReworkerDemo2026**. Os dois caminhos abrem a mesma sessão local de cliente.
2. Confira o Centro de Caruaru como ponto padrão. Use a busca de bairro ou Minha localização. No painel, abra Filtros para trocar o raio. O catálogo mostra os filtros diretamente. Em Serviços, escolha Ver no mapa.
3. Escolha um marcador, consulte o perfil e favorite. Em Conversas, pergunte pelo preço ou pela agenda. As respostas são locais e seguem regras de texto.
4. Em Solicitações, abra um orçamento ou crie um pedido. Avance pelas ações de cliente e profissional. Escolha uma data futura, reagende e confira a atualização em Agenda. Após confirmar a conclusão, avalie pelo detalhe e consulte o Histórico.
5. Em Configurações, alterne os temas ou use Restaurar demonstração. A restauração descarta a atividade da aba e gera datas relativas ao novo início. Sair da demonstração limpa as chaves da simulação e volta ao login.

## Dados iniciais

| Conteúdo | Quantidade |
|---|---:|
| Profissionais com avatar e perfil | 36 |
| Disponíveis / ocupados / indisponíveis | 27 / 5 / 4 |
| Categorias / bairros de referência | 12 / 12 |
| Serviços distintos / ofertas nos perfis | 36 / 108 |
| Conversas / mensagens | 8 / 46 |
| Solicitações | 18 |
| Agendamentos futuros com status Agendada | 7 |
| Atendimentos em andamento / aguardando confirmação | 1 / 1 |
| Concluídos / cancelados | 4 / 1 |
| Notificações | 21 |

A agenda inclui 14 registros ao contar os sete futuros, os dois em atendimento ou confirmação e os cinco encerrados. O horário acompanha o relógio local. As ofertas, ilustrações SVG, avaliações e comentários fazem parte da apresentação. Não há envio de mensagens, pagamento ou reserva externa.

## Geolocalização e privacidade

O atalho antigo devolvia uma coordenada fixa antes da consulta ao GPS. A demonstração agora chama navigator.geolocation.getCurrentPosition somente após o clique. Usa Haversine para calcular a distância em linha reta e recalcula marcadores, lista, ordenação e recomendações. Os raios são 2, 5, 10, 20 e 50 km. O mapa diferencia o centro padrão, a seleção manual e a posição atual.

A posição obtida fica na memória da página, fora de sessionStorage, URLs e API. Ao recarregar, volta ao Centro. Para evitar que a posição determine requisições de tiles externos, o modo de localização atual e a busca pelo centro do mapa usam um fundo esquemático local. A falha de tiles também ativa essa alternativa. O mapa de bairros predefinidos pode usar OpenStreetMap com atribuição. O fallback permite zoom, agrupamento, seleção e consulta da lista, sem ruas offline.

Sem HTTPS ou localhost, sem suporte do navegador, por recusa, erro ou tempo esgotado, o painel informa o motivo, oferece nova tentativa e seleção manual e volta ao Centro. Fora do raio, aumente a distância ou retorne a Caruaru.

## Arquivos da expansão

- `src/services/demoDirectory.ts` contém categorias, pessoas, regiões e cálculo de distância. `src/services/demo.ts` mantém a entrada e o isolamento da API. `src/services/schoolStore.ts` mantém a atividade na aba, com IDs compartilhados.
- `src/pages/SchoolDirectory.tsx`, `src/components/ServiceScene.tsx`, `src/components/ProfessionalMap.tsx` e `src/components/useNearby.ts` cobrem descoberta, perfis, ilustrações próprias, marcadores e apresentação de distâncias.
- `src/pages/School.tsx`, `src/pages/Settings.tsx`, `src/pages/school.css` e `src/styles/global.css` cobrem a experiência, as ações locais e a restauração.
- `src/routes/index.tsx`, `src/layouts/MainLayout.tsx` e `src/components/layout/Header.tsx` integram as telas à navegação existente. `school.test.mjs` automatiza os fluxos no pacote compilado.

## Limites de uso

Use apenas informações fictícias. Mensagens e observações ficam no armazenamento da aba. Uma recarga mantém a atividade, os favoritos e as preferências. Coordenadas, filtros temporários e texto ainda não enviado não fazem parte da restauração. Não há sincronização entre dispositivos. Os horários de perfil são sugestões e a simulação não implementa a validação de reservas concorrentes do servidor. O modo exige acesso inicial ao frontend e aos seus arquivos. Não é um aplicativo instalado para uso offline.

## Vercel

1. Revisar as mudanças da expansão junto com as alterações anteriores na branch. Incluir os novos arquivos antes de qualquer commit. Não enviar à branch de publicação sem autorização.
2. Em preview autorizado, usar a raiz do repositório, framework Vite, instalação `npm ci`, build `npm run build` e saída `dist`. Manter `vercel.json` com o proxy /api/v1 antes do fallback da SPA. Preservar VITE_API_URL=/api/v1 para o fluxo real e não adicionar segredos ao frontend.
3. Em HTTPS, testar /login, recarga em /profissionais/demo-0, localização e permissões em aparelho físico. Bloquear /api/v1 no navegador e repetir o roteiro. Conferir os tiles, a atribuição e a alternativa local. A demonstração não requer mudança no Render nem migration.
4. Somente promover após aprovação. Em caso de regressão, restaurar a implantação anterior da Vercel.

## Testes e resultados

| Comando | Resultado local |
|---|---|
| `npm run build` | TypeScript e Vite passaram |
| `npm run lint` | Passou |
| `npm run test:school` | 9 de 9 combinações passaram |
| `npm --prefix backend run test:session` | Passou no Chrome com Express, proxy e armazenamento descartável em memória |

| Navegador | 390 px | 820 px | 1366 px |
|---|---|---|---|
| Chrome | Passou | Passou | Passou |
| Edge | Passou | Passou | Passou |
| Firefox | Passou | Passou | Passou |

O teste escolar usa a prévia do build na porta local 4192. Intercepta as requisições do navegador, bloqueia a API e recursos externos e falha se detectar chamadas a /api/v1, erros de página ou cookies. Nenhuma chamada à API foi detectada. Conferiu os dois acessos, recarga, contagens, filtros combinados, menor preço, categoria, marcadores, perfil, favoritos, cálculos de distância, conversa, arquivamento, solicitação, orçamento, agenda, reagendamento, cancelamento, conclusão, histórico, leitura de avisos, restauração, temas e saída. Inclui verificações de largura da página. O teste da sessão real é separado da simulação escolar.

A posição concedida, a negativa, a indisponibilidade, o tempo esgotado e a ausência de geolocalização foram reproduzidos substituindo a interface de geolocalização no navegador com respostas controladas. Não houve uso de GPS físico. A largura de 390 px usa toque emulado. Ainda falta validar permissões reais do sistema operacional, aparelhos móveis, cenário HTTP inseguro, tiles externos e o domínio publicado. A execução local exigiu permitir a leitura do Vite e a inicialização do Firefox fora das restrições do sandbox.

Para repetir, instalar os navegadores Chrome e Edge e a versão do Firefox compatível com playwright-core. Se necessário, apontar PLAYWRIGHT_BROWSERS_PATH para a pasta de instalação. Sem RW_BROWSER, o teste percorre os três navegadores. Para uma execução individual, usar chrome, msedge ou firefox.
