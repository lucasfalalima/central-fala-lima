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
const LEADS_VSL = { A: '#2f7de1', D: '#8b5cf6', B: '#f2b705', E: '#12b886', F: '#e64980', G: '#fd7e14', MEDO: '#e8590c' };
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
