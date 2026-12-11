/* =========================================================
   GSCASH — tela de abertura com movimento ("moeda + nome")
   Nos apps (iPhone, Android) e no programa do Windows, na primeira tela de cada abertura do app.
   Aprovada no protótipo em 04/12/2026 (mockups/abertura, proposta C).

   O primeiro quadro é igual à tela fixa do iPhone (LaunchScreen: fundo azul e o símbolo creme
   no centro, no mesmo tamanho), então a passagem não pisca. Num movimento só, a moeda abre e
   fecha, desliza para o lado e o nome GSCASH se revela; depois tudo esmaece e o app aparece.
   Dura cerca de 1,5 s, ou mais se o Painel ainda não chegou com os dados: ela fica parada no
   último quadro até ele estar desenhado (nunca mais que 8 s, quando o aviso "Está demorando"
   aparece no Painel). Fica à vista mesmo enquanto o login é conferido (abertura.css).
   Com "Reduzir movimento" ligado no aparelho, só esmaece.
   ========================================================= */

(function () {
  const C = window.Capacitor;
  const nativo = !!(C && C.isNativePlatform && C.isNativePlatform());
  let desktop = new URLSearchParams(location.search).has('desktop');
  try { desktop = desktop || sessionStorage.getItem('gscash:desktop') === '1'; } catch (e) { /* segue */ }
  if (!nativo && !desktop) return;
  // só na primeira tela de cada abertura (trocar de tela não repete)
  try {
    if (sessionStorage.getItem('gscash:abertura')) return;
    sessionStorage.setItem('gscash:abertura', '1');
  } catch (e) { /* sem sessionStorage: mostra mesmo assim */ }

  const tela = document.createElement('div');
  tela.className = 'abertura';
  tela.setAttribute('role', 'status');
  tela.setAttribute('aria-label', 'Abrindo o GSCASH');
  tela.innerHTML = `
    <div class="abertura-marca">
      <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
        <path class="metade-cima" d="M30 117A86 86 0 0 1 202 117Z"/>
        <path class="metade-baixo" d="M54 135H226A86 86 0 0 1 54 135Z"/>
      </svg>
      <span class="abertura-nome">GSCASH</span>
    </div>`;
  document.body.prepend(tela);

  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const paginaPronta = new Promise(r => (document.readyState === 'complete' ? r() : window.addEventListener('load', r, { once: true })));
  // Windows: a ponte com o Python também precisa estar pronta
  const apiPronta = !desktop ? Promise.resolve() : new Promise(r => {
    if (window.pywebview && window.pywebview.api) return r();
    window.addEventListener('pywebviewready', r, { once: true });
  });
  // o Painel desenhado com os dados da nuvem (GS.iniciarPagina avisa, em components.js), para não
  // trocar a abertura pelos blocos de carregamento
  const painelPronto = new Promise(r => {
    if (window.GS && GS.paginaPronta) return r();
    document.addEventListener('gs:pronto', r, { once: true });
  });
  // nunca prende ninguém: no máximo 8 s (o mesmo tempo do aviso "Está demorando" do Painel)
  const prontoParaSair = Promise.race([Promise.all([paginaPronta, apiPronta, painelPronto]), esperar(8000)]);
  const remover = () => tela.remove();

  const reduzir = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduzir || !tela.animate) {
    prontoParaSair.then(() => {
      tela.classList.add('saindo');
      setTimeout(remover, 300);
    });
    return;
  }

  const marca = tela.querySelector('.abertura-marca');
  const simbolo = tela.querySelector('svg');
  const cima = tela.querySelector('.metade-cima');
  const baixo = tela.querySelector('.metade-baixo');
  const nome = tela.querySelector('.abertura-nome');
  const suave = 'cubic-bezier(.22, 1, .36, 1)';
  const anima = (el, quadros, ms, opc = {}) => el.animate(quadros, { duration: ms, fill: 'forwards', easing: 'ease-out', ...opc }).finished;

  (async () => {
    // o nome já ocupa o lugar final (invisível); o símbolo começa no centro, como na tela fixa
    // (deslocamento = metade do espaço que o nome e o vão ocupam ao lado do símbolo)
    const desloc = (nome.offsetWidth + parseFloat(getComputedStyle(nome).marginLeft || '0')) / 2;
    simbolo.animate([{ transform: `translateX(${desloc}px)` }], { duration: 0, fill: 'forwards' });
    await esperar(80);
    // 1. a moeda abre e fecha num gesto só, com uma mola leve no encaixe
    const abreFecha = d => [
      { transform: 'translateX(0)', easing: 'cubic-bezier(.3, 0, .2, 1)' },
      { transform: `translateX(${d}px)`, offset: 0.38, easing: 'cubic-bezier(.34, 1.25, .64, 1)' },
      { transform: 'translateX(0)' },
    ];
    const moeda = Promise.all([anima(cima, abreFecha(-13), 620, { easing: 'linear' }), anima(baixo, abreFecha(13), 620, { easing: 'linear' })]);
    // 2. ainda fechando, o símbolo desliza para o lado e o nome se revela da esquerda para a direita
    await esperar(260);
    const desliza = anima(simbolo, [{ transform: `translateX(${desloc}px)` }, { transform: 'translateX(0)' }], 680, { easing: suave });
    // o nome só começa quando o símbolo já saiu da frente dele
    await esperar(200);
    const revela = anima(nome, [
      { opacity: 0, transform: 'translateX(-10px)', clipPath: 'inset(0 100% 0 0)' },
      { opacity: 1, transform: 'translateX(0)', clipPath: 'inset(0 0% 0 0)' },
    ], 640, { easing: suave });
    await Promise.all([moeda, desliza, revela, esperar(180)]);
    await prontoParaSair;
    // 3. tudo esmaece junto, com um leve crescimento, e o app aparece por trás
    await Promise.all([
      anima(marca, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.05)' }], 440, { easing: 'cubic-bezier(.4, 0, .2, 1)' }),
      esperar(90).then(() => anima(tela, [{ opacity: 1 }, { opacity: 0 }], 420, { easing: 'cubic-bezier(.4, 0, .2, 1)' })),
    ]);
    remover();
  })().catch(remover);  // qualquer problema: a abertura some e o app segue
})();
