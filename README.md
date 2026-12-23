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
