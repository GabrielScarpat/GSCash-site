/* =========================================================
   GSCASH — widgets do iPhone (só no app do iPhone)
   Carregado por js/components.js nas telas do app.

   1. Monta um resumo do mês e manda para os widgets (celular/ios/App/App/WidgetsPlugin.swift).
      O resumo NÃO leva valores em reais: só quantos lançamentos houve hoje, a fatia de cada
      categoria nos gastos (%), a variação contra o mês anterior (%) e quanto da meta de
      receita já entrou (%). Vai ao abrir a tela, ao fechar uma janela (salvou algo) e quando
      o app sai da frente.
   2. Toque no widget: o iPhone abre o app em br.com.gscash.app://widget/<caminho>
      · novo?tipo=gasto|receita  abre a janela de novo lançamento
      · categorias               abre Categorias
      · meta                     abre Categorias na Meta de receita
   3. Ao sair da conta, apaga o resumo (os widgets voltam ao estado vazio).
   ========================================================= */

(function () {
  const C = window.Capacitor;
  if (!GS.nativo || !C || !C.getPlatform || C.getPlatform() !== 'ios') return;
  if (!C.isPluginAvailable || !C.isPluginAvailable('Widgets')) return;  // app antigo, sem os widgets

  const Widgets = C.registerPlugin('Widgets');
  const App = C.registerPlugin('App');
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const valor = t => Math.abs(Number(t.valor) || 0);
  const soma = lista => lista.reduce((s, t) => s + valor(t), 0);
  const pct = (parte, todo) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);

  /* ---------- 1. resumo ---------- */

  async function montarResumo() {
    const [transacoes, categorias] = await Promise.all([GS.api.listarTransacoes(), GS.api.listarCategorias()]);
    const hoje = GS.hoje();
    const hojeIso = GS.isoData(hoje);
    const mes = hojeIso.slice(0, 7);
    const anterior = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const mesAnterior = GS.isoData(anterior).slice(0, 7);
    // compara com o mesmo pedaço do mês anterior (1 até o mesmo dia), senão o começo do mês sempre "gasta menos"
    const diasAnterior = new Date(hoje.getFullYear(), hoje.getMonth(), 0).getDate();
    const ateAnterior = `${mesAnterior}-${String(Math.min(hoje.getDate(), diasAnterior)).padStart(2, '0')}`;
    const categoria = new Map(categorias.map(c => [c.id, c]));

    // lançamentos de hoje (gastos e receitas anotados com a data de hoje)
    const lancamentosHoje = transacoes.filter(t => t.data === hojeIso && (t.tipo === 'despesa' || t.tipo === 'receita')).length;

    // gastos do mês até hoje (o que está previsto para depois de hoje ainda não saiu)
    const gastos = transacoes.filter(t => t.tipo === 'despesa' && t.data.startsWith(mes) && t.data <= hojeIso);
    const total = soma(gastos);
    const totalAnterior = soma(transacoes.filter(t => t.tipo === 'despesa' && t.data.startsWith(mesAnterior) && t.data <= ateAnterior));
    const variacao = total > 0 && totalAnterior > 0 ? Math.round(((total - totalAnterior) / totalAnterior) * 100) : null;

    const porCategoria = new Map();
    gastos.forEach(t => porCategoria.set(t.categoriaId, (porCategoria.get(t.categoriaId) || 0) + valor(t)));
    const ordem = [...porCategoria].sort((a, b) => b[1] - a[1]);
    const fatias = ordem.slice(0, 4).map(([id, v]) => {
      const c = categoria.get(id) || {};
      return { nome: c.nome || 'Sem categoria', pct: pct(v, total), cor: c.cor || '#8696AB' };
    });
    const resto = ordem.slice(4).reduce((s, [, v]) => s + v, 0);
    if (resto > 0) fatias.push({ nome: 'Outros', pct: pct(resto, total), cor: '#6B8F6B' });

    // meta de receita (fica no campo orcamento das categorias de receita); só conta o que já entrou
    const comMeta = categorias.filter(c => c.tipo === 'receita' && c.orcamento > 0);
    const meta = { pct: null, categorias: [] };
    if (comMeta.length) {
      const recebido = new Map();
      transacoes.filter(t => t.tipo === 'receita' && t.data.startsWith(mes) && t.data <= hojeIso)
        .forEach(t => recebido.set(t.categoriaId, (recebido.get(t.categoriaId) || 0) + valor(t)));
      const alvo = comMeta.reduce((s, c) => s + c.orcamento, 0);
      const obtido = comMeta.reduce((s, c) => s + Math.min(recebido.get(c.id) || 0, c.orcamento), 0);
      // arredonda para baixo: 99,6% ainda não é "meta batida"
      meta.pct = Math.min(100, Math.floor((obtido / alvo) * 100));
      meta.categorias = comMeta
        .map(c => ({ nome: c.nome, pct: Math.min(100, Math.floor(((recebido.get(c.id) || 0) / c.orcamento) * 100)) }))
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 3);
    }

    return {
      dia: hojeIso,
      mes,
      nomeMes: MESES[hoje.getMonth()],
      nomeMesAnterior: MESES[anterior.getMonth()],
      lancamentosHoje,
      gastos: { variacao, categorias: fatias },
      meta,
    };
  }

  let ultimo = '';
  let enviando = null;
  function enviar() {
    if (enviando) return enviando;
    enviando = montarResumo()
      .then(resumo => {
        const texto = JSON.stringify(resumo);
        if (texto === ultimo) return;
        ultimo = texto;
        return Widgets.atualizar({ resumo });
      })
      .catch(() => { /* sem dados (licença, rede): os widgets ficam com o último resumo */ })
      .finally(() => { enviando = null; });
    return enviando;
  }

  enviar();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviar(); });
  // janela fechou (salvou, apagou ou importou algo): o resumo pode ter mudado
  let janelaAberta = false;
  new MutationObserver(() => {
    const agora = !!document.querySelector('.modal-backdrop');
    if (janelaAberta && !agora) enviar();
    janelaAberta = agora;
  }).observe(document.body, { childList: true });

  /* ---------- 2. toque no widget ---------- */

  const PREFIXO = 'br.com.gscash.app://widget/';
  let ultimaRota = { url: '', quando: 0 };

  function seguir(url) {
    url = String(url || '');
    if (!url.startsWith(PREFIXO)) return;
    // o mesmo toque pode chegar duas vezes (endereço de abertura e aviso de endereço): vale uma
    const agora = Date.now();
    if (url === ultimaRota.url && agora - ultimaRota.quando < 3000) return;
    ultimaRota = { url, quando: agora };

    const [caminho, consulta = ''] = url.slice(PREFIXO.length).split('?');
    const q = new URLSearchParams(consulta);
    if (caminho === 'novo') {
      if (document.querySelector('.modal-backdrop')) return;  // já tem uma janela aberta: não empilha outra
      const padroes = q.get('tipo') === 'receita' ? { tipo: 'receita' } : {};
      if (typeof GS.abrirFormTransacao === 'function') GS.abrirFormTransacao(null, padroes);
    } else if (caminho === 'categorias') {
      if (!location.pathname.endsWith('categorias.html')) location.href = 'categorias.html';
    } else if (caminho === 'meta') {
      if (location.pathname.endsWith('categorias.html')) irParaMeta();
      else location.href = 'categorias.html#meta';
    }
  }

  function irParaMeta() {
    const cartao = document.getElementById('cardMetas');
    if (cartao) cartao.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // chegou em Categorias vindo do widget da meta: espera a tela desenhar e desce até ela
  if (location.hash === '#meta' && location.pathname.endsWith('categorias.html')) setTimeout(irParaMeta, 600);

  App.addListener('appUrlOpen', ({ url }) => seguir(url));
  // o app estava fechado e abriu pelo widget: o endereço vem como "endereço de abertura".
  // Ele continua o mesmo enquanto o app não fechar, então só vale uma vez por abertura.
  App.getLaunchUrl().then(r => {
    const url = r && r.url;
    if (!url || !String(url).startsWith(PREFIXO)) return;
    try {
      if (sessionStorage.getItem('gscash:widget-abertura') === url) return;
      sessionStorage.setItem('gscash:widget-abertura', url);
    } catch (e) { /* sem sessionStorage: segue */ }
    seguir(url);
  }).catch(() => {});

  /* ---------- 4. aviso de novidades (uma vez por conta) e o passo a passo ----------
     Visual aprovado no Figma em 04/12/2026. Só para quem já usava o app (conta com mais de 3 dias:
     quem acabou de chegar passa pelas boas-vindas), só no iOS 17 ou mais novo (os widgets não existem
     antes). Abre assim que a tela carrega, antes do convite do Indique e ganhe (que espera 1,5 s e não
     abre por cima de outra janela). */

  // -2: a marca do primeiro teste (que escondia o aviso de quem já tinha widget) não vale mais
  const VISTO_NOVIDADE = 'gscash:viu-novidade-widgets-2';
  const { icone, esc } = GS;

  function figura() {
    const hoje = GS.hoje();
    const mes = MESES[hoje.getMonth()];
    const anterior = MESES[new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1).getMonth()];
    const leg = [['Alimentação', 35, '#4D80CC'], ['Moradia', 27, '#86AEE6'], ['Transporte', 14, '#2F5F9E'], ['Lazer', 10, '#D9B86A']]
      .map(([n, p, c]) => `<span><i style="background:${c}"></i>${n}<b>${p}%</b></span>`).join('');
    return `
      <div class="nov-fig" aria-hidden="true">
        <div class="nov-w nov-largo">
          <div class="nov-rosca"></div>
          <div class="nov-rosca-txt"><span><b>−12%</b><small>vs. ${esc(anterior)}</small></span></div>
          <div class="nov-leg"><small class="nov-apagado">Para onde foi em ${esc(mes)}</small>${leg}</div>
        </div>
        <div class="nov-linha">
          <div class="nov-w nov-marca">
            <div class="nov-marca-topo"><i></i><span>${icone('plus')}</span></div>
            <div><b>Novo gasto</b><small>3 lançamentos hoje</small></div>
          </div>
          <div class="nov-w nov-meta">
            <small class="nov-apagado">Meta de receita</small>
            <div class="nov-anel"><b>90%</b></div>
            <small><span class="nov-apagado">faltam</span> <b>10%</b></small>
          </div>
        </div>
      </div>`;
  }

  function passoAPasso() {
    return `
      <h2 class="nov-titulo" style="margin-top:0">Como adicionar</h2>
      <p class="nov-texto">Leva menos de um minuto, direto na tela inicial do iPhone.</p>
      <ol class="nov-passos">
        <li><span class="n">1</span><div><b>Toque e segure</b><small>um espaço vazio da tela inicial, até os ícones tremerem.</small></div></li>
        <li><span class="n">2</span><div><b>Toque em Editar</b><small>no canto de cima, e depois em Adicionar widget.</small></div></li>
        <li><span class="n">3</span><div><b>Procure GSCASH</b><small>escolha o widget e o tamanho, e toque em Adicionar.</small></div></li>
      </ol>
      <p class="nov-extra">${icone('lock')}<span>Também tem widget para a tela bloqueada e o botão Novo gasto para a Central de Controle.</span></p>`;
  }

  // abre direto no passo a passo (linha de Configurações) ou na novidade (primeira abertura)
  function abrirAviso(soPassos) {
    const novidade = `
      ${figura()}
      <h2 class="nov-titulo">Seus gastos na tela inicial</h2>
      <p class="nov-texto">Anote um gasto com um toque e veja para onde vai o dinheiro sem abrir o app. Os widgets mostram só porcentagens, nunca valores.</p>`;
    const rodapeNovidade = `
      <button type="button" class="btn btn-primary" data-como>Como adicionar</button>
      <button type="button" class="nov-depois" data-fechar>Agora não</button>`;
    const rodapePassos = '<button type="button" class="btn btn-primary" data-fechar>Entendi</button>';
    const modal = GS.abrirModal({
      titulo: soPassos ? 'Como adicionar os widgets' : 'Seus gastos na tela inicial',
      tamanho: 'novidade',
      corpo: soPassos ? passoAPasso() : novidade,
      rodape: soPassos ? rodapePassos : rodapeNovidade,
    });
    if (soPassos) return modal;
    // a janela só liga os botões "fechar" que nasceram com ela: os trocados aqui são ligados à mão
    const fecharNovos = () => modal.foot.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => modal.fechar()));
    function mostrarNovidade() {
      modal.body.innerHTML = novidade;
      modal.foot.innerHTML = rodapeNovidade;
      fecharNovos();
      modal.foot.querySelector('[data-como]').addEventListener('click', mostrarPassos);
    }
    function mostrarPassos() {
      modal.body.innerHTML = `<button type="button" class="nov-voltar" data-voltar>${icone('chevron-left')}Voltar</button>${passoAPasso()}`;
      modal.foot.innerHTML = rodapePassos;
      fecharNovos();
      modal.body.querySelector('[data-voltar]').addEventListener('click', mostrarNovidade);
      modal.foot.querySelector('[data-fechar]').focus();
    }
    modal.foot.querySelector('[data-como]').addEventListener('click', mostrarPassos);
    return modal;
  }

  // iOS 17 ou mais novo (os widgets do GSCASH pedem o 17)
  const versaoIos = () => {
    const m = navigator.userAgent.match(/OS (\d+)_/);
    return m ? parseInt(m[1], 10) : 0;
  };

  async function avisoNovidade() {
    if (versaoIos() < 17) return;
    await GS.usuarioPronto;
    if (!GS.usuario || !GS.daConta || GS.daConta.ler(VISTO_NOVIDADE)) return;
    // conta nova: as boas-vindas já bastam
    // (sem a data de criação, trata como conta antiga: melhor mostrar do que esconder de quem já usava)
    const criada = GS.usuario.created_at ? new Date(GS.usuario.created_at).getTime() : 0;
    if (criada && Date.now() - criada < 3 * 864e5) { GS.daConta.gravar(VISTO_NOVIDADE, '1'); return; }
    // outra janela já aberta (ou a tela de atualização obrigatória): fica para a próxima tela
    if (document.querySelector('.modal-backdrop, .atualizar-obrigatorio')) return;
    GS.daConta.gravar(VISTO_NOVIDADE, '1');
    abrirAviso(false);
  }
  avisoNovidade().catch(() => {});

  GS.widgetsIos = { comoAdicionar: () => abrirAviso(true), _testes: { abrirAviso } };

  /* ---------- 3. saiu da conta ---------- */

  if (GS.contas) {
    for (const nome of ['sair', 'sairDeTodas']) {
      const original = GS.contas[nome];
      if (typeof original !== 'function') continue;
      GS.contas[nome] = async function (...args) {
        await Widgets.limpar().catch(() => {});
        return original.apply(this, args);
      };
    }
  }
})();
