/* =========================================================
   GSCASH — tela de login (aprovada no Figma em 29/11/2026, "Login novo")
   Passos: e-mail (Apple e Google em cima) → código de 6 dígitos do e-mail, que serve para
   entrar e para criar conta → conta nova: "Falta pouco" (nome e senha).
   Quem prefere a senha toca em "Entrar com senha". Depois de qualquer jeito de entrar,
   quem ligou a verificação em duas etapas digita o código do app autenticador.
   ========================================================= */

(function () {
  const $ = id => document.getElementById(id);
  const PASSOS = ['escolha', 'passoEmail', 'passoCodigo', 'passoSenha', 'passoRecuperar', 'passoNovaSenha', 'passoPerfil', 'duasEtapas', 'recuperacao'];

  const ICONE_OLHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICONE_OLHO_FECHADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c4.36 0 8.15 2.63 9.94 6.65a1 1 0 0 1 0 .7 10.6 10.6 0 0 1-1.62 2.6"/><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24"/><path d="M17.48 17.5A10.56 10.56 0 0 1 12 19c-4.36 0-8.15-2.63-9.94-6.65a1 1 0 0 1 0-.7 10.7 10.7 0 0 1 4.46-5.14"/><path d="m2 2 20 20"/></svg>';
  const ICONE_CARTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';

  /* ---------- ajudas ---------- */

  let temLinkBaixar = false;
  function mostrarSo(id) {
    PASSOS.forEach(x => $(x).classList.toggle('hidden', x !== id));
    // "Baixar para Windows" só na entrada (e-mail ou contas guardadas), não no meio do login
    $('baixarLinha').hidden = !(temLinkBaixar && (id === 'passoEmail' || id === 'escolha'));
    window.scrollTo(0, 0);
  }

  // aviso de um passo (faixa); ok = informação, sem tom de erro
  function avisar(id, texto, ok) {
    const a = $(id);
    a.textContent = texto || '';
    a.hidden = !texto;
    a.classList.toggle('ok', !!ok);
  }

  // erro embaixo de um campo (o que foi digitado continua lá)
  function erroCampo(input, errId, texto) {
    const e = $(errId);
    e.textContent = texto || '';
    e.hidden = !texto;
    if (input) input.setAttribute('aria-invalid', texto ? 'true' : 'false');
  }

  // botão ocupado: rodinha e texto do que está acontecendo (e nada de segundo toque)
  function ocupar(botao, texto) {
    botao.dataset.texto = botao.dataset.texto || botao.textContent;
    botao.disabled = true;
    botao.classList.add('ocupado');
    botao.innerHTML = `<span class="roda" aria-hidden="true"></span>${texto}`;
  }
  function liberar(botao) {
    botao.disabled = false;
    botao.classList.remove('ocupado');
    if (botao.dataset.texto) botao.textContent = botao.dataset.texto;
  }

  const emailValido = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const irParaOApp = () => location.replace('index.html');

  // olhos: mostram ou escondem as senhas do mesmo grupo (senha e confirmação juntas)
  document.querySelectorAll('[data-mostrar]').forEach(b => {
    b.innerHTML = ICONE_OLHO;
    b.addEventListener('click', () => {
      const ids = b.dataset.mostrar.split(',');
      const mostrar = $(ids[0]).type === 'password';
      ids.forEach(id => { $(id).type = mostrar ? 'text' : 'password'; });
      b.innerHTML = mostrar ? ICONE_OLHO_FECHADO : ICONE_OLHO;
      b.setAttribute('aria-pressed', String(mostrar));
      b.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
      $(ids[0]).focus();
    });
  });

  // regras da senha embaixo do campo: verde quando atendida; "cobrar" pinta as que faltam
  document.querySelectorAll('.regras').forEach(lista => {
    const input = $(lista.dataset.senha);
    lista.innerHTML = GS.regrasSenha.map(r => `<li>${r.texto}</li>`).join('');
    const pintar = () => {
      [...lista.children].forEach((li, i) => li.classList.toggle('ok', GS.regrasSenha[i].ok(input.value)));
      if (GS.senhaForte(input.value)) lista.classList.remove('cobrar');
    };
    input.addEventListener('input', pintar);
    lista.pintar = pintar;
  });

  /* ---------- Indique e ganhe ----------
     Veio pelo link de um amigo (?ref aqui, ou o site guardou): o aviso aparece e o código vai sozinho.
     Sem link, "Tenho um código de indicação" abre o campo (quem baixou pela loja digita). O que estiver
     no campo fica guardado também para o login com Google/Apple, que não passa pelo formulário. */
  const conviteGuardado = GS.convite.ler();
  const campoIndicacao = $('codigoIndicacao');
  if (conviteGuardado) {
    $('convite').classList.remove('hidden');
    $('abrirIndicacao').classList.add('hidden');
  }
  $('abrirIndicacao').addEventListener('click', () => {
    $('abrirIndicacao').classList.add('hidden');
    $('campoIndicacao').classList.remove('hidden');
    campoIndicacao.focus();
  });
  campoIndicacao.addEventListener('input', () => GS.convite.guardar(campoIndicacao.value));
  const conviteAtual = () => GS.convite.limpar(campoIndicacao.value) || conviteGuardado;

  /* ---------- Várias contas ----------
     entrar.html?adicionar=1  : chegou pelo menu da conta ("Adicionar outra conta"); a conta em uso continua guardada
     entrar.html?reentrar=EMAIL : a sessão guardada dessa conta não vale mais; pede a senha só dela
     Sem nada na barra e com contas guardadas: atalhos "Continuar como…". */
  const params = new URLSearchParams(location.search);
  const emOutraConta = params.has('adicionar') || !!params.get('reentrar');
  let temContas = false;
  let temSessao = false;
  let email = '';   // o e-mail do passo 1, usado no código, na senha e no "esqueci"

  // links de saída do passo 1: voltar ao app (quem está entrado e veio adicionar) ou às contas guardadas
  function atualizarVoltas() {
    const veioDoApp = emOutraConta && temSessao;
    $('cancelarAdicionar').classList.toggle('hidden', !veioDoApp);
    $('voltarEscolha').classList.toggle('hidden', !(temContas && !veioDoApp));
  }

  /* ---------- 1 · e-mail ---------- */

  function mostrarEmail({ limpar = false } = {}) {
    if (limpar) $('email').value = '';
    erroCampo($('email'), 'emailErro', '');
    avisar('avisoEmail', '');
    atualizarVoltas();
    mostrarSo('passoEmail');
  }

  if (params.has('adicionar')) {
    $('emailTitulo').textContent = 'Adicionar outra conta';
    $('emailSub').textContent = 'Entre com a outra conta (ou crie uma) para guardá-la neste aparelho.';
  }

  $('email').addEventListener('input', () => erroCampo($('email'), 'emailErro', ''));

  const ESPERA_SOCIAL = [$('apple'), $('google')];
  let relogio = null;

  async function enviarCodigo({ reenvio = false } = {}) {
    const botao = reenvio ? $('reenviarCodigo') : $('enviarCodigo');
    if (!reenvio) {
      const v = $('email').value.trim();
      if (!emailValido(v)) {
        erroCampo($('email'), 'emailErro', 'E-mail inválido.');
        return $('email').focus();
      }
      email = v;
      avisar('avisoEmail', '');
      ocupar(botao, 'Enviando código…');
      ESPERA_SOCIAL.forEach(b => { b.disabled = true; });
      $('emailEspera').textContent = `Enviando um código para ${email}`;
      $('emailEspera').classList.remove('hidden');
    } else {
      botao.disabled = true;
      botao.textContent = 'Reenviando…';
    }
    try {
      await GS.auth.enviarCodigo(email, conviteAtual());
      mostrarCodigo(60);
      if (reenvio) avisarCodigo('Pronto, enviamos um código novo. Use o do e-mail mais recente.', true);
    } catch (err) {
      // pediu de novo logo depois: o código anterior ainda vale, então segue para digitá-lo
      if (err.codigo === 'over_email_send_rate_limit' && err.segundos) return mostrarCodigo(err.segundos);
      if (reenvio) { avisarCodigo(err.message); contarReenvio(0); } else avisar('avisoEmail', err.message);
    } finally {
      if (!reenvio) {
        liberar(botao);
        ESPERA_SOCIAL.forEach(b => { b.disabled = false; });
        $('emailEspera').classList.add('hidden');
      }
    }
  }
  $('formEmail').addEventListener('submit', e => { e.preventDefault(); enviarCodigo(); });

  /* ---------- 2 · código do e-mail ---------- */

  // botão do e-mail da pessoa (Gmail, Outlook, iCloud, Yahoo); outros ficam sem botão
  const CAIXAS = [
    [/@(gmail|googlemail)\.com$/i, 'Abrir o Gmail', 'https://mail.google.com/mail/u/0/#search/gscash'],
    [/@(outlook|hotmail|live|msn)\.[a-z.]+$/i, 'Abrir o Outlook', 'https://outlook.live.com/mail/0/'],
    [/@(icloud|me|mac)\.com$/i, 'Abrir o iCloud Mail', 'https://www.icloud.com/mail'],
    [/@yahoo\.[a-z.]+$/i, 'Abrir o Yahoo Mail', 'https://mail.yahoo.com/'],
  ];

  let campoEmailCodigo = null;
  let conferindoEmail = false;

  function avisarCodigo(texto, ok) {
    const e = $('codigoErro');
    e.textContent = texto || '';
    e.hidden = !texto;
    e.classList.toggle('ok', !!ok);
    e.style.color = ok ? 'rgba(255,255,255,.75)' : '';
  }

  function contarReenvio(segundos) {
    clearInterval(relogio);
    const b = $('reenviarCodigo');
    let falta = Math.max(0, Math.round(segundos));
    const pintar = () => {
      b.disabled = falta > 0;
      if (falta > 0) b.innerHTML = `Reenviar código em <b>${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, '0')}</b>`;
      else b.textContent = 'Reenviar código';
    };
    pintar();
    relogio = setInterval(() => {
      falta--;
      pintar();
      if (falta <= 0) clearInterval(relogio);
    }, 1000);
  }

  function mostrarCodigo(segundos) {
    const p = $('codigoTexto');
    const b = document.createElement('b');
    b.textContent = email;
    p.textContent = 'Enviamos um código de 6 dígitos para ';
    p.append(b, '.');
    const caixa = CAIXAS.find(([re]) => re.test(email));
    const abrir = $('abrirEmail');
    abrir.classList.toggle('hidden', !caixa);
    if (caixa) { abrir.innerHTML = `${ICONE_CARTA}${caixa[1]}`; abrir.href = caixa[2]; }
    if (!campoEmailCodigo) {
      campoEmailCodigo = GS.duasEtapas.campoCodigo({ aoCompletar: conferirCodigoEmail, rotulo: 'Código de 6 dígitos do e-mail' });
      $('codigoCampo').replaceWith(campoEmailCodigo.el);
    }
    campoEmailCodigo.limpar();
    avisarCodigo('');
    contarReenvio(segundos);
    mostrarSo('passoCodigo');
    setTimeout(() => campoEmailCodigo.focar(), 50);
  }

  async function conferirCodigoEmail(codigo) {
    if (conferindoEmail) return;
    conferindoEmail = true;
    avisarCodigo('');
    campoEmailCodigo.travar(true);
    try {
      await GS.auth.conferirCodigo(email, codigo);
      clearInterval(relogio);
      await seguir();
    } catch (err) {
      avisarCodigo(err.message);
      campoEmailCodigo.erro();
    } finally {
      conferindoEmail = false;
    }
  }

  $('reenviarCodigo').addEventListener('click', () => enviarCodigo({ reenvio: true }));
  $('codigoVoltar').addEventListener('click', () => { clearInterval(relogio); mostrarEmail(); });
  $('outroEmail').addEventListener('click', () => { clearInterval(relogio); mostrarEmail({ limpar: true }); $('email').focus(); });
  $('comSenha').addEventListener('click', () => { clearInterval(relogio); mostrarSenha(); });

  /* ---------- 3 · senha ---------- */

  let reentrando = false;   // ?reentrar: a sessão guardada de uma conta venceu e ela pede a senha de novo

  function mostrarSenha() {
    $('senhaEmail').textContent = email;
    $('senhaEmailCampo').value = email;   // para o gerenciador de senhas saber de qual conta é
    $('senha').value = '';
    avisar('avisoSenha', '');
    $('senhaTitulo').textContent = reentrando ? 'Digite a senha da conta' : 'Digite sua senha';
    $('senhaContexto').classList.toggle('hidden', !reentrando);
    if (reentrando) $('senhaContexto').textContent = 'Precisamos da senha de novo (ela pode ter sido trocada em outro aparelho).';
    mostrarSo('passoSenha');
    setTimeout(() => $('senha').focus(), 50);
  }

  // volta de onde veio: das contas guardadas (se veio delas) ou do passo do e-mail
  function voltarDaSenha() {
    if (reentrando && temContas) { reentrando = false; return mostrarEscolha(); }
    reentrando = false;
    mostrarEmail();
  }
  $('senhaVoltar').addEventListener('click', voltarDaSenha);
  $('trocarEmail').addEventListener('click', () => { reentrando = false; mostrarEmail(); $('email').focus(); });
  $('comCodigo').addEventListener('click', () => { $('email').value = email; enviarCodigoDireto(); });

  // "Entrar com código por e-mail" a partir da senha ou do "esqueci": manda o código para o mesmo e-mail
  async function enviarCodigoDireto() {
    $('email').value = email;
    mostrarEmail();
    await enviarCodigo();
  }

  $('formSenha').addEventListener('submit', async e => {
    e.preventDefault();
    if (!$('senha').value) { avisar('avisoSenha', 'Digite a senha.'); return $('senha').focus(); }
    avisar('avisoSenha', '');
    const b = $('entrarSenha');
    ocupar(b, 'Entrando…');
    try {
      await GS.auth.entrar(email, $('senha').value);
      await seguir();
    } catch (err) {
      // conta antiga que nunca confirmou o e-mail: o código confirma e já entra
      if (err.codigo === 'email_not_confirmed') { liberar(b); return enviarCodigoDireto(); }
      avisar('avisoSenha', err.message);
    } finally {
      liberar(b);
    }
  });

  $('esqueci').addEventListener('click', () => {
    const p = $('recuperarTexto');
    const b = document.createElement('b');
    b.textContent = email;
    p.textContent = 'Enviaremos um link para ';
    p.append(b, ' escolher uma nova senha.');
    avisar('avisoRecuperar', '');
    $('enviarLink').disabled = false;
    mostrarSo('passoRecuperar');
  });
  $('recuperarVoltar').addEventListener('click', mostrarSenha);
  $('recuperarCodigo').addEventListener('click', enviarCodigoDireto);
  $('enviarLink').addEventListener('click', async () => {
    const b = $('enviarLink');
    ocupar(b, 'Enviando…');
    try {
      await GS.auth.recuperarSenha(email);
      liberar(b);
      b.disabled = true;
      avisar('avisoRecuperar', 'Se esse e-mail tiver conta, o link já está a caminho. Confira também Spam e Promoções.', true);
    } catch (err) {
      liberar(b);
      avisar('avisoRecuperar', err.message);
    }
  });

  /* ---------- nova senha (link antigo de recuperação aberto aqui) ---------- */

  $('formNovaSenha').addEventListener('submit', async e => {
    e.preventDefault();
    const s1 = $('novaSenha').value;
    const s2 = $('novaSenha2').value;
    erroCampo($('novaSenha2'), 'novaErro', '');
    avisar('avisoNova', '');
    if (!GS.senhaForte(s1)) { $('regrasNova').classList.add('cobrar'); return $('novaSenha').focus(); }
    if (s1 !== s2) { erroCampo($('novaSenha2'), 'novaErro', 'As senhas não são iguais.'); return $('novaSenha2').focus(); }
    const b = $('salvarNova');
    ocupar(b, 'Salvando…');
    try {
      await GS.auth.definirSenha(s1);
      irParaOApp();
    } catch (err) {
      liberar(b);
      avisar('avisoNova', err.message);
    }
  });

  /* ---------- conta nova: "Falta pouco" ---------- */

  let faltaAgora = null;   // 'senha' (entrou pelo código) ou 'nome' (Google/Apple)

  function mostrarPerfil(usuario, falta) {
    faltaAgora = falta;
    const meta = usuario.user_metadata || {};
    const p = $('perfilTexto');
    const b = document.createElement('b');
    b.textContent = usuario.email || '';
    if (falta === 'senha') {
      p.textContent = 'Conta criada para ';
      p.append(b, '. Agora diga como quer ser chamado e crie sua senha.');
    } else {
      const provedor = (usuario.app_metadata || {}).provider === 'apple' ? 'com a Apple' : 'com o Google';
      p.textContent = `Você entrou ${provedor} como `;
      p.append(b, '. Confira como quer ser chamado.');
    }
    // Google/Apple: já vem o primeiro nome que eles mandarem (a Apple às vezes não manda)
    const primeiro = String(meta.full_name || meta.name || '').trim().split(/\s+/)[0] || '';
    if (!$('apelido').value) $('apelido').value = primeiro;
    $('perfilSenhas').classList.toggle('hidden', falta !== 'senha');
    $('perfilEmailCampo').value = usuario.email || '';
    $('salvarPerfil').textContent = falta === 'senha' ? 'Concluir cadastro' : 'Continuar';
    $('salvarPerfil').dataset.texto = '';
    avisar('avisoPerfil', '');
    mostrarSo('passoPerfil');
    setTimeout(() => $('apelido').focus(), 50);
  }

  $('apelido').addEventListener('input', () => erroCampo($('apelido'), 'apelidoErro', ''));
  $('perfilSenha2').addEventListener('input', () => erroCampo($('perfilSenha2'), 'perfilErro', ''));
  // a confirmação é conferida ao sair do campo (sem cobrar enquanto a pessoa ainda digita)
  $('perfilSenha2').addEventListener('blur', () => {
    const s2 = $('perfilSenha2').value;
    if (s2 && s2 !== $('perfilSenha').value) erroCampo($('perfilSenha2'), 'perfilErro', 'As senhas não são iguais.');
  });

  $('formPerfil').addEventListener('submit', async e => {
    e.preventDefault();
    avisar('avisoPerfil', '');
    const apelido = $('apelido').value.trim().replace(/\s+/g, ' ');
    if (!apelido) { erroCampo($('apelido'), 'apelidoErro', 'Diga como quer ser chamado.'); return $('apelido').focus(); }
    let senha = null;
    if (faltaAgora === 'senha') {
      senha = $('perfilSenha').value;
      if (!GS.senhaForte(senha)) { $('regrasPerfil').classList.add('cobrar'); return $('perfilSenha').focus(); }
      if (senha !== $('perfilSenha2').value) { erroCampo($('perfilSenha2'), 'perfilErro', 'As senhas não são iguais.'); return $('perfilSenha2').focus(); }
    }
    const b = $('salvarPerfil');
    ocupar(b, 'Salvando…');
    try {
      await GS.auth.salvarPerfil({ apelido, senha });
      await GS.contas.registrarAtual().catch(() => {});
      faltaAgora = null;
      await seguir();
    } catch (err) {
      liberar(b);
      avisar('avisoPerfil', err.message);
    }
  });

  /* ---------- Atalhos "Continuar como…" ---------- */

  function avisarEscolha(texto, ok) { avisar('escolhaAviso', texto, ok); }

  function desenharEscolha(lista) {
    $('escolhaLista').replaceChildren(...lista.map(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'escolha-conta';
      b.dataset.id = c.id;
      const mini = document.createElement('span');
      mini.className = 'conta-mini';
      mini.setAttribute('aria-hidden', 'true');
      mini.textContent = c.inicial;
      const nomes = document.createElement('span');
      nomes.className = 'conta-nomes';
      const l1 = document.createElement('span');
      l1.className = 'l1';
      const nome = document.createElement('b');
      nome.textContent = GS.nomeDaConta(c);
      l1.append(nome);
      const mail = document.createElement('small');
      mail.textContent = c.email;
      nomes.append(l1, mail);
      const seta = document.createElement('span');
      seta.className = 'seta';
      seta.innerHTML = GS.contasIcones.seta;
      b.append(mini, nomes, seta);
      b.setAttribute('aria-label', `Continuar como ${GS.nomeDaConta(c)} (${c.email})`);
      return b;
    }));
  }

  // lista de contas guardadas; sem nenhuma, o passo do e-mail
  async function mostrarEscolha(lista) {
    lista = lista || await GS.contas.listar().catch(() => []);
    temContas = lista.length > 0;
    if (!temContas) return mostrarEmail();
    desenharEscolha(lista);
    avisarEscolha('');
    mostrarSo('escolha');
    $('escolhaLista').querySelector('button').focus();
  }

  // a sessão guardada dessa conta não vale mais: pede a senha só dela (ou o código)
  function pedirSenha(emailConta) {
    reentrando = true;
    email = emailConta;
    $('email').value = emailConta;
    mostrarSenha();
  }

  async function continuarComo(id) {
    const botoes = $('escolhaLista').querySelectorAll('button');
    botoes.forEach(b => { b.disabled = true; });
    avisarEscolha('');
    try {
      await GS.contas.trocar(id);
      await seguir();
    } catch (err) {
      botoes.forEach(b => { b.disabled = false; });
      if (err.codigo === 'precisa_senha') return pedirSenha(err.email);
      avisarEscolha(err.message);
    }
  }

  $('escolhaLista').addEventListener('click', e => {
    const b = e.target.closest('button[data-id]');
    if (b) continuarComo(b.dataset.id);
  });

  function formularioDeOutraConta() {
    reentrando = false;
    mostrarEmail({ limpar: true });
    $('email').focus();
  }
  $('escolhaOutra').addEventListener('click', formularioDeOutraConta);
  $('voltarEscolha').addEventListener('click', () => mostrarEscolha());
  $('cancelarAdicionar').addEventListener('click', () => irParaOApp());
  $('escolhaGerir').addEventListener('click', () => GS.contas.abrirGerenciar({
    aoAdicionar: formularioDeOutraConta,
    // saiu de uma conta pela janela: a lista de trás acompanha (sem nenhuma, volta ao e-mail)
    aoMudar: async () => {
      const lista = await GS.contas.listar().catch(() => []);
      temContas = lista.length > 0;
      if (temContas) desenharEscolha(lista); else mostrarEmail();
    },
  }));

  /* ---------- depois de entrar ----------
     Conta nova ainda sem nome/senha: "Falta pouco". Verificação em duas etapas ligada: o código
     do app autenticador. Vale igual no navegador, no programa para Windows e no iPhone. */

  async function seguir() {
    const sessao = await GS.auth.sessao();
    const falta = sessao && GS.auth.faltaPerfil(sessao.user);
    if (falta) return mostrarPerfil(sessao.user, falta);
    if (await GS.auth.duasEtapas.precisaCodigo()) return mostrarDuasEtapas();
    irParaOApp();
  }

  /* ---------- Verificação em duas etapas ---------- */

  let campoDuas = null;
  let conferindo = false;

  async function conferirCodigo(codigo) {
    if (conferindo) return;
    if (!/^\d{6}$/.test(codigo)) {
      avisar('duasAviso', 'Digite os 6 dígitos do código.');
      return campoDuas.focar();
    }
    conferindo = true;
    avisar('duasAviso', '');
    campoDuas.travar(true);
    const b = $('duasEntrar');
    ocupar(b, 'Conferindo…');
    try {
      await GS.auth.duasEtapas.confirmar(codigo);
      irParaOApp();
    } catch (err) {
      conferindo = false;
      liberar(b);
      avisar('duasAviso', err.message);
      campoDuas.erro();
    }
  }

  async function mostrarDuasEtapas() {
    const sessao = await GS.auth.sessao();
    const emailConta = (sessao && sessao.user && sessao.user.email) || '';
    const p = $('duasTexto');
    p.innerHTML = 'Abra o app autenticador e digite o código do <b>GSCASH</b>';
    if (emailConta) {
      const b = document.createElement('b');
      b.textContent = emailConta;
      p.append(' para ', b);
    }
    p.append('.');
    if (!campoDuas) {
      campoDuas = GS.duasEtapas.campoCodigo({ aoCompletar: conferirCodigo });
      $('duasCampo').replaceWith(campoDuas.el);
    }
    avisar('duasAviso', '');
    mostrarSo('duasEtapas');
    setTimeout(() => campoDuas.focar(), 50);
  }

  $('duasEntrar').addEventListener('click', () => conferirCodigo(campoDuas.valor()));

  // desiste do código: sai desta sessão pela metade (as contas já guardadas continuam) e volta
  $('duasOutraConta').addEventListener('click', async () => {
    await GS.supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    temSessao = false;
    const lista = await GS.contas.listar().catch(() => []);
    if (lista.length) return mostrarEscolha(lista);
    mostrarEmail({ limpar: true });
    $('email').focus();
  });

  $('perdiCelular').addEventListener('click', () => {
    avisar('recuperacaoAviso', '');
    mostrarSo('recuperacao');
    $('codigoRecuperacao').focus();
  });
  $('recuperacaoVoltar').addEventListener('click', mostrarDuasEtapas);

  async function usarRecuperacao() {
    const codigo = $('codigoRecuperacao').value.trim();
    if (codigo.replace(/[^a-z0-9]/gi, '').length !== 8) return avisar('recuperacaoAviso', 'O código de recuperação tem 8 letras e números, como K7QM-2XPA.');
    const b = $('recuperacaoEntrar');
    ocupar(b, 'Conferindo…');
    avisar('recuperacaoAviso', '');
    try {
      await GS.auth.duasEtapas.usarCodigoRecuperacao(codigo);
      try { sessionStorage.setItem('gscash:2fa-desligada', '1'); } catch (e) { /* segue sem o aviso */ }
      irParaOApp();
    } catch (err) {
      liberar(b);
      avisar('recuperacaoAviso', err.message);
    }
  }
  $('recuperacaoEntrar').addEventListener('click', usarRecuperacao);
  $('codigoRecuperacao').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); usarRecuperacao(); } });

  /* ---------- Google e Apple ----------
     No app de computador o login continua no navegador padrão; enquanto isso a tela avisa o que
     fazer e o mesmo botão vira "Cancelar". No navegador a própria página vai para o provedor. */
  const botoesExternos = { google: $('google'), apple: $('apple') };
  const NOMES = { google: { com: 'Google', o: 'o Google' }, apple: { com: 'Apple', o: 'a Apple' } };
  const textos = Object.fromEntries(Object.entries(botoesExternos).map(([k, b]) => [k, b.innerHTML]));
  let espera = null;  // { provedor, controle }

  function fimEspera() {
    if (!espera) return;
    botoesExternos[espera.provedor].innerHTML = textos[espera.provedor];
    espera = null;
    Object.values(botoesExternos).forEach(x => { x.disabled = false; });
    $('enviarCodigo').disabled = false;
  }

  Object.entries(botoesExternos).forEach(([provedor, botao]) => botao.addEventListener('click', async () => {
    if (espera) {
      if (espera.provedor === provedor) espera.controle.abort();
      return;
    }
    espera = { provedor, controle: new AbortController() };
    $('enviarCodigo').disabled = true;
    Object.values(botoesExternos).forEach(x => { if (x !== botao) x.disabled = true; });
    const nome = NOMES[provedor];
    if (GS.auth.noDesktop) {
      botao.textContent = `Cancelar login com ${nome.com}`;
      avisar('avisoEmail', `Abrimos ${nome.o} no seu navegador. Entre lá e depois volte aqui.`, true);
    } else {
      botao.disabled = true;
      avisar('avisoEmail', `Abrindo ${nome.o}…`, true);
    }
    try {
      const r = await GS.auth.entrarCom(provedor, { sinal: espera.controle.signal });
      if (r && r.saiuDaPagina) return;  // não navegar: atropelaria a ida para o provedor
      fimEspera();
      avisar('avisoEmail', '');
      await seguir();
    } catch (err) {
      fimEspera();
      avisar('avisoEmail', err.name === 'AbortError' ? `Login com ${nome.com} cancelado.` : err.message, err.name === 'AbortError');
    }
  }));

  // o botão da Apple fica sempre no lugar (se ela estiver desligada, o toque explica);
  // só some no app do Android, onde ninguém usa conta Apple
  const noAndroid = GS.nativo && window.Capacitor.getPlatform() === 'android';
  if (noAndroid) $('apple').classList.add('hidden');

  // voltou do Google/Apple pelo botão Voltar do navegador: a página volta como estava, então destrava o botão
  window.addEventListener('pageshow', e => {
    if (e.persisted && espera) { fimEspera(); avisar('avisoEmail', ''); }
  });

  // "Voltar para o site" só no navegador (no Windows e nos apps não há site atrás)
  if (GS.nativo || GS.auth.noDesktop) $('voltarSite').hidden = true;

  /* ---------- abertura ---------- */

  // acabou de sair pelo menu da conta (Gerenciar contas): confirma de qual conta saiu
  let mensagemInicial = null;
  try {
    const saiuDe = sessionStorage.getItem('gscash:saiu');
    const saiuDeTodas = sessionStorage.getItem('gscash:saiu-todas') === '1';
    sessionStorage.removeItem('gscash:saiu');
    sessionStorage.removeItem('gscash:saiu-todas');
    if (saiuDeTodas) mensagemInicial = 'Você saiu de todas as contas.';
    else if (saiuDe !== null) mensagemInicial = saiuDe ? `Você saiu da conta ${saiuDe}.` : 'Você saiu da sua conta.';
  } catch (e) { /* sem sessionStorage: segue sem a confirmação */ }
  // acabou de excluir a conta (js/excluir-conta.js)
  try {
    if (sessionStorage.getItem('gscash:excluida')) {
      sessionStorage.removeItem('gscash:excluida');
      mensagemInicial = 'Sua conta foi excluída. Seus dados foram apagados. Obrigado por ter usado o GSCASH.';
    }
  } catch (e) { /* segue */ }

  // "Prefere instalar no computador? Baixar para Windows" (só no navegador, e só com a 2.0 publicada)
  const linkBaixar = GS.baixar.linkHtml();
  if (linkBaixar) {
    $('baixarLinha').innerHTML = `Prefere instalar no computador? ${linkBaixar}`;
    temLinkBaixar = true;
  }

  // "Começar grátis" do site (entrar.html#criar) e o link de indicação (?ref): vão direto ao e-mail
  const querCriar = location.hash === '#criar' || GS.convite.veioDoLink;

  // veio pelo link "recuperar senha" de um e-mail antigo: pede a nova senha em vez de entrar direto
  const veioDoLinkDeSenha = /type=recovery/.test(location.hash);
  let pediuNovaSenha = false;
  GS.supabase.auth.onAuthStateChange(evento => {
    if (evento === 'PASSWORD_RECOVERY') { pediuNovaSenha = true; mostrarSo('passoNovaSenha'); }
  });

  // Quem já está logado vai direto para o app (ou para o que faltar). Sem login e com contas
  // guardadas, atalhos "Continuar como…". Até decidir, nada aparece (senão o e-mail piscaria antes da lista).
  mostrarSo('');
  (async () => {
    const sessao = await GS.auth.sessao().catch(() => null);
    temSessao = !!sessao;
    if (pediuNovaSenha) return;
    if (sessao && !emOutraConta && !veioDoLinkDeSenha) return seguir();

    const lista = await GS.contas.listar().catch(() => []);
    temContas = lista.length > 0;
    const emailReentrar = params.get('reentrar');
    if (emailReentrar) {
      pedirSenha(emailReentrar);
    } else if (!params.has('adicionar') && !sessao && temContas && !veioDoLinkDeSenha && !querCriar) {
      mostrarEscolha(lista);
    } else if (!pediuNovaSenha) {
      mostrarEmail();
    }
    if (mensagemInicial) {
      if ($('escolha').classList.contains('hidden')) avisar('avisoEmail', mensagemInicial, true);
      else avisarEscolha(mensagemInicial, true);
    }
  })();
})();
