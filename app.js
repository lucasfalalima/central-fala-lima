import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, DIA_FATURA_CARTAO } from './config.js';
const CARTAO = 'Cartão de crédito';
const DIA_FATURA = DIA_FATURA_CARTAO || 5;

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

/* =========================================================
   Utilidades de data (tudo em strings 'AAAA-MM-DD', fuso local)
   ========================================================= */
const pad = (n) => String(n).padStart(2, '0');
const vencFatura = (mesComp) => `${somaMes(mesComp, 1)}-${String(DIA_FATURA).padStart(2, '0')}`;
const hojeStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mesDe = (s) => s.slice(0, 7);                         // 'AAAA-MM'
const inicioMes = (m) => `${m}-01`;
const somaMes = (m, n) => {
  const [a, mm] = m.split('-').map(Number);
  const d = new Date(a, mm - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const somaDias = (s, n) => {
  const [a, m, d] = s.split('-').map(Number);
  const x = new Date(a, m - 1, d + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (m) => { const [a, mm] = m.split('-').map(Number); return `${MESES[mm - 1]} ${a}`; };
const nomeMesC = (m) => { const [a, mm] = m.split('-').map(Number); return `${MESES_C[mm - 1]}/${String(a).slice(2)}`; };
const dataBR = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '—');
const dataBRc = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');

/* ---------- Números ---------- */
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = (v) => brl.format(v || 0);
const Rk = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `R$ ${(v / 1e6).toFixed(1).replace('.', ',')} mi`;
  if (a >= 1e3) return `R$ ${(v / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.', ',')} mil`;
  return `R$ ${Math.round(v)}`;
};
const pct = (v) => (isFinite(v) ? `${(v * 100).toFixed(1).replace('.', ',')}%` : '—');
const paraNumero = (txt) => {
  let s = String(txt || '').trim().replace(/[R$\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};
const valorInput = (v) => (v == null ? '' : Number(v).toFixed(2).replace('.', ','));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* =========================================================
   Estado
   ========================================================= */
const S = {
  user: null,
  cats: [], lanc: [], recs: [], contas: [], vendas: [], recebiveis: [], gastos: [], notas: [], ads: [], vsl: [],
  periodo: 'mes',
  view: 'geral',
  mes: mesDe(hojeStr()),
  regime: localStorage.getItem('regime') || 'competencia',
  filtro: { tipo: 'todos', status: 'todos', cat: '', q: '' },
  pagarAba: 'despesa',
  buscaVenda: '',
  mostrarTabela: false,
};
const catById = () => Object.fromEntries(S.cats.map((c) => [c.id, c]));

/* =========================================================
   Ícones
   ========================================================= */
const ic = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = {
  geral: ic('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  lanc: ic('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  ads: ic('<path d="M3 11l18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'),
  fin: ic('<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20M6 15h4"/>'),
  vendas: ic('<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'),
  pagar: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  rec: ic('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>'),
  proj: ic('<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>'),
  cats: ic('<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  funil: ic('<path d="M3 4h18l-7 9v6l-4 2v-8z"/>'),
  sim: ic('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
};
const VIEWS = [
  { id: 'geral', nome: 'Visão geral', icon: 'geral' },
  { id: 'fin', nome: 'Financeiro', icon: 'fin' },
  { id: 'vendas', nome: 'Vendas', icon: 'vendas' },
  { id: 'ads', nome: 'Campanhas', icon: 'ads' },
  { id: 'funil', nome: 'Funil', icon: 'funil' },
  { id: 'sim', nome: 'Simulador', icon: 'sim' },
  { id: 'lanc', nome: 'Lançamentos', icon: 'lanc' },
  { id: 'pagar', nome: 'A Pagar/Receber', icon: 'pagar' },
  { id: 'rec', nome: 'Recorrentes', icon: 'rec' },
  { id: 'proj', nome: 'Projeção', icon: 'proj' },
  { id: 'cats', nome: 'Categorias', icon: 'cats' },
];

/* =========================================================
   Toast e tooltip
   ========================================================= */
let toastT;
function toast(msg, erro = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast on${erro ? ' erro' : ''}`;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.className = 'toast'), erro ? 5000 : 2600);
}
const tip = document.getElementById('tip');
function mostrarTip(html, ev) {
  tip.innerHTML = html;
  tip.classList.add('on');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY - h - 10;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y < 8) y = ev.clientY + 16;
  tip.style.left = `${x}px`; tip.style.top = `${y}px`;
}
const esconderTip = () => tip.classList.remove('on');

/* =========================================================
   Dados
   ========================================================= */
async function buscarTudo(tabela, ordem, cols = '*') {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from(tabela).select(cols).order(ordem).range(i, i + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
async function carregar() {
  document.getElementById('view').innerHTML = '<div class="carregando">Carregando…</div>';
  try {
    await sb.rpc('semear_categorias');
    await sb.rpc('gerar_recorrencias');
    const [cats, lanc, recs, contas, vendas, recebiveis, gastos, notas, ads, vsl, ck] = await Promise.all([
      buscarTudo('categorias', 'ordem'),
      buscarTudo('lancamentos', 'vencimento'),
      buscarTudo('recorrencias', 'descricao'),
      buscarTudo('contas', 'nome'),
      buscarTudo('vendas', 'data_venda'),
      buscarTudo('recebiveis', 'data_pagamento'),
      buscarTudo('gastos_ads', 'data'),
      buscarTudo('notas', 'emissao'),
      buscarTudo('ads_diario', 'data'),
      buscarTudo('vsl_diario', 'data', 'data,lead,views,plays,minuto1,engajamento,pitch,cliques,conversoes,receita,curva,atualizado_em,dur:raw->video_duration,pt:raw->pitch_time').catch((e) => { console.warn('vsl_diario', e); return []; }),
      buscarTudo('checkout_eventos', 'data_evento', 'onprofit_id,data_evento,objeto,status,item_type,produto,produto_id,valor,metodo,motivo_recusa,cliente_email,utm_campaign,utm_medium,utm_content,funil,origem').catch((e) => { console.warn('checkout_eventos', e); return []; }),
    ]);
    Object.assign(S, { cats, lanc, recs, contas, vendas, recebiveis, gastos, notas, ads, vsl, ck });
    render();
  } catch (e) {
    console.error(e);
    renderNav();
    document.getElementById('mes-label').textContent = nomeMes(S.mes);
    document.getElementById('view').innerHTML = `<div class="card vazio">Não foi possível carregar os dados.<br><small>${esc(e.message || e)}</small></div>`;
  }
}
async function recarregarLanc() {
  S.lanc = await buscarTudo('lancamentos', 'vencimento');
  render();
}

/* =========================================================
   Cálculos
   ========================================================= */
// Em qual mês o lançamento conta, conforme o regime
function mesNoRegime(l, regime = S.regime) {
  if (regime === 'caixa') return l.pagamento ? mesDe(l.pagamento) : null;
  return mesDe(l.competencia);
}
// ---------- Vendas, impostos e repasses ----------
const ALIQ = { pis: 0.0065, cofins: 0.03, irpj: 0.048, csll: 0.0288 };
const ALIQ_TOTAL = ALIQ.pis + ALIQ.cofins + ALIQ.irpj + ALIQ.csll; // 11,33%
const mesVenda = (v) => mesDe(diaLocal(v.data_venda));
const vendasDoMes = (m) => S.vendas.filter((v) => v.status === 'paid' && mesVenda(v) === m);
// Desempenho e resultado fecham até ontem: o dia de hoje só entra depois da meia-noite
const ontemStr = () => somaDias(hojeStr(), -1);
// ---------- Período global (Visão geral, Vendas, Campanhas, Funil; Financeiro e Lançamentos só por mês) ----------
const PERIODOS = { mes: 'Este mês até ontem', ontem: 'Ontem', '7d': 'Últimos 7 dias', mespassado: 'Mês passado', tudo: 'Todo o tempo', hoje: 'Hoje' };
const PER_VIEW = { geral: ['mes', 'ontem', '7d', 'mespassado', 'tudo'], vendas: ['mes', 'hoje', 'ontem', '7d', 'mespassado', 'tudo'], ads: ['mes', 'hoje', 'ontem', '7d', 'mespassado', 'tudo'], funil: ['mes', 'ontem', '7d', 'mespassado'], fin: ['mes', 'mespassado'], lanc: ['mes', 'mespassado'] };
const ehPerDias = () => ['ontem', '7d', 'hoje', 'tudo'].includes(S.periodo);
function setPeriodo(k) {
  S.periodo = k;
  const atual = mesDe(hojeStr());
  if (k === 'mes') S.mes = atual;
  if (k === 'mespassado') S.mes = somaMes(atual, -1);
}
function periodoAtual() {
  const hoje = hojeStr(), ontem = ontemStr();
  if (S.periodo === 'ontem') return { tipo: 'dias', ini: ontem, fim: ontem, rot: `ontem, ${dataBRc(ontem)}`, curto: 'Ontem' };
  if (S.periodo === '7d') return { tipo: 'dias', ini: somaDias(ontem, -6), fim: ontem, rot: `últimos 7 dias (${dataBRc(somaDias(ontem, -6))} a ${dataBRc(ontem)})`, curto: '7 dias' };
  if (S.periodo === 'hoje') return { tipo: 'dias', ini: hoje, fim: hoje, rot: 'hoje (parcial, ainda em andamento)', curto: 'Hoje' };
  if (S.periodo === 'tudo') {
    const ini = [...S.vendas.map((v) => diaLocal(v.data_venda)), ...S.gastos.map((g) => g.data), ...S.ads.map((a) => a.data)].sort()[0] || ontem;
    return { tipo: 'dias', ini, fim: ontem, rot: `todo o histórico (${dataBRc(ini)} a ${dataBRc(ontem)})`, curto: 'Todo o tempo', tudo: true };
  }
  const fim = fimMes(S.mes) < ontem ? fimMes(S.mes) : ontem;
  return { tipo: 'mes', mes: S.mes, ini: inicioMes(S.mes), fim, rot: fim < fimMes(S.mes) ? `${nomeMes(S.mes)} até ontem` : nomeMes(S.mes), curto: nomeMesC(S.mes) };
}
const diasEntre = (ini, fim) => { const out = []; for (let d = ini; d <= fim; d = somaDias(d, 1)) out.push(d); return out; };
const naJanela = (d, per) => d >= per.ini && d <= per.fim;
const vendasFechadas = (m) => vendasDoMes(m).filter((v) => diaLocal(v.data_venda) <= ontemStr());
const gastosFechados = (m) => S.gastos.filter((g) => g.data.slice(0, 7) === m && g.data <= ontemStr());
// Vendas do mês que foram estornadas ou contestadas depois (contam pelo mês da venda; já ficam fora do faturamento)
const reembolsosDoMes = (m) => S.vendas.filter((v) => v.status !== 'paid' && mesVenda(v) === m && diaLocal(v.data_venda) <= ontemStr());
const custoVenda = (v) => Number(v.taxa_gateway) + Number(v.taxa_antecipacao);
const impostoVenda = (v) => Number(v.valor_bruto) * ALIQ_TOTAL;
const catNome = (nome, tipo = 'despesa') => S.cats.find((c) => c.nome === nome && c.tipo === tipo)?.id;
// Lançamentos que não entram no regime de competência porque as vendas já representam o fato
// Só caixa: repasses, DARFs já calculados pelas vendas e o dinheiro de vendas manuais (a venda em si conta em Vendas)
const soCaixa = (l) => l.origem === 'repasse' || /^(darf|venda):/.test(l.ref_externa || '');
const FERIADOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
const ehUtil = (d) => { const [a, m, dd] = d.split('-').map(Number); const w = new Date(a, m - 1, dd).getDay(); return w !== 0 && w !== 6 && !FERIADOS.includes(d.slice(5)); };
const primeiroDiaUtil = (m) => { let d = inicioMes(m); while (!ehUtil(d)) d = somaDias(d, 1); return d; };
const ultimoDiaUtil = (m) => { let d = somaDias(inicioMes(somaMes(m, 1)), -1); while (!ehUtil(d)) d = somaDias(d, -1); return d; };
const diaUtilAte = (d) => { while (!ehUtil(d)) d = somaDias(d, -1); return d; };
const temRef = (ref) => S.lanc.some((l) => l.ref_externa === ref);

// ---------- Despesas anuais divididas na competência ----------
const INICIO_CENTRAL = '2026-12'; // primeiro mês com as despesas lançadas na Central
// Partes de um lançamento na competência. Uma anual (rateio_meses = 12) vira 12 parcelas a partir do mês da cobrança.
// Antes da primeira renovação lançada, o ciclo em curso (pago antes da Central existir) é estimado com o mesmo valor.
function partesComp(l) {
  const m0 = mesDe(l.competencia), n = Number(l.rateio_meses) || 0;
  if (n < 2 || l.tipo !== 'despesa') return [{ m: m0, v: Number(l.valor) }];
  const v = Number(l.valor) / n, out = [];
  for (let k = 0; k < n; k++) out.push({ m: somaMes(m0, k), v });
  const temAnterior = S.lanc.some((x) => x !== l && x.rateio_meses && x.descricao === l.descricao && x.competencia < l.competencia);
  if (!temAnterior) for (let k = 1; k <= n; k++) { const m = somaMes(m0, -k); if (m < INICIO_CENTRAL) break; out.push({ m, v, estimado: true }); }
  return out;
}
const valorComp = (l, mes) => partesComp(l).reduce((t, p) => t + (p.m === mes ? p.v : 0), 0);
// Anuais que pesam no mês (para a lista no Financeiro)
const anuaisDoMes = (mes) => S.lanc.filter((l) => l.rateio_meses > 1 && l.tipo === 'despesa')
  .map((l) => ({ l, v: valorComp(l, mes), est: partesComp(l).some((p) => p.m === mes && p.estimado) })).filter((x) => x.v > 0);

// Itens previstos calculados a partir das vendas (somem quando o valor real é registrado)
function previstos() {
  const hoje = hojeStr();
  const out = [];
  const meses = [...new Set(S.vendas.filter((v) => v.status === 'paid').map(mesVenda))].sort();
  const cImp = catNome('Impostos');
  for (const m of meses) {
    const vs = vendasDoMes(m);
    const bruto = vs.reduce((t, v) => t + Number(v.valor_bruto), 0);
    const m1 = somaMes(m, 1);
    const add = (o) => { if (o.vencimento >= hoje && !temRef(o.ref_externa) && o.valor > 0) out.push({ ...o, id: `v:${o.ref_externa}`, virtual: true, pagamento: null }); };
    add({ tipo: 'despesa', descricao: `PIS ${nomeMesC(m)} (calculado)`, valor: bruto * ALIQ.pis, vencimento: diaUtilAte(`${m1}-25`), competencia: inicioMes(m), categoria_id: cImp, ref_externa: `darf:pis:${m}`, forma: 'DARF' });
    add({ tipo: 'despesa', descricao: `COFINS ${nomeMesC(m)} (calculado)`, valor: bruto * ALIQ.cofins, vencimento: diaUtilAte(`${m1}-25`), competencia: inicioMes(m), categoria_id: cImp, ref_externa: `darf:cofins:${m}`, forma: 'DARF' });
  }
  // Repasse automático do 1º dia útil: tudo que a Pagar.me libera no mês anterior (calendário real de recebíveis)
  const porMes = {};
  for (const r of S.recebiveis) { const m = r.data_pagamento.slice(0, 7); porMes[m] = (porMes[m] || 0) + Number(r.valor) - Number(r.taxa) - Number(r.taxa_antecipacao); }
  for (const [m, liq] of Object.entries(porMes)) {
    const ref = `repasse:${m}`, venc = primeiroDiaUtil(somaMes(m, 1));
    if (venc >= hoje && !temRef(ref) && liq > 0) out.push({ id: `v:${ref}`, virtual: true, tipo: 'receita', descricao: `Repasse Pagar.me (liberado em ${nomeMesC(m)})`, valor: liq, vencimento: venc, competencia: inicioMes(m), categoria_id: null, ref_externa: ref, origem: 'repasse', forma: 'Transferência', pagamento: null });
  }
  // IRPJ e CSLL por trimestre
  const tris = {};
  for (const m of meses) { const [a, mm] = m.split('-').map(Number); const q = Math.ceil(mm / 3); (tris[`${a}-T${q}`] ||= { a, q, bruto: 0 }).bruto += vendasDoMes(m).reduce((t, v) => t + Number(v.valor_bruto), 0); }
  for (const [k, t] of Object.entries(tris)) {
    const fimTri = `${t.a}-${pad(t.q * 3)}`;
    const venc = ultimoDiaUtil(somaMes(fimTri, 1));
    for (const [imp, nome] of [['irpj', 'IRPJ'], ['csll', 'CSLL']]) {
      const ref = `darf:${imp}:${k}`;
      if (venc >= hojeStr() && !temRef(ref)) out.push({ id: `v:${ref}`, virtual: true, tipo: 'despesa', descricao: `${nome} ${t.q}º tri/${t.a} (calculado sobre as vendas)`, valor: t.bruto * ALIQ[imp], vencimento: venc, competencia: inicioMes(fimTri), categoria_id: cImp, ref_externa: ref, forma: 'DARF', pagamento: null });
    }
  }
  return out;
}

function resumo(mes, regime = S.regime) {
  const cb = catById();
  const r = { bruta: 0, deducoes: 0, despesas: 0, fixas: 0, variaveis: 0, porCat: {}, porCatRec: {}, taxasVenda: 0, impostosVenda: 0, nVendas: 0 };
  if (regime !== 'caixa') {
    const cTax = catNome('Taxas de venda'), cImp = catNome('Impostos');
    for (const v of vendasFechadas(mes)) {
      const b = Number(v.valor_bruto), tx = custoVenda(v), im = impostoVenda(v);
      r.bruta += b; r.nVendas++;
      r.porCatRec[v.categoria_id] = (r.porCatRec[v.categoria_id] || 0) + b;
      r.taxasVenda += tx; r.impostosVenda += im;
      r.despesas += tx + im; r.variaveis += tx + im;
      r.porCat[cTax] = (r.porCat[cTax] || 0) + tx;
      r.porCat[cImp] = (r.porCat[cImp] || 0) + im;
    }
  }
  for (const l of S.lanc) {
    let v;
    if (regime === 'caixa') { if (mesNoRegime(l, 'caixa') !== mes) continue; v = Number(l.valor); }
    else { if (soCaixa(l)) continue; v = valorComp(l, mes); if (!v) continue; }
    const c = cb[l.categoria_id];
    if (l.tipo === 'receita') {
      r.bruta += v;
      r.porCatRec[l.categoria_id] = (r.porCatRec[l.categoria_id] || 0) + v;
    } else if (c?.deducao) {
      r.deducoes += v;
    } else {
      r.despesas += v;
      if (c?.natureza === 'fixa' || l.recorrencia_id) r.fixas += v; else r.variaveis += v;
      r.porCat[l.categoria_id] = (r.porCat[l.categoria_id] || 0) + v;
    }
  }
  r.liquida = r.bruta - r.deducoes;
  r.resultado = r.liquida - r.despesas;
  r.margem = r.liquida > 0 ? r.resultado / r.liquida : NaN;
  return r;
}
// Saldo da conta = saldo conferido + tudo que foi pago/recebido depois da conferência
const diaLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
function saldoConta(c) {
  const dia = diaLocal(c.saldo_em), marco = new Date(c.saldo_em);
  let s = Number(c.saldo_inicial);
  for (const l of S.lanc) {
    if (!l.pagamento) continue;
    if (l.conta_id ? l.conta_id !== c.id : !c.padrao) continue;
    const depois = l.pagamento > dia || (l.pagamento === dia && l.updated_at && new Date(l.updated_at) > marco);
    if (depois) s += (l.tipo === 'receita' ? 1 : -1) * Number(l.valor);
  }
  return s;
}
const saldoTotal = () => S.contas.filter((c) => c.ativo).reduce((t, c) => t + saldoConta(c), 0);
function saldoPrevisto(ate) {
  let s = saldoTotal();
  for (const l of [...S.lanc, ...previstos()]) if (!l.pagamento && l.vencimento <= ate) s += (l.tipo === 'receita' ? 1 : -1) * Number(l.valor);
  return s;
}
const fimMes = (m) => somaDias(inicioMes(somaMes(m, 1)), -1);

function statusDe(l) {
  const hoje = hojeStr();
  if (l.pagamento) return { cls: 'ok', txt: `${l.tipo === 'receita' ? 'Recebido' : 'Pago'} ${dataBR(l.pagamento)}`, ic: '✓' };
  if (l.vencimento < hoje) return { cls: 'bad', txt: 'Vencido', ic: '!' };
  if (l.vencimento === hoje) return { cls: 'warn', txt: 'Vence hoje', ic: '•' };
  return { cls: 'neutro', txt: l.tipo === 'receita' ? 'A receber' : 'A pagar', ic: '○' };
}
function pendentes(tipo, comPrevistos = true) {
  const base = S.lanc.filter((l) => !l.pagamento && l.tipo === tipo);
  const prev = comPrevistos ? previstos().filter((l) => l.tipo === tipo) : [];
  return [...base, ...prev].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

/* =========================================================
   Render geral
   ========================================================= */
function renderNav() {
  const vencidas = pendentes('despesa', false).filter((l) => l.vencimento < hojeStr()).length;
  document.getElementById('nav').innerHTML = VIEWS.map((v) => `
    <button type="button" class="nav-item${S.view === v.id ? ' ativo' : ''}" data-view="${v.id}">
      ${ICON[v.icon]}<span>${v.nome}</span>
      ${v.tag ? `<span class="tag">${v.tag}</span>` : ''}
      ${v.id === 'pagar' && vencidas ? `<span class="badge" title="Contas vencidas">${vencidas}</span>` : ''}
    </button>`).join('');
}
// Barra vermelha fixa: contas a pagar vencidas ou que vencem nos próximos dias. Só some quando é dada a baixa.
const DIAS_ALERTA = 3;
function renderAlerta() {
  const box = document.getElementById('alerta-contas');
  if (!box) return;
  const hoje = hojeStr(), limite = somaDias(hoje, DIAS_ALERTA);
  const lista = pendentes('despesa', true).filter((l) => l.vencimento <= limite && Number(l.valor) > 0);
  // Itens do cartão viram uma linha só por fatura
  const itens = [], faturas = {};
  for (const l of lista) {
    if (!l.virtual && l.forma === CARTAO) { (faturas[l.vencimento] ||= []).push(l); continue; }
    itens.push({ chave: l.virtual ? `p:${l.id}` : `l:${l.id}`, nome: l.descricao, valor: Number(l.valor), venc: l.vencimento, virtual: !!l.virtual, l });
  }
  for (const [venc, ls] of Object.entries(faturas)) itens.push({ chave: `f:${venc}`, nome: `Fatura do cartão (${ls.length} ${ls.length === 1 ? 'item' : 'itens'})`, valor: ls.reduce((t, l) => t + Number(l.valor), 0), venc, ids: ls.map((l) => l.id) });
  itens.sort((a, b) => a.venc.localeCompare(b.venc));
  if (!itens.length) { box.className = 'hidden'; box.innerHTML = ''; return; }
  const quando = (d) => {
    const n = Math.round((new Date(d + 'T12:00') - new Date(hoje + 'T12:00')) / 864e5);
    if (n < 0) return `Vencida há ${-n} dia${n === -1 ? '' : 's'}`;
    if (n === 0) return 'Vence hoje';
    if (n === 1) return 'Vence amanhã';
    return `Vence ${dataBRc(d)}`;
  };
  const total = itens.reduce((t, i) => t + i.valor, 0);
  const vencidas = itens.filter((i) => i.venc < hoje).length;
  box.className = 'alerta-contas' + (S.alertaAberto ? ' ac-aberto' : '');
  box.innerHTML = `
    <div class="ac-tit">🔴 <b>${itens.length === 1 ? '1 conta' : `${itens.length} contas`} para pagar</b>${vencidas ? ` · <b>${vencidas} vencida${vencidas > 1 ? 's' : ''}</b>` : ''} · total ${R(total)}<a href="#pagar" class="ac-link">ver A Pagar/Receber →</a>
      <button type="button" class="ac-abrir">${S.alertaAberto ? 'Esconder contas ▴' : 'Ver contas e dar baixa ▾'}</button></div>
    <div class="ac-itens">${itens.map((i) => `
      <div class="ac-item${i.venc < hoje ? ' vencida' : ''}">
        <span class="ac-quando">${quando(i.venc)}</span>
        <span class="ac-nome">${esc(i.nome)}</span>
        <b class="num">${R(i.valor)}</b>
        <button type="button" class="ac-btn" data-ac="${esc(i.chave)}">${i.virtual ? 'Lançar pagamento' : '✓ Paguei'}</button>
      </div>`).join('')}</div>`;
  box.querySelector('.ac-abrir').onclick = () => { S.alertaAberto = !S.alertaAberto; renderAlerta(); };
  box.querySelectorAll('[data-ac]').forEach((b) => b.onclick = async () => {
    const it = itens.find((x) => x.chave === b.dataset.ac);
    if (!it) return;
    if (it.virtual) { modalLanc(null, 'despesa', { ...it.l, valor: Math.round(it.valor * 100) / 100, id: undefined, virtual: undefined }); return; }
    if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar pagamento hoje?'; setTimeout(() => { if (b.isConnected) { b.dataset.conf = ''; b.textContent = '✓ Paguei'; } }, 5000); return; }
    b.disabled = true;
    const ids = it.ids || [it.l.id];
    const { error } = await sb.from('lancamentos').update({ pagamento: hojeStr() }).in('id', ids);
    if (error) { b.disabled = false; return toast(`Erro: ${error.message}`, true); }
    for (const l of S.lanc) if (ids.includes(l.id)) l.pagamento = hojeStr();
    toast('Pagamento registrado ✓');
    render();
  });
}

function render() {
  esconderTip();
  renderNav();
  renderAlerta();
  const v = VIEWS.find((x) => x.id === S.view);
  document.getElementById('titulo').textContent = v.nome;
  document.getElementById('mes-label').textContent = nomeMes(S.mes);
  document.querySelectorAll('#regime button').forEach((b) => b.classList.toggle('ativo', b.dataset.regime === S.regime));
  const usaMes = ['geral', 'fin', 'lanc', 'vendas', 'ads', 'funil'].includes(S.view);
  const usaRegime = S.view === 'fin';
  const opcoes = PER_VIEW[S.view] || [];
  if (S.periodo !== 'outro' && !opcoes.includes(S.periodo) && ehPerDias()) setPeriodo('mes');
  const perBox = document.getElementById('periodo');
  perBox.classList.toggle('hidden', !opcoes.length);
  perBox.innerHTML = opcoes.map((k) => `<button type="button" data-per="${k}" class="${S.periodo === k ? 'ativo' : ''}">${k === 'mes' && (S.view === 'fin' || S.view === 'lanc') ? 'Este mês' : PERIODOS[k]}</button>`).join('');
  perBox.querySelectorAll('[data-per]').forEach((b) => b.onclick = () => { setPeriodo(b.dataset.per); render(); });
  document.getElementById('mes-nav').classList.toggle('hidden', !usaMes);
  document.getElementById('mes-nav').classList.toggle('invisivel', usaMes && ehPerDias() && opcoes.includes(S.periodo));
  document.getElementById('regime').classList.toggle('hidden', !usaRegime);
  const sub = {
    geral: 'Faturamento, investimento, vendas por produto e o resultado projetado do mês.',
    ads: 'Desempenho do Meta Ads por campanha e por anúncio.',
    funil: 'Do anúncio até a venda, passando por cada etapa da VSL (VTurb).',
    sim: 'Teste cenários antes de decidir: verba, custo por venda, bump, upsell e pró-labore.',
    fin: S.regime === 'caixa' ? 'Regime de caixa: o que de fato entrou e saiu no mês.' : 'Regime de competência: o que pertence ao mês, pago ou não.',
    lanc: 'Lançamentos com vencimento no mês.',
    vendas: 'Cada venda com o custo do gateway e dos impostos. Sincroniza com a Pagar.me 2x por dia.',
    pagar: 'Tudo que está em aberto, separado entre este mês, o próximo e mais adiante.',
    rec: 'Contas fixas lançadas automaticamente todo mês.',
    proj: 'Estimativa de custos para os próximos 6 meses.',
    cats: 'Organize despesas e receitas.',
  };
  document.getElementById('subtitulo').textContent = sub[S.view];
  const el = document.getElementById('view');
  ({ geral: viewPerformance, sim: viewSim, fin: viewGeral, vendas: viewVendas, ads: viewAds, funil: viewFunil, lanc: viewLanc, pagar: viewPagar, rec: viewRec, proj: viewProj, cats: viewCats })[S.view](el);
}

/* =========================================================
   VISÃO GERAL
   ========================================================= */
function viewGeral(el) {
  const r = resumo(S.mes);
  const ant = resumo(somaMes(S.mes, -1));
  const cb = catById();
  const delta = (a, b, maiorEhBom) => {
    if (!b) return '<span class="muted">sem base no mês anterior</span>';
    const d = (a - b) / Math.abs(b);
    const bom = maiorEhBom ? d >= 0 : d <= 0;
    return `<span class="delta ${bom ? 'bom' : 'ruim'}">${d >= 0 ? '▲' : '▼'} ${pct(Math.abs(d))}</span> <span class="muted">vs. mês anterior</span>`;
  };

  const hoje = hojeStr();
  const pend = pendentes('despesa');
  const venc = pend.filter((l) => l.vencimento < hoje);
  const sem = pend.filter((l) => l.vencimento >= hoje && l.vencimento <= somaDias(hoje, 7));
  const rec = pendentes('receita').filter((l) => l.vencimento <= somaDias(hoje, 7));
  const soma = (a) => a.reduce((s, l) => s + Number(l.valor), 0);

  const cats = Object.entries(r.porCat).map(([id, v]) => ({ nome: cb[id]?.nome || 'Sem categoria', v })).sort((a, b) => b.v - a.v);
  const maxCat = cats[0]?.v || 1;

  const mesHoje = mesDe(hoje);
  const f1 = fimMes(mesHoje), f2 = fimMes(somaMes(mesHoje, 1));
  const caixaHtml = S.contas.length ? `
    <div class="card caixa">
      <div class="card-head"><div><h2>Caixa</h2><p class="muted">${S.contas.filter((c) => c.ativo).map((c) => `${esc(c.nome)}: <b class="num">${R(saldoConta(c))}</b> · conferido em ${dataBRc(diaLocal(c.saldo_em))}`).join(' · ')}</p></div>
        <button type="button" class="btn btn-sm" id="ajustar-saldo">Ajustar saldo</button></div>
      <div class="caixa-grid">
        <div><span>Saldo hoje</span><b class="num">${R(saldoTotal())}</b></div>
        <div><span>Previsto em ${dataBR(f1)}</span><b class="num ${saldoPrevisto(f1) < 0 ? 'neg' : ''}">${R(saldoPrevisto(f1))}</b><small>depois das contas em aberto até o fim do mês</small></div>
        <div><span>Previsto em ${dataBR(f2)}</span><b class="num ${saldoPrevisto(f2) < 0 ? 'neg' : ''}">${R(saldoPrevisto(f2))}</b><small>sem contar receitas ainda não lançadas</small></div>
      </div>
    </div>` : '';

  el.innerHTML = `${blocoRegimes(S.mes)}${caixaHtml ? `<div class="mt">${caixaHtml}</div>` : ''}
    <div class="regime-aviso mt">Os números abaixo estão em <b>${S.regime === 'caixa' ? '💵 Caixa' : '📒 Competência'}</b>. Troque no seletor do topo da página.</div>
    <div class="grid kpis mt">
      <div class="card kpi"><div class="rotulo">Receita líquida</div><div class="valor">${R(r.liquida)}</div>
        <div class="det">${delta(r.liquida, ant.liquida, true)}</div>
        ${r.nVendas ? `<div class="det">${r.nVendas} vendas · bruto ${R(r.bruta)}</div>` : ''}
        ${r.deducoes ? `<div class="det">Reembolsos −${R(r.deducoes)}</div>` : ''}</div>
      <div class="card kpi"><div class="rotulo">Despesas</div><div class="valor">${R(r.despesas)}</div>
        <div class="det">${delta(r.despesas, ant.despesas, false)}</div>
        <div class="det">Fixas ${R(r.fixas)} · variáveis ${R(r.variaveis)}</div></div>
      <div class="card kpi"><div class="rotulo">Resultado</div><div class="valor ${r.resultado < 0 ? 'neg' : r.resultado > 0 ? 'pos' : ''}">${r.resultado < 0 ? '−' : ''}${R(Math.abs(r.resultado))}</div>
        <div class="det">${delta(r.resultado, ant.resultado, true)}</div></div>
      <div class="card kpi"><div class="rotulo">Margem</div><div class="valor">${pct(r.margem)}</div>
        <div class="det">Resultado ÷ receita líquida</div>
        <div class="det">Mês anterior: ${pct(ant.margem)}</div></div>
    </div>

    <div class="card mt">
      <div class="card-head"><div><h2>Contas em aberto</h2><p class="muted">Situação de hoje, independente do mês selecionado</p></div></div>
      <div class="alertas">
        <button type="button" class="alerta ${venc.length ? 'bad' : ''}" data-ir="pagar"><span>${venc.length ? '! ' : ''}Vencidas</span><b>${R(soma(venc))}</b><small>${venc.length} conta(s)</small></button>
        <button type="button" class="alerta ${sem.length ? 'warn' : ''}" data-ir="pagar"><span>A pagar em 7 dias</span><b>${R(soma(sem))}</b><small>${sem.length} conta(s)</small></button>
        <button type="button" class="alerta" data-ir="pagar" data-aba="receita"><span>A receber em 7 dias</span><b>${R(soma(rec))}</b><small>${rec.length} lançamento(s)</small></button>
      </div>
    </div>

    <div class="grid cols-2 mt">
      <div class="card">
        <div class="card-head">
          <div><h2>Últimos 12 meses</h2><p class="muted">Receita líquida e despesas · ${S.regime === 'caixa' ? 'caixa' : 'competência'}</p></div>
          <div class="legend"><span><i style="background:var(--receita)"></i>Receita líquida</span><span><i style="background:var(--despesa)"></i>Despesas</span>
          <button type="button" class="btn btn-sm" id="tog-tab">${S.mostrarTabela ? 'Ver gráfico' : 'Ver tabela'}</button></div>
        </div>
        <div id="graf-12"></div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2>Despesas por categoria</h2><p class="muted">Peso de cada categoria no custo do mês</p></div></div>
        ${cats.length ? `<div class="barras">${cats.map((c) => `
          <div class="barra-linha"><span class="nome">${esc(c.nome)}</span><span class="vals num"><b>${pct(c.v / r.despesas)}</b>${R(c.v)}</span>
          <div class="trilho"><span style="width:${(c.v / maxCat) * 100}%"></span></div></div>`).join('')}</div>`
          : '<div class="vazio">Nenhuma despesa neste mês.</div>'}
      </div>
    </div>`;

  el.querySelectorAll('[data-ir]').forEach((b) => b.onclick = () => { S.pagarAba = b.dataset.aba || 'despesa'; irPara(b.dataset.ir); });
  const aj = el.querySelector('#ajustar-saldo'); if (aj) aj.onclick = modalSaldo;
  el.querySelectorAll('[data-lanc-anual]').forEach((tr) => tr.onclick = () => modalLanc(S.lanc.find((l) => l.id === tr.dataset.lancAnual)));
  el.querySelector('#tog-tab').onclick = () => { S.mostrarTabela = !S.mostrarTabela; render(); };

  const meses = Array.from({ length: 12 }, (_, i) => somaMes(S.mes, i - 11));
  const serie = meses.map((m) => { const x = resumo(m); return { m, rec: x.liquida, desp: x.despesas, res: x.resultado }; });
  const alvo = el.querySelector('#graf-12');
  if (S.mostrarTabela) {
    alvo.innerHTML = `<div class="tabela-wrap"><table class="num"><thead><tr><th>Mês</th><th class="r">Receita líq.</th><th class="r">Despesas</th><th class="r">Resultado</th></tr></thead>
      <tbody>${serie.map((s) => `<tr><td>${nomeMesC(s.m)}</td><td class="r">${R(s.rec)}</td><td class="r">${R(s.desp)}</td><td class="r">${R(s.res)}</td></tr>`).join('')}</tbody></table></div>`;
  } else {
    graficoBarras(alvo, serie);
  }
}

// Competência × Caixa lado a lado, com o que explica a diferença
function blocoRegimes(mes) {
  const rc = resumo(mes, 'competencia'), rx = resumo(mes, 'caixa');
  const cb = catById();
  const sinal = (v) => `${v < 0 ? '−' : ''}${R(Math.abs(v))}`;
  const cls = (v) => (v < 0 ? 'neg' : v > 0 ? 'pos' : '');
  const cTraf = catNome('Tráfego pago');
  const trafego = rc.porCat[cTraf] || 0;
  const anuais = anuaisDoMes(mes);
  const somaAnuais = anuais.reduce((t, a) => t + a.v, 0);
  const cartaoMes = S.lanc.filter((l) => l.tipo === 'despesa' && l.forma === CARTAO && mesDe(l.competencia) === mes && !l.rateio_meses).reduce((t, l) => t + Number(l.valor), 0);
  const vendasMes = rc.nVendas ? vendasFechadas(mes).reduce((t, v) => t + Number(v.valor_bruto), 0) : 0;
  const motivos = [];
  if (vendasMes) motivos.push(`<li><b>Vendas de ${nomeMesC(mes)} (${Rk(vendasMes)})</b> contam no resultado na data da venda, mas a Pagar.me só repassa para a Inter no 1º dia útil do mês seguinte.</li>`);
  if (cartaoMes) motivos.push(`<li><b>Despesas no cartão (${Rk(cartaoMes)})</b> pertencem a ${nomeMesC(mes)}, mas só saem da conta quando a fatura é paga, no dia ${DIA_FATURA} do mês seguinte.</li>`);
  if (somaAnuais) motivos.push(`<li><b>Assinaturas anuais (${R(somaAnuais)} por mês)</b> entram no resultado em 12 partes iguais, mas saem do caixa de uma vez, no mês da renovação.</li>`);
  const col = (icone, titulo, desc, linhas, total, rotTotal) => `
    <div class="regime-col">
      <div class="regime-tit"><span class="regime-ic">${icone}</span><div><b>${titulo}</b><small>${desc}</small></div></div>
      <table class="num regime-tab"><tbody>${linhas.map(([n, v, neg]) => `<tr><td>${n}</td><td class="r">${neg ? '−' : ''}${R(Math.abs(v))}</td></tr>`).join('')}
        <tr class="linha-total"><td>${rotTotal}</td><td class="r ${cls(total)}"><b>${sinal(total)}</b></td></tr></tbody></table>
    </div>`;
  return `<div class="card regimes">
    <div class="card-head"><div><h2>📒 Competência × 💵 Caixa · ${nomeMes(mes)}</h2><p class="muted">Duas formas de olhar o mesmo mês. As duas estão certas; respondem perguntas diferentes.</p></div></div>
    <div class="regime-grid">
      ${col('📒', 'Competência', 'A empresa deu lucro neste mês? Conta o que o mês gerou e consumiu, pago ou não.', [
        ['Vendas e receitas', rc.bruta], ...(rc.deducoes ? [['Reembolsos', rc.deducoes, true]] : []),
        ['Gateway e impostos das vendas', rc.taxasVenda + rc.impostosVenda, true],
        ['Anúncios (Meta Ads)', trafego, true],
        ['Custos fixos e operacionais', rc.despesas - rc.taxasVenda - rc.impostosVenda - trafego, true],
      ], rc.resultado, 'Resultado do mês')}
      ${col('💵', 'Caixa', 'Quanto dinheiro entrou e saiu da conta neste mês? Conta só o que foi pago ou recebido.', [
        ['Entradas na conta', rx.bruta], ...(rx.deducoes ? [['Reembolsos pagos', rx.deducoes, true]] : []),
        ['Saídas da conta', rx.despesas, true],
      ], rx.resultado, 'Sobra ou falta de dinheiro')}
    </div>
    ${motivos.length ? `<div class="regime-dif"><b>Por que os dois são diferentes</b><ul>${motivos.join('')}</ul></div>` : ''}
    ${anuais.length ? `<details class="regime-anuais"><summary>🗓️ Assinaturas anuais divididas neste mês · ${R(somaAnuais)}</summary>
      <div class="tabela-wrap"><table class="num"><thead><tr><th>Assinatura</th><th class="r">Valor anual</th><th>Próxima cobrança</th><th class="r">Parte do mês</th></tr></thead><tbody>
      ${anuais.sort((a, b) => b.v - a.v).map((a) => `<tr data-lanc-anual="${a.l.id}"><td>${esc(a.l.descricao)}${a.est ? ' <span class="muted">· ciclo atual estimado</span>' : ''}</td><td class="r">${R(a.l.valor)}</td><td>${nomeMesC(mesDe(a.l.competencia))}</td><td class="r">${R(a.v)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="nota">Até a próxima cobrança, o ciclo em curso (pago antes da Central existir) usa o mesmo valor como estimativa. Para marcar outra despesa como anual, abra o lançamento e marque "Despesa anual".</p></details>` : ''}
  </div>`;
}

function graficoBarras(alvo, serie, opts = {}) {
  const W = Math.max(300, Math.round(alvo.clientWidth || 720)), H = W < 500 ? 230 : 280, ml = 56, mr = 8, mt = 10, mb = 28;
  const cada = opts.cada ? (W < 500 ? opts.cada * 2 : opts.cada) : (W < 500 ? 2 : 1);
  const iw = W - ml - mr, ih = H - mt - mb;
  const acums = serie.map((d) => d.acum).filter((v) => isFinite(v));
  const max = Math.max(1, ...serie.flatMap((s) => [s.rec, s.desp]), ...acums);
  const min = Math.min(0, ...acums);
  const passo = escalaPasso(max - min);
  const topo = Math.ceil(max / passo) * passo, piso = min < 0 ? min * 1.15 : 0;
  const y = (v) => mt + ih - ((v - piso) / (topo - piso)) * ih;
  const bw = iw / serie.length;
  const barra = Math.min(16, (bw - 10) / 2);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${opts.aria || 'Receita líquida e despesas nos últimos 12 meses'}">`;
  for (let v = Math.ceil(piso / passo) * passo; v <= topo + 1e-6; v += passo) {
    s += `<line class="grid-line" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/>`;
    s += `<text x="${ml - 8}" y="${y(v) + 4}" text-anchor="end" class="num">${v < 0 ? '−' : ''}${Rk(Math.abs(v))}</text>`;
  }
  const rr = (x, top, w, h) => {
    if (h <= 0) return '';
    const r = Math.min(4, w / 2, h);
    const b = top + h;
    return `M${x},${b}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${b}Z`;
  };
  serie.forEach((d, i) => {
    const cx = ml + bw * i + bw / 2;
    const x1 = cx - barra - 1, x2 = cx + 1;
    s += `<path d="${rr(x1, y(d.rec), barra, y(0) - y(d.rec))}" fill="var(--receita)"/>`;
    s += `<path d="${rr(x2, y(d.desp), barra, y(0) - y(d.desp))}" fill="var(--despesa)"/>`;
    if (i % cada === (cada - 1) % cada || cada === 1) s += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${opts.rotulo ? opts.rotulo(d) : nomeMesC(d.m)}</text>`;
    s += `<rect class="hit" data-i="${i}" x="${ml + bw * i}" y="${mt}" width="${bw}" height="${ih}" rx="6"/>`;
  });
  s += `<line class="base" x1="${ml}" x2="${W - mr}" y1="${y(0)}" y2="${y(0)}"/>`;
  // Linha do resultado acumulado (mesma escala em R$)
  const pts = serie.map((d, i) => (isFinite(d.acum) ? [ml + bw * i + bw / 2, y(d.acum), d.acum] : null)).filter(Boolean);
  if (pts.length) {
    s += `<polyline class="linha-acum" points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`;
    s += pts.map((p) => `<circle class="ponto-acum${p[2] < 0 ? ' neg' : ''}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3"/>`).join('');
  }
  s += '</svg>';
  alvo.className = 'chart';
  alvo.innerHTML = s;
  alvo.querySelectorAll('.hit').forEach((h) => {
    const d = serie[+h.dataset.i];
    const html = opts.tip ? opts.tip(d) : `<div class="t">${nomeMes(d.m)}</div>
      <div class="r"><span><i style="background:var(--receita)"></i>Receita líquida</span><b class="num">${R(d.rec)}</b></div>
      <div class="r"><span><i style="background:var(--despesa)"></i>Despesas</span><b class="num">${R(d.desp)}</b></div>
      <div class="r" style="margin-top:4px;border-top:1px solid var(--line);padding-top:4px"><span>Resultado</span><b class="num">${R(d.res)}</b></div>`;
    h.onmousemove = (ev) => mostrarTip(html, ev);
    h.onmouseleave = esconderTip;
    if (!opts.semClique) h.onclick = () => { S.mes = d.m; render(); };
  });
}
function escalaPasso(max) {
  const bruto = max / 4;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

// Períodos e totais de mídia
const diasDoMes = (m) => { const out = []; for (let d = inicioMes(m); d <= fimMes(m); d = somaDias(d, 1)) out.push(d); return out; };
const fmtN = (n) => new Intl.NumberFormat('pt-BR').format(Math.round(n || 0));
const pctOuTraco = (a, b) => (b ? pct(a / b) : '—');
// Cada venda é quebrada nos itens do pedido (TAE, bump, upsell), com o valor pago rateado pelo preço de cada item
const classeItem = (d) => (/acesso vital/i.test(d) ? 'bump' : /raio[- ]?x/i.test(d) ? 'upsell' : /treino de aumento|\btae\b/i.test(d) ? 'tae' : 'outro');
function partesVenda(v) {
  const itens = Array.isArray(v.itens) && v.itens.length ? v.itens : (v.produto || '').split(' + ').map((d) => ({ d, v: 1 }));
  const soma = itens.reduce((t, i) => t + (Number(i.v) || 0), 0) || 1;
  return itens.map((i) => ({ tipo: classeItem(i.d || ''), nome: i.d, valor: Number(v.valor_bruto) * (Number(i.v) || 0) / soma }));
}
const ehTAE = (v) => partesVenda(v).some((p) => p.tipo === 'tae');
const temBump = (v) => partesVenda(v).some((p) => p.tipo === 'bump');
const temUpsell = (v) => partesVenda(v).some((p) => p.tipo === 'upsell');
const valorDe = (vs, tipo) => vs.reduce((t, v) => t + partesVenda(v).filter((p) => p.tipo === tipo).reduce((a, p) => a + p.valor, 0), 0);

// Projeção do mês: realizado até hoje + ritmo diário dos dias já passados
function projecaoMes(m) {
  const hoje = hojeStr();
  const total = diasDoMes(m).length;
  const corrente = mesDe(hoje) === m;
  const passados = corrente ? Number(hoje.slice(8, 10)) - 1 : (m < mesDe(hoje) ? total : 0); // dias completos
  const fator = passados ? total / passados : 0;
  const vs = vendasFechadas(m);
  const bruto = vs.reduce((t, v) => t + Number(v.valor_bruto), 0);
  const gateway = vs.reduce((t, v) => t + custoVenda(v), 0);
  const impostos = vs.reduce((t, v) => t + impostoVenda(v), 0);
  const custosVenda = gateway + impostos;
  const invest = gastosFechados(m).reduce((t, g) => t + Number(g.gasto), 0);
  // Custos fixos e operacionais: despesas do mês (competência), sem tráfego e sem impostos/taxas calculados das vendas
  const cb = catById();
  let fixos = 0;
  const fixosPorCat = {};
  for (const l of S.lanc) {
    if (l.tipo !== 'despesa' || soCaixa(l)) continue;
    const c = cb[l.categoria_id];
    if (c?.deducao || c?.nome === 'Tráfego pago') continue;
    const v = valorComp(l, m); if (!v) continue;
    fixos += v;
    fixosPorCat[c?.nome || 'Outros'] = (fixosPorCat[c?.nome || 'Outros'] || 0) + v;
  }
  const real = { bruto, gateway, impostos, custosVenda, invest, fixos, resultado: bruto - custosVenda - invest - fixos };
  const proj = corrente
    ? { bruto: bruto * fator, gateway: gateway * fator, impostos: impostos * fator, custosVenda: custosVenda * fator, invest: invest * fator, fixos, resultado: 0 }
    : { ...real };
  proj.resultado = proj.bruto - proj.custosVenda - proj.invest - proj.fixos;
  return { m, real, proj, passados, total, corrente, fixosPorCat };
}

/* =========================================================
   VISÃO GERAL — RESULTADO
   ========================================================= */
const ROAS_EMPATE = 1.3;
const ehBump = (v) => temBump(v) && !ehTAE(v);
function chipRoas(r) {
  if (!isFinite(r)) return '<span class="chip neutro">—</span>';
  const t = r.toFixed(2).replace('.', ',');
  if (r >= 2) return `<span class="chip ok">▲ ${t}</span>`;
  if (r >= ROAS_EMPATE) return `<span class="chip warn">● ${t}</span>`;
  return `<span class="chip bad">▼ ${t}</span>`;
}
// Quanto é preciso faturar no mês para pagar anúncios, gateway, impostos e custos fixos
function equilibrio(p, nVendas) {
  const c = p.real.bruto ? p.real.custosVenda / p.real.bruto : ALIQ_TOTAL + 0.03; // gateway + impostos por R$ vendido
  const roas = p.real.invest ? p.real.bruto / p.real.invest : NaN;
  const margem = 1 - c - (roas > 0 ? 1 / roas : 1);                                  // sobra de cada R$ 1 vendido
  const meta = margem > 0 ? p.real.fixos / margem : Infinity;
  const ticket = nVendas ? p.real.bruto / nVendas : NaN;
  const falta = Math.max(0, meta - p.real.bruto);
  const restantes = p.corrente ? p.total - p.passados : 0;                            // de hoje até o fim do mês
  const ritmo = p.passados ? p.real.bruto / p.passados : 0;
  const roasMin = p.proj.invest ? (p.proj.fixos / p.proj.invest + 1) / (1 - c) : NaN;
  const diaEmpate = ritmo && isFinite(meta) ? Math.ceil(meta / ritmo) : Infinity;
  return { c, roas, margem, meta, ticket, falta, restantes, ritmo, roasMin, diaEmpate };
}
const fmtRoas = (r) => (isFinite(r) ? r.toFixed(2).replace('.', ',') : '—');
// Margens do mês (até ontem): líquida (depois de tudo) e sem o pró-labore (antes das retiradas do sócio)
function margensMes(p) {
  const fr = p.corrente && p.total ? p.passados / p.total : 1;
  const lucro = p.real.bruto - p.real.custosVenda - p.real.invest - p.real.fixos * fr;
  const cPro = catNome('Pró-labore e retiradas');
  const pro = S.lanc.filter((l) => l.tipo === 'despesa' && l.categoria_id === cPro).reduce((t, l) => t + valorComp(l, p.m), 0) * fr;
  return { lucro, liquida: p.real.bruto ? lucro / p.real.bruto : NaN, semPro: p.real.bruto ? (lucro + pro) / p.real.bruto : NaN };
}
function blocoEquilibrio(p, nVendas) {
  if (!p.real.fixos) return '';
  const e = equilibrio(p, nVendas);
  const mg = margensMes(p);
  const titulo = '<h2>⚖️ Ponto de equilíbrio</h2>';
  if (!isFinite(e.meta)) return `<div class="card mt equilibrio"><div class="card-head"><div>${titulo}<p class="muted">Com o ROAS atual (${fmtRoas(e.roas)}), cada venda não paga nem o anúncio e as taxas. Não existe faturamento que empate o mês sem melhorar o ROAS.</p></div></div></div>`;
  const pctReal = Math.min(100, (p.real.bruto / e.meta) * 100);
  const pctProj = Math.min(100, (p.proj.bruto / e.meta) * 100);
  let status;
  if (!p.corrente) status = p.real.bruto >= e.meta ? `<span class="chip ok">✓ Empatou: faturou ${Rk(p.real.bruto)} para uma meta de ${Rk(e.meta)}</span>` : `<span class="chip bad">✗ Não empatou: faltaram ${Rk(e.meta - p.real.bruto)}</span>`;
  else if (e.falta === 0) status = '<span class="chip ok">✓ Meta batida: daqui pra frente é lucro</span>';
  else if (e.diaEmpate <= p.total) status = `<span class="chip ok">No ritmo atual, empata por volta do dia ${e.diaEmpate}</span>`;
  else status = `<span class="chip bad">No ritmo atual, não empata: faltariam ${Rk(e.meta - p.proj.bruto)} de faturamento (resultado ${p.proj.resultado < 0 ? '−' : '+'}${Rk(Math.abs(p.proj.resultado))})</span>`;
  const porDia = e.restantes ? e.falta / e.restantes : 0;
  return `<div class="card mt equilibrio">
    <div class="card-head"><div>${titulo}<p class="muted">Faturamento que paga anúncios, gateway, impostos e custos fixos, com o ROAS e as taxas do mês</p></div>${status}</div>
    <div class="eq-meta"><span>Faturar</span><b class="num">${R(e.meta)}</b><span>no mês para fechar no zero</span></div>
    <div class="eq-barra" role="img" aria-label="${pct(pctReal / 100)} da meta">
      <span class="eq-real" style="width:${pctReal}%"></span>
      ${p.corrente ? `<span class="eq-proj" style="left:${pctProj}%" title="Projeção do mês: ${R(p.proj.bruto)}"></span>` : ''}
    </div>
    <div class="eq-legenda"><span><i class="eq-dot-real"></i>Faturado: <b class="num">${R(p.real.bruto)}</b> (${pct(pctReal / 100)})</span>${p.corrente ? `<span><i class="eq-dot-proj"></i>Projeção: <b class="num">${R(p.proj.bruto)}</b></span>` : ''}</div>
    <div class="eq-grid">
      ${p.corrente && e.falta > 0 ? `<div><span>Falta faturar</span><b class="num">${R(e.falta)}</b><small>${isFinite(e.ticket) && e.falta ? `≈ ${Math.ceil(e.falta / e.ticket)} vendas de ${R(e.ticket)}` : ''}</small></div>
      <div><span>Por dia, até o fim do mês</span><b class="num">${R(porDia)}</b><small>nos ${e.restantes} dias restantes · ritmo atual ${R(e.ritmo)}/dia</small></div>` : ''}
      <div><span>ROAS para empatar</span><b class="num ${e.roas >= e.roasMin ? 'pos' : 'neg'}">${fmtRoas(e.roasMin)}</b><small>com a verba ${p.corrente ? 'projetada' : 'do mês'} de ${Rk(p.proj.invest)} · hoje ${fmtRoas(e.roas)}</small></div>
      <div title="Margem líquida = lucro líquido ÷ faturamento, com tudo descontado (inclusive o pró-labore). Margem de contribuição = o que sobra depois de anúncios, gateway e impostos, antes dos custos fixos."><span>Margem de lucro${p.corrente ? ' até ontem' : ''}</span><b class="num ${mg.liquida < 0 ? 'neg' : 'pos'}">${pct(mg.liquida)}</b><small>líquida, depois de tudo · sem o pró-labore: <strong>${pct(mg.semPro)}</strong> · contribuição: ${pct(e.margem)}</small></div>
    </div>
  </div>`;
}

const META_FOLGA_DIA = 500; // acima disto de lucro líquido no dia = acima da meta
// Dia a dia: lucro líquido de cada dia (custos fixos divididos pelos dias do mês) e medalhas 🥇🥈🥉 para os 3 melhores dias lucrativos
function diaADia(dias, vendasSet, gastosSet) {
  const fixosMes = {};
  const serie = dias.map((d) => {
    const mm = mesDe(d);
    fixosMes[mm] ??= projecaoMes(mm).real.fixos / diasDoMes(mm).length;
    const inv = gastosSet.filter((g) => g.data === d).reduce((t, g) => t + Number(g.gasto), 0);
    const vs = vendasSet.filter((v) => diaLocal(v.data_venda) === d);
    const fat = vs.reduce((t, v) => t + Number(v.valor_bruto), 0);
    const taxas = vs.reduce((t, v) => t + custoVenda(v) + impostoVenda(v), 0);
    const fechado = d <= ontemStr();
    return { d, rec: fat, desp: inv, n: vs.filter((v) => !ehBump(v)).length, roas: inv ? fat / inv : NaN, fixosDia: fixosMes[mm], lucro: fechado && (fat || inv) ? fat - taxas - inv - fixosMes[mm] : NaN };
  });
  // Resultado acumulado (lucro líquido somado dia a dia, só dias fechados)
  let acum = 0;
  for (const x of serie) {
    if (!isFinite(x.lucro)) continue;
    acum += x.lucro; x.acum = acum;
    const c = x.rec ? (vendasSet.filter((v) => diaLocal(v.data_venda) === x.d).reduce((t, v) => t + custoVenda(v) + impostoVenda(v), 0) / x.rec) : ALIQ_TOTAL + 0.03;
    x.empate = (x.desp + x.fixosDia) / (1 - c);
  }
  return serie;
}
const tipDia = (x) => `<div class="t">${dataBRc(x.d)}</div>
      <div class="r"><span><i style="background:var(--receita)"></i>Faturamento</span><b class="num">${R(x.rec)}</b></div>
      <div class="r"><span><i style="background:var(--despesa)"></i>Investimento</span><b class="num">${R(x.desp)}</b></div>
      <div class="r" style="margin-top:4px;border-top:1px solid var(--line);padding-top:4px"><span>Vendas</span><b class="num">${x.n}</b></div>
      <div class="r"><span>ROAS</span><b class="num">${isFinite(x.roas) ? x.roas.toFixed(2).replace('.', ',') : '—'}</b></div>
      ${isFinite(x.lucro) ? `<div class="r"><span>Lucro líquido do dia</span><b class="num ${x.lucro < 0 ? 'neg' : 'pos'}">${x.lucro < 0 ? '−' : '+'}${R(Math.abs(x.lucro))}</b></div><div class="r"><span class="muted" style="font-size:11px">já descontados ${R(x.fixosDia)} de custos fixos do dia</span></div><div class="r" style="margin-top:4px;border-top:1px solid var(--line);padding-top:4px"><span><i class="leg-linha"></i>Resultado acumulado</span><b class="num ${x.acum < 0 ? 'neg' : 'pos'}">${x.acum < 0 ? '−' : '+'}${R(Math.abs(x.acum))}</b></div>` : ''}`;

// Card de vendas por produto para qualquer conjunto de vendas (mês ou período)
function cardProdutos(vendasMes, reemb, rotPeriodo) {
  // Vendas por produto, com conversão do order bump e do upsell sobre as vendas do TAE
  const tae = vendasMes.filter(ehTAE);
  const bump = vendasMes.filter(temBump);
  const upsell = vendasMes.filter(temUpsell);
  const outros = {};
  for (const v of vendasMes) if (!ehTAE(v) && !temBump(v) && !temUpsell(v)) { const k = (catById()[v.categoria_id]?.nome) || v.produto || 'Outros'; (outros[k] ||= { n: 0, b: 0 }); outros[k].n++; outros[k].b += Number(v.valor_bruto); }
  const somaB = (arr) => arr.reduce((t, v) => t + Number(v.valor_bruto), 0);
  const taxaReemb = (nR, nV) => (nR + nV ? pct(nR / (nR + nV)) : '—');
  const linhaProd = (cor, nome, n, b, conv) => `<tr style="cursor:default"><td>${bolinha(cor, nome)}${esc(nome)}</td><td class="r">${n}</td><td class="r">${conv ?? ''}</td><td class="r">${R(b)}</td></tr>`;

  return `      <div class="card">
        <div class="card-head"><div><h2>🛒 Vendas por produto</h2><p class="muted">Conversão do order bump e do upsell sobre as vendas do TAE</p></div></div>
        <div class="tabela-wrap"><table class="num">
          <thead><tr><th>Produto</th><th class="r">Vendas</th><th class="r">Conversão</th><th class="r">Faturamento</th></tr></thead>
          <tbody>
            ${linhaProd('#22a447', 'TAE', tae.length, valorDe(vendasMes, 'tae'))}
            ${linhaProd('#f2b705', 'Order bump · Acesso Vitalício', bump.length, valorDe(vendasMes, 'bump'), pctOuTraco(bump.length, tae.length))}
            ${linhaProd('#2f7de1', 'Upsell · Raio-X da Fala', upsell.length, valorDe(vendasMes, 'upsell'), pctOuTraco(upsell.length, tae.length))}
            ${Object.entries(outros).map(([k, o]) => linhaProd(/mentoria/i.test(k) ? '#8b5cf6' : '#a0a0a0', k, o.n, o.b)).join('')}
            <tr style="cursor:default" class="linha-reemb"><td>${bolinha('#e5484d', 'Reembolso')}Reembolsos e chargebacks</td><td class="r">${reemb.length}</td><td class="r" title="Pedidos estornados ÷ pedidos ${rotPeriodo}">${taxaReemb(reemb.length, vendasMes.length)}</td><td class="r neg">${reemb.length ? '−' + R(somaB(reemb)) : R(0)}</td></tr>
          </tbody></table></div>
        <p class="nota">Quando o bump ou o upsell vêm no mesmo pedido do TAE, o valor pago é dividido pelo preço de cada item, e cada parte vai para a sua linha. Reembolsos contam no mês da venda e já estão fora do faturamento; o % é sobre os pedidos ${rotPeriodo}.</p>
      </div>`;
}

// Tabela mês a mês (sempre igual, em qualquer período)
function cardMesAMes(m) {
  const primeiroMes = [...S.vendas.map(mesVenda), ...S.gastos.map((g) => g.data.slice(0, 7))].sort()[0] || mesDe(hojeStr());
  const mesesHist = [];
  for (let mm = mesDe(hojeStr()); mm >= primeiroMes; mm = somaMes(mm, -1)) {
    const vs = vendasFechadas(mm);
    const pm = projecaoMes(mm);
    const trafLanc = S.lanc.filter((l) => l.tipo === 'despesa' && mesDe(l.competencia) === mm && catById()[l.categoria_id]?.nome === 'Tráfego pago').reduce((t, l) => t + Number(l.valor), 0);
    const invest = pm.real.invest || trafLanc;
    const rb = reembolsosDoMes(mm);
    const r = { m: mm, parcial: mm === mesDe(hojeStr()), nReemb: rb.length, nCob: vs.length, vReemb: rb.reduce((t, v) => t + Number(v.valor_bruto), 0), invest, bruto: pm.real.bruto, n: vs.filter((v) => !ehBump(v)).length, tae: vs.filter(ehTAE).length, bump: vs.filter(temBump).length, upsell: vs.filter(temUpsell).length, gateway: pm.real.gateway, impostos: pm.real.impostos, fixos: pm.real.fixos };
    r.resultado = r.bruto - r.gateway - r.impostos - r.invest - r.fixos;
    mesesHist.push(r);
  }
  return `    <div class="card mt">
      <div class="card-head"><div><h2>🗓️ Mês a mês</h2><p class="muted">Desempenho e resultado de cada mês</p></div></div>
      <div class="tabela-wrap"><table class="num tabela-meses">
        <thead><tr><th>Mês</th><th class="r">Investimento</th><th class="r">Faturamento</th><th class="r">Vendas</th><th class="r">Ticket médio</th><th class="r">ROAS</th><th class="r">CPA</th><th class="r">Bump</th><th class="r">Upsell</th><th class="r">🔴 Reembolsos</th><th class="r">Gateway</th><th class="r">Impostos</th><th class="r">Custos fixos</th><th class="r">Resultado</th><th class="r">Margem</th></tr></thead>
        <tbody>${mesesHist.map((x) => `<tr style="cursor:pointer" data-mes-hist="${x.m}"${x.m === m ? ' class="mes-atual"' : ''}>
          <td>${nomeMesC(x.m)}${x.parcial ? ' <span class="muted">(parcial)</span>' : ''}</td>
          <td class="r">${R(x.invest)}</td><td class="r">${R(x.bruto)}</td><td class="r">${x.n}</td><td class="r">${Rn(x.n ? x.bruto / x.n : NaN)}</td>
          <td class="r">${chipRoas(x.invest ? x.bruto / x.invest : NaN)}</td><td class="r">${Rn(x.n && x.invest ? x.invest / x.n : NaN)}</td>
          <td class="r">${pctOuTraco(x.bump, x.tae)}</td><td class="r">${pctOuTraco(x.upsell, x.tae)}</td>
          <td class="r" title="${x.nReemb} pedido(s) estornado(s)">${x.vReemb ? `<span class="neg">−${R(x.vReemb)}</span> <span class="muted">${pctOuTraco(x.nReemb, x.nCob + x.nReemb)}</span>` : '—'}</td>
          <td class="r">−${R(x.gateway)}</td><td class="r">−${R(x.impostos)}</td><td class="r">${x.fixos ? '−' + R(x.fixos) : '—'}</td>
          <td class="r ${!x.fixos ? '' : x.resultado < 0 ? 'neg' : 'pos'}"><b>${x.fixos ? (x.resultado < 0 ? '−' : '') + R(Math.abs(x.resultado)) : '—'}</b></td>
          <td class="r">${x.fixos && x.bruto ? pct(x.resultado / x.bruto) : '—'}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="nota">Vendas = pedidos com TAE ou outro produto principal (o bump sozinho não conta). Bump e upsell = % das vendas do TAE que levaram cada um. Reembolsos = valor estornado das vendas do mês (já fora do faturamento) e % dos pedidos. Custos fixos e resultado aparecem a partir de dez/26, quando as despesas passaram a ser lançadas na Central. Clique num mês para abri-lo.</p>
    </div>`;
}
function irMes(mm) {
  S.mes = mm;
  const atual = mesDe(hojeStr());
  S.periodo = mm === atual ? 'mes' : mm === somaMes(atual, -1) ? 'mespassado' : 'outro';
}
function ligarMesAMes(el) {
  el.querySelectorAll('[data-mes-hist]').forEach((tr) => tr.onclick = () => { irMes(tr.dataset.mesHist); render(); window.scrollTo(0, 0); });
}

// Visão geral para um intervalo de dias (Ontem, Últimos 7 dias)
function viewPerformanceDias(el, per) {
  const dias = diasEntre(per.ini, per.fim);
  const vendasP = S.vendas.filter((v) => v.status === 'paid' && naJanela(diaLocal(v.data_venda), per));
  const reembP = S.vendas.filter((v) => v.status !== 'paid' && naJanela(diaLocal(v.data_venda), per));
  const gastosP = S.gastos.filter((g) => naJanela(g.data, per));
  const bruto = vendasP.reduce((t, v) => t + Number(v.valor_bruto), 0);
  const gateway = vendasP.reduce((t, v) => t + custoVenda(v), 0);
  const impostos = vendasP.reduce((t, v) => t + impostoVenda(v), 0);
  const invest = gastosP.reduce((t, g) => t + Number(g.gasto), 0);
  // Custos fixos proporcionais aos dias do período (cada dia carrega 1/n dos fixos do seu mês)
  const fixosMes = {};
  const fixos = dias.reduce((t, d) => { const mm = mesDe(d); fixosMes[mm] ??= projecaoMes(mm).real.fixos; return t + fixosMes[mm] / diasDoMes(mm).length; }, 0);
  const resultado = bruto - gateway - impostos - invest - fixos;
  const nVendas = vendasP.filter((v) => !ehBump(v)).length;
  const roas = invest ? bruto / invest : NaN;
  const c = bruto ? (gateway + impostos) / bruto : ALIQ_TOTAL + 0.03;
  const margem = 1 - c - (roas > 0 ? 1 / roas : 1);
  const meta = margem > 0 ? fixos / margem : Infinity;
  const roasMin = invest ? (fixos / invest + 1) / (1 - c) : NaN;
  const sinal = (v) => `${v < 0 ? '−' : '+'}${R(Math.abs(v))}`;
  const linha = (rot, v, neg) => `<tr style="cursor:default"><td>${rot}</td><td class="r">${neg ? '−' : ''}${R(Math.abs(v))}</td></tr>`;
  const porDia = diaADia(dias, vendasP, gastosP);
  el.innerHTML = `
    <div class="regime-aviso fechado">📌 Mostrando <b>${esc(per.rot)}</b>. Os custos fixos entram na proporção dos ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'}.${per.tudo ? ' Os custos fixos só existem na Central a partir de dez/26; antes disso o lucro aparece maior do que foi.' : ''}</div>
    <div class="grid kpis mt">
      <div class="card kpi"><div class="rotulo">💰 Faturamento bruto</div><div class="valor">${R(bruto)}</div><div class="det">${nVendas} vendas · ticket médio ${R(nVendas ? bruto / nVendas : 0)}</div></div>
      <div class="card kpi"><div class="rotulo">📣 Investimento em anúncios</div><div class="valor">${R(invest)}</div><div class="det">CPA ${R(nVendas ? invest / nVendas : 0)} · <a href="#ads" class="link">ver campanhas →</a></div></div>
      <div class="card kpi"><div class="rotulo">🎯 ROAS</div><div class="valor">${isFinite(roas) ? roas.toFixed(2).replace('.', ',') : '—'}</div><div class="det">${chipRoas(roas)} <span class="muted">empate em ${String(ROAS_EMPATE).replace('.', ',')}</span></div></div>
      <div class="card kpi"><div class="rotulo">💵 Lucro líquido · ${esc(per.curto)}</div><div class="valor ${resultado < 0 ? 'neg' : 'pos'}">${sinal(resultado)}</div><div class="det">depois de tudo · fixos proporcionais a ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'}</div></div>
    </div>
    <div class="grid cols-2 mt">
      <div class="card">
        <div class="card-head"><div><h2>📊 Resultado · ${esc(per.curto)}</h2><p class="muted">${esc(per.rot)}</p></div></div>
        <div class="tabela-wrap"><table class="num"><thead><tr><th></th><th class="r">No período</th></tr></thead><tbody>
          ${linha('Faturamento bruto', bruto)}${linha('Gateway (Pagar.me)', gateway, true)}${linha('Impostos (11,33%)', impostos, true)}
          ${linha('Anúncios (Meta Ads)', invest, true)}${linha(`Custos fixos e operacionais <span class="muted">(${dias.length} ${dias.length === 1 ? 'dia' : 'dias'})</span>`, fixos, true)}
          <tr style="cursor:default" class="linha-total"><td>Resultado</td><td class="r ${resultado < 0 ? 'neg' : 'pos'}"><b>${sinal(resultado)}</b></td></tr>
        </tbody></table></div>
        <div class="eq-grid">
          <div><span>Para empatar no período</span><b class="num">${isFinite(meta) ? R(meta) : '—'}</b><small>de faturamento, no ROAS e nas taxas do período</small></div>
          <div><span>ROAS para empatar</span><b class="num ${roas >= roasMin ? 'pos' : 'neg'}">${fmtRoas(roasMin)}</b><small>com a verba do período · foi ${fmtRoas(roas)}</small></div>
        </div>
      </div>
      ${cardProdutos(vendasP, reembP, 'do período')}
    </div>
    <div class="card mt">
      <div class="card-head"><div><h2>📅 Dia a dia</h2><p class="muted">Faturamento e investimento por dia · a linha soma o lucro líquido do período, dia a dia</p></div>
        <div class="legend"><span><i style="background:var(--receita)"></i>Faturamento</span><span><i style="background:var(--despesa)"></i>Investimento</span><span><i class="leg-linha"></i>Resultado acumulado</span></div></div>
      <div id="graf-dia"></div>
    </div>
    ${cardMesAMes(S.mes)}`;
  ligarMesAMes(el);
  graficoBarras(el.querySelector('#graf-dia'), porDia, {
    aria: 'Investimento e faturamento por dia', cada: Math.max(1, Math.ceil(dias.length / 14)), semClique: true,
    rotulo: (x) => dataBRc(x.d).slice(0, 5),
    tip: tipDia,
  });
}

function viewPerformance(el) {
  const per = periodoAtual();
  if (per.tipo === 'dias') return viewPerformanceDias(el, per);
  const m = S.mes;
  const gastosMes = gastosFechados(m);
  const vendasMes = vendasFechadas(m);
  const invest = gastosMes.reduce((t, g) => t + Number(g.gasto), 0);
  const bruto = vendasMes.reduce((t, v) => t + Number(v.valor_bruto), 0);
  const liqVendas = vendasMes.reduce((t, v) => t + Number(v.valor_bruto) - custoVenda(v) - impostoVenda(v), 0);
  const nVendas = vendasMes.filter((v) => !ehBump(v)).length;
  const roas = invest ? bruto / invest : NaN;
  const lucro = liqVendas - invest;
  const p = projecaoMes(m);
  // Lucro líquido: tudo descontado; no mês corrente, os custos fixos entram proporcionais aos dias fechados
  const fixosAteOntem = p.corrente && p.total ? p.real.fixos * p.passados / p.total : p.real.fixos;
  const lucroLiq = p.corrente ? p.real.bruto - p.real.custosVenda - p.real.invest - fixosAteOntem : p.real.resultado;

  const reemb = reembolsosDoMes(m);
  const dias = diasDoMes(m);
  const porDia = diaADia(dias, vendasMes, gastosMes);
  const ateHoje = porDia.filter((x) => x.d <= hojeStr());
  const linhaProj = (rot, a, b, neg = false, forte = false) => `<tr style="cursor:default"${forte ? ' class="linha-total"' : ''}><td>${rot}</td><td class="r">${neg ? '−' : ''}${R(Math.abs(a))}</td><td class="r">${neg ? '−' : ''}${R(Math.abs(b))}</td></tr>`;

  el.innerHTML = `
    ${p.corrente ? `<div class="regime-aviso fechado">📌 Números fechados até ontem, <b>${dataBRc(ontemStr())}</b>. As vendas de hoje já aparecem em <a href="#vendas" class="link">Vendas</a> e entram aqui depois da meia-noite.</div>` : ''}
    <div class="grid kpis${p.corrente ? ' mt' : ''}">
      <div class="card kpi"><div class="rotulo">💰 Faturamento bruto</div><div class="valor">${R(bruto)}</div><div class="det">${nVendas} vendas · ticket médio ${R(nVendas ? bruto / nVendas : 0)}</div></div>
      <div class="card kpi"><div class="rotulo">📣 Investimento em anúncios</div><div class="valor">${R(invest)}</div><div class="det">CPA ${R(nVendas ? invest / nVendas : 0)} · <a href="#ads" class="link">ver campanhas →</a></div></div>
      <div class="card kpi"><div class="rotulo">🎯 ROAS</div><div class="valor">${isFinite(roas) ? roas.toFixed(2).replace('.', ',') : '—'}</div><div class="det">${chipRoas(roas)} <span class="muted">empate em ${String(ROAS_EMPATE).replace('.', ',')}</span></div></div>
      <div class="card kpi"><div class="rotulo">💵 Lucro líquido${p.corrente ? ' até ontem' : ''}</div><div class="valor ${lucroLiq < 0 ? 'neg' : lucroLiq > 0 ? 'pos' : ''}">${lucroLiq < 0 ? '−' : '+'}${R(Math.abs(lucroLiq))}</div><div class="det">${p.corrente ? `Projeção do mês: <b class="${p.proj.resultado < 0 ? 'neg' : 'pos'}">${p.proj.resultado < 0 ? '−' : '+'}${R(Math.abs(p.proj.resultado))}</b>` : 'resultado do mês fechado'}</div><div class="det">${p.corrente ? `depois de tudo · fixos proporcionais a ${p.passados} de ${p.total} dias` : 'depois de anúncios, gateway, impostos e custos fixos'}</div></div>
    </div>
    ${blocoEquilibrio(p, nVendas)}

    <div class="grid cols-2 mt">
      <div class="card">
        <div class="card-head"><div><h2>📊 Resultado do mês</h2><p class="muted">${p.corrente ? (p.passados ? `Projeção no ritmo dos ${p.passados} dias fechados de ${p.total}` : 'O primeiro dia do mês fecha à meia-noite') : 'Mês fechado'}</p></div></div>
        <div class="tabela-wrap"><table class="num">
          <thead><tr><th></th><th class="r">${p.corrente ? 'Até ontem' : 'Realizado'}</th><th class="r">${p.corrente ? 'Projeção do mês' : 'Total'}</th></tr></thead>
          <tbody>
            ${linhaProj('Faturamento bruto', p.real.bruto, p.proj.bruto)}
            ${linhaProj('Gateway (Pagar.me)', p.real.gateway, p.proj.gateway, true)}
            ${linhaProj('Impostos (11,33%)', p.real.impostos, p.proj.impostos, true)}
            ${linhaProj('Anúncios (Meta Ads)', p.real.invest, p.proj.invest, true)}
            ${linhaProj(p.corrente ? `Custos fixos e operacionais <span class="muted">(até ontem: ${p.passados} de ${p.total} dias)</span>` : 'Custos fixos e operacionais', p.corrente ? fixosAteOntem : p.real.fixos, p.proj.fixos, true)}
            <tr style="cursor:default" class="linha-total"><td>Resultado</td><td class="r ${lucroLiq < 0 ? 'neg' : 'pos'}">${lucroLiq < 0 ? '−' : '+'}${R(Math.abs(lucroLiq))}</td><td class="r ${p.proj.resultado < 0 ? 'neg' : 'pos'}"><b>${p.proj.resultado < 0 ? '−' : ''}${R(Math.abs(p.proj.resultado))}</b></td></tr>
          </tbody></table></div>
        <p class="nota">Custos fixos do mês: <b>${R(p.real.fixos)}</b>${p.real.fixos ? ' = ' : ''}${Object.entries(p.fixosPorCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ${R(v)}`).join(' · ') || '—'}. Na coluna "Até ontem", os custos fixos entram na proporção dos dias fechados, igual ao card de lucro líquido; na projeção, entram inteiros. As assinaturas anuais são divididas em 12.</p>
      </div>
      ${cardProdutos(vendasMes, reemb, 'do mês')}
    </div>

    <div class="card mt">
      <div class="card-head"><div><h2>📅 Dia a dia</h2><p class="muted">Faturamento e investimento por dia · a linha soma o lucro líquido do período, dia a dia</p></div>
        <div class="legend"><span><i style="background:var(--receita)"></i>Faturamento</span><span><i style="background:var(--despesa)"></i>Investimento</span><span><i class="leg-linha"></i>Resultado acumulado</span></div></div>
      <div id="graf-dia"></div>
    </div>

    ${cardMesAMes(m)}`;
  ligarMesAMes(el);
  graficoBarras(el.querySelector('#graf-dia'), porDia, {
    aria: 'Investimento e faturamento por dia', cada: 5, semClique: true,
    rotulo: (x) => x.d.slice(8, 10),
    tip: tipDia,
  });
}

/* =========================================================
   CAMPANHAS (Meta Ads)
   ========================================================= */
function periodoAds() { return periodoAtual(); }
function somaAds(rows) {
  const t = { gasto: 0, impressoes: 0, cliques: 0, lpv: 0, checkouts: 0, compras: 0, valor: 0, v3: 0, tp: 0 };
  for (const r of rows) {
    t.gasto += Number(r.gasto) || 0; t.impressoes += r.impressoes || 0; t.cliques += r.cliques_link || 0; t.lpv += r.lpv || 0;
    t.checkouts += r.checkouts || 0; t.compras += r.compras_meta || 0; t.valor += Number(r.valor_compras) || 0; t.v3 += r.views3s || 0; t.tp += r.thruplays || 0;
  }
  t.cpm = t.impressoes ? (t.gasto / t.impressoes) * 1000 : NaN;
  t.ctr = t.impressoes ? t.cliques / t.impressoes : NaN;
  t.cpc = t.cliques ? t.gasto / t.cliques : NaN;
  t.hook = t.impressoes ? t.v3 / t.impressoes : NaN;
  t.ret = t.v3 ? t.tp / t.v3 : NaN;
  t.connect = t.cliques ? t.lpv / t.cliques : NaN;
  t.cpa = t.compras ? t.gasto / t.compras : NaN;
  t.roas = t.gasto ? t.valor / t.gasto : NaN;
  return t;
}
const Rn = (v) => (isFinite(v) ? R(v) : '—');
const pn = (v) => (isFinite(v) ? pct(v) : '—');
// Período anterior equivalente, para comparar as taxas do funil
function periodoAnterior(per) {
  if (!ehPerDias()) { const m = somaMes(S.mes, -1); return { ini: inicioMes(m), fim: fimMes(m), rot: nomeMesC(m) }; }
  const dias = Math.round((new Date(per.fim) - new Date(per.ini)) / 864e5) + 1;
  return { ini: somaDias(per.ini, -dias), fim: somaDias(per.ini, -1), rot: dias === 1 ? 'dia anterior' : `${dias} dias anteriores` };
}
/* ---------- Vendas reais por campanha e anúncio (eventos da OnProfit, valor com juros) ---------- */
const ckDia = (e) => diaLocal(e.data_evento);
const ckReembolsados = () => new Set((S.ck || []).filter((e) => e.status === 'REFUNDED').map((e) => e.onprofit_id));
const ckPagos = (ini, fim) => { const rb = ckReembolsados(); return (S.ck || []).filter((e) => e.objeto === 'order' && e.status === 'PAID' && e.funil !== 'OUTRO' && !rb.has(e.onprofit_id) && ckDia(e) >= ini && ckDia(e) <= fim); };
const ckEhVenda = (e) => e.item_type === 'product' && !/raio/i.test(e.produto || '') && e.produto_id !== '1558';
const ckTemDados = () => (S.ck || []).some((e) => e.objeto === 'order' && e.status === 'PAID');
const ckFunil = (e) => (e.funil === 'MEDO' ? 'medo' : e.funil === 'CLAREZA' ? 'clareza' : null);
function ckSoma(lista) { let fat = 0, vendas = 0; for (const e of lista) { fat += Number(e.valor) || 0; if (ckEhVenda(e)) vendas++; } return { fat, vendas }; }
function ckIndice(lista) {
  const camp = {}, ad = {};
  for (const e of lista) {
    const c = (e.utm_campaign || '').trim(), a = (e.utm_content || '').trim();
    (camp[c] ||= []).push(e); (ad[c + '|' + a] ||= []).push(e);
  }
  return { camp, ad };
}
// Troca ROAS, vendas e CPA do Meta pelos reais (guarda os do Meta em *Meta)
function aplicaReal(t, eventos) {
  const r = ckSoma(eventos || []);
  t.roasMeta = t.roas; t.comprasMeta = t.compras; t.cpaMeta = t.cpa;
  t.fatReal = r.fat; t.compras = r.vendas; t.roas = t.gasto ? r.fat / t.gasto : NaN; t.cpa = r.vendas ? t.gasto / r.vendas : NaN;
  return t;
}
function vendasReaisEntre(ini, fim) { return S.vendas.filter((v) => v.status === 'paid' && !ehBump(v) && diaLocal(v.data_venda) >= ini && diaLocal(v.data_venda) <= fim).length; }
function funilVisual(t, vendas, tp, vendasAnt, rotAnt, fonteMeta = false) {
  const et = [
    { n: 'Impressões', v: t.impressoes, ant: tp.impressoes, custo: ['CPM', t.cpm] },
    { n: 'Assistiram 3s', v: t.v3, ant: tp.v3, taxa: ['Hook rate', 'do total de impressões', t.impressoes], custo: null },
    { n: 'Cliques no link', v: t.cliques, ant: tp.cliques, taxa: ['CTR', 'das impressões', t.impressoes, tp.impressoes], custo: ['CPC', t.cpc] },
    { n: 'Visitas à página', v: t.lpv, ant: tp.lpv, taxa: ['Connect rate', 'dos cliques carregaram a página', t.cliques, tp.cliques], custo: ['por visita', t.lpv ? t.gasto / t.lpv : NaN] },
    { n: 'Checkouts', v: t.checkouts, ant: tp.checkouts, taxa: ['Página → checkout', 'das visitas iniciaram a compra', t.lpv, tp.lpv], custo: ['por checkout', t.checkouts ? t.gasto / t.checkouts : NaN] },
    { n: 'Vendas', v: vendas, ant: vendasAnt, taxa: ['Checkout → venda', 'dos checkouts viraram venda (Pagar.me)', t.checkouts, tp.checkouts], custo: ['CPA', vendas ? t.gasto / vendas : NaN] },
  ];
  et[1].taxa.push(tp.impressoes);
  const topo = Math.log10((et[0].v || 1) + 1);
  const larg = (v) => 22 + 78 * (topo ? Math.log10((v || 0) + 1) / topo : 0);
  // Taxa de cada etapa e variação contra o período anterior
  let pior = null;
  for (const e of et) {
    if (!e.taxa) continue;
    const [, , base, baseAnt] = e.taxa;
    e.tx = base ? e.v / base : NaN;
    e.txAnt = baseAnt ? e.ant / baseAnt : NaN;
    e.var = isFinite(e.tx) && isFinite(e.txAnt) && e.txAnt > 0 ? e.tx / e.txAnt - 1 : NaN;
    if (isFinite(e.var) && e.var < -0.1 && (!pior || e.var < pior.var)) pior = e;
  }
  const cores = ['#bcd7f7', '#93bff2', '#69a6ec', '#3f8be2', '#2470cc', '#1757a6'];
  const linhas = et.map((e, i) => {
    const w1 = larg(e.v), w2 = i < et.length - 1 ? larg(et[i + 1].v) : w1 * 0.86;
    const a = (100 - w1) / 2, b = (100 - w2) / 2;
    const varTxt = isFinite(e.var) ? `<span class="fn-var ${e.var >= 0 ? 'ok' : 'bad'}">${e.var >= 0 ? '▲' : '▼'} ${pct(Math.abs(e.var))} vs ${esc(rotAnt)}</span>` : '';
    return `<div class="fn-linha${e === pior ? ' fn-alerta' : ''}">
      <div class="fn-faixa"><div class="fn-forma" style="clip-path:polygon(${a}% 0,${100 - a}% 0,${100 - b}% 100%,${b}% 100%);background:${cores[i]}"></div>
        <div class="fn-rot${i >= 3 ? ' claro' : ''}"><b class="num">${fmtN(e.v)}</b><span>${e.n}</span></div></div>
      <div class="fn-info">
        ${e.taxa ? `<div class="fn-taxa"><b class="num">${pn(e.tx)}</b> <span>${e.taxa[0]}</span></div><small>${e.taxa[1]}</small>${varTxt}` : '<div class="fn-taxa"><span>Topo do funil</span></div>'}
        ${e.custo && isFinite(e.custo[1]) ? `<small class="fn-custo">${R(e.custo[1])} ${e.custo[0]}</small>` : ''}
        ${e === pior ? '<small class="fn-aviso">⚠️ Maior queda do período</small>' : ''}
      </div></div>`;
  }).join('');
  const convTotal = t.lpv ? vendas / t.lpv : NaN;
  return `<div class="funil-v">${linhas}</div>
    <p class="nota">A largura de cada faixa usa escala logarítmica, senão as últimas etapas sumiriam. Conversão da página (visitas → vendas): <b>${pn(convTotal)}</b>. ${fonteMeta ? 'Neste funil, as vendas são as que o Meta atribui (o Medo ainda não tem checkout próprio).' : 'Vendas são as reais da Pagar.me (sem contar o bump sozinho); as outras etapas vêm do Meta.'}</p>`;
}

/* Funis do TAE (mesmo produto, ângulos diferentes).
   Anúncios: pelo nome da campanha ("MEDO" no nome = funil Medo; o resto é Clareza).
   Vendas: pelo código da oferta no pedido, quando o Medo tiver checkout próprio na OnProfit
   (preencher OFERTAS_MEDO com o código que aparecer). Sem isso, vale o que o Meta atribui. */
const FUNIS = { clareza: { nome: 'Clareza', cor: '#2f7de1' }, medo: { nome: 'Medo', cor: '#e8590c' } };
const OFERTAS_MEDO = [];
const funilDaCampanha = (nome) => (/medo/i.test(nome || '') ? 'medo' : 'clareza');
const funilDaVenda = (v) => {
  if (!OFERTAS_MEDO.length) return null;
  const cods = (v.pedido_meta?.items || []).map((i) => String(i.code));
  return cods.some((c) => OFERTAS_MEDO.includes(c)) ? 'medo' : 'clareza';
};
const vendasSeparadas = () => ckTemDados() || OFERTAS_MEDO.length > 0;
function cardFunis(rowsPer, vendasPer, per) {
  const ckPer = per && ckTemDados() ? ckPagos(per.ini, per.fim) : null;
  const lin = Object.keys(FUNIS).map((k) => {
    const t = somaAds(rowsPer.filter((r) => funilDaCampanha(r.campanha) === k));
    const ckK = ckPer ? ckSoma(ckPer.filter((e) => ckFunil(e) === k)) : null;
    const vs = !ckK && vendasSeparadas() ? vendasPer.filter((v) => funilDaVenda(v) === k) : null;
    const fat = ckK ? ckK.fat : vs ? vs.reduce((a, v) => a + Number(v.valor_bruto), 0) : t.valor;
    const nV = ckK ? ckK.vendas : vs ? vs.filter((v) => !ehBump(v)).length : t.compras;
    return { k, t, fat, nV, hook: t.hook, roas: t.gasto ? fat / t.gasto : NaN, cpa: nV ? t.gasto / nV : NaN, pagCk: t.lpv ? t.checkouts / t.lpv : NaN, conv: t.lpv ? nV / t.lpv : NaN };
  });
  if (!lin.find((l) => l.k === 'medo').t.gasto) {
    return `<div class="card mt"><div class="card-head"><div><h2>⚖️ Clareza × Medo</h2><p class="muted">Ainda sem campanhas do funil Medo neste período.</p></div></div>
      <p class="nota">Para a Central separar os funis, coloque <b>MEDO</b> no nome das campanhas novas (ex.: <b>[TAE] MEDO TEST AD01 | 19/12</b>). Todas as outras contam como Clareza.</p></div>`;
  }
  const melhor = (campo, menor) => { const vs = lin.map((l) => l[campo]).filter(isFinite); if (vs.length < 2 || Math.min(...vs) === Math.max(...vs)) return null; return menor ? Math.min(...vs) : Math.max(...vs); };
  const cel = (l, campo, txt, menor) => { const m = melhor(campo, menor); return `<td class="r${m !== null && l[campo] === m ? ' fn-melhor' : ''}">${txt}</td>`; };
  const roasTxt = (v) => (isFinite(v) ? v.toFixed(2).replace('.', ',') : '—');
  return `<div class="card mt"><div class="card-head"><div><h2>⚖️ Clareza × Medo</h2><p class="muted">Os dois funis do TAE lado a lado · em destaque, o melhor de cada linha</p></div></div>
    <div class="tabela-wrap"><table class="num funis-tab"><thead><tr><th></th>${lin.map((l) => `<th class="r"><span class="bola" style="background:${FUNIS[l.k].cor}"></span>${FUNIS[l.k].nome}</th>`).join('')}</tr></thead><tbody>
      <tr><td class="desc">Investimento</td>${lin.map((l) => `<td class="r">${R(l.t.gasto)}</td>`).join('')}</tr>
      <tr><td class="desc">Faturamento${vendasSeparadas() ? '' : ' (Meta)'}</td>${lin.map((l) => `<td class="r">${R(l.fat)}</td>`).join('')}</tr>
      <tr><td class="desc"><b>ROAS</b>${vendasSeparadas() ? ' real' : ' (Meta)'}</td>${lin.map((l) => cel(l, 'roas', `<b>${roasTxt(l.roas)}</b>`)).join('')}</tr>
      <tr><td class="desc">Vendas</td>${lin.map((l) => `<td class="r">${l.nV}</td>`).join('')}</tr>
      <tr><td class="desc">CPA</td>${lin.map((l) => cel(l, 'cpa', Rn(l.cpa), true)).join('')}</tr>
      <tr><td class="desc">Hook rate</td>${lin.map((l) => cel(l, 'hook', pn(l.t.hook))).join('')}</tr>
      <tr><td class="desc">CTR</td>${lin.map((l) => `<td class="r">${pn(l.t.ctr)}</td>`).join('')}</tr>
      <tr><td class="desc">CPM</td>${lin.map((l) => `<td class="r">${Rn(l.t.cpm)}</td>`).join('')}</tr>
      <tr><td class="desc">Página → checkout</td>${lin.map((l) => cel(l, 'pagCk', pn(l.pagCk))).join('')}</tr>
      <tr><td class="desc">Conversão da página</td>${lin.map((l) => cel(l, 'conv', pn(l.conv))).join('')}</tr>
    </tbody></table></div>
    <p class="nota">${vendasSeparadas() ? 'Faturamento, vendas e ROAS são os reais (valor que a OnProfit recebe, com juros), separados pela campanha de origem de cada venda.' : 'Enquanto o Medo não tiver um checkout próprio, faturamento, vendas e ROAS de cada funil são os que o Meta atribui (o ROAS real do topo continua somando os dois).'} Campanha com MEDO no nome = funil Medo.</p></div>`;
}

function viewAds(el) {
  const per = periodoAds();
  S.funilAds ||= 'todos';
  const rowsPer = S.ads.filter((r) => r.data >= per.ini && r.data <= per.fim);
  const doFunil = (r) => S.funilAds === 'todos' || funilDaCampanha(r.campanha) === S.funilAds;
  const rows = rowsPer.filter(doFunil);
  const tot = somaAds(rows);
  const vendasPerTodas = S.vendas.filter((v) => v.status === 'paid' && diaLocal(v.data_venda) >= per.ini && diaLocal(v.data_venda) <= per.fim);
  // Com filtro de funil, as vendas reais só se separam quando há checkout próprio; senão valem as do Meta
  const vendasReaisOk = S.funilAds === 'todos' || vendasSeparadas();
  const usaCk = ckTemDados();
  const ckPer = usaCk ? ckPagos(per.ini, per.fim) : [];
  const ckFun = S.funilAds === 'todos' ? null : ckSoma(ckPer.filter((e) => ckFunil(e) === S.funilAds));
  const vendasPer = S.funilAds === 'todos' || ckFun ? vendasPerTodas : vendasPerTodas.filter((v) => funilDaVenda(v) === S.funilAds);
  const brutoReal = ckFun ? ckFun.fat : vendasReaisOk ? vendasPer.reduce((t, v) => t + Number(v.valor_bruto), 0) : tot.valor;
  const vendasReais = ckFun ? ckFun.vendas : vendasReaisOk ? vendasPer.filter((v) => !ehBump(v)).length : tot.compras;
  const idx = usaCk ? ckIndice(ckPer) : null;
  const roasReal = tot.gasto ? brutoReal / tot.gasto : NaN;
  const temMedo = S.ads.some((r) => funilDaCampanha(r.campanha) === 'medo');
  const agrupa = (chave) => {
    const g = {};
    for (const r of rows) { const k = r[chave] || '—'; (g[k] ||= { nome: k, campanha: r.campanha, conjunto: r.conjunto, linhas: [] }).linhas.push(r); }
    return Object.values(g).map((x) => ({ ...x, t: somaAds(x.linhas) }));
  };
  const ads = agrupa('ad_id').map((a) => ({ ...a, nome: a.linhas[0].ad_nome || a.nome }));
  // Um anúncio pode ter vários ad_id com o mesmo nome na mesma campanha: divide as vendas pelo gasto
  if (idx) {
    const porChave = {};
    for (const a of ads) (porChave[(a.campanha || '').trim() + '|' + (a.nome || '').trim()] ||= []).push(a);
    for (const [k, lista] of Object.entries(porChave)) {
      const ev = idx.ad[k] || [];
      // vendas com utm_medium (= conjunto) vão direto para o conjunto certo; as sem, divididas pelo gasto
      const conjs = new Set(lista.map((a) => (a.conjunto || '').trim()));
      const direto = (a) => ev.filter((e) => lista.length > 1 && (e.utm_medium || '').trim() === (a.conjunto || '').trim());
      const resto = ev.filter((e) => !(lista.length > 1 && conjs.has((e.utm_medium || '').trim())));
      const gTot = lista.reduce((s, a) => s + a.t.gasto, 0);
      for (const a of lista) {
        const f = gTot ? a.t.gasto / gTot : 1 / lista.length;
        const r = ckSoma(resto), d = ckSoma(direto(a));
        a.t.roasMeta = a.t.roas; a.t.comprasMeta = a.t.compras; a.t.cpaMeta = a.t.cpa;
        a.t.fatReal = r.fat * f + d.fat; a.t.compras = Math.round((r.vendas * f + d.vendas) * 10) / 10;
        a.t.roas = a.t.gasto ? a.t.fatReal / a.t.gasto : NaN; a.t.cpa = a.t.compras ? a.t.gasto / a.t.compras : NaN;
      }
    }
  }
  const minimo = 50;
  // Ordenação clicando no título da coluna (CPA e CPM: menor primeiro; o resto: maior primeiro)
  S.ordemAds ||= { k: 'roas', dir: -1 };
  S.ordemCamp ||= { k: 'gasto', dir: -1 };
  const ordenar = (lista, o) => lista.sort((a, b) => {
    if (o.k === 'nome') return o.dir * a.nome.localeCompare(b.nome, 'pt-BR');
    const x = a.t[o.k], y = b.t[o.k], fx = isFinite(x), fy = isFinite(y);
    if (fx !== fy) return fx ? -1 : 1;
    return o.dir * ((x || 0) - (y || 0)) || b.t.gasto - a.t.gasto;
  });
  const ranqueados = ordenar(ads.filter((a) => a.t.gasto >= minimo), S.ordemAds);
  const poucos = ordenar(ads.filter((a) => a.t.gasto < minimo), S.ordemAds);
  const camps = ordenar(agrupa('campanha').map((c) => (idx ? { ...c, t: aplicaReal(c.t, idx.camp[(c.nome || '').trim()]) } : c)), S.ordemCamp);
  const metaPeq = (t) => (idx && isFinite(t.roasMeta) ? `<small class="muted" style="display:block;font-size:11px" title="ROAS que o Meta atribui">Meta ${t.roasMeta.toFixed(2).replace('.', ',')}</small>` : '');
  const fmtV = (n) => (Number.isInteger(n) ? n : String(n).replace('.', ','));
  const comMedalha = S.ordemAds.k === 'roas' && S.ordemAds.dir === -1;
  const medalha = (i) => (!comMedalha ? '' : i === 0 ? '🥇 ' : i === 1 ? '🥈 ' : i === 2 ? '🥉 ' : '');
  const th = (tab, k, rot, cls = 'r') => { const o = tab === 'ads' ? S.ordemAds : S.ordemCamp; const at = o.k === k; return `<th class="${cls} ordenavel${at ? ' ativo' : ''}" data-ord="${tab}:${k}" title="Clique para ordenar">${rot}<span class="seta">${at ? (o.dir === -1 ? '▼' : '▲') : '↕'}</span></th>`; };
  const linhaAd = (a, i) => `<tr style="cursor:default">
      <td class="desc ad-nome" title="${esc(a.nome)}">${medalha(i)}${esc(a.nome)}<small>${esc(a.campanha || '')}${a.conjunto ? ' · ' + esc(a.conjunto) : ''}</small></td>
      <td class="r">${chipRoas(a.t.roas)}${metaPeq(a.t)}</td><td class="r">${R(a.t.gasto)}</td><td class="r">${fmtV(a.t.compras)}</td><td class="r">${Rn(a.t.cpa)}</td>
      <td class="r esconde-mobile">${pn(a.t.hook)}</td><td class="r esconde-mobile">${pn(a.t.ret)}</td><td class="r esconde-mobile">${pn(a.t.ctr)}</td><td class="r esconde-mobile">${Rn(a.t.cpm)}</td></tr>`;
  const ant = periodoAnterior(per);
  const rowsAnt = S.ads.filter((r) => r.data >= ant.ini && r.data <= ant.fim && doFunil(r));
  const totAnt = somaAds(rowsAnt);
  const vendasAnt = vendasReaisOk && S.funilAds === 'todos' ? vendasReaisEntre(ant.ini, ant.fim) : totAnt.compras;
  const chipsFunil = `<div class="chips-funil">${[['todos', 'Todos'], ['clareza', 'Clareza'], ['medo', 'Medo']].map(([k, n]) => `<button class="chip-funil${S.funilAds === k ? ' ativo' : ''}" data-funil="${k}">${k !== 'todos' ? `<span class="bola" style="background:${FUNIS[k].cor}"></span>` : ''}${n}</button>`).join('')}</div>`;
  const ultima = S.ads.map((r) => r.atualizado_em).sort().pop();

  el.innerHTML = `
    <div class="card-head" style="margin-bottom:12px">
      ${chipsFunil}
      <span class="muted">${per.rot} · atualizado ${ultima ? new Date(ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'} · coleta 2x por dia</span>
    </div>
    <div class="grid kpis">
      <div class="card kpi"><div class="rotulo">Investimento</div><div class="valor">${R(tot.gasto)}</div><div class="det">CPM ${Rn(tot.cpm)} · CPC ${Rn(tot.cpc)}</div></div>
      <div class="card kpi"><div class="rotulo">ROAS ${vendasReaisOk ? 'real' : '(Meta)'}</div><div class="valor">${isFinite(roasReal) ? roasReal.toFixed(2).replace('.', ',') : '—'}</div><div class="det">${chipRoas(roasReal)} ${ckFun ? 'vendas reais do funil (OnProfit, com juros)' : vendasReaisOk ? 'vendas da Pagar.me' : 'vendas atribuídas pelo Meta'}</div>${vendasReaisOk ? `<div class="det">ROAS no Meta: ${isFinite(tot.roas) ? tot.roas.toFixed(2).replace('.', ',') : '—'}</div>` : ''}</div>
      <div class="card kpi"><div class="rotulo">CPA ${vendasReaisOk ? 'real' : '(Meta)'}</div><div class="valor">${Rn(vendasReais ? tot.gasto / vendasReais : NaN)}</div><div class="det">${vendasReais} vendas${vendasReaisOk ? ` · CPA no Meta ${Rn(tot.cpa)}` : ''}</div></div>
      <div class="card kpi"><div class="rotulo">Criativos</div><div class="valor">${pn(tot.hook)}</div><div class="det">hook rate (views 3s ÷ impressões)</div><div class="det">Retenção ${pn(tot.ret)} · CTR ${pn(tot.ctr)} · Connect ${pn(tot.connect)}</div></div>
    </div>

    <div class="card mt">
      <div class="card-head"><div><h2>Anúncios campeões</h2><p class="muted">Clique no título de uma coluna para ordenar por ela · ranking com anúncios de pelo menos ${R(minimo)} de gasto no período</p></div></div>
      <div class="tabela-wrap"><table class="num">
        <thead><tr>${th('ads', 'nome', 'Anúncio', '')}${th('ads', 'roas', 'ROAS')}${th('ads', 'gasto', 'Gasto')}${th('ads', 'compras', 'Vendas')}${th('ads', 'cpa', 'CPA')}${th('ads', 'hook', 'Hook', 'r esconde-mobile')}${th('ads', 'ret', 'Retenção', 'r esconde-mobile')}${th('ads', 'ctr', 'CTR', 'r esconde-mobile')}${th('ads', 'cpm', 'CPM', 'r esconde-mobile')}</tr></thead>
        <tbody>${ranqueados.map(linhaAd).join('') || '<tr><td colspan="9" class="vazio">Sem anúncios com gasto suficiente no período.</td></tr>'}
        ${poucos.length ? `<tr style="cursor:default"><td colspan="9" class="grupo-sub">Pouco gasto ainda (menos de ${R(minimo)})</td></tr>${poucos.map((a) => linhaAd(a, 99)).join('')}` : ''}</tbody>
      </table></div>
      <p class="nota">Hook = views de 3s ÷ impressões. Retenção = ThruPlays ÷ views de 3s. CTR = cliques no link ÷ impressões. ${idx ? 'ROAS, vendas e CPA por anúncio e campanha são os <b>reais</b>: vendas da OnProfit (com juros do parcelamento, bump e upsell), ligadas ao anúncio pelas UTMs. Embaixo, em cinza, o ROAS que o Meta mostra (conta tudo a R$ 297). Vendas sem UTM (orgânico, WhatsApp) não entram aqui.' : 'ROAS e vendas por anúncio são os que o Meta atribui; o ROAS real do topo usa as vendas da Pagar.me.'}</p>
    </div>

    <div class="card mt">
      <div class="card-head"><div><h2>🔻 Funil de vendas</h2><p class="muted">Do anúncio até a venda · ${per.rot}, comparado com ${esc(ant.rot)}</p></div></div>
      ${tot.impressoes ? funilVisual(tot, vendasReais, totAnt, vendasAnt, ant.rot, !vendasReaisOk) : '<div class="vazio">Sem dados de anúncios no período.</div>'}
    </div>
    ${S.funilAds === 'todos' && (temMedo || per.fim >= '2026-12-18') ? cardFunis(rowsPer, vendasPerTodas, per) : ''}

    <div class="grid cols-2 mt">
      <div class="card" style="grid-column:1/-1">
        <div class="card-head"><h2>Por campanha</h2></div>
        <div class="tabela-wrap"><table class="num"><thead><tr>${th('camp', 'nome', 'Campanha', '')}${th('camp', 'gasto', 'Gasto')}${th('camp', 'roas', 'ROAS')}${th('camp', 'compras', 'Vendas')}${th('camp', 'cpa', 'CPA')}${th('camp', 'ctr', 'CTR', 'r esconde-mobile')}</tr></thead>
        <tbody>${camps.map((c) => `<tr style="cursor:default"><td class="desc ad-nome" title="${esc(c.nome)}">${esc(c.nome)}</td><td class="r">${R(c.t.gasto)}</td><td class="r">${chipRoas(c.t.roas)}${metaPeq(c.t)}</td><td class="r">${c.t.compras}</td><td class="r">${Rn(c.t.cpa)}</td><td class="r esconde-mobile">${pn(c.t.ctr)}</td></tr>`).join('') || '<tr><td colspan="6" class="vazio">Sem dados.</td></tr>'}</tbody></table></div>
      </div>
    </div>
    ${cardCheckout(per, tot, vendasReais)}
    ${S.funilAds === 'todos' ? cardRevisao() : ''}`;
  el.querySelectorAll('[data-funil]').forEach((b) => b.onclick = () => { S.funilAds = b.dataset.funil; render(); });
  el.querySelectorAll('[data-ord]').forEach((h) => h.onclick = () => {
    const [tab, k] = h.dataset.ord.split(':');
    const chave = tab === 'ads' ? 'ordemAds' : 'ordemCamp';
    const menorMelhor = k === 'cpa' || k === 'cpm' || k === 'nome';
    S[chave] = S[chave].k === k ? { k, dir: -S[chave].dir } : { k, dir: menorMelhor ? 1 : -1 };
    render();
  });

}

/* ---------- Checkout: abandono, PIX, cartão recusado e recuperação ---------- */
function cardCheckout(per, tot, vendasTopo) {
  const todos = (S.ck || []).filter((e) => e.origem === 'webhook' && e.status !== 'TESTE' && e.funil !== 'OUTRO');
  const inicio = todos.map(ckDia).sort()[0];
  const titulo = `<div class="card-head"><div><h2>🛒 Checkout e recuperação</h2><p class="muted">Quem chegou no checkout e não comprou na hora · ${per.rot}</p></div></div>`;
  if (!inicio) return `<div class="card mt">${titulo}<div class="vazio">Ainda sem eventos do checkout. Assim que a OnProfit começar a mandar os avisos (carrinho abandonado, PIX gerado, cartão recusado), os números aparecem aqui.</div></div>`;
  const doFunil = (e) => S.funilAds === 'todos' || ckFunil(e) === S.funilAds;
  const noPer = todos.filter((e) => ckDia(e) >= per.ini && ckDia(e) <= per.fim && doFunil(e) && e.item_type !== 'order_bump' && !/raio/i.test(e.produto || ''));
  // primeira compra (do produto principal) de cada e-mail, em qualquer data
  const pagouEm = {};
  for (const e of S.ck || []) if (e.objeto === 'order' && e.status === 'PAID' && e.funil !== 'OUTRO' && ckEhVenda(e) && e.cliente_email) { const d = e.data_evento; if (!pagouEm[e.cliente_email] || d < pagouEm[e.cliente_email]) pagouEm[e.cliente_email] = d; }
  const pagosId = new Set((S.ck || []).filter((e) => e.status === 'PAID').map((e) => e.onprofit_id));
  const unicos = (lista) => { const m = {}; for (const e of lista) { const k = e.cliente_email || e.onprofit_id; if (!m[k] || e.data_evento < m[k].data_evento) m[k] = e; } return Object.values(m); };
  const recuperou = (e) => (e.cliente_email && pagouEm[e.cliente_email] && pagouEm[e.cliente_email] >= e.data_evento) || (e.objeto === 'order' && pagosId.has(e.onprofit_id));
  const grupo = (lista) => { const u = unicos(lista); const r = u.filter(recuperou).length; return { n: u.length, r, tx: u.length ? r / u.length : NaN }; };
  const carr = grupo(noPer.filter((e) => e.objeto === 'cart'));
  const pix = grupo(noPer.filter((e) => e.objeto === 'order' && /^WAITING/.test(e.status) && /pix/i.test(e.metodo || '')));
  const rec = grupo(noPer.filter((e) => e.objeto === 'order' && (e.status === 'REFUSED' || (/^CANCEL/.test(e.status) && !/pix/i.test(e.metodo || '')))));
  const reemb = unicos(noPer.filter((e) => e.status === 'REFUNDED')).length;
  const motivos = {};
  for (const e of noPer) if (e.status === 'REFUSED' && e.motivo_recusa) motivos[e.motivo_recusa] = (motivos[e.motivo_recusa] || 0) + 1;
  const topMot = Object.entries(motivos).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const vendasPer = isFinite(vendasTopo) ? vendasTopo : ckPagos(per.ini, per.fim).filter((e) => ckEhVenda(e) && doFunil(e)).length;
  const ckIni = tot && tot.checkouts ? tot.checkouts : NaN;
  const linha = (rot, g, dica) => `<tr style="cursor:default"><td class="desc">${rot}<small>${dica}</small></td><td class="r">${g.n}</td><td class="r">${g.r}</td><td class="r"><b>${pn(g.tx)}</b></td></tr>`;
  return `<div class="card mt">${titulo}
    <div class="tabela-wrap"><table class="num"><thead><tr><th></th><th class="r">Pessoas</th><th class="r">Compraram depois</th><th class="r">Recuperação</th></tr></thead><tbody>
      ${linha('🛒 Carrinho abandonado', carr, 'preencheu o checkout e saiu sem gerar pagamento')}
      ${linha('⏳ PIX gerado', pix, 'gerou o PIX; conta como recuperado quando pagou')}
      ${linha('💳 Cartão recusado', rec, 'o cartão não passou')}
    </tbody></table></div>
    <div class="grid kpis mt">
      <div class="card kpi"><div class="rotulo">Checkout → venda</div><div class="valor">${pn(isFinite(ckIni) && ckIni ? vendasPer / ckIni : NaN)}</div><div class="det">${vendasPer} vendas reais ÷ ${isFinite(ckIni) ? ckIni : '—'} checkouts iniciados (Meta)</div></div>
      <div class="card kpi"><div class="rotulo">Reembolsos</div><div class="valor">${reemb}</div><div class="det">pedidos reembolsados no período</div></div>
      <div class="card kpi"><div class="rotulo">Motivos de recusa</div><div class="det">${topMot.length ? topMot.map(([m, n]) => `${esc(m)}: <b>${n}</b>`).join('<br>') : 'nenhuma recusa no período'}</div></div>
    </div>
    <p class="nota">Conta cada pessoa uma vez (pelo e-mail), só o TAE (sem bump nem Raio-X). "Compraram depois" = pagou o TAE depois do evento, por qualquer caminho (recuperação do ManyChat, voltou sozinha etc.). Dados desde ${dataBR(inicio)}.</p></div>`;
}

/* ---------- Revisão semanal: últimos 7 dias fechados × 7 anteriores ---------- */
function cardRevisao() {
  if (!ckTemDados()) return '';
  const fim = ontemStr(), ini = somaDias(fim, -6), fimA = somaDias(ini, -1), iniA = somaDias(fimA, -6);
  const sem = (a, b) => {
    const rows = S.ads.filter((r) => r.data >= a && r.data <= b);
    const t = somaAds(rows); const pagos = ckPagos(a, b); const c = ckSoma(pagos);
    // ROAS real total: todas as vendas pagas (com e sem UTM) da Pagar.me, igual ao topo
    const vp = S.vendas.filter((v) => v.status === 'paid' && diaLocal(v.data_venda) >= a && diaLocal(v.data_venda) <= b);
    const fat = vp.reduce((s, v) => s + Number(v.valor_bruto), 0); const nV = vp.filter((v) => !ehBump(v)).length;
    return { rows, t, fat, nV, roas: t.gasto ? fat / t.gasto : NaN, cpa: nV ? t.gasto / nV : NaN, ckv: t.checkouts ? c.vendas / t.checkouts : NaN, idx: ckIndice(pagos) };
  };
  const A = sem(ini, fim), B = sem(iniA, fimA);
  const varia = (x, y, menor) => { if (!isFinite(x) || !isFinite(y) || !y) return ''; const d = x / y - 1; const bom = menor ? d < 0 : d > 0; return `<small style="color:${Math.abs(d) < 0.03 ? '#868e96' : bom ? '#2b8a3e' : '#c92a2a'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d * 100).toFixed(0)}%</small>`; };
  const L = (rot, x, y, fmt, menor) => `<tr style="cursor:default"><td class="desc">${rot}</td><td class="r">${fmt(y)}</td><td class="r"><b>${fmt(x)}</b> ${varia(x, y, menor)}</td></tr>`;
  const fR = (v) => (isFinite(v) ? v.toFixed(2).replace('.', ',') : '—');
  // anúncios da semana pelo ROAS real
  const g = {};
  for (const r of A.rows) { const k = (r.campanha || '').trim() + '|' + (r.ad_nome || '').trim(); (g[k] ||= { nome: r.ad_nome, campanha: r.campanha, linhas: [] }).linhas.push(r); }
  const ads = Object.entries(g).map(([k, x]) => { const t = aplicaReal(somaAds(x.linhas), A.idx.ad[k]); return { ...x, t }; }).filter((x) => x.t.gasto >= 100);
  ads.sort((a, b) => (isFinite(b.t.roas) ? b.t.roas : -1) - (isFinite(a.t.roas) ? a.t.roas : -1));
  const escalar = ads.filter((a) => a.t.roas >= 1.3 && a.t.compras >= 2);
  const pausar = ads.filter((a) => (a.t.roas < 1 || !isFinite(a.t.roas)) && a.t.gasto >= 300);
  const li = (a) => `<li><b>${esc(a.nome)}</b> <small class="muted">${esc(a.campanha || '')}</small> — ROAS ${fR(a.t.roas)} · ${R(a.t.gasto)} · ${a.t.compras} vendas</li>`;
  return `<div class="card mt"><div class="card-head"><div><h2>📅 Revisão semanal</h2><p class="muted">${dataBR(ini)} a ${dataBR(fim)} × semana anterior · ponto de equilíbrio: ROAS 1,3</p></div></div>
    <div class="tabela-wrap"><table class="num"><thead><tr><th></th><th class="r">Semana anterior</th><th class="r">Última semana</th></tr></thead><tbody>
      ${L('Investimento', A.t.gasto, B.t.gasto, R)}
      ${L('Faturamento real', A.fat, B.fat, R)}
      ${L('<b>ROAS real</b>', A.roas, B.roas, fR)}
      ${L('Vendas', A.nV, B.nV, (v) => String(v))}
      ${L('CPA real', A.cpa, B.cpa, Rn, true)}
      ${L('CPM', A.t.cpm, B.t.cpm, Rn, true)}
      ${L('CTR', A.t.ctr, B.t.ctr, pn)}
      ${L('Hook rate', A.t.hook, B.t.hook, pn)}
      ${L('Checkout → venda', A.ckv, B.ckv, pn)}
    </tbody></table></div>
    <div class="grid cols-2 mt">
      <div><h3>🚀 Segurar / escalar <small class="muted">(ROAS real ≥ 1,3 e 2+ vendas)</small></h3>${escalar.length ? `<ul>${escalar.slice(0, 5).map(li).join('')}</ul>` : '<p class="muted">Nenhum anúncio nessa faixa.</p>'}</div>
      <div><h3>✂️ Candidatos a pausar <small class="muted">(ROAS real &lt; 1 com R$ 300+ de gasto)</small></h3>${pausar.length ? `<ul>${pausar.slice(0, 5).map(li).join('')}</ul>` : '<p class="muted">Nenhum anúncio nessa faixa.</p>'}</div>
    </div>
    <p class="nota">Semana fechada até ontem. ROAS por anúncio = vendas reais da OnProfit (com juros) ligadas pelas UTMs. É uma lista para decidir, não uma ação automática.</p></div>`;
}

/* =========================================================
   FUNIL: do anúncio à venda, passando pela VSL (VTurb)
   ========================================================= */
const LEADS_VSL = { A: '#2f7de1', D: '#8b5cf6', B: '#f2b705' };
function periodoFunil() { return periodoAtual(); }
function anteriorFunil(per) {
  const dias = Math.round((new Date(per.fim) - new Date(per.ini)) / 864e5) + 1;
  if (!ehPerDias()) {
    const m = somaMes(S.mes, -1), ini = inicioMes(m);
    let fim = somaDias(ini, dias - 1); if (fim > fimMes(m)) fim = fimMes(m);
    return { ini, fim, rot: fim === fimMes(m) ? nomeMesC(m) : `1 a ${fim.slice(8)} de ${nomeMesC(m)}` };
  }
  return { ini: somaDias(per.ini, -dias), fim: somaDias(per.ini, -1), rot: dias === 1 ? 'dia anterior' : `${dias} dias anteriores` };
}
function somaVsl(rows) {
  const t = { views: 0, plays: 0, m1: 0, pitch: 0, cliques: 0, conv: 0, receita: 0, engP: 0, dias: new Set() };
  for (const r of rows) {
    t.views += r.views || 0; t.plays += r.plays || 0; t.m1 += r.minuto1 || 0; t.pitch += r.pitch || 0;
    t.cliques += r.cliques || 0; t.conv += r.conversoes || 0; t.receita += Number(r.receita) || 0;
    t.engP += (Number(r.engajamento) || 0) * (r.plays || 0);
    if (r.plays) t.dias.add(r.data);
  }
  t.eng = t.plays ? t.engP / t.plays / 100 : NaN;
  t.playRate = t.views ? t.plays / t.views : NaN;
  t.ret1 = t.plays ? t.m1 / t.plays : NaN;
  t.pitchRate = t.plays ? t.pitch / t.plays : NaN;
  t.clickRate = t.pitch ? t.cliques / t.pitch : NaN;
  t.rpv = t.views ? t.receita / t.views : NaN;
  return t;
}
function dadosFunil(ini, fim) {
  const ads = somaAds(S.ads.filter((r) => r.data >= ini && r.data <= fim));
  const vsl = somaVsl(S.vsl.filter((r) => r.data >= ini && r.data <= fim));
  const vs = S.vendas.filter((v) => v.status === 'paid' && diaLocal(v.data_venda) >= ini && diaLocal(v.data_venda) <= fim);
  return {
    ads, vsl, vendas: vs.filter(ehTAE).length, bump: vs.filter(temBump).length, upsell: vs.filter(temUpsell).length,
    bruto: vs.reduce((t, v) => t + Number(v.valor_bruto), 0),
  };
}
// Semáforo das taxas que já têm régua (as mesmas do boletim)
function farol(chave, v) {
  const r = { ctr: [0.025, 0.018], ckClique: [0.07, 0.05], ckVenda: [0.25, 0.15] }[chave];
  if (!r || !isFinite(v)) return '';
  const [bom, ok] = r;
  return v >= bom ? '🟢' : v >= ok ? '🟡' : '🔴';
}
function etapasFunil(f) {
  const a = f.ads, v = f.vsl;
  return [
    { g: 'meta', n: 'Impressões', v: a.impressoes, custo: ['CPM', a.cpm] },
    { g: 'meta', n: 'Cliques no anúncio', v: a.cliques, tx: a.impressoes ? a.cliques / a.impressoes : NaN, rot: 'CTR', sub: 'das impressões', farol: 'ctr', custo: ['CPC', a.cpc] },
    { g: 'meta', n: 'Chegaram na página', v: a.lpv, tx: a.cliques ? a.lpv / a.cliques : NaN, rot: 'Connect rate', sub: 'dos cliques carregaram a página' },
    { g: 'vsl', n: 'Carregaram a VSL', v: v.views, sub0: 'inclui visitas de fora dos anúncios' },
    { g: 'vsl', n: 'Deram play', v: v.plays, tx: v.playRate, rot: 'Play rate', sub: 'de quem carregou o vídeo' },
    { g: 'vsl', n: 'Passaram do 1º minuto', v: v.m1, tx: v.ret1, rot: 'Retenção 1º min', sub: 'de quem deu play' },
    { g: 'vsl', n: 'Chegaram ao pitch', v: v.pitch, tx: v.pitchRate, rot: 'Pitch', sub: 'de quem deu play' },
    { g: 'vsl', n: 'Clicaram no botão', v: v.cliques, tx: v.clickRate, rot: 'Clique no botão', sub: 'de quem viu o pitch' },
    { g: 'compra', n: 'Iniciaram o checkout', v: a.checkouts, tx: a.cliques ? a.checkouts / a.cliques : NaN, rot: 'Clique → checkout', sub: 'dos cliques no anúncio', farol: 'ckClique', custo: ['por checkout', a.checkouts ? a.gasto / a.checkouts : NaN] },
    { g: 'compra', n: 'Vendas do TAE', v: f.vendas, tx: a.checkouts ? f.vendas / a.checkouts : NaN, rot: 'Checkout → venda', sub: 'dos checkouts viraram venda', farol: 'ckVenda', custo: ['CPA', f.vendas ? a.gasto / f.vendas : NaN] },
  ];
}
const GRUPOS_FUNIL = {
  meta: { rot: '📣 Anúncio', fonte: 'Meta Ads', cores: ['#cfe2fa', '#a9cbf5', '#7fb1ee'] },
  vsl: { rot: '🎬 VSL', fonte: 'VTurb', cores: ['#ddd3fb', '#c6b5f7', '#ab93f1', '#9071ea', '#7651df'] },
  compra: { rot: '🛒 Compra', fonte: 'Meta + Pagar.me', cores: ['#3fae6a', '#1f8a4c'] },
};
function funilVSL(f, fa, rotAnt) {
  const et = etapasFunil(f), ant = etapasFunil(fa);
  et.forEach((e, i) => {
    e.txAnt = ant[i].tx;
    e.var = isFinite(e.tx) && isFinite(e.txAnt) && e.txAnt > 0 ? e.tx / e.txAnt - 1 : NaN;
  });
  const pior = et.filter((e) => isFinite(e.var) && e.var < -0.1).sort((a, b) => a.var - b.var)[0];
  const melhor = et.filter((e) => isFinite(e.var) && e.var > 0.1).sort((a, b) => b.var - a.var)[0];
  // Larguras em escala log, sempre afunilando (os números mostrados são os reais)
  const topo = Math.log10((et[0].v || 1) + 1);
  let ultima = 100;
  const larg = et.map((e) => { const w = Math.min(ultima, 24 + 76 * (topo ? Math.log10((e.v || 0) + 1) / topo : 0)); ultima = w; return w; });
  let html = '', gAtual = '', idx = {};
  et.forEach((e, i) => {
    const G = GRUPOS_FUNIL[e.g];
    if (e.g !== gAtual) {
      gAtual = e.g;
      html += `<div class="fn-grupo fn-g-${e.g}"><span>${G.rot}</span><small>${G.fonte}</small></div>`;
    }
    idx[e.g] = (idx[e.g] ?? -1) + 1;
    const cor = G.cores[Math.min(idx[e.g], G.cores.length - 1)];
    const w1 = larg[i], w2 = i < et.length - 1 ? larg[i + 1] : w1 * 0.86;
    const a = (100 - w1) / 2, b = (100 - w2) / 2;
    const escuro = e.g === 'compra' || (e.g === 'vsl' && idx.vsl >= 3);
    const saiu = i > 0 && et[i - 1].v > e.v && e.g === et[i - 1].g ? et[i - 1].v - e.v : 0;
    const varTxt = isFinite(e.var) ? `<span class="fn-var ${e.var >= 0 ? 'ok' : 'bad'}">${e.var >= 0 ? '▲' : '▼'} ${pct(Math.abs(e.var))} vs ${esc(rotAnt)}</span>` : '';
    html += `<div class="fn-linha${e === pior ? ' fn-alerta' : ''}">
      <div class="fn-faixa"><div class="fn-forma" style="clip-path:polygon(${a}% 0,${100 - a}% 0,${100 - b}% 100%,${b}% 100%);background:${cor}"></div>
        <div class="fn-rot${escuro ? ' claro' : ''}"><b class="num">${fmtN(e.v)}</b><span>${e.n}</span></div></div>
      <div class="fn-info">
        ${isFinite(e.tx) ? `<div class="fn-taxa">${e.farol ? farol(e.farol, e.tx) + ' ' : ''}<b class="num">${pct(e.tx)}</b> <span>${e.rot}</span></div><small>${e.sub}${saiu ? ` · <span class="fn-saiu">${fmtN(saiu)} ficaram pelo caminho</span>` : ''}</small>${varTxt}` : `<div class="fn-taxa"><span>${i === 0 ? 'Topo do funil' : 'Entrada da VSL'}</span></div>${e.sub0 ? `<small>${e.sub0}</small>` : ''}`}
        ${e.custo && isFinite(e.custo[1]) ? `<small class="fn-custo">${R(e.custo[1])} ${e.custo[0]}</small>` : ''}
        ${i === et.length - 1 && (f.bump || f.upsell) ? `<small class="fn-custo">+ ${f.bump} bump · ${f.upsell} upsell · ${R(f.bruto)} faturados</small>` : ''}
        ${e === pior ? '<small class="fn-aviso">⚠️ Maior queda do período</small>' : e === melhor ? '<small class="fn-bom">✓ Maior melhora do período</small>' : ''}
      </div></div>`;
  });
  return `<div class="funil-v funil-vsl">${html}</div>`;
}
// Curva de retenção: % de quem deu play que ainda assistia em cada momento do vídeo
function curvaRetencao(rows) {
  const porLead = {};
  for (const r of rows) {
    if (!r.plays || !r.lead) continue;
    const L = (porLead[r.lead] ||= { plays: 0, drops: {}, dur: 0, pt: 0 });
    L.plays += r.plays;
    L.dur = Math.max(L.dur, Number(r.dur) || 0); L.pt = Number(r.pt) || L.pt;
    for (const g of r.curva || []) L.drops[g.timed] = (L.drops[g.timed] || 0) + (g.total_users || 0);
  }
  return Object.entries(porLead).map(([lead, L]) => {
    const tempos = Object.keys(L.drops).map(Number).sort((x, y) => x - y);
    const fimT = L.dur || (tempos[tempos.length - 1] || 0) + 5;
    const pts = []; let saiu = 0, k = 0;
    for (let t = 0; t <= fimT; t += 5) {
      while (k < tempos.length && tempos[k] < t) saiu += L.drops[tempos[k++]];
      pts.push([t, Math.max(0, (L.plays - saiu) / L.plays)]);
    }
    return { lead, plays: L.plays, pts, pt: L.pt, dur: fimT };
  }).sort((a, b) => a.lead.localeCompare(b.lead));
}
const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
function graficoRetencao(alvo, series) {
  if (!alvo) return;
  if (!series.length) { alvo.innerHTML = '<div class="vazio">Sem dados da VSL no período.</div>'; return; }
  const W = Math.max(320, Math.round(alvo.clientWidth || 1000)), H = W < 600 ? 230 : 300, m = { l: 40, r: 10, t: 16, b: 30 };
  const maxT = Math.max(...series.map((s) => s.dur));
  const x = (t) => m.l + (t / maxT) * (W - m.l - m.r), y = (p) => m.t + (1 - p) * (H - m.t - m.b);
  let g = '';
  for (const p of [0, 0.25, 0.5, 0.75, 1]) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(p)}" y2="${y(p)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${y(p) + 4}" text-anchor="end" class="eixo">${p * 100}%</text>`;
  for (let t = 0; t <= maxT; t += W < 600 ? 300 : 120) g += `<text x="${x(t)}" y="${H - 8}" text-anchor="middle" class="eixo">${t / 60}min</text>`;
  g += `<line x1="${x(60)}" x2="${x(60)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--axis)" stroke-dasharray="3 4"/><text x="${x(60) + 4}" y="${m.t + 10}" class="eixo">1º min</text>`;
  const pt = series.find((s) => s.pt)?.pt;
  if (pt) g += `<line x1="${x(pt)}" x2="${x(pt)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--bad)" stroke-dasharray="4 4"/><text x="${x(pt) - 4}" y="${m.t + 10}" text-anchor="end" class="eixo" style="fill:var(--bad)">pitch ${mmss(pt)}</text>`;
  for (const s of series) {
    const d = s.pts.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join('');
    g += `<path d="${d}" fill="none" stroke="${LEADS_VSL[s.lead] || '#888'}" stroke-width="2.2" stroke-linejoin="round"/>`;
  }
  g += `<line id="ret-cursor" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink-3)" opacity="0"/>`;
  alvo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="graf-ret" role="img" aria-label="Curva de retenção da VSL por lead">${g}<rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent" id="ret-area"/></svg>`;
  const svg = alvo.querySelector('svg'), cur = alvo.querySelector('#ret-cursor');
  alvo.querySelector('#ret-area').onmousemove = (ev) => {
    const bb = svg.getBoundingClientRect();
    const t = Math.max(0, Math.min(maxT, ((ev.clientX - bb.left) / bb.width * W - m.l) / (W - m.l - m.r) * maxT));
    const t5 = Math.round(t / 5) * 5;
    cur.setAttribute('x1', x(t5)); cur.setAttribute('x2', x(t5)); cur.setAttribute('opacity', 1);
    mostrarTip(`<div class="t">Aos ${mmss(t5)} do vídeo</div>${series.map((s) => {
      const p = s.pts[Math.min(s.pts.length - 1, t5 / 5)]?.[1];
      return `<div class="r"><span><i style="background:${LEADS_VSL[s.lead]}"></i>Lead ${s.lead}</span><b class="num">${pn(p)} · ${fmtN(p * s.plays)}</b></div>`;
    }).join('')}`, ev);
  };
  alvo.querySelector('#ret-area').onmouseleave = () => { esconderTip(); cur.setAttribute('opacity', 0); };
}
function tabelaLeads(rows) {
  const leads = [...new Set(rows.filter((r) => r.plays).map((r) => r.lead).filter(Boolean))].sort();
  if (!leads.length) return '<div class="vazio">Sem dados da VSL no período.</div>';
  const t = Object.fromEntries(leads.map((l) => [l, somaVsl(rows.filter((r) => r.lead === l))]));
  const linhas = [
    ['Carregaram o vídeo', (x) => x.views, fmtN, null],
    ['Deram play', (x) => x.plays, fmtN, null],
    ['Play rate', (x) => x.playRate, pn, 1],
    ['Passaram do 1º minuto', (x) => x.ret1, pn, 1],
    ['Engajamento médio', (x) => x.eng, pn, 1],
    ['Chegaram ao pitch', (x) => x.pitchRate, pn, 1],
    ['Clicaram no botão', (x) => x.clickRate, pn, 1],
    ['Vendas (VTurb)', (x) => x.conv, fmtN, 1],
    ['Conversão (vendas ÷ plays)', (x) => (x.plays ? x.conv / x.plays : NaN), pn, 1],
    ['Receita por visitante (RPV)', (x) => x.rpv, Rn, 1],
  ];
  return `<div class="tabela-wrap"><table class="num tabela-leads">
    <thead><tr><th></th>${leads.map((l) => `<th class="r">${bolinha(LEADS_VSL[l] || '#888', 'Lead ' + l)}Lead ${l}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(([rot, fn, fmt, compara]) => {
      const vals = leads.map((l) => fn(t[l]));
      const max = compara && leads.length > 1 ? Math.max(...vals.filter(isFinite)) : NaN;
      return `<tr style="cursor:default"><td>${rot}</td>${vals.map((v) => `<td class="r">${v === max && isFinite(v) && v > 0 ? `<span class="chip ok">${fmt(v)}</span>` : fmt(v)}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
}
function viewFunil(el) {
  const per = periodoFunil(), ant = anteriorFunil(per);
  const f = dadosFunil(per.ini, per.fim), fa = dadosFunil(ant.ini, ant.fim);
  const v = f.vsl, va = fa.vsl;
  const rowsVsl = S.vsl.filter((r) => r.data >= per.ini && r.data <= per.fim);
  const varK = (a, b) => (isFinite(a) && isFinite(b) && b > 0 ? `<span class="fn-var ${a >= b ? 'ok' : 'bad'}">${a >= b ? '▲' : '▼'} ${pct(Math.abs(a / b - 1))}</span> <span class="muted">vs ${esc(ant.rot)}</span>` : '');
  const conv = v.plays ? f.vendas / v.plays : NaN, convA = va.plays ? fa.vendas / va.plays : NaN;
  const ptSeg = Number(S.vsl.find((r) => r.pt)?.pt) || 0;
  const ultima = S.vsl.map((r) => r.atualizado_em).sort().pop();
  // Dia a dia
  const dias = []; for (let d = per.fim; d >= per.ini; d = somaDias(d, -1)) dias.push(d);
  const linhaDia = (d) => {
    const x = dadosFunil(d, d), q = x.vsl;
    if (!q.views && !x.ads.impressoes) return '';
    return `<tr style="cursor:default"><td>${dataBR(d)}</td><td class="r">${fmtN(x.ads.lpv)}</td><td class="r">${fmtN(q.plays)}</td><td class="r">${pn(q.playRate)}</td><td class="r">${pn(q.ret1)}</td><td class="r">${pn(q.pitchRate)}</td><td class="r esconde-mobile">${fmtN(q.cliques)}</td><td class="r esconde-mobile">${fmtN(x.ads.checkouts)}</td><td class="r">${x.vendas}</td><td class="r">${q.plays ? pct(x.vendas / q.plays) : '—'}</td></tr>`;
  };

  el.innerHTML = `
    <div class="card-head" style="margin-bottom:12px">
      <span class="muted">${per.rot}, comparado com ${esc(ant.rot)} · VSL atualizada ${ultima ? new Date(ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}</span>
    </div>
    <div class="grid kpis">
      <div class="card kpi"><div class="rotulo">▶️ Play rate</div><div class="valor">${pn(v.playRate)}</div><div class="det">${fmtN(v.plays)} plays de ${fmtN(v.views)} que carregaram</div><div class="det">${varK(v.playRate, va.playRate)}</div></div>
      <div class="card kpi"><div class="rotulo">⏱️ Passaram do 1º minuto</div><div class="valor">${pn(v.ret1)}</div><div class="det">engajamento médio: ${pn(v.eng)} do vídeo</div><div class="det">${varK(v.ret1, va.ret1)}</div></div>
      <div class="card kpi"><div class="rotulo">🎯 Chegaram ao pitch</div><div class="valor">${pn(v.pitchRate)}</div><div class="det">${fmtN(v.pitch)} pessoas${ptSeg ? ` · pitch aos ${mmss(ptSeg)}` : ''} · ${pn(v.clickRate)} clicaram</div><div class="det">${varK(v.pitchRate, va.pitchRate)}</div></div>
      <div class="card kpi"><div class="rotulo">💰 Conversão da VSL</div><div class="valor">${pn(conv)}</div><div class="det">${f.vendas} vendas ÷ ${fmtN(v.plays)} plays · ${Rn(v.plays ? f.bruto / v.plays : NaN)} por play</div><div class="det">${varK(conv, convA)}</div></div>
    </div>

    <div class="card mt">
      <div class="card-head"><div><h2>🔻 Funil completo</h2><p class="muted">Do anúncio até a venda, passando pela VSL · cada taxa mostra quantos passaram da etapa anterior</p></div></div>
      ${f.ads.impressoes || v.views ? funilVSL(f, fa, ant.rot) : '<div class="vazio">Sem dados no período.</div>'}
      <p class="nota">A largura das faixas usa escala logarítmica, senão as últimas etapas sumiriam. As etapas do anúncio vêm do Meta, as da VSL do VTurb e as vendas são as reais da Pagar.me (pedidos com TAE). "Carregaram a VSL" pode passar das visitas porque a página também recebe tráfego de fora dos anúncios. O checkout pode passar dos cliques no botão da VSL porque a página tem botões fora do vídeo. 🟢🟡🔴 seguem as mesmas réguas do boletim.</p>
    </div>

    <div class="card mt">
        <div class="card-head"><div><h2>📉 Retenção da VSL</h2><p class="muted">% de quem deu play que ainda estava assistindo em cada momento</p></div>
          <div class="legend">${curvaRetencao(rowsVsl).map((s) => `<span><i style="background:${LEADS_VSL[s.lead]}"></i>Lead ${s.lead}</span>`).join('')}</div></div>
        <div id="graf-ret"></div>
        <p class="nota">Passe o mouse na curva para ver quantas pessoas ainda assistiam em cada ponto. A linha vermelha marca o pitch.</p>
    </div>
    <div class="card mt">
        <div class="card-head"><div><h2>🆚 Teste de leads</h2><p class="muted">Cada lead no período · em verde, o melhor de cada linha</p></div></div>
        ${tabelaLeads(rowsVsl)}
        <p class="nota">Vendas e receita por lead são as que o VTurb atribui (podem não bater com a Pagar.me). Com menos de ~100 plays por lead, a diferença ainda é ruído.</p>
    </div>

    <div class="card mt">
      <div class="card-head"><div><h2>📅 Dia a dia</h2><p class="muted">Funil da VSL por dia</p></div></div>
      <div class="tabela-wrap"><table class="num">
        <thead><tr><th>Dia</th><th class="r">Visitas</th><th class="r">Plays</th><th class="r">Play rate</th><th class="r">1º min</th><th class="r">Pitch</th><th class="r esconde-mobile">Cliques botão</th><th class="r esconde-mobile">Checkouts</th><th class="r">Vendas</th><th class="r">Conv. (÷ plays)</th></tr></thead>
        <tbody>${dias.map(linhaDia).join('') || '<tr><td colspan="10" class="vazio">Sem dados.</td></tr>'}</tbody>
      </table></div>
    </div>`;

  graficoRetencao(el.querySelector('#graf-ret'), curvaRetencao(rowsVsl));
}

/* =========================================================
   SIMULADOR DE CENÁRIOS
   ========================================================= */
// Sugestões a partir dos dados reais: anúncios dos dias com gasto registrado nos últimos 30 dias,
// conversões e preços dos últimos 60 dias, custos fixos do mês atual (competência, anuais divididas).
function sugestoesSim() {
  const hoje = ontemStr(), d30 = somaDias(hoje, -29), d60 = somaDias(hoje, -59); // janelas fechadas até ontem
  const diasAds = new Set(S.gastos.filter((g) => g.data >= d30 && g.data <= hoje && Number(g.gasto) > 0).map((g) => g.data));
  const investAds = S.gastos.filter((g) => diasAds.has(g.data)).reduce((t, g) => t + Number(g.gasto), 0);
  const taeAds = S.vendas.filter((v) => v.status === 'paid' && diasAds.has(diaLocal(v.data_venda)) && ehTAE(v)).length;
  const v60 = S.vendas.filter((v) => v.status === 'paid' && diaLocal(v.data_venda) >= d60 && diaLocal(v.data_venda) <= hoje);
  const tae = v60.filter(ehTAE), nT = tae.length;
  const nB = v60.filter(temBump).length, nU = v60.filter(temUpsell).length;
  const brutoTot = v60.reduce((t, v) => t + Number(v.valor_bruto), 0);
  const gw = v60.reduce((t, v) => t + custoVenda(v), 0);
  const mesAtual = mesDe(hoje);
  const p = projecaoMes(mesAtual);
  const cPro = catNome('Pró-labore e retiradas');
  const pro = S.lanc.filter((l) => l.tipo === 'despesa' && l.categoria_id === cPro).reduce((t, l) => t + valorComp(l, mesAtual), 0);
  const outros30 = S.vendas.filter((v) => v.status === 'paid' && diaLocal(v.data_venda) >= d30 && diaLocal(v.data_venda) <= hoje).reduce((t, v) => t + valorDe([v], 'outro'), 0);
  const dias = diasAds.size;
  return {
    invest: { v: dias ? Math.round(investAds / dias * 30) : 0, fonte: dias ? `média de ${R(investAds / dias)}/dia nos ${dias} dias com anúncios` : 'sem dados de anúncios' },
    cpa: { v: taeAds ? Math.round(investAds / taeAds) : 60, fonte: taeAds ? `${R(investAds)} ÷ ${taeAds} vendas do TAE nesses dias` : 'estimativa' },
    ticket: { v: nT ? Math.round(valorDe(tae, 'tae') / nT) : 297, fonte: nT ? `média de ${nT} vendas do TAE (60 dias)` : 'preço cheio' },
    bump: { v: nT ? Math.round((nB / nT) * 1000) / 10 : 0, fonte: `${nB} bumps em ${nT} vendas do TAE` },
    precoBump: { v: nB ? Math.round(valorDe(v60, 'bump') / nB) : 47, fonte: nB ? 'preço médio pago (60 dias)' : 'estimativa' },
    upsell: { v: nT ? Math.round((nU / nT) * 1000) / 10 : 0, fonte: `${nU} upsells em ${nT} vendas do TAE` },
    precoUpsell: { v: nU ? Math.round(valorDe(v60, 'upsell') / nU) : 97, fonte: nU ? 'preço médio pago (60 dias)' : 'estimativa' },
    outras: { v: Math.round(outros30), fonte: 'mentoria e outros produtos nos últimos 30 dias' },
    gateway: { v: brutoTot ? Math.round((gw / brutoTot) * 1000) / 10 : 4, fonte: 'taxa real da Pagar.me (60 dias)' },
    impostos: { v: Math.round(ALIQ_TOTAL * 10000) / 100, fonte: 'PIS, COFINS, IRPJ e CSLL (Lucro Presumido)' },
    fixos: { v: Math.round(p.real.fixos - pro), fonte: `custos fixos de ${nomeMesC(mesAtual)} sem o pró-labore, anuais divididas` },
    prolabore: { v: Math.round(pro), fonte: `retiradas de ${nomeMesC(mesAtual)}` },
  };
}
const CAMPOS_SIM = [
  ['invest', '📣 Investimento em anúncios no mês', 'R$', 500],
  ['cpa', '🎯 Custo por venda do TAE (CPA)', 'R$', 1],
  ['ticket', '🟢 Valor médio pago no TAE', 'R$', 1],
  ['bump', '🟡 Conversão do order bump', '%', 0.5],
  ['precoBump', 'Preço do bump', 'R$', 1],
  ['upsell', '🔵 Conversão do upsell', '%', 0.5],
  ['precoUpsell', 'Preço do upsell', 'R$', 1],
  ['outras', '🟣 Outras vendas no mês (mentoria etc.)', 'R$', 100],
  ['gateway', 'Taxa do gateway', '%', 0.1],
  ['impostos', 'Impostos sobre o faturamento', '%', 0.1],
  ['fixos', '🏢 Custos fixos (sem pró-labore)', 'R$', 100],
  ['prolabore', '👤 Pró-labore e retiradas', 'R$', 500],
];
function calcSim(x) {
  const vendas = x.cpa > 0 ? x.invest / x.cpa : 0;
  const bruto = vendas * (x.ticket + (x.bump / 100) * x.precoBump + (x.upsell / 100) * x.precoUpsell) + x.outras;
  const gateway = bruto * x.gateway / 100, impostos = bruto * x.impostos / 100;
  const resultado = bruto - gateway - impostos - x.invest - x.fixos - x.prolabore;
  const c = (x.gateway + x.impostos) / 100;
  const roas = x.invest ? bruto / x.invest : NaN;
  const margem = 1 - c - (roas > 0 ? 1 / roas : 1);
  const meta = margem > 0 ? (x.fixos + x.prolabore) / margem : Infinity;
  const roasMin = x.invest ? ((x.fixos + x.prolabore) / x.invest + 1) / (1 - c) : NaN;
  const cpaMax = isFinite(roasMin) && roasMin > 0 ? (x.ticket + (x.bump / 100) * x.precoBump + (x.upsell / 100) * x.precoUpsell) / (roasMin - x.outras / x.invest) : NaN;
  return { vendas, bruto, gateway, impostos, resultado, roas, margem, meta, roasMin, cpaMax };
}
function viewSim(el) {
  const sug = sugestoesSim();
  let salvo = null; try { salvo = JSON.parse(localStorage.getItem('sim') || 'null'); } catch { /* sem storage */ }
  const x = {}; for (const [k] of CAMPOS_SIM) x[k] = salvo && isFinite(salvo[k]) ? salvo[k] : sug[k].v;
  const guardar = () => { try { localStorage.setItem('sim', JSON.stringify(x)); } catch { /* ok */ } };
  const fmtCampo = (k, v) => (CAMPOS_SIM.find((c) => c[0] === k)[2] === '%' ? String(v).replace('.', ',') : Math.round(v).toLocaleString('pt-BR'));
  const sigla = (k) => CAMPOS_SIM.find((c) => c[0] === k)[2];
  const cenarios = [
    ['base', '📍 Hoje (últimos 30 dias)', () => { for (const [k] of CAMPOS_SIM) x[k] = sug[k].v; }],
    ['escala', '🚀 Escalar +50% (CPA +15%)', () => { x.invest = Math.round(sug.invest.v * 1.5); x.cpa = Math.round(sug.cpa.v * 1.15); }],
    ['bump', '🟡 Bump também no Pix (+10 p.p.)', () => { x.bump = Math.round((sug.bump.v + 10) * 10) / 10; }],
    ['pro', '✂️ Pró-labore de R$ 10 mil', () => { x.prolabore = 10000; }],
  ];
  el.innerHTML = `
    <div class="sim-cenarios">${cenarios.map(([k, n]) => `<button type="button" class="btn btn-sm" data-cen="${k}">${n}</button>`).join('')}</div>
    <div class="sim-grid mt">
      <div class="card">
        <div class="card-head"><div><h2>🎛️ Premissas</h2><p class="muted">Já vêm preenchidas com os seus números reais. Mude só o que quiser testar.</p></div></div>
        <div class="sim-campos">${CAMPOS_SIM.map(([k, n, u, passo]) => `
          <label class="sim-campo" data-campo="${k}">
            <span class="sim-nome">${n}</span>
            <span class="sim-input"><em>${u === 'R$' ? 'R$' : ''}</em><input inputmode="decimal" name="${k}" value="${fmtCampo(k, x[k])}" data-passo="${passo}"><em>${u === '%' ? '%' : ''}</em>
              <button type="button" class="sim-volta" data-volta="${k}" title="Voltar ao valor sugerido">↺</button></span>
            <small class="sim-fonte">Sugerido: <b>${u === 'R$' ? R(sug[k].v) : fmtCampo(k, sug[k].v) + '%'}</b> · ${esc(sug[k].fonte)}</small>
          </label>`).join('')}</div>
      </div>
      <div>
        <div class="card sim-res" id="sim-res"></div>
        <div class="card mt"><div class="card-head"><div><h2>🧭 Mapa de cenários</h2><p class="muted">Resultado do mês para cada combinação de verba e custo por venda. O quadro com borda é o cenário atual.</p></div></div>
          <div id="sim-mapa" class="tabela-wrap"></div>
          <p class="nota">Ao escalar a verba, o custo por venda costuma subir. Olhe a linha da verba que você quer e veja até que CPA o mês ainda fecha no azul.</p></div>
      </div>
    </div>`;
  const res = el.querySelector('#sim-res'), mapa = el.querySelector('#sim-mapa');
  const sinal = (v) => `${v < 0 ? '−' : ''}${R(Math.abs(v))}`;
  const pinta = () => {
    const r = calcSim(x);
    const linha = (n, v, neg) => `<tr><td>${n}</td><td class="r">${neg ? '−' : ''}${R(Math.abs(v))}</td></tr>`;
    res.innerHTML = `
      <div class="card-head"><div><h2>📊 Resultado do mês simulado</h2></div></div>
      <div class="sim-big ${r.resultado < 0 ? 'neg' : 'pos'}"><span>${r.resultado < 0 ? 'Prejuízo' : 'Lucro'}</span><b class="num">${sinal(r.resultado)}</b><small>margem ${pct(r.bruto ? r.resultado / r.bruto : NaN)} · ROAS ${fmtRoas(r.roas)} · ${Math.round(r.vendas)} vendas do TAE</small></div>
      <table class="num regime-tab"><tbody>
        ${linha('Faturamento bruto', r.bruto)}${linha('Gateway', r.gateway, true)}${linha('Impostos', r.impostos, true)}
        ${linha('Anúncios', x.invest, true)}${linha('Custos fixos', x.fixos, true)}${linha('Pró-labore', x.prolabore, true)}
        <tr class="linha-total"><td>Resultado</td><td class="r ${r.resultado < 0 ? 'neg' : 'pos'}"><b>${sinal(r.resultado)}</b></td></tr></tbody></table>
      <div class="eq-grid sim-eq">
        <div><span>Faturamento para empatar</span><b class="num">${isFinite(r.meta) ? R(r.meta) : '—'}</b><small>com este ROAS e estas taxas</small></div>
        <div><span>ROAS para empatar</span><b class="num">${fmtRoas(r.roasMin)}</b><small>com esta verba</small></div>
        <div><span>CPA máximo para empatar</span><b class="num">${isFinite(r.cpaMax) && r.cpaMax > 0 ? R(r.cpaMax) : '—'}</b><small>hoje ${R(x.cpa)}</small></div>
      </div>`;
    const invs = [0.5, 0.75, 1, 1.25, 1.5, 2].map((f) => Math.round(x.invest * f / 100) * 100);
    const cpas = [0.8, 0.9, 1, 1.1, 1.2, 1.35].map((f) => Math.round(x.cpa * f));
    const lim = Math.max(1, ...invs.flatMap((iv) => cpas.map((cp) => Math.abs(calcSim({ ...x, invest: iv, cpa: cp }).resultado))));
    mapa.innerHTML = `<table class="num sim-mapa"><thead><tr><th>Verba \\ CPA</th>${cpas.map((cp) => `<th class="r">${R(cp)}</th>`).join('')}</tr></thead><tbody>
      ${invs.map((iv, i) => `<tr><th>${Rk(iv)}</th>${cpas.map((cp, j) => { const rr = calcSim({ ...x, invest: iv, cpa: cp }); const a = Math.min(1, Math.abs(rr.resultado) / lim); const cor = rr.resultado < 0 ? `rgba(220,60,60,${0.08 + a * 0.32})` : `rgba(40,110,220,${0.08 + a * 0.32})`;
        return `<td class="r${i === 2 && j === 2 ? ' sim-atual' : ''}" style="background:${cor}" title="ROAS ${fmtRoas(rr.roas)}"><b>${rr.resultado < 0 ? '−' : ''}${Rk(Math.abs(rr.resultado))}</b><small>ROAS ${fmtRoas(rr.roas)}</small></td>`; }).join('')}</tr>`).join('')}
    </tbody></table>`;
    el.querySelectorAll('.sim-campo').forEach((c) => { const k = c.dataset.campo; c.classList.toggle('mudado', Math.abs(x[k] - sug[k].v) > 1e-9); });
  };
  el.querySelectorAll('.sim-input input').forEach((inp) => {
    inp.oninput = () => { const n = paraNumero(inp.value); if (isFinite(n)) { x[inp.name] = n; guardar(); pinta(); } };
    inp.onblur = () => { inp.value = fmtCampo(inp.name, x[inp.name]); };
    inp.onkeydown = (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const pas = Number(inp.dataset.passo); x[inp.name] = Math.max(0, Math.round((x[inp.name] + (e.key === 'ArrowUp' ? pas : -pas)) * 100) / 100); inp.value = fmtCampo(inp.name, x[inp.name]); guardar(); pinta(); } };
  });
  el.querySelectorAll('[data-volta]').forEach((b) => b.onclick = (e) => { e.preventDefault(); const k = b.dataset.volta; x[k] = sug[k].v; el.querySelector(`input[name=${k}]`).value = fmtCampo(k, x[k]); guardar(); pinta(); });
  el.querySelectorAll('[data-cen]').forEach((b) => b.onclick = () => { cenarios.find((c) => c[0] === b.dataset.cen)[2](); guardar(); viewSim(el); });
  pinta();
}

/* =========================================================
   VENDAS
   ========================================================= */
// Bolinha de identificação rápida por produto
const COR_PRODUTO = [
  [/acesso vital/i, '#f2b705', 'Acesso Vitalício'],
  [/raio[- ]?x/i, '#2f7de1', 'Upsell Raio-X'],
  [/mentoria|super comunica/i, '#8b5cf6', 'Mentoria'],
  [/\btae\b|treino de aumento/i, '#22a447', 'TAE'],
];
const bolinha = (cor, titulo) => `<i class="bolinha" style="background:${cor}" title="${esc(titulo)}"></i>`;
function bolinhasVenda(v) {
  if (v.status !== 'paid') return bolinha('#e5484d', v.status === 'refunded' ? 'Reembolso' : 'Chargeback');
  return (v.produto || '').split(' + ').map((item) => {
    const c = COR_PRODUTO.find(([re]) => re.test(item));
    return c ? bolinha(c[1], c[2]) : bolinha('#a0a0a0', item || 'Outro produto');
  }).join('');
}

// Nota fiscal da venda: casa pelo código do pedido (OnProfit) e, se não achar, por e-mail + valor
function notaDaVenda(v) {
  const ok = (n) => n.status === 'Autorizada';
  if (v.codigo) { const n = S.notas.find((x) => x.external_id === v.codigo && ok(x)); if (n) return n; }
  const t = new Date(v.data_venda).getTime();
  return S.notas.find((x) => ok(x) && x.cliente_email && v.cliente_email && x.cliente_email.toLowerCase() === v.cliente_email.toLowerCase()
    && Math.abs(Number(x.valor) - Number(v.valor_bruto)) < 1 && Math.abs(new Date(x.emissao).getTime() - t) < 5 * 86400000) || null;
}
function chipNota(v) {
  if (v.status !== 'paid') return '';
  const n = notaDaVenda(v);
  if (n) return `<span class="chip ok chip-nota" title="${n.tipo === 'nfse' ? 'NFS-e' : 'NF-e'} nº ${esc(n.numero || '')}">✓ NF</span>`;
  const horas = (Date.now() - new Date(v.data_venda).getTime()) / 3600000;
  return horas > 48 ? '<span class="chip warn chip-nota" title="Venda há mais de 2 dias sem nota fiscal autorizada">! Sem nota</span>' : '<span class="chip neutro chip-nota" title="Aguardando emissão">○ Nota</span>';
}

// Rosca com as formas de pagamento e barras com as parcelas do cartão
function graficosPagamento(pagas) {
  const tipoPg = (v) => (v.origem === 'manual' ? 'fora' : v.meio === 'credit_card' ? 'cartao' : v.meio === 'pix' ? 'pix' : v.meio === 'boleto' ? 'boleto' : 'fora');
  const TIPOS = [['pix', 'Pix', '#14a38b'], ['cartao', 'Cartão', '#2f6fde'], ['boleto', 'Boleto', '#e0a106'], ['fora', 'Por fora', '#8b5cf6']];
  const g = Object.fromEntries(TIPOS.map(([k]) => [k, { n: 0, v: 0 }]));
  for (const v of pagas) { const k = tipoPg(v); g[k].n++; g[k].v += Number(v.valor_bruto); }
  const totN = pagas.length, totV = pagas.reduce((t, v) => t + Number(v.valor_bruto), 0);
  const dica = (titulo, n, base, rotBase, valor) => esc(`<b>${titulo}</b><br>${pct(base ? n / base : 0)} ${rotBase}<br>${R(valor)}${n ? ` · ticket ${R(valor / n)}` : ''}`);
  const maior = TIPOS.filter(([k]) => g[k].n).sort((a, b) => g[b[0]].n - g[a[0]].n)[0];
  // Rosca em SVG (fatias por quantidade de vendas), 2px de espaço entre as fatias
  const R0 = 54, R1 = 34, C = 64;
  let ang = -Math.PI / 2;
  const fatias = TIPOS.filter(([k]) => g[k].n).map(([k, nome, cor]) => {
    const frac = g[k].n / totN, a0 = ang, a1 = ang + frac * 2 * Math.PI; ang = a1;
    const t = dica(nome, g[k].n, totN, 'das vendas', g[k].v);
    if (frac >= 0.9999) return `<circle class="fatia" data-tip="${t}" cx="${C}" cy="${C}" r="${(R0 + R1) / 2}" fill="none" stroke="${cor}" stroke-width="${R0 - R1}"></circle>`;
    const pt = (r, a) => `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    return `<path d="M ${pt(R0, a0)} A ${R0} ${R0} 0 ${big} 1 ${pt(R0, a1)} L ${pt(R1, a1)} A ${R1} ${R1} 0 ${big} 0 ${pt(R1, a0)} Z" fill="${cor}" stroke="var(--surface)" stroke-width="2" class="fatia" data-tip="${t}"></path>`;
  }).join('');
  const rosca = `<svg viewBox="0 0 128 128" width="150" height="150" role="img" aria-label="Formas de pagamento">${fatias}
    <text x="64" y="62" text-anchor="middle" class="rosca-n">${maior ? Math.round((g[maior[0]].n / totN) * 100) : 0}%</text><text x="64" y="78" text-anchor="middle" class="rosca-rot">${maior ? maior[1] : ''}</text></svg>`;
  const legenda = TIPOS.map(([k, nome, cor]) => `<tr${g[k].n ? ` data-tip="${dica(nome, g[k].n, totN, 'das vendas', g[k].v)}"` : ' class="apagado"'}><td>${bolinha(cor, nome)}${nome}</td><td class="r"><b>${pct(totN ? g[k].n / totN : 0)}</b></td><td class="r">${R(g[k].v)}</td></tr>`).join('');
  // Parcelas do cartão
  const cart = pagas.filter((v) => tipoPg(v) === 'cartao');
  const parc = Array.from({ length: 12 }, (_, i) => ({ p: i + 1, n: 0, v: 0 }));
  for (const v of cart) { const i = Math.min(12, Math.max(1, Number(v.parcelas) || 1)) - 1; parc[i].n++; parc[i].v += Number(v.valor_bruto); }
  const maxN = Math.max(1, ...parc.map((x) => x.n));
  const media = cart.length ? cart.reduce((t, v) => t + (Number(v.parcelas) || 1), 0) / cart.length : 0;
  const barras = parc.map((x) => `<div class="pc-col" data-tip="${dica(x.p === 1 ? 'À vista (1x)' : `${x.p}x no cartão`, x.n, cart.length, 'do cartão', x.v)}">
      <span class="pc-n">${x.n ? pct(x.n / cart.length).replace(',0%', '%') : ''}</span><span class="pc-barra" style="height:${x.n ? Math.max(4, (x.n / maxN) * 100) : 0}%"></span><span class="pc-rot">${x.p}x</span></div>`).join('');
  return `<div class="grid cols-2 mt">
    <div class="card"><div class="card-head"><div><h2>💳 Formas de pagamento</h2><p class="muted">% das vendas do período em cada forma de pagamento</p></div></div>
      <div class="rosca-wrap">${rosca}<table class="num rosca-leg"><thead><tr><th></th><th class="r">% das vendas</th><th class="r">Valor</th></tr></thead><tbody>${legenda}</tbody></table></div></div>
    <div class="card"><div class="card-head"><div><h2>🔢 Parcelas no cartão</h2><p class="muted">% das vendas no cartão em cada parcela · média de ${media.toFixed(1).replace('.', ',')} parcelas</p></div></div>
      ${cart.length ? `<div class="pc-graf">${barras}</div><p class="nota">Acima de 1x, o cliente paga os juros do parcelamento: por isso a venda em 12x sai por mais que a à vista.</p>` : '<div class="vazio">Nenhuma venda no cartão neste mês.</div>'}</div>
  </div>`;
}

function viewVendas(el) {
  const cb = catById();
  const qv = S.buscaVenda.trim().toLowerCase();
  const casa = (v) => `${v.cliente_nome || ''} ${v.cliente_email || ''} ${v.produto || ''}`.toLowerCase().includes(qv);
  let lista = qv ? S.vendas.filter(casa).sort((a, b) => b.data_venda.localeCompare(a.data_venda)) : null;
  const per = periodoAtual();
  const vs = S.vendas.filter((v) => naJanela(diaLocal(v.data_venda), per)).sort((a, b) => b.data_venda.localeCompare(a.data_venda));
  const pagas = vs.filter((v) => v.status === 'paid');
  const soma = (f) => pagas.reduce((t, v) => t + f(v), 0);
  const bruto = soma((v) => Number(v.valor_bruto)), gw = soma((v) => Number(v.taxa_gateway)), ant = soma((v) => Number(v.taxa_antecipacao)), imp = soma(impostoVenda);
  const liq = bruto - gw - ant - imp;
  // Pedidos: bump ou upsell cobrados separados não contam como venda nova (somam ao pedido do TAE)
  const ehAvulsoComplemento = (v) => !ehTAE(v) && (temBump(v) || temUpsell(v));
  const pedidos = pagas.filter((v) => !ehAvulsoComplemento(v)).length;
  const taes = pagas.filter(ehTAE);
  const ticketTAE = taes.length ? valorDe(taes, 'tae') / taes.length : 0;
  const semNota = S.notas.length ? pagas.filter((v) => v.origem !== 'manual' && !notaDaVenda(v) && (Date.now() - new Date(v.data_venda).getTime()) > 48 * 3600000) : [];
  const comNota = S.notas.length ? pagas.filter((v) => notaDaVenda(v)).length : 0;
  const estim = pagas.some((v) => v.antecipacao_estimada);
  const porProd = {};
  for (const v of pagas) { const k = v.categoria_id || 'x'; (porProd[k] ||= { n: 0, b: 0, c: 0, i: 0 }); porProd[k].n++; porProd[k].b += Number(v.valor_bruto); porProd[k].c += custoVenda(v); porProd[k].i += impostoVenda(v); }
  const meio = (v) => v.meio === 'credit_card' ? `Cartão ${v.parcelas > 1 ? v.parcelas + 'x' : 'à vista'}` : v.meio === 'pix' ? 'Pix' : v.meio === 'boleto' ? 'Boleto' : (MEIOS_MANUAIS.find(([k]) => k === v.meio)?.[1] || v.meio || '—');
  const statusV = (v) => v.status === 'paid' ? '' : `<span class="chip bad">${v.status === 'refunded' ? 'Estornada' : 'Chargeback'}</span>`;
  const pct2 = (a) => bruto ? ` <span class="muted">(${pct(a / bruto)})</span>` : '';
  el.innerHTML = `
    <div class="grid kpis">
      <div class="card kpi"><div class="rotulo">Vendas</div><div class="valor">${pedidos}</div><div class="det">Ticket médio ${R(pedidos ? bruto / pedidos : 0)} por pedido</div><div class="det">TAE sozinho: ${R(ticketTAE)}${pagas.length > pedidos ? ` · ${pagas.length - pedidos} bump/upsell cobrado à parte` : ''}</div></div>
      <div class="card kpi"><div class="rotulo">Faturamento bruto</div><div class="valor">${R(bruto)}</div><div class="det">o que os clientes pagaram (com juros)</div></div>
      <div class="card kpi"><div class="rotulo">Gateway + antecipação</div><div class="valor">${R(gw + ant)}</div><div class="det">${pct(bruto ? (gw + ant) / bruto : NaN)} do bruto${estim ? ' · antecipação estimada até o dia 1' : ''}</div><div class="det">Impostos (11,33%): ${R(imp)}</div></div>
      <div class="card kpi"><div class="rotulo">Líquido das vendas</div><div class="valor">${R(liq)}</div><div class="det">${pct(bruto ? liq / bruto : NaN)} do bruto, depois de taxas e impostos</div></div>
    </div>
    ${pagas.length ? graficosPagamento(pagas) : ''}
    ${S.notas.length ? `<div class="card mt nota-resumo ${semNota.length ? 'alerta-nota' : ''}"><b>Notas fiscais do mês:</b> ${comNota} de ${pagas.length} vendas com nota autorizada${semNota.length ? ` · <span class="chip warn">! ${semNota.length} venda(s) há mais de 2 dias sem nota</span> <button type="button" class="btn btn-sm" id="ver-sem-nota">Ver quais</button>` : ' · <span class="chip ok">✓ tudo em dia</span>'}</div>` : ''}
    <div class="card mt">
      <div class="card-head"><h2>Por produto</h2></div>
      <div class="tabela-wrap"><table class="num"><thead><tr><th>Produto</th><th class="r">Vendas</th><th class="r">Bruto</th><th class="r">Gateway</th><th class="r">Impostos</th><th class="r">Líquido</th></tr></thead>
      <tbody>${Object.entries(porProd).sort((a, b) => b[1].b - a[1].b).map(([k, p]) => `<tr style="cursor:default"><td>${esc(cb[k]?.nome || 'Sem categoria')}</td><td class="r">${p.n}</td><td class="r">${R(p.b)}</td><td class="r">−${R(p.c)}</td><td class="r">−${R(p.i)}</td><td class="r"><b>${R(p.b - p.c - p.i)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="vazio">Nenhuma venda no período.</td></tr>'}</tbody>
      ${pagas.length ? `<tfoot><tr><td>Total</td><td class="r">${pagas.length}</td><td class="r">${R(bruto)}</td><td class="r">−${R(gw + ant)}${pct2(gw + ant)}</td><td class="r">−${R(imp)}</td><td class="r">${R(liq)}</td></tr></tfoot>` : ''}</table></div>
    </div>
    <div class="card mt">
      <div class="card-head"><h2>${qv ? `Resultado da busca` : `Vendas · ${esc(per.rot)}`}</h2>
        <div class="filtros"><button type="button" class="btn btn-primary btn-sm" id="venda-manual">+ Venda manual</button><input type="search" id="busca-venda" placeholder="🔍 Buscar por nome, e-mail ou produto (todos os meses)" value="${esc(S.buscaVenda)}" style="min-width:320px"><span class="muted">${(lista || vs).length} registro(s)</span></div></div>
      <div class="legenda-bolinhas">${bolinha('#22a447', 'TAE')} TAE ${bolinha('#f2b705', 'Acesso Vitalício')} Acesso Vitalício ${bolinha('#2f7de1', 'Upsell Raio-X')} Upsell Raio-X ${bolinha('#8b5cf6', 'Mentoria')} Mentoria ${bolinha('#a0a0a0', 'Outros')} Outros ${bolinha('#e5484d', 'Reembolso')} Reembolso / chargeback</div>
      <div class="tabela-wrap"><table>
        <thead><tr><th>Data</th><th>Produto e comprador</th><th class="esconde-mobile">E-mail</th><th class="esconde-mobile">Pagamento</th><th class="r">Bruto</th><th class="r esconde-mobile">Gateway</th><th class="r esconde-mobile">Impostos</th><th class="r">Líquido</th></tr></thead>
        <tbody>${(S.filtroSemNota ? (lista || vs).filter((v) => v.status === 'paid' && v.origem !== 'manual' && !notaDaVenda(v) && (Date.now() - new Date(v.data_venda).getTime()) > 48 * 3600000) : (lista || vs)).map((v) => { const c = custoVenda(v), i = impostoVenda(v); return `<tr ${v.origem === 'manual' ? `data-venda-manual="${esc(v.charge_id)}" style="cursor:pointer" title="Venda manual · clique para editar"` : 'style="cursor:default"'}>
          <td class="num">${qv ? dataBRc(diaLocal(v.data_venda)) : dataBR(diaLocal(v.data_venda))}<small class="muted" style="display:block;font-size:11px">${new Date(v.data_venda).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></td>
          <td class="desc"><span class="bolinhas">${bolinhasVenda(v)}</span>${esc(v.produto || cb[v.categoria_id]?.nome || '—')} ${statusV(v)} ${v.origem === 'manual' ? '<span class="chip neutro">✍️ Manual</span>' : (S.notas.length ? chipNota(v) : '')}<small class="recuo">${esc(v.cliente_nome || '—')}</small></td>
          <td class="esconde-mobile email">${v.cliente_email ? `<button type="button" class="copiar" data-copiar="${esc(v.cliente_email)}" title="Clique para copiar">${esc(v.cliente_email)}</button>` : '—'}</td>
          <td class="esconde-mobile" style="white-space:nowrap">${meio(v)}</td>
          <td class="r num">${R(v.valor_bruto)}</td>
          <td class="r num esconde-mobile" title="Taxa ${R(v.taxa_gateway)} + antecipação ${R(v.taxa_antecipacao)}${v.antecipacao_estimada ? ' (estimada)' : ''}">−${R(c)}${v.antecipacao_estimada ? '*' : ''}</td>
          <td class="r num esconde-mobile">−${R(i)}</td>
          <td class="r num"><b>${v.status === 'paid' ? R(Number(v.valor_bruto) - c - i) : '—'}</b></td></tr>`; }).join('') || `<tr><td colspan="8" class="vazio">${qv ? 'Nenhuma venda encontrada para essa busca.' : 'Nenhuma venda no período.'}</td></tr>`}</tbody>
      </table></div>
      <p class="nota">Gateway = taxa real da Pagar.me (e antecipação, quando houver). Impostos: PIS 0,65% + COFINS 3% + IRPJ 4,8% + CSLL 2,88% = 11,33% do bruto.</p>
    </div>`;
  el.querySelectorAll('[data-copiar]').forEach((bt) => bt.onclick = async () => {
    const txt = bt.dataset.copiar;
    try { await navigator.clipboard.writeText(txt); }
    catch { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    toast(`E-mail copiado: ${txt}`);
  });
  el.querySelectorAll('[data-tip]').forEach((n) => {
    n.addEventListener('mousemove', (ev) => mostrarTip(n.dataset.tip, ev));
    n.addEventListener('mouseleave', esconderTip);
    n.addEventListener('click', (ev) => mostrarTip(n.dataset.tip, ev));
  });
  el.querySelector('#venda-manual').onclick = () => modalVendaManual(null);
  el.querySelectorAll('[data-venda-manual]').forEach((tr) => tr.onclick = (ev) => { if (ev.target.closest('button')) return; modalVendaManual(S.vendas.find((v) => v.charge_id === tr.dataset.vendaManual)); });
  const vsn = el.querySelector('#ver-sem-nota');
  if (vsn) vsn.onclick = () => { S.filtroSemNota = !S.filtroSemNota; render(); };
  const b$ = el.querySelector('#busca-venda');
  b$.oninput = () => { S.buscaVenda = b$.value; const pos = b$.selectionStart; render(); const n = document.getElementById('busca-venda'); n.focus(); n.setSelectionRange(pos, pos); };
}

/* =========================================================
   LANÇAMENTOS
   ========================================================= */
function viewLanc(el) {
  const cb = catById();
  const f = S.filtro;
  const q = f.q.trim().toLowerCase();
  const lista = S.lanc
    .filter((l) => mesDe(l.vencimento) === S.mes)
    .filter((l) => f.tipo === 'todos' || l.tipo === f.tipo)
    .filter((l) => f.status === 'todos' || (f.status === 'pago' ? !!l.pagamento : !l.pagamento))
    .filter((l) => !f.cat || l.categoria_id === f.cat)
    .filter((l) => !q || `${l.descricao} ${l.observacao || ''} ${cb[l.categoria_id]?.nome || ''}`.toLowerCase().includes(q))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao));
  const tot = lista.reduce((a, l) => { a[l.tipo] += Number(l.valor); return a; }, { receita: 0, despesa: 0 });

  el.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div class="filtros">
          <input type="search" id="f-q" placeholder="Buscar…" value="${esc(f.q)}">
          <select id="f-tipo"><option value="todos">Receitas e despesas</option><option value="despesa">Só despesas</option><option value="receita">Só receitas</option></select>
          <select id="f-status"><option value="todos">Qualquer status</option><option value="aberto">Em aberto</option><option value="pago">Pagos/recebidos</option></select>
          <select id="f-cat"><option value="">Todas as categorias</option>${S.cats.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select>
        </div>
        <div class="filtros"><button type="button" class="btn" data-novo="receita">+ Receita</button><button type="button" class="btn btn-primary" data-novo="despesa">+ Despesa</button></div>
      </div>
      <div class="tabela-wrap"><table>
        <thead><tr><th>Venc.</th><th>Descrição</th><th class="esconde-mobile">Categoria</th><th class="esconde-mobile">Compet.</th><th>Status</th><th class="r">Valor</th><th></th></tr></thead>
        <tbody>${lista.length ? lista.map((l) => {
          const st = statusDe(l);
          return `<tr data-id="${l.id}">
            <td class="num">${dataBR(l.vencimento)}</td>
            <td class="desc">${esc(l.descricao)}${l.recorrencia_id ? ' <span class="chip neutro" title="Recorrente">↻</span>' : ''}${l.observacao ? `<small>${esc(l.observacao)}</small>` : ''}</td>
            <td class="esconde-mobile">${esc(cb[l.categoria_id]?.nome || '—')}</td>
            <td class="esconde-mobile num">${nomeMesC(mesDe(l.competencia))}</td>
            <td><span class="chip ${st.cls}">${st.ic} ${st.txt}</span></td>
            <td class="r num">${l.tipo === 'despesa' ? '−' : '+'} ${R(l.valor)}</td>
            <td class="r">${l.pagamento ? '' : `<button type="button" class="btn btn-sm" data-pagar="${l.id}">${l.tipo === 'receita' ? 'Recebido' : 'Pagar'}</button>`}</td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="vazio">Nenhum lançamento com esses filtros.</td></tr>'}</tbody>
        ${lista.length ? `<tfoot><tr><td colspan="3" class="esconde-mobile"></td><td colspan="2">Receitas ${R(tot.receita)} · Despesas ${R(tot.despesa)}</td><td class="r num">${R(tot.receita - tot.despesa)}</td><td></td></tr></tfoot>` : ''}
      </table></div>
    </div>`;

  el.querySelector('#f-tipo').value = f.tipo;
  el.querySelector('#f-status').value = f.status;
  el.querySelector('#f-cat').value = f.cat;
  const q$ = el.querySelector('#f-q');
  q$.oninput = () => { f.q = q$.value; const pos = q$.selectionStart; render(); const n = document.getElementById('f-q'); n.focus(); n.setSelectionRange(pos, pos); };
  el.querySelector('#f-tipo').onchange = (e) => { f.tipo = e.target.value; render(); };
  el.querySelector('#f-status').onchange = (e) => { f.status = e.target.value; render(); };
  el.querySelector('#f-cat').onchange = (e) => { f.cat = e.target.value; render(); };
  ligarLinhas(el);
  el.querySelectorAll('[data-novo]').forEach((b) => b.onclick = () => modalLanc(null, b.dataset.novo));
}
function ligarLinhas(el) {
  const prev = previstos();
  const abrirPrev = (id) => { const p = prev.find((x) => x.id === id); if (p) modalLanc(null, p.tipo, { ...p, valor: Math.round(p.valor * 100) / 100, id: undefined, virtual: undefined }); };
  el.querySelectorAll('tr[data-virtual]').forEach((tr) => tr.onclick = (ev) => { if (!ev.target.closest('button')) abrirPrev(tr.dataset.virtual); });
  el.querySelectorAll('[data-registrar]').forEach((b) => b.onclick = () => abrirPrev(b.dataset.registrar));
  el.querySelectorAll('tbody tr[data-id]').forEach((tr) => tr.onclick = (ev) => {
    if (ev.target.closest('button')) return;
    modalLanc(S.lanc.find((l) => l.id === tr.dataset.id));
  });
  el.querySelectorAll('[data-pagar]').forEach((b) => b.onclick = () => marcarPago(b.dataset.pagar, b));
}
async function marcarPago(id, btn) {
  if (btn) btn.disabled = true;
  const { error } = await sb.from('lancamentos').update({ pagamento: hojeStr() }).eq('id', id);
  if (error) { toast(`Erro: ${error.message}`, true); if (btn) btn.disabled = false; return; }
  const l = S.lanc.find((x) => x.id === id);
  if (l) l.pagamento = hojeStr();
  toast(l?.tipo === 'receita' ? 'Marcado como recebido hoje' : 'Marcado como pago hoje');
  render();
}

/* =========================================================
   A PAGAR / A RECEBER
   ========================================================= */
function viewPagar(el) {
  const cb = catById();
  const hoje = hojeStr();
  const mesAtual = mesDe(hoje), mesProx = somaMes(mesAtual, 1);
  const despesa = S.pagarAba === 'despesa';
  const lista = pendentes(S.pagarAba);
  const soma = (arr) => arr.reduce((s, l) => s + Number(l.valor), 0);
  // Itens do cartão viram uma linha de fatura (com os itens dentro), no mês em que a fatura vence
  const porFatura = {};
  if (despesa) for (const l of lista) if (!l.virtual && l.forma === CARTAO) (porFatura[l.vencimento] ||= []).push(l);
  const linhasBase = lista.filter((l) => !(despesa && !l.virtual && l.forma === CARTAO));
  const entradas = [
    ...linhasBase.map((l) => ({ venc: l.vencimento, valor: Number(l.valor), l })),
    ...Object.entries(porFatura).map(([venc, itens]) => ({ venc, valor: soma(itens), fatura: itens })),
  ].sort((x, y) => x.venc.localeCompare(y.venc) || (x.fatura ? -1 : 1));

  const vencidas = entradas.filter((e) => e.venc < hoje);
  const doMes = entradas.filter((e) => e.venc >= hoje && mesDe(e.venc) === mesAtual);
  const doProx = entradas.filter((e) => mesDe(e.venc) === mesProx);
  const depois = entradas.filter((e) => mesDe(e.venc) > mesProx);
  const tot = (arr) => arr.reduce((s, e) => s + e.valor, 0);
  const qtd = (arr) => arr.reduce((n, e) => n + (e.fatura ? e.fatura.length : 1), 0);

  const linha = (e) => {
    if (e.fatura) return `<tr class="linha-fatura${e.venc < hoje ? ' atrasada' : ''}" data-abre-fatura="${e.venc}"><td class="num">${dataBRc(e.venc)}</td>
      <td class="desc">💳 Fatura do cartão <span class="muted">· ${e.fatura.length} ${e.fatura.length === 1 ? 'item' : 'itens'}</span><small>Clique para ver os itens</small></td>
      <td><span class="chip ${e.venc < hoje ? 'bad' : 'neutro'}">${e.venc < hoje ? '! Vencida' : 'Fatura'}</span></td>
      <td class="r num"><b>${R(e.valor)}</b></td>
      <td class="r"><button type="button" class="btn btn-sm" data-fatura="${e.venc}">Pagar fatura</button></td></tr>
      <tr class="itens-fatura hidden" data-itens-fatura="${e.venc}"><td></td><td colspan="4"><ul>${e.fatura.sort((x, y) => y.valor - x.valor).map((l) => `<li data-id="${l.id}"><span>${esc(l.descricao)}</span><span class="num">${R(l.valor)}</span></li>`).join('')}</ul></td></tr>`;
    const l = e.l;
    if (l.virtual) return `<tr data-virtual="${l.id}"><td class="num">${dataBRc(l.vencimento)}</td>
      <td class="desc">${esc(l.descricao)}<small>${l.tipo === 'receita' ? 'Calendário de recebíveis da Pagar.me · registre o valor quando cair no Inter' : 'Calculado pelas vendas · registre o valor da guia quando chegar'}</small></td>
      <td><span class="chip neutro">≈ Previsto</span></td>
      <td class="r num">${R(l.valor)}</td>
      <td class="r"><button type="button" class="btn btn-sm" data-registrar="${l.id}">Registrar</button></td></tr>`;
    const st = statusDe(l);
    return `<tr data-id="${l.id}"><td class="num">${dataBRc(l.vencimento)}</td>
      <td class="desc">${esc(l.descricao)}<small>${esc(cb[l.categoria_id]?.nome || '')}</small></td>
      <td><span class="chip ${st.cls}">${st.ic} ${st.txt}</span></td>
      <td class="r num">${R(l.valor)}</td>
      <td class="r"><button type="button" class="btn btn-sm" data-pagar="${l.id}">${l.tipo === 'receita' ? 'Recebido' : 'Pagar'}</button></td></tr>`;
  };
  const tabela = (arr) => `<div class="tabela-wrap"><table class="fixa"><colgroup><col style="width:110px"><col><col style="width:130px"><col style="width:130px"><col style="width:120px"></colgroup><tbody>${arr.map(linha).join('')}</tbody></table></div>`;
  const bloco = (cls, ic, titulo, sub, arr, vazio) => `
    <section class="pg-bloco ${cls}">
      <div class="pg-cab"><div><span class="pg-ic">${ic}</span><b>${titulo}</b><small>${sub}</small></div><div class="pg-tot"><b class="num">${R(tot(arr))}</b><small>${qtd(arr)} ${qtd(arr) === 1 ? 'conta' : 'contas'}</small></div></div>
      ${arr.length ? tabela(arr) : `<div class="pg-vazio">${vazio}</div>`}
    </section>`;
  const verbo = despesa ? 'pagar' : 'receber';
  const resumoBox = (cls, ic, rot, arr, alvo) => `<a class="pg-resumo ${cls}" href="#${alvo}" data-rolar="${alvo}"><span>${ic} ${rot}</span><b class="num">${R(tot(arr))}</b><small>${qtd(arr)} ${qtd(arr) === 1 ? 'conta' : 'contas'}</small></a>`;

  el.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div class="seg" id="aba"><button type="button" data-aba="despesa">A pagar</button><button type="button" data-aba="receita">A receber</button></div>
        <span class="muted">Agrupado pelo mês em que o dinheiro ${despesa ? 'sai' : 'entra'} (data de vencimento)</span>
      </div>
      <div class="pg-resumos">
        ${vencidas.length ? resumoBox('vencidas', '⚠️', 'Vencidas', vencidas, 'pg-vencidas') : ''}
        ${resumoBox('este', '📅', `Este mês · ${nomeMesC(mesAtual)}`, doMes, 'pg-este')}
        ${resumoBox('prox', '➡️', `Próximo mês · ${nomeMesC(mesProx)}`, doProx, 'pg-prox')}
        ${depois.length ? resumoBox('depois', '🗓️', 'Mais adiante', depois, 'pg-depois') : ''}
      </div>
    </div>
    ${vencidas.length ? `<div id="pg-vencidas">${bloco('vencidas', '⚠️', 'Vencidas', `Já passaram da data · ${verbo} o quanto antes`, vencidas, '')}</div>` : ''}
    <div id="pg-este">${bloco('este', '📅', `Este mês · ${nomeMes(mesAtual)}`, `De hoje até ${dataBRc(fimMes(mesAtual))}`, doMes, `Nada mais a ${verbo} em ${nomeMes(mesAtual)}. ✓`)}</div>
    <div id="pg-prox">${bloco('prox', '➡️', `Próximo mês · ${nomeMes(mesProx)}`, despesa ? 'Inclui a fatura do cartão com as compras deste mês' : 'Inclui o repasse da Pagar.me das vendas deste mês', doProx, `Nada lançado para ${nomeMes(mesProx)} ainda.`)}</div>
    ${depois.length ? `<div id="pg-depois">${bloco('depois', '🗓️', 'Mais adiante', 'Anuais, parcelas e impostos trimestrais', depois, '')}</div>` : ''}`;

  el.querySelectorAll('[data-rolar]').forEach((a) => a.onclick = (ev) => { ev.preventDefault(); el.querySelector('#' + a.dataset.rolar)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  el.querySelectorAll('[data-abre-fatura]').forEach((tr) => tr.onclick = (ev) => { if (ev.target.closest('button')) return; el.querySelector(`[data-itens-fatura="${tr.dataset.abreFatura}"]`).classList.toggle('hidden'); });
  el.querySelectorAll('.itens-fatura li[data-id]').forEach((li) => li.onclick = () => modalLanc(S.lanc.find((l) => l.id === li.dataset.id)));
  el.querySelectorAll('[data-fatura]').forEach((b) => b.onclick = async () => {
    if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar?'; setTimeout(() => { if (b.isConnected) { b.dataset.conf = ''; b.textContent = 'Pagar fatura'; } }, 5000); return; }
    b.disabled = true;
    const ids = porFatura[b.dataset.fatura].map((l) => l.id);
    const { error } = await sb.from('lancamentos').update({ pagamento: hojeStr() }).in('id', ids);
    if (error) { toast(`Erro: ${error.message}`, true); b.disabled = false; return; }
    for (const l of porFatura[b.dataset.fatura]) l.pagamento = hojeStr();
    toast(`Fatura marcada como paga (${ids.length} lançamentos)`); render();
  });
  el.querySelectorAll('#aba button').forEach((b) => {
    b.classList.toggle('ativo', b.dataset.aba === S.pagarAba);
    b.onclick = () => { S.pagarAba = b.dataset.aba; render(); };
  });
  ligarLinhas(el);
}

/* =========================================================
   RECORRENTES
   ========================================================= */
function viewRec(el) {
  const cb = catById();
  const lista = [...S.recs].sort((a, b) => (b.ativo - a.ativo) || a.tipo.localeCompare(b.tipo) || a.descricao.localeCompare(b.descricao));
  const totalMes = S.recs.filter((r) => r.ativo && r.tipo === 'despesa').reduce((s, r) => s + Number(r.valor), 0);
  el.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div><h2>Contas recorrentes</h2><p class="muted">Despesas fixas ativas somam <b class="num">${R(totalMes)}</b> por mês</p></div>
        <button type="button" class="btn btn-primary" id="nova-rec">+ Nova recorrente</button>
      </div>
      <div class="tabela-wrap"><table>
        <thead><tr><th>Descrição</th><th class="esconde-mobile">Categoria</th><th>Dia</th><th class="esconde-mobile">Período</th><th>Status</th><th class="r">Valor</th></tr></thead>
        <tbody>${lista.length ? lista.map((r) => `<tr data-rec="${r.id}">
          <td class="desc">${esc(r.descricao)}<small>${r.tipo === 'receita' ? 'Receita' : 'Despesa'}</small></td>
          <td class="esconde-mobile">${esc(cb[r.categoria_id]?.nome || '—')}</td>
          <td class="num">${r.dia_vencimento}${r.meses_ate_vencimento ? ' <span class="chip neutro" title="Vence na fatura do mês seguinte">cartão</span>' : ''}</td>
          <td class="esconde-mobile num">${nomeMesC(mesDe(r.inicio))} → ${r.fim ? nomeMesC(mesDe(r.fim)) : 'sem fim'}</td>
          <td>${r.ativo ? '<span class="chip ok">✓ Ativa</span>' : '<span class="chip neutro">Pausada</span>'}</td>
          <td class="r num">${R(r.valor)}</td></tr>`).join('')
          : '<tr><td colspan="6" class="vazio">Nenhuma conta recorrente. Cadastre aqui o que se repete todo mês: ferramentas, contabilidade, pró-labore…</td></tr>'}</tbody>
      </table></div>
      <p class="nota">Cada recorrente é lançada sozinha, mês a mês, até o mês seguinte ao atual. Alterar o valor aqui vale para os próximos lançamentos; os que já foram criados você edita em Lançamentos.</p>
    </div>`;
  el.querySelector('#nova-rec').onclick = () => modalRec(null);
  el.querySelectorAll('tr[data-rec]').forEach((tr) => tr.onclick = () => modalRec(S.recs.find((r) => r.id === tr.dataset.rec)));
}

/* =========================================================
   PROJEÇÃO
   ========================================================= */
function viewProj(el) {
  const cb = catById();
  const atual = mesDe(hojeStr());
  const meses = Array.from({ length: 6 }, (_, i) => somaMes(atual, i + 1));
  const base = [1, 2, 3].map((i) => somaMes(atual, -i));
  const despCats = S.cats.filter((c) => c.tipo === 'despesa' && !c.deducao);

  // média das despesas variáveis (não recorrentes) dos últimos 3 meses fechados
  const media = {};
  for (const l of S.lanc) {
    if (l.tipo !== 'despesa' || l.recorrencia_id || cb[l.categoria_id]?.deducao) continue;
    if (!base.includes(mesDe(l.competencia))) continue;
    media[l.categoria_id] = (media[l.categoria_id] || 0) + Number(l.valor) / 3;
  }
  const linhas = despCats.map((c) => {
    const vals = meses.map((m) => {
      let lancado = 0, avulso = 0;
      for (const l of S.lanc) {
        if (l.tipo !== 'despesa' || l.categoria_id !== c.id || mesDe(l.competencia) !== m) continue;
        lancado += Number(l.valor);
        if (!l.recorrencia_id) avulso += Number(l.valor);
      }
      let recPend = 0;
      for (const r of S.recs) {
        if (!r.ativo || r.tipo !== 'despesa' || r.categoria_id !== c.id) continue;
        if (inicioMes(m) < r.inicio || (r.fim && inicioMes(m) > r.fim)) continue;
        if (r.gerado_ate && inicioMes(m) <= r.gerado_ate) continue; // já virou lançamento
        recPend += Number(r.valor);
      }
      return lancado + recPend + Math.max(0, (media[c.id] || 0) - avulso);
    });
    return { c, vals, tot: vals.reduce((a, b) => a + b, 0) };
  }).filter((x) => x.tot > 0);
  const totais = meses.map((_, i) => linhas.reduce((s, x) => s + x.vals[i], 0));
  const temBase = Object.keys(media).length > 0;

  el.innerHTML = `
    <div class="card">
      <div class="card-head"><div><h2>Custo projetado por mês</h2><p class="muted">Recorrentes + contas já lançadas + média das despesas variáveis dos últimos 3 meses</p></div></div>
      <div id="graf-proj"></div>
    </div>
    <div class="card mt">
      <div class="card-head"><h2>Por categoria</h2></div>
      <div class="tabela-wrap"><table class="num">
        <thead><tr><th>Categoria</th>${meses.map((m) => `<th class="r">${nomeMesC(m)}</th>`).join('')}</tr></thead>
        <tbody>${linhas.length ? linhas.map((x) => `<tr style="cursor:default"><td>${esc(x.c.nome)}</td>${x.vals.map((v) => `<td class="r">${v ? R(v) : '—'}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="7" class="vazio">Ainda não há dados para projetar. Cadastre suas recorrentes e lance as despesas do mês.</td></tr>`}</tbody>
        ${linhas.length ? `<tfoot><tr><td>Total</td>${totais.map((v) => `<td class="r">${R(v)}</td>`).join('')}</tr></tfoot>` : ''}
      </table></div>
      ${temBase ? '' : '<p class="nota">A média das despesas variáveis passa a valer quando houver lançamentos nos meses anteriores. Até lá, a projeção mostra só recorrentes e contas já agendadas.</p>'}
    </div>`;

  const alvo = el.querySelector('#graf-proj');
  if (!linhas.length) { alvo.innerHTML = '<div class="vazio">Sem dados ainda.</div>'; return; }
  const max = Math.max(...totais, 1);
  alvo.innerHTML = `<div class="barras">${meses.map((m, i) => `
    <div class="barra-linha"><span class="nome" style="text-transform:capitalize">${nomeMes(m)}</span><span class="vals num"><b>${R(totais[i])}</b></span>
    <div class="trilho"><span style="width:${(totais[i] / max) * 100}%"></span></div></div>`).join('')}</div>`;
}

/* =========================================================
   CATEGORIAS
   ========================================================= */
function viewCats(el) {
  const usados = new Set(S.lanc.map((l) => l.categoria_id));
  const bloco = (tipo, titulo) => {
    const arr = S.cats.filter((c) => c.tipo === tipo).sort((a, b) => (b.ativo - a.ativo) || a.ordem - b.ordem || a.nome.localeCompare(b.nome));
    return `<div class="card">
      <div class="card-head"><h2>${titulo}</h2><button type="button" class="btn btn-sm" data-nova-cat="${tipo}">+ Nova</button></div>
      <div class="tabela-wrap"><table><tbody>${arr.map((c) => `<tr data-cat="${c.id}">
        <td class="desc">${esc(c.nome)}${c.deducao ? '<small>Abate da receita (não entra como custo)</small>' : ''}</td>
        <td>${tipo === 'despesa' ? `<span class="chip neutro">${c.natureza === 'fixa' ? 'Fixa' : 'Variável'}</span>` : ''}</td>
        <td class="r">${c.ativo ? '' : '<span class="chip neutro">Inativa</span>'} ${usados.has(c.id) ? '' : '<span class="muted" style="font-size:12px">sem uso</span>'}</td>
      </tr>`).join('')}</tbody></table></div></div>`;
  };
  el.innerHTML = `<div class="grid cols-2">${bloco('despesa', 'Despesas')}${bloco('receita', 'Receitas')}</div>`;
  el.querySelectorAll('[data-nova-cat]').forEach((b) => b.onclick = () => modalCat(null, b.dataset.novaCat));
  el.querySelectorAll('tr[data-cat]').forEach((tr) => tr.onclick = () => modalCat(S.cats.find((c) => c.id === tr.dataset.cat)));
}

/* =========================================================
   MODAIS
   ========================================================= */
function abrirModal(titulo, corpo, aoMontar) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-fundo"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <header><h2>${esc(titulo)}</h2><button type="button" class="icon-btn" data-fechar aria-label="Fechar">×</button></header>${corpo}</div></div>`;
  const fechar = () => { root.innerHTML = ''; document.removeEventListener('keydown', esc$); };
  const esc$ = (e) => { if (e.key === 'Escape') fechar(); };
  document.addEventListener('keydown', esc$);
  root.querySelector('[data-fechar]').onclick = fechar;
  root.querySelector('.modal-fundo').onmousedown = (e) => { if (e.target.classList.contains('modal-fundo')) fechar(); };
  aoMontar(root.querySelector('.modal'), fechar);
  const primeiro = root.querySelector('input:not([type=hidden]):not([type=checkbox]), select');
  if (primeiro) primeiro.focus();
}
const opcoesMes = (sel, ini = -12, fim = 13) => {
  const base = mesDe(hojeStr());
  const set = new Set(Array.from({ length: fim - ini }, (_, i) => somaMes(base, ini + i)));
  if (sel) set.add(sel);
  return [...set].sort().map((m) => `<option value="${m}"${m === sel ? ' selected' : ''}>${nomeMes(m)}</option>`).join('');
};
const opcoesCat = (tipo, sel) => S.cats.filter((c) => c.tipo === tipo && (c.ativo || c.id === sel))
  .sort((a, b) => a.ordem - b.ordem).map((c) => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.nome)}</option>`).join('');
const FORMAS = ['', 'Pix', 'Cartão de crédito', 'Boleto', 'DARF', 'Débito automático', 'Transferência', 'Dinheiro'];
const opcoesForma = (sel) => FORMAS.map((f) => `<option value="${f}"${f === (sel || '') ? ' selected' : ''}>${f || '—'}</option>`).join('');

// Pergunta se a ação vale só para este lançamento, para os próximos ou para todos da recorrência
function perguntarEscopo(acao) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'modal-fundo escopo-fundo';
    box.innerHTML = `<div class="modal escopo" role="dialog" aria-modal="true">
      <header><h2>${acao} lançamento recorrente</h2></header>
      <div class="escopo-corpo">
        <p class="muted">Este lançamento faz parte de uma conta recorrente. A alteração vale para:</p>
        <button type="button" class="btn escopo-op" data-e="este"><b>Apenas este</b><small>Só este mês</small></button>
        <button type="button" class="btn escopo-op" data-e="futuros"><b>Este e os próximos</b><small>Este mês em diante, inclusive os que ainda serão criados</small></button>
        <button type="button" class="btn escopo-op" data-e="todos"><b>Todos os lançamentos</b><small>Inclusive os meses anteriores</small></button>
        <button type="button" class="btn" data-e="">Cancelar</button>
      </div></div>`;
    document.body.appendChild(box);
    const fim = (v) => { box.remove(); document.removeEventListener('keydown', k, true); resolve(v); };
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fim(null); } };
    document.addEventListener('keydown', k, true);
    box.querySelectorAll('[data-e]').forEach((b) => b.onclick = () => fim(b.dataset.e || null));
    box.onmousedown = (e) => { if (e.target === box) fim(null); };
    box.querySelector('.escopo-op').focus();
  });
}

function modalLanc(l, tipoNovo = 'despesa', pre = null) {
  const novo = !l;
  const d = l || { tipo: tipoNovo, descricao: '', valor: null, categoria_id: '', vencimento: hojeStr(), competencia: inicioMes(mesDe(hojeStr())), pagamento: null, forma: '', observacao: '', ...(pre || {}) };
  let tipo = d.tipo;
  let compTocada = !novo;
  const corpo = `<form novalidate>
    <div class="seg full" id="m-tipo"><button type="button" data-t="despesa">Despesa</button><button type="button" data-t="receita">Receita</button></div>
    <div class="campos">
      <label class="campo full">Descrição<input name="descricao" required maxlength="140" value="${esc(d.descricao)}" placeholder="Ex.: Meta Ads, Contador, Venda TAE…"></label>
      <label class="campo">Valor (R$)<input name="valor" inputmode="decimal" required value="${valorInput(d.valor)}" placeholder="0,00"></label>
      <label class="campo">Categoria<select name="categoria_id" required>${opcoesCat(tipo, d.categoria_id)}</select></label>
      <label class="campo">Vencimento<input type="date" name="vencimento" required value="${d.vencimento}"></label>
      <label class="campo">Competência<select name="competencia">${opcoesMes(mesDe(d.competencia))}</select></label>
      <label class="campo">Forma de pagamento<select name="forma">${opcoesForma(d.forma)}</select></label>
      <label class="campo">Data do pagamento<input type="date" name="pagamento" value="${d.pagamento || ''}"></label>
      <label class="check full"><input type="checkbox" name="pago" ${d.pagamento ? 'checked' : ''}> <span id="lbl-pago">${tipo === 'receita' ? 'Já recebido' : 'Já pago'}</span></label>
      ${novo ? `<label class="check full"><input type="checkbox" name="repetir"> Repetir todo mês (vira uma conta recorrente)</label>` : ''}
      <label class="check full" id="lbl-anual"><input type="checkbox" name="anual" ${d.rateio_meses > 1 ? 'checked' : ''}> Despesa anual: dividir em 12 meses no resultado (o caixa continua com a saída inteira)</label>
      <label class="campo full">Observação<input name="observacao" maxlength="300" value="${esc(d.observacao || '')}"></label>
    </div>
    <p class="erro" id="m-erro"></p>
    <div class="acoes">${novo ? '' : '<button type="button" class="btn btn-danger" id="m-apagar">Excluir</button>'}
      <div><button type="button" class="btn" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div></div>
  </form>`;
  abrirModal(novo ? 'Novo lançamento' : 'Editar lançamento', corpo, (m, fechar) => {
    const f = m.querySelector('form');
    const segs = m.querySelectorAll('#m-tipo button');
    const pintaTipo = () => {
      segs.forEach((b) => b.classList.toggle('ativo', b.dataset.t === tipo));
      m.querySelector('#lbl-pago').textContent = tipo === 'receita' ? 'Já recebido' : 'Já pago';
      m.querySelector('#lbl-anual').classList.toggle('hidden', tipo !== 'despesa');
    };
    pintaTipo();
    segs.forEach((b) => b.onclick = () => { tipo = b.dataset.t; f.categoria_id.innerHTML = opcoesCat(tipo, ''); pintaTipo(); });
    const ajustaFatura = () => { if (f.forma.value === CARTAO) f.vencimento.value = vencFatura(f.competencia.value); };
    f.competencia.onchange = () => { compTocada = true; ajustaFatura(); };
    f.forma.onchange = () => { if (f.forma.value === CARTAO) { compTocada = true; ajustaFatura(); toast(`Vencimento ajustado para a fatura do cartão (dia ${DIA_FATURA} do mês seguinte)`); } };
    f.vencimento.onchange = () => { if (!compTocada && f.vencimento.value) f.competencia.value = mesDe(f.vencimento.value); };
    f.pago.onchange = () => { if (f.pago.checked && !f.pagamento.value) f.pagamento.value = hojeStr(); if (!f.pago.checked) f.pagamento.value = ''; };
    f.pagamento.onchange = () => (f.pago.checked = !!f.pagamento.value);
    m.querySelector('[data-cancelar]').onclick = fechar;

    const apagar = m.querySelector('#m-apagar');
    if (apagar) apagar.onclick = async () => {
      let escopo = 'este';
      if (l.recorrencia_id) {
        escopo = await perguntarEscopo('Excluir');
        if (!escopo) return;
      } else if (apagar.dataset.conf !== '1') { apagar.dataset.conf = '1'; apagar.textContent = 'Confirmar exclusão'; return; }
      try {
        if (escopo === 'este') {
          const { error } = await sb.from('lancamentos').delete().eq('id', l.id); if (error) throw error;
        } else {
          let q = sb.from('lancamentos').delete().eq('recorrencia_id', l.recorrencia_id);
          if (escopo === 'futuros') q = q.gte('competencia', l.competencia);
          const { error } = await q; if (error) throw error;
          if (escopo === 'todos') {
            const { error: e2 } = await sb.from('recorrencias').delete().eq('id', l.recorrencia_id); if (e2) throw e2;
          } else {
            const rec = S.recs.find((r) => r.id === l.recorrencia_id);
            const fim = inicioMes(somaMes(mesDe(l.competencia), -1));
            const upd = rec && fim < rec.inicio ? { ativo: false } : { fim };
            const { error: e2 } = await sb.from('recorrencias').update(upd).eq('id', l.recorrencia_id); if (e2) throw e2;
          }
        }
      } catch (er) { return toast(`Erro: ${er.message}`, true); }
      fechar();
      toast(escopo === 'este' ? 'Lançamento excluído' : escopo === 'futuros' ? 'Excluído este e os próximos; a recorrente foi encerrada' : 'Recorrente e todos os lançamentos excluídos');
      S.recs = await buscarTudo('recorrencias', 'descricao');
      await recarregarLanc();
    };

    f.onsubmit = async (e) => {
      e.preventDefault();
      const erro = m.querySelector('#m-erro');
      const valor = paraNumero(f.valor.value);
      if (!f.descricao.value.trim()) return (erro.textContent = 'Preencha a descrição.');
      if (!(valor >= 0) || f.valor.value.trim() === '') return (erro.textContent = 'Valor inválido.');
      if (!f.categoria_id.value) return (erro.textContent = 'Escolha uma categoria.');
      if (!f.vencimento.value) return (erro.textContent = 'Informe o vencimento.');
      let escopo = 'este';
      if (!novo && l.recorrencia_id) {
        escopo = await perguntarEscopo('Editar');
        if (!escopo) return;
      }
      const compOriginal = l?.competencia;
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      const reg = {
        tipo, descricao: f.descricao.value.trim(), valor, categoria_id: f.categoria_id.value,
        vencimento: f.vencimento.value, competencia: inicioMes(f.competencia.value),
        pagamento: f.pago.checked ? (f.pagamento.value || hojeStr()) : null,
        forma: f.forma.value || null, observacao: f.observacao.value.trim() || null,
        rateio_meses: tipo === 'despesa' && f.anual.checked ? 12 : null,
      };
      try {
        if (novo && f.repetir?.checked) {
          const noCartao = reg.forma === CARTAO;
          const dia = noCartao ? DIA_FATURA : Number(reg.vencimento.slice(8, 10));
          const { data: rec, error: e1 } = await sb.from('recorrencias').insert({
            tipo, descricao: reg.descricao, valor, categoria_id: reg.categoria_id, dia_vencimento: dia,
            meses_ate_vencimento: noCartao ? 1 : 0,
            inicio: reg.competencia, forma: reg.forma, gerado_ate: reg.competencia,
          }).select().single();
          if (e1) throw e1;
          const { error: e2 } = await sb.from('lancamentos').insert({ ...reg, recorrencia_id: rec.id, origem: 'recorrente' });
          if (e2) throw e2;
          await sb.rpc('gerar_recorrencias');
          S.recs.push(rec);
          fechar(); toast('Conta recorrente criada'); await recarregarLanc(); return;
        }
        if (novo) {
          if (pre?.ref_externa) { reg.ref_externa = pre.ref_externa; if (pre.origem) reg.origem = pre.origem; reg.descricao = reg.descricao.replace(/ \((calculado|calculado sobre as vendas)\)$/, ''); }
          const { data, error } = await sb.from('lancamentos').insert(reg).select().single();
          if (error) throw error;
          S.lanc.push(data);
        } else {
          const { data, error } = await sb.from('lancamentos').update(reg).eq('id', l.id).select().single();
          if (error) throw error;
          Object.assign(l, data);
          if (escopo !== 'este') {
            // Campos que valem para a série; datas e pagamento continuam de cada mês
            const comum = { tipo, descricao: reg.descricao, valor: reg.valor, categoria_id: reg.categoria_id, forma: reg.forma };
            let q = sb.from('lancamentos').update(comum).eq('recorrencia_id', l.recorrencia_id).neq('id', l.id);
            if (escopo === 'futuros') q = q.gte('competencia', compOriginal);
            const { error: e1 } = await q; if (e1) throw e1;
            const { error: e2 } = await sb.from('recorrencias').update(comum).eq('id', l.recorrencia_id); if (e2) throw e2;
            fechar(); toast(escopo === 'futuros' ? 'Salvo neste e nos próximos' : 'Salvo em todos os lançamentos');
            S.recs = await buscarTudo('recorrencias', 'descricao');
            await recarregarLanc(); return;
          }
        }
        fechar(); toast('Salvo'); render();
      } catch (er) {
        btn.disabled = false; erro.textContent = `Erro ao salvar: ${er.message}`;
      }
    };
  });
}

function modalRec(r) {
  const novo = !r;
  const d = r || { tipo: 'despesa', descricao: '', valor: null, categoria_id: '', dia_vencimento: 10, inicio: inicioMes(mesDe(hojeStr())), fim: null, forma: '', ativo: true };
  let tipo = d.tipo;
  const corpo = `<form novalidate>
    <div class="seg full" id="m-tipo"><button type="button" data-t="despesa">Despesa</button><button type="button" data-t="receita">Receita</button></div>
    <div class="campos">
      <label class="campo full">Descrição<input name="descricao" required maxlength="140" value="${esc(d.descricao)}" placeholder="Ex.: Make, Contador, Pró-labore"></label>
      <label class="campo">Valor mensal (R$)<input name="valor" inputmode="decimal" required value="${valorInput(d.valor)}" placeholder="0,00"></label>
      <label class="campo">Categoria<select name="categoria_id">${opcoesCat(tipo, d.categoria_id)}</select></label>
      <label class="check full"><input type="checkbox" name="cartao" ${d.meses_ate_vencimento ? 'checked' : ''}> No cartão de crédito (vence na fatura do mês seguinte, dia ${DIA_FATURA})</label>
      <label class="campo">Dia do vencimento<input type="number" name="dia" min="1" max="31" required value="${d.dia_vencimento}"></label>
      <label class="campo">Forma de pagamento<select name="forma">${opcoesForma(d.forma)}</select></label>
      <label class="campo">Começa em<select name="inicio">${opcoesMes(mesDe(d.inicio), -12, 13)}</select></label>
      <label class="campo">Termina em<select name="fim"><option value="">Sem data para terminar</option>${opcoesMes(d.fim ? mesDe(d.fim) : '', 0, 37)}</select></label>
      ${novo ? '' : `<label class="check full"><input type="checkbox" name="ativo" ${d.ativo ? 'checked' : ''}> Ativa (desmarque para pausar)</label>`}
    </div>
    <p class="erro" id="m-erro"></p>
    <div class="acoes">${novo ? '' : '<button type="button" class="btn btn-danger" id="m-apagar">Excluir</button>'}
      <div><button type="button" class="btn" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div></div>
  </form>`;
  abrirModal(novo ? 'Nova conta recorrente' : 'Editar conta recorrente', corpo, (m, fechar) => {
    const f = m.querySelector('form');
    if (!d.fim) f.fim.value = '';
    f.cartao.onchange = () => { if (f.cartao.checked) { f.dia.value = DIA_FATURA; f.forma.value = CARTAO; } };
    const segs = m.querySelectorAll('#m-tipo button');
    const pinta = () => segs.forEach((b) => b.classList.toggle('ativo', b.dataset.t === tipo));
    pinta();
    segs.forEach((b) => b.onclick = () => { tipo = b.dataset.t; f.categoria_id.innerHTML = opcoesCat(tipo, ''); pinta(); });
    m.querySelector('[data-cancelar]').onclick = fechar;
    const apagar = m.querySelector('#m-apagar');
    if (apagar) apagar.onclick = async () => {
      if (apagar.dataset.conf !== '1') { apagar.dataset.conf = '1'; apagar.textContent = 'Confirmar (lançamentos já criados ficam)'; return; }
      const { error } = await sb.from('recorrencias').delete().eq('id', r.id);
      if (error) return toast(`Erro: ${error.message}`, true);
      S.recs = S.recs.filter((x) => x.id !== r.id);
      fechar(); toast('Recorrente excluída'); await recarregarLanc();
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const erro = m.querySelector('#m-erro');
      const valor = paraNumero(f.valor.value);
      const dia = Number(f.dia.value);
      if (!f.descricao.value.trim()) return (erro.textContent = 'Preencha a descrição.');
      if (!(valor >= 0) || f.valor.value.trim() === '') return (erro.textContent = 'Valor inválido.');
      if (!f.categoria_id.value) return (erro.textContent = 'Escolha uma categoria.');
      if (!(dia >= 1 && dia <= 31)) return (erro.textContent = 'Dia deve ser entre 1 e 31.');
      if (f.fim.value && f.fim.value < f.inicio.value) return (erro.textContent = 'O término não pode ser antes do início.');
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      const reg = {
        tipo, descricao: f.descricao.value.trim(), valor, categoria_id: f.categoria_id.value, dia_vencimento: dia,
        inicio: inicioMes(f.inicio.value), fim: f.fim.value ? inicioMes(f.fim.value) : null, forma: f.forma.value || null,
        ativo: novo ? true : f.ativo.checked,
        meses_ate_vencimento: f.cartao.checked ? 1 : 0,
      };
      const q = novo ? sb.from('recorrencias').insert(reg) : sb.from('recorrencias').update(reg).eq('id', r.id);
      const { data, error } = await q.select().single();
      if (error) { btn.disabled = false; erro.textContent = `Erro ao salvar: ${error.message}`; return; }
      if (novo) S.recs.push(data); else Object.assign(r, data);
      await sb.rpc('gerar_recorrencias');
      fechar(); toast('Recorrente salva');
      S.recs = await buscarTudo('recorrencias', 'descricao');
      await recarregarLanc();
    };
  });
}

// ---------- Venda manual (fora da Pagar.me) ----------
// Grava a venda na tabela de vendas (entra na Visão geral, ROAS e impostos) e, se o dinheiro já caiu,
// um recebimento só-caixa na conta (ref venda:<id>) para o saldo bater.
const PRODUTOS_MANUAIS = [
  { d: 'TAE - Treino de Aumento da Expressividade', cat: 'TAE', v: 297 },
  { d: 'TAE - Acesso Vitalício', cat: 'TAE', v: 47 },
  { d: 'Raio-X da Fala + Plano de Ação', cat: 'Upsell Raio-X da Fala', v: 197 },
  { d: 'Mentoria Super Comunicação', cat: 'Mentoria Super Comunicação', v: 2000 },
  { d: 'Manual da Comunicação Profissional', cat: 'Manual da Comunicação Profissional', v: 67 },
  { d: 'Outro produto', cat: 'Outras receitas', v: 0 },
];
const MEIOS_MANUAIS = [['pix', 'Pix'], ['transferencia', 'Transferência'], ['dinheiro', 'Dinheiro'], ['link_cartao', 'Cartão (link de outra plataforma)']];
function modalVendaManual(v) {
  const novo = !v;
  const ref = v ? `venda:${v.charge_id}` : null;
  const lancRec = ref ? S.lanc.find((l) => l.ref_externa === ref) : null;
  const prodAtual = v ? (PRODUTOS_MANUAIS.find((p) => p.d === v.produto) ? v.produto : 'Outro produto') : PRODUTOS_MANUAIS[0].d;
  const d = v ? { data: diaLocal(v.data_venda), produto: prodAtual, outro: prodAtual === 'Outro produto' ? v.produto : '', valor: v.valor_bruto, taxa: v.taxa_gateway, nome: v.cliente_nome || '', email: v.cliente_email || '', meio: v.meio || 'pix', recebido: !!lancRec }
    : { data: hojeStr(), produto: PRODUTOS_MANUAIS[0].d, outro: '', valor: PRODUTOS_MANUAIS[0].v, taxa: 0, nome: '', email: '', meio: 'pix', recebido: true };
  const conta = S.contas.find((c) => c.padrao) || S.contas[0];
  const corpo = `<form novalidate>
    <p class="muted" style="margin:0 0 6px">Para vendas que não passaram pela Pagar.me. Elas entram na Visão geral, no ROAS e no cálculo dos impostos, como as outras.</p>
    <div class="campos">
      <label class="campo">Data da venda<input type="date" name="data" value="${d.data}" required></label>
      <label class="campo">Produto<select name="produto">${PRODUTOS_MANUAIS.map((p) => `<option ${p.d === d.produto ? 'selected' : ''}>${esc(p.d)}</option>`).join('')}</select></label>
      <label class="campo full ${d.produto === 'Outro produto' ? '' : 'hidden'}" id="vm-outro">Nome do produto<input name="outro" value="${esc(d.outro)}"></label>
      <label class="campo">Valor recebido do cliente (R$)<input name="valor" inputmode="decimal" value="${valorInput(d.valor)}" required></label>
      <label class="campo">Forma de pagamento<select name="meio">${MEIOS_MANUAIS.map(([k, n]) => `<option value="${k}" ${k === d.meio ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="campo">Nome do comprador<input name="nome" value="${esc(d.nome)}"></label>
      <label class="campo">E-mail (opcional)<input name="email" type="email" value="${esc(d.email)}"></label>
      <label class="campo">Taxa cobrada (R$, se houver)<input name="taxa" inputmode="decimal" value="${valorInput(d.taxa)}"></label>
      <label class="check full"><input type="checkbox" name="recebido" ${d.recebido ? 'checked' : ''}> O dinheiro já caiu na ${esc(conta?.nome || 'conta')} (atualiza o saldo do caixa)</label>
    </div>
    <p class="erro" id="m-erro"></p>
    <div class="acoes">${novo ? '<span></span>' : '<button type="button" class="btn btn-danger" id="vm-excluir">Excluir venda</button>'}<div><button type="button" class="btn" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">${novo ? 'Lançar venda' : 'Salvar'}</button></div></div>
  </form>`;
  abrirModal(novo ? '✍️ Venda manual' : '✍️ Editar venda manual', corpo, (m, fechar) => {
    const f = m.querySelector('form'), erro = (t) => { m.querySelector('#m-erro').textContent = t; };
    m.querySelector('[data-cancelar]').onclick = fechar;
    f.produto.onchange = () => {
      const p = PRODUTOS_MANUAIS.find((x) => x.d === f.produto.value);
      m.querySelector('#vm-outro').classList.toggle('hidden', p.d !== 'Outro produto');
      if (p.v && novo) f.valor.value = valorInput(p.v);
    };
    const ex = m.querySelector('#vm-excluir');
    if (ex) ex.onclick = async () => {
      if (ex.dataset.conf !== '1') { ex.dataset.conf = '1'; ex.textContent = 'Confirmar exclusão'; return; }
      const r1 = await sb.from('vendas').delete().eq('charge_id', v.charge_id);
      if (r1.error) return erro(`Erro: ${r1.error.message}`);
      if (lancRec) await sb.from('lancamentos').delete().eq('id', lancRec.id);
      S.vendas = S.vendas.filter((x) => x !== v); if (lancRec) S.lanc = S.lanc.filter((x) => x !== lancRec);
      fechar(); toast('Venda excluída'); render();
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const valor = paraNumero(f.valor.value), taxa = paraNumero(f.taxa.value || '0');
      if (!f.data.value) return erro('Informe a data da venda.');
      if (!(valor > 0)) return erro('Informe o valor da venda.');
      if (!isFinite(taxa) || taxa < 0 || taxa >= valor) return erro('Taxa inválida.');
      const p = PRODUTOS_MANUAIS.find((x) => x.d === f.produto.value);
      const produto = p.d === 'Outro produto' ? (f.outro.value.trim() || 'Outro produto') : p.d;
      const charge = v ? v.charge_id : `manual:${crypto.randomUUID()}`;
      const reg = {
        owner_id: S.user.id, charge_id: charge, order_id: null, data_venda: `${f.data.value}T12:00:00-03:00`,
        produto, itens: [{ d: produto, v: valor }], categoria_id: catNome(p.cat, 'receita') || catNome('Outras receitas', 'receita') || null,
        meio: f.meio.value, parcelas: 1, status: 'paid', valor_bruto: valor, taxa_gateway: taxa, taxa_antecipacao: 0, antecipacao_estimada: false,
        origem: 'manual', cliente_nome: f.nome.value.trim() || null, cliente_email: f.email.value.trim() || null, sincronizado_em: new Date().toISOString(),
      };
      const { data: salvo, error } = await sb.from('vendas').upsert(reg, { onConflict: 'owner_id,charge_id' }).select().single();
      if (error) return erro(`Erro: ${error.message}`);
      // Dinheiro na conta (só caixa)
      const refNova = `venda:${charge}`;
      const lanc = { tipo: 'receita', descricao: `Venda manual · ${produto}${reg.cliente_nome ? ' · ' + reg.cliente_nome : ''}`, valor: Math.round((valor - taxa) * 100) / 100,
        categoria_id: reg.categoria_id, competencia: inicioMes(mesDe(f.data.value)), vencimento: f.data.value, pagamento: f.data.value,
        forma: MEIOS_MANUAIS.find(([k]) => k === f.meio.value)[1], observacao: 'Recebimento de venda manual (a venda conta em Vendas)', origem: 'manual', ref_externa: refNova, conta_id: conta?.id || null };
      if (f.recebido.checked) {
        const r2 = lancRec ? await sb.from('lancamentos').update(lanc).eq('id', lancRec.id).select().single() : await sb.from('lancamentos').insert({ owner_id: S.user.id, ...lanc }).select().single();
        if (r2.error) return erro(`Venda salva, mas o recebimento deu erro: ${r2.error.message}`);
        if (lancRec) Object.assign(lancRec, r2.data); else S.lanc.push(r2.data);
      } else if (lancRec) {
        await sb.from('lancamentos').delete().eq('id', lancRec.id); S.lanc = S.lanc.filter((x) => x !== lancRec);
      }
      if (v) Object.assign(v, salvo); else S.vendas.push(salvo);
      fechar(); toast(novo ? 'Venda lançada ✓' : 'Venda atualizada ✓'); render();
    };
  });
}

function modalSaldo() {
  const contas = S.contas.filter((c) => c.ativo);
  const corpo = `<form novalidate>
    <p class="muted" style="margin:0">Informe o saldo que aparece agora no app do banco. A partir deste momento, cada pagamento ou recebimento marcado no sistema atualiza o saldo sozinho.</p>
    <div class="campos">${contas.map((c) => `
      <label class="campo full">${esc(c.nome)} (R$)<input name="c_${c.id}" inputmode="decimal" value="${valorInput(saldoConta(c))}"></label>`).join('')}
    </div>
    <p class="erro" id="m-erro"></p>
    <div class="acoes"><div><button type="button" class="btn" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Salvar saldo</button></div></div>
  </form>`;
  abrirModal('Ajustar saldo do caixa', corpo, (m, fechar) => {
    const f = m.querySelector('form');
    m.querySelector('[data-cancelar]').onclick = fechar;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const agora = new Date().toISOString();
      for (const c of contas) {
        const v = paraNumero(f[`c_${c.id}`].value);
        if (!isFinite(v)) { m.querySelector('#m-erro').textContent = `Valor inválido em ${c.nome}.`; return; }
        const { error } = await sb.from('contas').update({ saldo_inicial: v, saldo_em: agora }).eq('id', c.id);
        if (error) { m.querySelector('#m-erro').textContent = `Erro: ${error.message}`; return; }
        Object.assign(c, { saldo_inicial: v, saldo_em: agora });
      }
      fechar(); toast('Saldo atualizado'); render();
    };
  });
}

function modalCat(c, tipoNovo = 'despesa') {
  const novo = !c;
  const d = c || { nome: '', tipo: tipoNovo, natureza: 'variavel', deducao: false, ativo: true, ordem: 99 };
  const corpo = `<form novalidate>
    <div class="campos">
      <label class="campo full">Nome<input name="nome" required maxlength="60" value="${esc(d.nome)}"></label>
      ${d.tipo === 'despesa' ? `<label class="campo">Natureza<select name="natureza"><option value="variavel">Variável</option><option value="fixa">Fixa</option></select></label>
      <label class="check full"><input type="checkbox" name="deducao" ${d.deducao ? 'checked' : ''}> Abate da receita (ex.: reembolsos), em vez de contar como custo</label>` : ''}
      ${novo ? '' : `<label class="check full"><input type="checkbox" name="ativo" ${d.ativo ? 'checked' : ''}> Ativa (inativas somem dos formulários)</label>`}
    </div>
    <p class="erro" id="m-erro"></p>
    <div class="acoes">${novo ? '' : '<button type="button" class="btn btn-danger" id="m-apagar">Excluir</button>'}
      <div><button type="button" class="btn" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div></div>
  </form>`;
  abrirModal(novo ? `Nova categoria de ${d.tipo}` : 'Editar categoria', corpo, (m, fechar) => {
    const f = m.querySelector('form');
    if (f.natureza) f.natureza.value = d.natureza;
    m.querySelector('[data-cancelar]').onclick = fechar;
    const apagar = m.querySelector('#m-apagar');
    if (apagar) apagar.onclick = async () => {
      if (S.lanc.some((l) => l.categoria_id === c.id) || S.recs.some((r) => r.categoria_id === c.id)) {
        m.querySelector('#m-erro').textContent = 'Essa categoria já tem lançamentos. Desmarque "Ativa" para escondê-la.';
        return;
      }
      const { error } = await sb.from('categorias').delete().eq('id', c.id);
      if (error) return toast(`Erro: ${error.message}`, true);
      S.cats = S.cats.filter((x) => x.id !== c.id);
      fechar(); toast('Categoria excluída'); render();
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const nome = f.nome.value.trim();
      if (!nome) return (m.querySelector('#m-erro').textContent = 'Preencha o nome.');
      const reg = { nome, tipo: d.tipo, natureza: f.natureza ? f.natureza.value : 'variavel', deducao: f.deducao ? f.deducao.checked : false, ativo: novo ? true : f.ativo.checked };
      if (novo) reg.ordem = Math.max(0, ...S.cats.filter((x) => x.tipo === d.tipo).map((x) => x.ordem)) + 1;
      const q = novo ? sb.from('categorias').insert(reg) : sb.from('categorias').update(reg).eq('id', c.id);
      const { data, error } = await q.select().single();
      if (error) { m.querySelector('#m-erro').textContent = error.code === '23505' ? 'Já existe uma categoria com esse nome.' : `Erro: ${error.message}`; return; }
      if (novo) S.cats.push(data); else Object.assign(c, data);
      fechar(); toast('Categoria salva'); render();
    };
  });
}

/* =========================================================
   Navegação e autenticação
   ========================================================= */
function irPara(view) {
  document.getElementById('modal-root').innerHTML = '';
  S.view = view;
  history.replaceState(null, '', `#${view}`);
  render();
  window.scrollTo(0, 0);
}
function ligarShell() {
  document.getElementById('nav').onclick = (e) => { const b = e.target.closest('[data-view]'); if (b) irPara(b.dataset.view); };
  document.querySelectorAll('[data-mes]').forEach((b) => b.onclick = () => {
    S.mes = somaMes(S.mes, Number(b.dataset.mes));
    const atual = mesDe(hojeStr());
    S.periodo = S.mes === atual ? 'mes' : S.mes === somaMes(atual, -1) ? 'mespassado' : 'outro';
    render();
  });
  document.querySelectorAll('#regime button').forEach((b) => b.onclick = () => { S.regime = b.dataset.regime; localStorage.setItem('regime', S.regime); render(); });
  document.getElementById('novo').onclick = () => modalLanc(null, 'despesa');
  document.getElementById('sair').onclick = async () => { await sb.auth.signOut(); location.reload(); };
  document.getElementById('seguranca').onclick = modalSeguranca;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !document.querySelector('.modal') && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      e.preventDefault(); modalLanc(null, 'despesa');
    }
  });
  const h = location.hash.slice(1);
  if (VIEWS.some((v) => v.id === h)) S.view = h;
  addEventListener('hashchange', () => { const x = location.hash.slice(1); if (VIEWS.some((v) => v.id === x) && x !== S.view) { document.getElementById('modal-root').innerHTML = ''; S.view = x; render(); } });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if ((S.view === 'geral' || S.view === 'funil') && !document.querySelector('.modal')) render(); }, 200); });
}

/* ---------- Verificação em duas etapas (TOTP) ---------- */
async function precisaCodigo() {
  const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return false;
  return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}
async function fatorTotp() {
  const { data } = await sb.auth.mfa.listFactors();
  return (data?.totp || []).find((f) => f.status === 'verified') || null;
}
function mostrarMfa(user) {
  ['app', 'login'].forEach((id) => document.getElementById(id).classList.add('hidden'));
  document.getElementById('mfa').classList.remove('hidden');
  const f = document.getElementById('mfa-form');
  f.reset(); document.getElementById('mfa-erro').textContent = '';
  f.codigo.focus();
  f.codigo.oninput = () => { f.codigo.value = f.codigo.value.replace(/\D/g, '').slice(0, 6); if (f.codigo.value.length === 6) f.requestSubmit(); };
  document.getElementById('mfa-sair').onclick = async () => { await sb.auth.signOut(); location.reload(); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    const fator = await fatorTotp();
    const { error } = fator ? await sb.auth.mfa.challengeAndVerify({ factorId: fator.id, code: f.codigo.value }) : { error: new Error('sem fator') };
    btn.disabled = false;
    if (error) { document.getElementById('mfa-erro').textContent = 'Código inválido ou expirado. Tente o código novo do app.'; f.codigo.value = ''; f.codigo.focus(); return; }
    document.getElementById('mfa').classList.add('hidden');
    entrar(user);
  };
}
async function aposLogin(user) {
  if (await precisaCodigo()) mostrarMfa(user); else entrar(user);
}
async function modalSeguranca() {
  const fator = await fatorTotp();
  const corpo = fator
    ? `<div class="seg-corpo"><p><span class="chip ok">✓ Ativada</span></p>
        <p>Para entrar na Central, além da senha é pedido o código de 6 dígitos do app autenticador do seu celular. O banco de dados também exige esse código: sem ele, ninguém lê nem altera nada, mesmo com a sua senha.</p>
        <p class="muted">Se trocar de celular, desative aqui antes e ative de novo no aparelho novo.</p>
        <div class="acoes"><button type="button" class="btn btn-danger" id="sg-off">Desativar</button><div><button type="button" class="btn" data-cancelar>Fechar</button></div></div></div>`
    : `<div class="seg-corpo" id="sg-passos">
        <p>Com a verificação em duas etapas, quem tiver a sua senha ainda precisa do código que muda a cada 30 segundos no seu celular.</p>
        <ol class="seg-lista"><li>Instale um app autenticador no celular: <b>Google Authenticator</b>, <b>Microsoft Authenticator</b> ou o do <b>1Password</b>.</li>
          <li>Clique em <b>Começar</b> e escaneie o QR code com o app.</li><li>Digite o código de 6 dígitos que aparecer.</li></ol>
        <div class="acoes"><span></span><div><button type="button" class="btn" data-cancelar>Agora não</button><button type="button" class="btn btn-primary" id="sg-ini">Começar</button></div></div></div>`;
  abrirModal('🔒 Verificação em duas etapas', corpo, (m, fechar) => {
    m.querySelector('[data-cancelar]').onclick = fechar;
    const off = m.querySelector('#sg-off');
    if (off) off.onclick = async () => {
      if (off.dataset.conf !== '1') { off.dataset.conf = '1'; off.textContent = 'Confirmar: desativar'; return; }
      const { error } = await sb.auth.mfa.unenroll({ factorId: fator.id });
      if (error) return toast(`Erro: ${error.message}`, true);
      fechar(); toast('Verificação em duas etapas desativada');
    };
    const ini = m.querySelector('#sg-ini');
    if (ini) ini.onclick = async () => {
      ini.disabled = true;
      // Limpa tentativas anteriores não concluídas
      const { data: lista } = await sb.auth.mfa.listFactors();
      for (const f of (lista?.all || []).filter((x) => x.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Central ${new Date().toLocaleDateString('pt-BR')}` });
      if (error) { ini.disabled = false; return toast(`Erro: ${error.message}`, true); }
      const passos = m.querySelector('#sg-passos');
      passos.innerHTML = `<p>Escaneie com o app autenticador:</p>
        <div class="seg-qr"><img src="${data.totp.qr_code}" alt="QR code para o app autenticador" width="200" height="200"></div>
        <p class="muted" style="font-size:12px">Sem câmera? Digite esta chave no app: <code>${esc(data.totp.secret)}</code></p>
        <label class="campo full">Código de 6 dígitos do app<input id="sg-cod" inputmode="numeric" maxlength="6" autocomplete="one-time-code" class="mfa-codigo"></label>
        <p class="erro" id="sg-erro"></p>
        <div class="acoes"><span></span><div><button type="button" class="btn" id="sg-canc">Cancelar</button><button type="button" class="btn btn-primary" id="sg-ok">Ativar</button></div></div>`;
      const cod = passos.querySelector('#sg-cod'); cod.focus();
      passos.querySelector('#sg-canc').onclick = async () => { await sb.auth.mfa.unenroll({ factorId: data.id }); fechar(); };
      passos.querySelector('#sg-ok').onclick = async () => {
        const { error: e2 } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: cod.value.trim() });
        if (e2) { passos.querySelector('#sg-erro').textContent = 'Código não confere. Confira se o relógio do celular está certo e tente o código novo.'; return; }
        fechar(); toast('Verificação em duas etapas ativada ✓');
      };
      cod.onkeydown = (e) => { if (e.key === 'Enter') passos.querySelector('#sg-ok').click(); };
    };
  });
}

function mostrarLogin() {
  document.getElementById('mfa').classList.add('hidden');
  document.getElementById('app').classList.add('hidden');
  document.getElementById('login').classList.remove('hidden');
  const f = document.getElementById('login-form');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button'); btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    btn.disabled = false;
    if (error) document.getElementById('login-erro').textContent = 'E-mail ou senha incorretos.';
  };
}
let iniciado = false;
function entrar(user) {
  S.user = user;
  document.getElementById('login').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  if (!iniciado) { iniciado = true; ligarShell(); }
  carregar();
}

let verificando = false;
// Não chamar o supabase dentro do callback (trava o cliente): adia com setTimeout
sb.auth.onAuthStateChange((evento, sessao) => {
  if (evento === 'SIGNED_IN' && sessao && !S.user && !verificando) { verificando = true; setTimeout(async () => { await aposLogin(sessao.user); verificando = false; }, 0); }
  if (evento === 'SIGNED_OUT') { S.user = null; mostrarLogin(); }
});
const { data: { session } } = await sb.auth.getSession();
if (session) { if (!S.user && !verificando) { verificando = true; await aposLogin(session.user); verificando = false; } } else if (!S.user) mostrarLogin();
