-- Central Fala Lima — Módulo Financeiro
-- Cole este arquivo inteiro no Supabase > SQL Editor e clique em Run.

-- ============ TABELAS ============

create table if not exists public.categorias (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome        text not null,
  tipo        text not null check (tipo in ('despesa','receita')),
  natureza    text not null default 'variavel' check (natureza in ('fixa','variavel')),
  deducao     boolean not null default false,  -- reembolsos/chargebacks: abatem da receita
  ativo       boolean not null default true,
  ordem       int not null default 0,
  created_at  timestamptz not null default now(),
  unique (owner_id, tipo, nome)
);

create table if not exists public.recorrencias (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo            text not null check (tipo in ('despesa','receita')),
  descricao       text not null,
  valor           numeric(12,2) not null check (valor >= 0),
  categoria_id    uuid not null references public.categorias(id) on delete restrict,
  dia_vencimento  int not null check (dia_vencimento between 1 and 31),
  inicio          date not null,          -- primeiro dia do mês inicial
  fim             date,                   -- primeiro dia do último mês (null = sem fim)
  forma           text,
  ativo           boolean not null default true,
  gerado_ate      date,                   -- último mês já lançado automaticamente
  created_at      timestamptz not null default now()
);

create table if not exists public.lancamentos (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo            text not null check (tipo in ('despesa','receita')),
  descricao       text not null,
  valor           numeric(12,2) not null check (valor >= 0),
  categoria_id    uuid references public.categorias(id) on delete restrict,
  competencia     date not null,          -- primeiro dia do mês a que pertence
  vencimento      date not null,
  pagamento       date,                   -- null = pendente
  forma           text,
  observacao      text,
  recorrencia_id  uuid references public.recorrencias(id) on delete set null,
  origem          text not null default 'manual',  -- manual | recorrente | make
  ref_externa     text,                   -- id da venda (OnProfit) para evitar duplicidade
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (recorrencia_id, competencia),
  unique (owner_id, ref_externa)
);

create index if not exists lanc_owner_comp  on public.lancamentos (owner_id, competencia);
create index if not exists lanc_owner_venc  on public.lancamentos (owner_id, vencimento);
create index if not exists lanc_owner_pag   on public.lancamentos (owner_id, pagamento);

create or replace function public.tocar_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists lanc_updated on public.lancamentos;
create trigger lanc_updated before update on public.lancamentos
for each row execute function public.tocar_updated_at();

-- ============ SEGURANÇA (RLS) ============
-- Cada linha só é visível e editável pelo próprio dono.

alter table public.categorias   enable row level security;
alter table public.recorrencias enable row level security;
alter table public.lancamentos  enable row level security;

drop policy if exists dono on public.categorias;
create policy dono on public.categorias for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists dono on public.recorrencias;
create policy dono on public.recorrencias for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists dono on public.lancamentos;
create policy dono on public.lancamentos for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Visitantes não logados (anon) não têm acesso a nada.
revoke all on public.categorias, public.recorrencias, public.lancamentos from anon;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.categorias, public.recorrencias, public.lancamentos to authenticated, service_role;

-- ============ FUNÇÕES ============

-- Cria as categorias iniciais no primeiro acesso.
create or replace function public.semear_categorias() returns void
language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if exists (select 1 from categorias where owner_id = auth.uid()) then return; end if;
  insert into categorias (nome, tipo, natureza, deducao, ordem) values
    ('Tráfego pago',               'despesa', 'variavel', false,  1),
    ('Ferramentas e softwares',    'despesa', 'fixa',     false,  2),
    ('Taxas de venda',             'despesa', 'variavel', false,  3),
    ('Impostos',                   'despesa', 'variavel', false,  4),
    ('Contabilidade e jurídico',   'despesa', 'fixa',     false,  5),
    ('Freelancers e prestadores',  'despesa', 'variavel', false,  6),
    ('Produção de conteúdo',       'despesa', 'variavel', false,  7),
    ('Pró-labore e retiradas',     'despesa', 'fixa',     false,  8),
    ('Estrutura',                  'despesa', 'fixa',     false,  9),
    ('Capacitação',                'despesa', 'variavel', false, 10),
    ('Tarifas bancárias',          'despesa', 'variavel', false, 11),
    ('Reembolsos e chargebacks',   'despesa', 'variavel', true,  12),
    ('TAE',                        'receita', 'variavel', false,  1),
    ('Upsell Raio-X da Fala',      'receita', 'variavel', false,  2),
    ('Inteligência Expressiva',    'receita', 'variavel', false,  3),
    ('Mentoria Super Comunicação', 'receita', 'variavel', false,  4),
    ('Outras receitas',            'receita', 'variavel', false,  5);
end $$;

-- Lança as contas recorrentes (fixas) até o mês seguinte ao atual.
-- Cada mês é lançado uma única vez: se você editar ou apagar, não volta.
create or replace function public.gerar_recorrencias() returns int
language plpgsql security invoker set search_path = public as $$
declare
  r record; m date; ate date; dia int; n int := 0;
begin
  if auth.uid() is null then return 0; end if;
  ate := (date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date) + interval '1 month')::date;
  for r in select * from recorrencias where ativo and owner_id = auth.uid() loop
    if r.gerado_ate is null then
      m := date_trunc('month', r.inicio)::date;
    else
      m := (r.gerado_ate + interval '1 month')::date;
    end if;
    while m <= ate and (r.fim is null or m <= r.fim) loop
      dia := least(r.dia_vencimento, extract(day from (m + interval '1 month - 1 day'))::int);
      insert into lancamentos (tipo, descricao, valor, categoria_id, competencia, vencimento, forma, recorrencia_id, origem)
      values (r.tipo, r.descricao, r.valor, r.categoria_id, m, m + (dia - 1), r.forma, r.id, 'recorrente')
      on conflict (recorrencia_id, competencia) do nothing;
      if found then n := n + 1; end if;
      update recorrencias set gerado_ate = m where id = r.id;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return n;
end $$;

revoke execute on function public.semear_categorias()  from public, anon;
revoke execute on function public.gerar_recorrencias() from public, anon;
grant  execute on function public.semear_categorias()  to authenticated;
grant  execute on function public.gerar_recorrencias() to authenticated;

-- Atualiza o cache da API para enxergar as tabelas novas.
notify pgrst, 'reload schema';
