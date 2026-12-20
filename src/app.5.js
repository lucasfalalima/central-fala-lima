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
