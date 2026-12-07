# Central Fala Lima

Painel de gestão da empresa: financeiro (fase 1) e funil (fase 2).

- **Front-end:** HTML + JS puro, sem build. Hospedado na Vercel.
- **Banco e login:** Supabase (Postgres com RLS: cada linha só é acessível pelo dono).
- **Banco de dados:** `supabase/migrations/` — cole no SQL Editor do Supabase.

## Módulos
- Visão geral (regime de caixa e competência, últimos 12 meses, peso por categoria)
- Lançamentos (receitas e despesas, filtros, marcar como pago)
- A pagar / A receber
- Recorrentes (contas fixas lançadas sozinhas todo mês)
- Projeção de custos (6 meses)
- Categorias
- Funil — fase 2

## Segurança
- `config.js` contém só a **publishable key** (pública por natureza). A secret key nunca entra no código.
- Cadastro público desligado no Supabase; só usuários criados no painel entram.
