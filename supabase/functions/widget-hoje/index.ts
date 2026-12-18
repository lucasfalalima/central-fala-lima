// Central Fala Lima — números do dia para o widget do iPhone (só leitura, só totais do dia)
// Vendas: pedidos pagos hoje, direto da Pagar.me (ao vivo). Investimento: gasto do Meta de hoje (coleta do Make).
// ROAS: faturamento até o horário da última coleta do Meta ÷ investimento, para comparar a mesma janela.
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'max-age=60' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: cors });

const hojeBR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const ehComplemento = (d: string) => /acesso vital|raio[- ]?x/i.test(d); // bump ou upsell

async function pedidosPagosHoje(dia: string) {
  const key = Deno.env.get('PAGARME_SECRET_KEY');
  if (!key) throw new Error('sem chave');
  const desde = `${dia}T03:00:00Z`;
  const out: any[] = [];
  for (let page = 1; page <= 10; page++) {
    const u = new URL('https://api.pagar.me/core/v5/orders');
    u.searchParams.set('status', 'paid'); u.searchParams.set('created_since', desde);
    u.searchParams.set('page', String(page)); u.searchParams.set('size', '30');
    const r = await fetch(u, { headers: { Authorization: 'Basic ' + btoa(key + ':'), Accept: 'application/json' } });
    if (!r.ok) throw new Error('pagarme ' + r.status);
    const d = await r.json();
    out.push(...(d.data ?? []));
    if (!d.data?.length || !d.paging?.next) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return json({});
  try {
    const dia = hojeBR();
    const [pedidos, gastos] = await Promise.all([
      pedidosPagosHoje(dia),
      sb.from('gastos_ads').select('gasto,atualizado_em').eq('data', dia),
    ]);
    // Venda = pedido com produto principal (bump ou upsell cobrado à parte soma ao valor, não conta como venda nova)
    let vendas = 0, faturamento = 0;
    const porHora: { t: number; v: number }[] = [];
    for (const o of pedidos) {
      const itens: string[] = (o.items ?? []).map((i: any) => String(i.description ?? ''));
      const valor = Number(o.charges?.[0]?.paid_amount ?? o.amount ?? 0) / 100;
      const pago = Date.parse(o.charges?.[0]?.paid_at ?? o.updated_at ?? o.created_at);
      faturamento += valor;
      porHora.push({ t: pago, v: valor });
      if (!itens.length || !itens.every(ehComplemento)) vendas++;
    }
    const linhas = gastos.data ?? [];
    const investimento = linhas.reduce((t, g) => t + Number(g.gasto || 0), 0);
    const investAte = linhas.length ? Math.max(...linhas.map((g) => Date.parse(g.atualizado_em))) : null;
    const fatAte = investAte ? porHora.filter((p) => p.t <= investAte).reduce((t, p) => t + p.v, 0) : 0;
    const roas = investimento > 0 ? fatAte / investimento : null;
    return json({
      at: new Date().toISOString(), dia,
      vendas, faturamento: Math.round(faturamento * 100) / 100,
      investimento: Math.round(investimento * 100) / 100,
      investAte: investAte ? new Date(investAte).toISOString() : null,
      roas: roas === null ? null : Math.round(roas * 100) / 100,
    });
  } catch (e) {
    return json({ erro: String((e as Error).message ?? e) }, 500);
  }
});
