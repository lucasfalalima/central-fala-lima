// Central Fala Lima — sincroniza vendas e recebíveis da Pagar.me
import { createClient } from 'npm:@supabase/supabase-js@2';

const PG = 'https://api.pagar.me/core/v5';
const INICIO_PADRAO = '2026-09-25T03:00:00Z';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
const cent = (v: number | undefined | null) => Math.round(Number(v || 0)) / 100;

const RENOMEAR: Record<string, string> = { 'Acesso Vitalício': 'TAE - Acesso Vitalício' };
const nomeProduto = (d: string) => RENOMEAR[d.trim()] ?? d.trim();

async function pg(path: string, params: Record<string, string | number> = {}) {
  const key = Deno.env.get('PAGARME_SECRET_KEY');
  if (!key) throw new Error('PAGARME_SECRET_KEY ausente');
  const u = new URL(PG + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch(u, { headers: { Authorization: 'Basic ' + btoa(key + ':'), Accept: 'application/json' } });
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 1500)); continue; }
    const t = await r.text();
    if (!r.ok) throw new Error(`Pagar.me ${path} ${r.status}: ${t.slice(0, 200)}`);
    return JSON.parse(t);
  }
  throw new Error(`Pagar.me ${path}: limite de requisições`);
}

async function listarCobrancas(status: string, desde: string) {
  const out: any[] = [];
  const vistos = new Set<string>();
  for (let page = 1; page <= 200; page++) {
    const r = await pg('/charges', { status, created_since: desde, page, size: 30 });
    const d: any[] = r.data ?? [];
    let novos = 0;
    for (const c of d) if (!vistos.has(c.id)) { vistos.add(c.id); out.push(c); novos++; }
    if (!d.length || !novos || !r.paging?.next) break;
  }
  return out;
}

function categoriaPorProduto(txt: string, cats: Record<string, string>) {
  const t = txt.toLowerCase();
  if (/raio[- ]?x/.test(t)) return cats['Upsell Raio-X da Fala'];
  if (/\btae\b|treino de aumento|acesso vital/.test(t)) return cats['TAE'];
  if (/manual da comunica/.test(t)) return cats['Manual da Comunicação Profissional'] ?? cats['Outras receitas'];
  if (/intelig[eê]ncia expressiva|\bmie\b/.test(t)) return cats['Inteligência Expressiva'];
  if (/mentoria|\bmsc\b|super comunica/.test(t)) return cats['Mentoria Super Comunicação'];
  return cats['Outras receitas'];
}

// Itens do pedido (produto e valor de cada um), para separar TAE, bump e upsell
// Origem do pedido (metadados que o checkout manda: UTMs, oferta, página), para separar os funis
const metaDoPedido = (o: any) => ({ metadata: o.metadata ?? null, code: o.code ?? null, items: (o.items ?? []).map((i: any) => ({ code: i.code ?? null, description: i.description ?? null })) });
async function itensDoPedido(orderId?: string) {
  if (!orderId) return { produto: '', itens: null, meta: null };
  try {
    const o = await pg(`/orders/${orderId}`);
    const itens = (o.items ?? []).filter((i: any) => i.description).map((i: any) => ({ d: nomeProduto(i.description), v: cent(Number(i.amount || 0) * Number(i.quantity || 1)) }));
    return { produto: itens.map((i: any) => i.d).join(' + '), itens, meta: metaDoPedido(o) };
  } catch { return { produto: '', itens: null, meta: null }; }
}

async function taxasDaCobranca(chargeId: string) {
  const r = await pg('/payables', { charge_id: chargeId, size: 100 });
  const ps: any[] = (r.data ?? []).filter((p: any) => p.type === 'credit' || !p.type);
  let fee = 0, antecip = 0, parcelas = 1;
  for (const p of ps) {
    fee += Number(p.fee || 0) + Number(p.fraud_coverage_fee || 0);
    antecip += Number(p.anticipation_fee || 0);
    parcelas = Math.max(parcelas, Number(p.installment || 1));
  }
  return { taxa_gateway: cent(fee), taxa_antecipacao: cent(antecip), antecipacao_estimada: false, parcelas, achou: ps.length > 0 };
}

async function sincronizarRecebiveis(owner: string) {
  const agora = new Date(Date.now() - 3 * 3600000);
  const desde = `${agora.getUTCFullYear()}-${String(agora.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const linhas: any[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const params: Record<string, string | number> = { payment_date_since: desde, size: 1000 };
    if (cursor) params.forward_cursor = cursor;
    const r = await pg('/payables', params);
    for (const p of r.data ?? []) {
      linhas.push({
        owner_id: owner, payable_id: p.id, charge_id: p.charge_id ?? null, parcela: p.installment ?? null,
        data_pagamento: String(p.payment_date).slice(0, 10), valor: cent(p.amount),
        taxa: cent(Number(p.fee || 0) + Number(p.fraud_coverage_fee || 0)), taxa_antecipacao: cent(p.anticipation_fee),
        status: p.status ?? null, tipo: p.type ?? null, sincronizado_em: new Date().toISOString(),
      });
    }
    cursor = r.paging?.forward_cursor;
    if (!cursor || !(r.data ?? []).length) break;
  }
  await sb.from('recebiveis').delete().eq('owner_id', owner).gte('data_pagamento', desde);
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await sb.from('recebiveis').upsert(linhas.slice(i, i + 500), { onConflict: 'owner_id,payable_id' });
    if (error) throw new Error('recebíveis: ' + error.message);
  }
  return linhas.length;
}

Deno.serve(async (req) => {
  const inicio = Date.now();
  try {
    const { data: ok } = await sb.rpc('sync_token_ok', { t: req.headers.get('x-sync-token') ?? '' });
    if (!ok) return json({ erro: 'não autorizado' }, 401);
    const body = await req.json().catch(() => ({}));
    const limite = Number(body.limite ?? 150);
    const soEstornos = body.so_estornos === true;

    const { data: us } = await sb.auth.admin.listUsers();
    const owner = us?.users?.[0]?.id;
    if (!owner) throw new Error('usuário não encontrado');

    const { data: catRows } = await sb.from('categorias').select('id,nome').eq('owner_id', owner).eq('tipo', 'receita');
    const cats = Object.fromEntries((catRows ?? []).map((c) => [c.nome, c.id]));

    const sessenta = new Date(Date.now() - 60 * 86400000).toISOString();
    const desde = body.desde ?? (sessenta < INICIO_PADRAO ? INICIO_PADRAO : sessenta);

    const { data: existentes } = await sb.from('vendas').select('charge_id,status,antecipacao_estimada,cliente_nome,codigo,itens,sincronizado_em,data_reembolso,pedido_meta').eq('owner_id', owner);
    const mapa = new Map((existentes ?? []).map((v) => [v.charge_id, v]));

    const pagas = soEstornos ? [] : await listarCobrancas('paid', desde);
    let novas = 0, atualizadas = 0, pendentes = 0, estornos = 0, estornosNovos = 0, complementos = 0, itensBaixados = 0;
    const umDia = Date.now() - 86400000;

    for (const c of pagas) {
      const ja = mapa.get(c.id);
      const extra = { cliente_nome: c.customer?.name ?? null, cliente_email: c.customer?.email ?? null, codigo: c.code ?? c.order?.code ?? null };
      if (ja && ((!ja.cliente_nome && extra.cliente_nome) || (!ja.codigo && extra.codigo))) {
        await sb.from('vendas').update(extra).eq('owner_id', owner).eq('charge_id', c.id);
        complementos++;
      }
      if (ja && (!ja.itens || !ja.pedido_meta) && Date.now() - inicio < 90000) {
        const { produto, itens, meta } = await itensDoPedido(c.order?.id);
        if (itens) { await sb.from('vendas').update({ itens, produto, pedido_meta: meta, categoria_id: categoriaPorProduto(produto, cats) ?? null }).eq('owner_id', owner).eq('charge_id', c.id); itensBaixados++; }
      }
      const precisaTaxas = !ja || ja.antecipacao_estimada || (new Date(ja.sincronizado_em).getTime() < umDia);
      if (!precisaTaxas) continue;
      if (Date.now() - inicio > 90000 || novas + atualizadas >= limite) { pendentes++; continue; }
      const { achou, ...taxas } = await taxasDaCobranca(c.id);
      if (ja) {
        if (achou) await sb.from('vendas').update({ ...taxas, sincronizado_em: new Date().toISOString() }).eq('owner_id', owner).eq('charge_id', c.id);
        atualizadas++;
        continue;
      }
      const { produto, itens, meta } = await itensDoPedido(c.order?.id);
      const { error } = await sb.from('vendas').upsert({
        owner_id: owner, charge_id: c.id, order_id: c.order?.id ?? null,
        data_venda: c.paid_at ?? c.created_at, produto: produto || null, itens, pedido_meta: meta,
        categoria_id: categoriaPorProduto(produto, cats) ?? null,
        meio: c.payment_method, status: 'paid', valor_bruto: cent(c.paid_amount ?? c.amount),
        ...taxas, ...extra,
        parcelas: c.last_transaction?.installments ?? taxas.parcelas,
        sincronizado_em: new Date().toISOString(),
      }, { onConflict: 'owner_id,charge_id' });
      if (error) throw new Error('gravação: ' + error.message);
      novas++;
    }

    // Estornos e chargebacks: marca as vendas já gravadas e grava também as que foram
    // estornadas antes de a Central existir (só cobranças que chegaram a ser pagas;
    // Pix e boleto que expiraram sem pagamento também ficam "canceled" e são ignorados).
    const erros: string[] = [];
    for (const st of ['canceled', 'chargedback', 'refunded']) {
      if (Date.now() - inicio > 125000) break;
      let lista: any[] = [];
      try { lista = await listarCobrancas(st, desde); } catch (e) { erros.push(`${st}: ${String((e as Error).message).slice(0, 80)}`); continue; }
      for (const c of lista) {
        if (Date.now() - inicio > 130000) break;
        const ja = mapa.get(c.id);
        const foiPaga = !!c.paid_at || Number(c.paid_amount || 0) > 0;
        if (!ja && !foiPaga) continue;
        const novo = st === 'chargedback' ? 'chargedback' : 'refunded';
        const quando = c.canceled_at ?? c.updated_at ?? null;
        if (ja) {
          if (ja.status !== novo || !ja.data_reembolso) {
            await sb.from('vendas').update({ status: novo, data_reembolso: quando, sincronizado_em: new Date().toISOString() }).eq('owner_id', owner).eq('charge_id', c.id);
            estornos++;
          }
          continue;
        }
        const { produto, itens } = await itensDoPedido(c.order?.id);
        const { error } = await sb.from('vendas').upsert({
          owner_id: owner, charge_id: c.id, order_id: c.order?.id ?? null,
          data_venda: c.paid_at ?? c.created_at, data_reembolso: quando, produto: produto || null, itens,
          categoria_id: categoriaPorProduto(produto, cats) ?? null,
          meio: c.payment_method, status: novo, valor_bruto: cent(c.paid_amount || c.amount),
          taxa_gateway: 0, taxa_antecipacao: 0, antecipacao_estimada: false,
          cliente_nome: c.customer?.name ?? null, cliente_email: c.customer?.email ?? null, codigo: c.code ?? c.order?.code ?? null,
          parcelas: c.last_transaction?.installments ?? 1,
          sincronizado_em: new Date().toISOString(),
        }, { onConflict: 'owner_id,charge_id' });
        if (error) throw new Error('gravação de estorno: ' + error.message);
        estornosNovos++;
      }
    }

    let recebiveis = -1;
    if (!soEstornos && Date.now() - inicio < 135000) recebiveis = await sincronizarRecebiveis(owner);

    return json({ ok: true, desde, cobrancas_pagas: pagas.length, novas, atualizadas, complementos, itensBaixados, pendentes, estornos, estornosNovos, erros, recebiveis, segundos: Math.round((Date.now() - inicio) / 1000) });
  } catch (e) {
    return json({ erro: String((e as Error).message ?? e) }, 500);
  }
});
