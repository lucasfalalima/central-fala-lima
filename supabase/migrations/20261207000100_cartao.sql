-- Central Fala Lima — suporte a cartão de crédito nas contas recorrentes
-- meses_ate_vencimento = 1: a cobrança do mês vence na fatura do mês seguinte.

alter table public.recorrencias
  add column if not exists meses_ate_vencimento int not null default 0
  check (meses_ate_vencimento between 0 and 2);

create or replace function public.gerar_recorrencias() returns int
language plpgsql security invoker set search_path = public as $$
declare
  r record; m date; v date; ate date; dia int; n int := 0;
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
      v := (m + make_interval(months => r.meses_ate_vencimento))::date;
      dia := least(r.dia_vencimento, extract(day from (v + interval '1 month - 1 day'))::int);
      insert into lancamentos (tipo, descricao, valor, categoria_id, competencia, vencimento, forma, recorrencia_id, origem)
      values (r.tipo, r.descricao, r.valor, r.categoria_id, m, v + (dia - 1), r.forma, r.id, 'recorrente')
      on conflict (recorrencia_id, competencia) do nothing;
      if found then n := n + 1; end if;
      update recorrencias set gerado_ate = m where id = r.id;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return n;
end $$;

notify pgrst, 'reload schema';
