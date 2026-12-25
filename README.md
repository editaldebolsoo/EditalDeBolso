# Edital de Bolso V4

Loja de materiais para concursos. Node.js 22, Supabase e Mercado Pago Checkout Pro.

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
3. Definir APP_URL para https://edital-bolso.zonadev.com.br e usar apenas este endereço para operações autenticadas. Cadastrar identificação comercial, contato e política de privacidade/reembolso reais.
4. Cadastrar rascunho, anexar caderno, gabarito e folha de respostas (se aplicável), revisar e publicar. Testar concessão manual e revogação com duas contas diferentes.
5. Configurar Mercado Pago Checkout Pro com Preferences/Payments, webhook de pagamentos e credenciais de teste. Validar aprovação, pendência, recusa, reembolso e reconciliação. Só depois liberar produção em ambiente isolado.

### Cookies e privacidade

`public/cookies.html` documenta as tecnologias necessárias. O aviso não é um aceite de marketing, nem existe carregamento de cookies opcionais nesta versão. Antes de adicionar Meta Pixel, analytics ou qualquer tracker, implementar consentimento granular prévio, recusa equivalente, revogação e registro de escolhas; não carregar scripts opcionais até consentimento válido. Completar identificação do controlador e canal de atendimento antes de produção comercial. Revisar política geral, bases legais, retenção e prestadores.

## V6 — nova vitrine editorial

Redesign responsivo com identidade marinho/creme/laranja, ilustração de capa em CSS e amostra real existente. Catálogo planejado aparece somente sem produtos publicados; capas explicitamente ilustrativas. Carrinho, login, biblioteca, administração, rotas de pagamento, cookies e política mantidos. Nenhuma dependência ou rastreador externo novo.

## V7 — gestão de materiais

Acesso direto em `/admin`. O login administrativo valida a tabela admins antes de emitir cookies. Criar contas individuais em Supabase Auth, confirmar endereços de e-mail e conceder papel apenas a usuários autorizados, por SQL no painel. Não há senha padrão. O serviço exige `SUPABASE_SERVICE_ROLE_KEY` configurada no servidor (nunca no código ou browser). Após entrar, a aba Materiais abre primeiro: Novo material → salvar rascunho → anexar PDF → publicar → copiar link. Publicar exige ao menos um PDF anexado; o gateway continua desativado.
