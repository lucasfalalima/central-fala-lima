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
