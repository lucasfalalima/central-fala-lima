-- Fecha a função interna rls_auto_enable para a API (alerta do Security Advisor).
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
