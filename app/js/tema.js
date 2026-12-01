/* GSCASH — tema claro / escuro.
   Roda no <head>, antes do CSS, para a tela já abrir na cor certa (sem piscar claro e depois escuro).
   A escolha fica guardada neste aparelho: 'auto' (segue o celular ou o computador), 'claro' ou 'escuro'.
   No programa do Windows o localStorage não dura entre as aberturas: lá a escolha também vai para o
   arquivo de sessões (desktop/app.py) e volta dele na primeira página de cada abertura. */
(function () {
  var CHAVE = 'gscash:tema';
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var desktop = false;
  try {
    if (/[?&]desktop(=|&|$)/.test(location.search)) sessionStorage.setItem('gscash:desktop', '1');
    desktop = sessionStorage.getItem('gscash:desktop') === '1';
  } catch (e) { /* segue */ }

  // programa do Windows: espera a ponte com o Python ficar pronta
  function comApi(fn) {
    var api = window.pywebview && window.pywebview.api;
    if (api && api.sessao_ler) { fn(api); return; }
    window.addEventListener('pywebviewready', function () { fn(window.pywebview.api); }, { once: true });
  }

  function escolha() {
    try {
      var v = localStorage.getItem(CHAVE);
      return v === 'claro' || v === 'escuro' ? v : 'auto';
    } catch (e) { return 'auto'; }
  }

  function aplicar() {
    var e = escolha();
    var escuro = e === 'escuro' || (e === 'auto' && !!(mq && mq.matches));
    var raiz = document.documentElement;
    raiz.setAttribute('data-tema', escuro ? 'escuro' : 'claro');
    raiz.style.colorScheme = escuro ? 'dark' : 'light';
    var cor = document.querySelector('meta[name="theme-color"]');
    if (cor) cor.setAttribute('content', escuro ? '#0E1B2C' : '#F3EFE4');
    try {
      document.dispatchEvent(new CustomEvent('gs:tema', { detail: { escuro: escuro, escolha: e } }));
    } catch (_) { /* navegador antigo: só não avisa */ }
  }

  aplicar();
  if (desktop) {
    var guardada = null;
    try { guardada = localStorage.getItem(CHAVE); } catch (e) { /* segue */ }
    if (!guardada) comApi(function (api) {
      Promise.resolve(api.sessao_ler(CHAVE)).then(function (v) {
        if (v !== 'auto' && v !== 'claro' && v !== 'escuro') return;
        try { localStorage.setItem(CHAVE, v); } catch (e) { /* segue */ }
        aplicar();
      }).catch(function () { /* sem o arquivo: fica no automático */ });
    });
  }
  // o celular ou o computador trocou de modo (ex.: escureceu à noite)
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', aplicar);
    else if (mq.addListener) mq.addListener(aplicar);
  }
  // trocou em outra aba aberta
  window.addEventListener('storage', function (ev) { if (ev.key === CHAVE) aplicar(); });
  // o <meta theme-color> vem depois deste script: acerta a cor dele quando a página terminar de ler
  document.addEventListener('DOMContentLoaded', aplicar);

  window.GSTema = {
    escolha: escolha,
    definir: function (v) {
      try { localStorage.setItem(CHAVE, v); } catch (e) { /* sem armazenamento: vale só nesta abertura */ }
      if (desktop) comApi(function (api) { Promise.resolve(api.sessao_gravar(CHAVE, v)).catch(function () {}); });
      aplicar();
    },
    escuro: function () { return document.documentElement.getAttribute('data-tema') === 'escuro'; },
  };
})();
