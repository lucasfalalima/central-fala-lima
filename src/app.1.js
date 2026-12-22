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
  // Regime de caixa (definido pela Acountech): o imposto de um mês incide sobre o que entrou na conta nele.
  // As vendas de um mês são repassadas pela Pagar.me no 1º dia útil do mês seguinte, então a apuração de M usa as vendas de M-1.
  for (const mv of meses) {
    const m = somaMes(mv, 1); // mês de apuração (caixa)
    const vs = vendasDoMes(mv);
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
  for (const mv of meses) { const m = somaMes(mv, 1); const [a, mm] = m.split('-').map(Number); const q = Math.ceil(mm / 3); (tris[`${a}-T${q}`] ||= { a, q, bruto: 0 }).bruto += vendasDoMes(mv).reduce((t, v) => t + Number(v.valor_bruto), 0); }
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
