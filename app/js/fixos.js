/* =========================================================
   GSCASH — tela Fixos e parcelas (abre pelo cartão do Saldo futuro)
   Duas abas: Gastos fixos (gastos com repetição) e Parcelas (compras parceladas no cartão
   com parcela a pagar). Tocar numa compra abre o detalhe com cada parcela.
   URL: ?aba=parcelas abre a segunda aba · ?compra=ID abre o detalhe da compra.
   A conta fica em js/saldo-futuro.js (GS.futuro.fixos e GS.futuro.parcelas).
   ========================================================= */

(function () {
  const { icone, esc } = GS;
  const $ = id => document.getElementById(id);
  const { inteiro } = GS.futuro;
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const FREQ = { semanal: 'Toda semana', mensal: 'Todo mês', anual: 'Todo ano' };
  const ESTADO = { paga: ['Paga', 'pos'], vencida: ['Vencida', 'neg'], proxima: ['Próxima', 'prox'], apagar: ['A pagar', ''] };

  const url = new URLSearchParams(location.search);
  const compraId = url.get('compra');
  let aba = url.get('aba') === 'parcelas' ? 'p' : 'f';
  let ultimo = null;   // { ctx, fx, pc } do último desenho

  // 'AAAA-MM-DD' ou 'AAAA-MM' → "mar 2027"
  const mesCurto = iso => `${MES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
  const tile = (ctx, t) => {
    const cat = ctx.categoria.get(t.categoriaId);
    return `<span class="fx-tile" aria-hidden="true">${icone(cat ? cat.icone : 'tag')}</span>`;
  };
  const ondePaga = (ctx, t) => {
    const c = ctx.carteira.get(t.carteiraId);
    if (!c) return 'Carteira removida';
    return t.forma === 'credito' ? `Cartão ${esc(c.nome)}` : esc(c.nome);
  };
  const quando = iso => {
    const hoje = GS.isoData(GS.hoje());
    if (iso === hoje) return 'hoje';
    if (iso === GS.isoData(GS.somarDias(GS.hoje(), 1))) return 'amanhã';
    return GS.dataCurta(iso);
  };

  async function desenhar() {
    const ctx = await GS.carregarTudo();
    const hoje = GS.hoje();
    ultimo = { ctx, fx: GS.futuro.fixos(ctx, hoje), pc: GS.futuro.parcelas(ctx, hoje) };
    if (compraId) desenharCompra();
    else desenharAbas();
  }

  /* ---------- Abas ---------- */

  function desenharAbas() {
    const { fx, pc } = ultimo;
    const botao = (k, nome, n) => `<button type="button" class="fx-aba${aba === k ? ' on' : ''}" role="tab" aria-selected="${aba === k}" data-aba="${k}">${nome}<i class="num">${n}</i></button>`;
    $('fixos').innerHTML = `
      <div class="fx-abas" role="tablist" aria-label="Gastos fixos e parcelas">
        ${botao('f', 'Gastos fixos', fx.itens.length)}${botao('p', 'Parcelas', pc.compras.length)}
      </div>
      <div role="tabpanel">${aba === 'f' ? abaFixos() : abaParcelas()}</div>`;

    $('fixos').querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => {
      aba = b.dataset.aba;
      history.replaceState(null, '', aba === 'p' ? '?aba=parcelas' : location.pathname);
      desenharAbas();
    }));
    $('fixos').querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => {
      const t = ultimo.ctx.transacoes.find(x => x.id === b.dataset.editar);
      if (t) GS.abrirFormTransacao(t);
    }));
  }

  function abaFixos() {
    const { ctx, fx } = ultimo;
    if (!fx.itens.length) {
      return `<section class="card">${GS.widgets.vazio('Nenhum gasto fixo ainda', 'Ao lançar uma conta, como aluguel ou internet, marque "Repetir todo mês". Ela aparece aqui.')}</section>`;
    }
    const pct = fx.receitaPorMes > 0 ? Math.round(fx.porMes / fx.receitaPorMes * 100) : null;
    const linha = i => `
      <button type="button" class="fx-it" data-editar="${esc(i.transacao.id)}">
        ${tile(ctx, i.transacao)}
        <b>${esc(i.titulo)}</b><span class="v num">${GS.moeda(i.valor)}</span>
        <small>${FREQ[i.frequencia]} · ${ondePaga(ctx, i.transacao)}</small><small class="d">${quando(i.proxima)}</small>
        ${i.faltam ? `<span class="extra">${i.faltam === 1 ? 'Falta 1, a última' : `Faltam ${i.faltam}, a última`} em ${mesCurto(i.ultima)}</span>` : ''}
      </button>`;
    return `
      <section class="card fx-res">
        <span><small>Por mês</small><b class="num">${inteiro(fx.porMes)}</b></span>
        <span><small>Nos ${GS.futuro.DIAS} dias</small><b class="num">${inteiro(fx.em90)}</b></span>
        ${pct !== null ? `<p class="fx-res-pe">É <b>${pct}%</b> do que entra todo mês com repetição (${inteiro(fx.receitaPorMes)}).</p>` : ''}
      </section>
      <p class="fx-grupo">Próximos</p>
      <section class="card fx-lista">${fx.itens.map(linha).join('')}</section>
      <p class="fx-dica">Toque num gasto para editar ou parar a repetição.</p>`;
  }

  function abaParcelas() {
    const { ctx, pc } = ultimo;
    if (!pc.compras.length) {
      return `<section class="card">${GS.widgets.vazio('Nenhuma parcela a pagar', 'Compras parceladas no cartão aparecem aqui até a última parcela ser paga.')}</section>`;
    }
    const fimGeral = pc.compras.reduce((m, c) => { const v = c.partes[c.partes.length - 1].vencimento; return v > m ? v : m; }, '');
    const linha = c => {
      const t = c.transacao;
      const ultima = c.partes[c.partes.length - 1].vencimento;
      const vencidas = c.partes.filter(p => p.estado === 'vencida').length;
      return `
      <a class="fx-it" href="fixos.html?compra=${encodeURIComponent(t.id)}">
        ${tile(ctx, t)}
        <b>${esc(t.titulo || 'Compra')}</b><span class="v num">${GS.moeda(c.valorParcela)}</span>
        <small>${GS.moedaInteira(t.valor)} em ${c.total}x</small><small class="d">${c.faltam === 1 ? 'falta 1' : `faltam ${c.faltam}`}</small>
        <span class="extra">${c.pagas} de ${c.total} pagas · ${vencidas
          ? `<span class="neg">${vencidas === 1 ? '1 vencida' : `${vencidas} vencidas`}</span>` : `última em ${mesCurto(ultima)}`}</span>
        <span class="fx-barra"><span style="width:${(c.pagas / c.total * 100).toFixed(1)}%"></span></span>
      </a>`;
    };
    return `
      <section class="card fx-res">
        <span><small>Ainda a pagar</small><b class="num">${inteiro(pc.falta)}</b></span>
        <span><small>Nos ${GS.futuro.DIAS} dias</small><b class="num">${inteiro(pc.em90)}</b></span>
        <p class="fx-res-pe">A última parcela vence em <b>${mesCurto(fimGeral)}</b>. Até lá, as parcelas tiram em média <b class="num">${inteiro(pc.mediaPorFatura)}</b> de cada fatura.</p>
      </section>
      ${pc.porCartao.map(g => `
        <p class="fx-grupo">Cartão ${esc(g.cartao.nome)}<b class="num">${inteiro(g.falta)}</b></p>
        <section class="card fx-lista">${g.compras.map(linha).join('')}</section>`).join('')}
      <p class="fx-dica">Toque numa compra para ver cada parcela.</p>`;
  }

  /* ---------- Detalhe de uma compra parcelada ---------- */

  function desenharCompra() {
    const { ctx, pc } = ultimo;
    $('fxVoltar').href = 'fixos.html?aba=parcelas';
    $('fxVoltarTxt').textContent = 'Fixos e parcelas';
    const c = pc.compras.find(x => x.transacao.id === compraId);
    if (!c) {
      $('fxTitulo').textContent = 'Compra parcelada';
      $('fxSub').textContent = '';
      $('fixos').innerHTML = `<section class="card">${GS.widgets.vazio('Essa compra não tem parcela a pagar', 'Ela pode ter sido quitada ou excluída.')}</section>`;
      return;
    }
    const t = c.transacao;
    document.title = `${t.titulo || 'Compra'} · GSCASH`;
    $('fxTitulo').textContent = t.titulo || 'Compra';
    $('fxSub').textContent = `Cartão ${c.cartao.nome} · comprado em ${GS.dataMedia(t.data)}`;
    const anoHoje = String(GS.hoje().getFullYear());
    const nomeFatura = chave => {
      const mes = GS.mesAnoDeIso(chave).split(' ')[0].toLowerCase();
      return chave.slice(0, 4) === anoHoje ? mes : mesCurto(chave);
    };
    const parte = p => {
      const [txt, cor] = ESTADO[p.estado];
      return `<div class="fx-par${p.estado === 'paga' ? ' paga' : ''}">
        <span class="n num">${p.n}/${c.total}</span><b>Fatura de ${nomeFatura(p.chave)}</b><span class="v num">${GS.moeda(p.valor)}</span>
        <small>vence ${GS.dataCurta(p.vencimento)}</small><small class="st ${cor}">${txt}</small>
      </div>`;
    };
    $('fixos').innerHTML = `
      <section class="card fx-det">
        <small>Falta pagar</small><b class="num">${GS.moeda(c.falta)}</b>
        <small>de ${GS.moeda(t.valor)} em ${c.total}x de ${GS.moeda(c.valorParcela)}</small>
        <span class="fx-barra grossa"><span style="width:${(c.pagas / c.total * 100).toFixed(1)}%"></span></span>
        <span class="fx-det-lg"><span>${c.pagas === 1 ? '1 paga' : `${c.pagas} pagas`}</span><span>${c.faltam === 1 ? '1 falta' : `${c.faltam} faltam`}</span></span>
      </section>
      <p class="fx-grupo">Parcelas</p>
      <section class="card fx-lista">${c.partes.map(parte).join('')}</section>
      <section class="card fx-acoes">
        <button type="button" class="fut-link" data-editar>Editar a compra</button>
        <a class="fut-link" href="faturas.html?cartao=${encodeURIComponent(c.cartao.id)}">Ver as faturas do cartão ${esc(c.cartao.nome)}</a>
      </section>`;
    $('fixos').querySelector('[data-editar]').addEventListener('click', () => GS.abrirFormTransacao(t));
  }

  GS.iniciarPagina('futuro', desenhar);
})();
