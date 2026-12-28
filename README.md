# Edital de Bolso V4

Loja de materiais para concursos. Node.js 22, Supabase e Mercado Pago Checkout Pro com API de Orders.

## Desenvolvimento

- Copie `.env.example` para `.env` e configure somente no ambiente privado.
- `npm test`: testes automatizados.
- `npm run check`: verificação de sintaxe.
- `npm start`: servidor local.

## Homologação

Crie um projeto Supabase dedicado, aplique `db/setup.sql` e configure as credenciais no ambiente protegido da Vercel. Configure o Mercado Pago e seu webhook conforme o código. Mantenha `PAYMENTS_ENABLED=false` e `MP_MODE=test` até a homologação completa. Não adicione credenciais ou PDFs vendidos ao Git. A amostra pública está otimizada para a web.

A infraestrutura real, as contas administrativas e a compra ponta a ponta precisam ser validadas antes de vendas reais.

## V5 — preparação comercial

Catálogo por concurso e tipo, busca por cargo/banca, link de produto compartilhável, oferta com conteúdo incluso, carrinho, recuperação de checkout pendente e campos de simulado no painel. `db/setup.sql` instala a estrutura atual. `db/upgrade_v5.sql` serve para atualizar uma instalação V4 existente. Não execute ambos em instalação nova.

### Checklist de lançamento

1. Criar projeto Supabase exclusivo; configurar URL, chave publishable e chave de serviço somente no servidor. Aplicar SQL; testar RLS e bucket privado.
2. Configurar Auth com confirmação por e-mail, SMTP, URL do site e recuperação por token_hash. Criar as contas individuais dos administradores e atribuir a tabela admins somente após confirmação dos e-mails.
3. Definir APP_URL para https://editaldebolso.lbthub.com e usar apenas este endereço para operações autenticadas. Cadastrar identificação comercial, contato e política de privacidade/reembolso reais.
4. Cadastrar rascunho, anexar caderno, gabarito e folha de respostas (se aplicável), revisar e publicar. Testar concessão manual e revogação com duas contas diferentes.
5. Configurar o Checkout Pro com API de Orders e homologar o fluxo abaixo.

### Mercado Pago Checkout Pro

1. Em **Suas integrações**, crie uma aplicação **Checkout Pro** com **API de Orders**. Use o Access Token do ambiente de teste e o ID da conta vendedora em `MP_ACCESS_TOKEN` e `MP_COLLECTOR_ID`.
2. Na aba **Teste** de **Configuração de Webhooks**, informe a URL HTTPS do site seguida de `/api/webhook` e selecione **Order (Mercado Pago)** e **Contestações**. Salve a assinatura secreta em `MP_WEBHOOK_SECRET`. A URL base HTTPS também deve estar em `APP_URL`.
3. No ambiente de homologação, use `MP_MODE=test` e só ative `PAYMENTS_ENABLED=true` após configurar as credenciais. Abra a loja em janela anônima, sem iniciar sessão no Mercado Pago, e use um [cartão de teste do Checkout Pro com Orders](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/integration-test/test-purchase-with-card). Confirme o total com e sem adicionais, o retorno à loja, a liberação após aprovação, a revogação após reembolso e a conciliação pelo ID `ORDTST…`.
4. Para produção, configure o Access Token, o ID do vendedor, o webhook e a assinatura do ambiente de produção. Use `MP_MODE=live` e preencha a identificação comercial antes de ativar os pagamentos.

O ID `ORD…` é salvo na coluna existente `orders.preference_id`. Esta alteração dispensa SQL adicional. No painel, use o ID do pedido do Mercado Pago para consultar o pagamento. Preferências pendentes emitidas pela integração anterior precisam de um novo pedido. Para a data de aprovação dos relatórios, a integração usa a data de atualização informada pela API ao confirmar a aprovação pela primeira vez.

### Compra sem conta

1. Aplique `db/guest_checkout.sql` no SQL Editor do projeto Supabase após `db/campaign_offers.sql`.
2. Em **Authentication → URL Configuration** do Supabase, use o domínio público de `APP_URL` como **Site URL**. O fallback de homologação usa os modelos padrão de **Magic Link** e **Confirm sign up** com `{{ .ConfirmationURL }}`. O Supabase redireciona de volta à loja com um código de uso único, trocado por uma sessão no servidor.
3. Para enviar a confirmação de compra personalizada, [verifique um domínio no Resend](https://resend.com/docs/dashboard/domains/introduction) e configure `RESEND_API_KEY` (permissão de envio) e `EDB_PURCHASE_EMAIL_FROM` (por exemplo, `Edital de Bolso <compras@envios.seudominio.com.br>`) na Vercel. Desative o rastreamento de cliques no domínio de envio para preservar o link de acesso. O e-mail lista principal e adicionais do pedido aprovado, com o total e um link de uso único que abre a biblioteca.

4. Em `MP_MODE=test` o checkout de visitante fica ativo por padrão. Use `EDB_GUEST_CHECKOUT_ENABLED=false` para pausar essa modalidade. Inicie uma compra sem sessão, selecione um adicional, pague com cartão de teste e confira o link recebido no e-mail informado. A confirmação do link associa os pedidos aprovados à conta que comprovar o controle desse e-mail. Depois de validar a entrega, configure `EDB_GUEST_CHECKOUT_ENABLED=true` para usar o fluxo com `MP_MODE=live`.

O webhook envia o link somente após aprovação verificada no Mercado Pago. A tela de retorno permite solicitar um novo envio. Anexos pagos permanecem privados e são acessados pela biblioteca.

### Cookies e privacidade

`public/cookies.html` documenta as tecnologias necessárias. O aviso não é um aceite de marketing, nem existe carregamento de cookies opcionais nesta versão. Antes de adicionar Meta Pixel, analytics ou qualquer tracker, implementar consentimento granular prévio, recusa equivalente, revogação e registro de escolhas; não carregar scripts opcionais até consentimento válido. Completar identificação do controlador e canal de atendimento antes de produção comercial. Revisar política geral, bases legais, retenção e prestadores.

## V6 — nova vitrine editorial

Redesign responsivo com identidade marinho/creme/laranja, ilustração de capa em CSS e amostra real existente. Catálogo planejado aparece somente sem produtos publicados; capas explicitamente ilustrativas. Carrinho, login, biblioteca, administração, rotas de pagamento, cookies e política mantidos. Nenhuma dependência ou rastreador externo novo.

## V7 — gestão de materiais

Acesso direto em `/admin`. O login administrativo valida a tabela admins antes de emitir cookies. Criar contas individuais em Supabase Auth, confirmar endereços de e-mail e conceder papel apenas a usuários autorizados, por SQL no painel. Não há senha padrão. O serviço exige `SUPABASE_SERVICE_ROLE_KEY` configurada no servidor (nunca no código ou browser). Após entrar, a aba Materiais abre primeiro: Novo material → salvar rascunho → anexar PDF → publicar → copiar link. Publicar exige ao menos um PDF anexado; o gateway continua desativado.


## V8 — integração incremental
- `db/v8.sql` e `db/v8_retention.sql` são as versões adaptadas ao contrato real V7. Em banco novo, aplique primeiro setup.sql, depois v8.sql e v8_retention.sql; não reaplique setup em banco existente. As tabelas V7 e o bucket materials permanecem.
- Página pública /material/<slug>-<uuid>, com SEO servido pelo backend, editor de apresentação, capa e amostras privadas assinadas separadas dos PDFs vendidos, prévia administrativa e campanha por produto.
- Inteligência comercial em /admin: períodos de até 93 dias, filtros, financeiro live pela data real de aprovação/status atual, navegação consentida por sessões e material. Não representa coorte sequencial, lucro, CPA, CAC ou ROAS. As classificações de campanha são fornecidas pelas UTMs (não garantem identidade da origem).
- Consentimento versionado HttpOnly de 180 dias. Sessão opcional de 30 min; expurgo diário via pg_cron, 90 dias, com revogação conservadora. Não colocar PII em UTMs.
- Flags EDB_ANALYTICS_ENABLED, EDB_MARKETING_ENABLED, EDB_BROWSER_PIXEL_ENABLED desligadas por padrão. Configurar IDs e tokens autorizados exclusivamente no servidor e validar versão Graph API, política, consentimento e Meta Test Events antes de ativar. Nunca enviar Purchase pelo navegador.
- GET /api/cron/v8 exige Bearer CRON_SECRET; drena até 2 conversões por execução com lease e rechecagem. GET /api/cron/reconcile continua protegido. Agendar ambos após configurar o segredo e revisar limites/plano; o expurgo já tem agendamento próprio no Supabase. Não enviar dados ou cobrar em teste.
- Prévia Vercel não recebe a chave de serviço exclusiva de produção. Homologação autenticada real (login, upload, publicação, consentimento, checkout, pagamento e Meta) e auditoria WCAG ainda devem ser feitas antes de liberar rastreadores e vendas. O aviso de proteção de senha vazada do Supabase Auth requer revisão.

## V9 — administração e segurança
Aplique db/v9.sql e db/v9_mfa.sql após V8. O painel possui navegação própria, fases de edital, duplicação/arquivo, versões de PDFs, despesas, histórico e sessões. O servidor valida a sessão real do Auth, aplica limites persistentes e registra emissão de links temporários. A conta continua única; sem RBAC. A autenticação em duas etapas do painel é opcional e pode ser ativada com `EDB_ADMIN_MFA_REQUIRED=true`. Para cadastrar o primeiro autenticador, configure `EDB_ADMIN_SETUP_CODE` com um código privado aleatório de pelo menos 24 caracteres no ambiente do deploy. No primeiro acesso a `/admin`, use o código de instalação, adicione a chave no app autenticador e confirme os seis dígitos. Nunca coloque segredos no repositório. Troque a senha temporária anteriormente compartilhada e utilize senha exclusiva. PDFs: verificação de assinatura e tamanho, não é análise antimalware. Não há marca-d'água personalizada. Upsell, cupons, checkout com desconto e integrações externas exigem homologação própria; não altere preços ou libere pagamentos sem testar o contrato financeiro. A política de cookies deve refletir a retenção dos registros essenciais de segurança.

## V9.2 — responsividade e amostra gratuita
- Ajustes de layout para telas pequenas, tablets e desktop, menu administrativo recolhível, rolagem contida em tabelas e áreas seguras.
- Amostra original de 6 questões de nível fundamental em /amostra-gratis.html e /amostra-gratis.pdf. Bizu isolado da ficha de referência (public/bizu.svg); a antiga amostra.jpg não integra mais a versão atual. Arquivos históricos do Git não foram reescritos.
- O atendimento foi configurado em edb_store_settings. A loja só deve exibir checkout ativo se o backend confirmar que a configuração está completa; não se publicou produto fictício. A configuração de pagamento live depende de credenciais reais do Mercado Pago, dados comerciais, webhook e homologação; flags permanecem desligadas. A amostra não é vinculada a edital específico e não exige cadastro.

## Campanhas por material e adicionais

### Como preencher o template de vendas

Em **Admin → Materiais → Mais ações**, escolha o material que vai receber a campanha. A vitrine abre `/landpages/<slug>-<id>`, que usa o mesmo template responsivo da prévia. Para materiais com seções configuradas, links antigos para `/material/<slug>-<id>` e o retorno do checkout também exibem esse template. A compra continua em `/material/<slug>-<id>?view=checkout`.

Para reutilizar o modelo, cadastre outro material e abra **Apresentação** nele. O layout e a marca Edital de Bolso vêm dos arquivos `public/campanha*`. O painel salva textos e seleções de imagens somente no cadastro escolhido. Anexe as imagens desse produto antes de selecioná-las. Configure os itens incluídos em **Bônus incluídos** e mantenha complementos pagos em **Adicionais da compra**.

1. Em **Capa e amostras**, envie uma capa e, em **Página da galeria**, as imagens da apresentação. Você pode selecionar vários arquivos de uma vez. Numere as páginas para controlar a ordem de exibição. Cada material aceita até 60 arquivos de até 10 MB cada. Para oferecer um PDF de exemplo, escolha **Amostra gratuita**. Todos esses anexos são públicos quando o material está publicado. Mantenha os PDFs vendidos em **Arquivos**.
2. Abra **Apresentação**. Os 17 painéis agrupam os campos por seção. Para dar cor a partes da chamada, copie trechos exatos do título nos campos dourado e ocre. Use `**negrito**` em parágrafos e separe os pares de título e descrição com `|`. Há 13 seções opcionais que podem ser ocultadas sem apagar os dados.
3. Escolha a capa do celular, as imagens do carrossel de temas, as capas dos volumes e os bônus. Essas imagens ficam separadas da galeria principal. Se não selecionar temas, o segundo carrossel reutiliza a galeria. O comparador usa o texto e a imagem escolhidos ou, se ambos estiverem em branco, as duas primeiras páginas disponíveis.
4. Em **Oferta e pagamento**, o preço vem do cadastro do material. O preço anterior é apenas informativo. Em **Bônus incluídos**, descreva somente o que já acompanha a compra. Configure os itens pagos à parte em **Adicionais da compra**. O selo de sete dias só aparece se o título da garantia mencionar uma garantia incondicional desse prazo.
5. Use **Prévia sem salvar** e **Voltar à edição** para revisar o conteúdo. **Salvar apresentação** grava somente o material atual. Se ele já estiver publicado, a alteração aparece na página pública. **Prévia da landing** abre a versão salva.

As opções ficam em `products.landing.sections`, no JSON existente. Este template não exige nova migração. Configurações anteriores de título, introdução, módulos, público, comparação, questão demonstrativa, FAQ e adicionais continuam válidas.

### Configuração de campanhas

O Edital de Bolso testa simulados, apostilas visuais e outros materiais com uma landing e uma amostra próprias. Cada criativo aponta para a landing de vendas em `/landpages/<slug>-<id>`. O produto continua disponível na vitrine em `/material/<slug>-<id>`. Os complementos configurados para ele aparecem no checkout. O mesmo produto pode ser o principal em uma campanha e um adicional em outra. A equipe compara vendas e conversão como principal, aceite como adicional e receita por sessão para decidir quais ofertas repetir e em quais formatos investir.

1. Aplique `db/campaign_offers.sql` no Supabase depois das migrações existentes, antes do deploy que contém o checkout novo. Pedidos antigos continuam no financeiro geral. A posição de cada produto passa a ser registrada nos pedidos feitos pelo novo checkout.
2. Em **Materiais → Mais ações → Apresentação**, preencha a abertura, os blocos de conteúdo e as perguntas frequentes da landing. O layout é padronizado entre os materiais. Confira em **Prévia da landing**. Cadastre o material com seu formato, como **Simulado** ou **Apostila visual**, e vincule os complementos em **Materiais → Apresentação → Adicionais da compra**. Em **Marketing → Pixel e UTMs**, gere um link por criativo. Use o mesmo `utm_campaign` para peças da mesma campanha e um `utm_content` diferente por criativo. Use identificadores sem dados pessoais.
3. Em **Analytics → Inteligência comercial**, confira vendas como principal, pares principal × adicional e desempenho por criativo. A taxa de aceite usa os pedidos aprovados em que o adicional foi oferecido. A conversão usa sessões consentidas que visitaram o produto principal e tiveram uma aprovação atribuída no período escolhido. O filtro de material seleciona o principal nas tabelas de ofertas.
4. Para medir visitas de campanha, habilite `EDB_ANALYTICS_ENABLED=true` após validar o consentimento. As vendas como principal e adicional vêm dos pedidos aprovados em produção e são contabilizadas mesmo sem rastreamento opcional. O checkout de teste valida o fluxo sem alimentar os totais comerciais.
