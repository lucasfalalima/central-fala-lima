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
