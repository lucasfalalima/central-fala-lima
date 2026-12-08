-- 1) Rateio de despesas anuais na competência (ex.: assinatura anual dividida em 12 meses)
alter table public.lancamentos add column if not exists rateio_meses smallint
  check (rateio_meses is null or rateio_meses between 2 and 36);
comment on column public.lancamentos.rateio_meses is
  'Quantos meses a despesa cobre. Na competência, o valor é dividido igualmente a partir do mês de competência. O caixa não muda.';

-- 2) Verificação em duas etapas obrigatória no banco para quem já ativou:
--    com um fator TOTP verificado, só sessões aal2 leem ou escrevem os dados.
--    A checagem fica numa função security definer porque o papel authenticated não lê auth.mfa_factors.
create or replace function public.exige_aal2_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.exige_aal2_ok() from public, anon;
grant execute on function public.exige_aal2_ok() to authenticated;
do $$
declare t text;
begin
  foreach t in array array['categorias','recorrencias','lancamentos','contas','vendas','recebiveis','gastos_ads','ads_diario','notas'] loop
    execute format('drop policy if exists exige_2fa on public.%I', t);
    execute format('create policy exige_2fa on public.%I as restrictive to authenticated using ((select public.exige_aal2_ok())) with check ((select public.exige_aal2_ok()))', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
