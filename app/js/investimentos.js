/* =========================================================
   GSCASH — Investimentos (aba Investimentos)
   Cada aplicação é uma carteira do tipo 'investimento' (fora do saldo disponível)
   com o registro de como rende (GS.api.*Investimento). O valor de hoje e o do
   vencimento são estimados pelos índices do Banco Central (js/indices.js).
   ========================================================= */

(function () {
  const { icone, esc } = GS;
  const $ = id => document.getElementById(id);

  // tipos, formas de render e o formulário ficam em js/investimento-form.js (também usado no extrato)
  const { tipoDe, comoRende, pct } = GS.formInvestimento;

  // "1 ano e 4 meses", "3 meses", "12 dias"
  function falta(deIso, ateIso) {
    const de = GS.parseData(deIso), ate = GS.parseData(ateIso);
    let meses = (ate.getFullYear() - de.getFullYear()) * 12 + ate.getMonth() - de.getMonth();
    if (ate.getDate() < de.getDate()) meses--;
    if (meses < 1) return GS.plural(Math.max(1, GS.diasEntre(de, ate)), 'dia', 'dias');
    const anos = Math.floor(meses / 12), resto = meses % 12;
    return [anos && GS.plural(anos, 'ano', 'anos'), resto && GS.plural(resto, 'mês', 'meses')].filter(Boolean).join(' e ');
  }

  let ctx = null;
  let estimativas = new Map();
  let liquidos = new Map();   // id -> { hoje, venc }: o que sobra já sem impostos (GS.indices.liquido)
  let indicesOk = false;

  /* ---------- Desenho ---------- */

  async function desenhar() {
    ctx = await GS.carregarTudo();
    const hojeIso = GS.isoData(GS.hoje());
    const ativos = GS.calc.investimentosAtivos(ctx);

    // índices desde a aplicação mais antiga (ou o último valor informado)
    const datas = ativos.flatMap(c => {
      const inv = ctx.investimento.get(c.id);
      return [inv && inv.valorAtualEm, ...ctx.transacoes.filter(t => t.destinoId === c.id).map(t => t.data)].filter(Boolean);
    });
    try {
      await GS.indices.carregar(datas.sort()[0] || hojeIso);
      indicesOk = true;
    } catch (e) {
      indicesOk = false;
    }

    estimativas = new Map(ativos.map(c => [c.id, GS.indices.estimar(ctx.investimento.get(c.id), c, ctx.transacoes)]));
    liquidos = new Map(indicesOk ? ativos.map(c => {
      const inv = ctx.investimento.get(c.id), e = estimativas.get(c.id);
      const liq = (valor, data) => GS.indices.liquido(inv, c, ctx.transacoes, { valor, data });
      return [c.id, {
        hoje: liq(e.hoje, vencido(inv, hojeIso) ? inv.vencimento : hojeIso),
        venc: e.noVencimento != null ? liq(e.noVencimento, inv.vencimento) : null,
      }];
    }) : []);

    // a "Prevista" do vencimento acompanha a estimativa (só grava se mudou)
    let mudou = false;
    for (const c of ativos) {
      const inv = ctx.investimento.get(c.id);
      if (inv && inv.liquidez === 'vencimento' && inv.vencimento > hojeIso && indicesOk) {
        mudou = (await GS.api.preverVencimento(c.id, estimativas.get(c.id).noVencimento).catch(() => false)) || mudou;
      }
    }
    if (mudou) { ctx = await GS.carregarTudo(); }

    desenharResumo(ativos, hojeIso);
    desenharLista(ativos, hojeIso);
    desenharResgatados();
  }

  const vencido = (inv, hojeIso) => inv && inv.liquidez === 'vencimento' && inv.vencimento <= hojeIso;
  const livre = (inv, hojeIso) => !inv || inv.liquidez !== 'vencimento' || vencido(inv, hojeIso);

  function desenharResumo(ativos, hojeIso) {
    const soma = f => ativos.reduce((s, c) => s + f(c, estimativas.get(c.id), ctx.investimento.get(c.id)), 0);
    const total = soma((c, e) => e.hoje);
    const podeHoje = soma((c, e, inv) => (livre(inv, hojeIso) ? e.hoje : 0));
    const rendeu = soma((c, e) => e.ganho);
    const imposto = soma(c => { const l = liquidos.get(c.id); return l && l.hoje ? l.hoje.imposto : 0; });
    const r = indicesOk && GS.indices.resumo();
    const indices = r
      ? `<div class="inv-indices">
           ${r.cdiAno != null ? `<span>CDI <b>${pct(r.cdiAno)}</b> a.a.</span>` : ''}
           ${r.selicMeta != null ? `<span>Selic <b>${pct(r.selicMeta)}</b></span>` : ''}
           ${r.ipcaMes ? `<span>IPCA <b>${pct(r.ipcaMes.valor)}</b> (${GS.mesAnoDeIso(r.ipcaMes.mes).split(' ')[0].slice(0, 3).toLowerCase()})</span>` : ''}
           <span>${r.buscadoEm === hojeIso ? 'atualizado hoje' : `índices de ${GS.dataCurta(GS.parseData(r.buscadoEm))}`}</span>
         </div>`
      : `<p class="inv-aviso">${icone('alert')}Sem os índices do Banco Central agora: os valores com taxa aparecem sem o rendimento. Verifique a internet.</p>`;

    $('resumo').innerHTML = !ativos.length
      ? `<div class="inv-vazio">${icone('trending')}<p><b>Nenhum investimento ainda</b>Cadastre o que você tem aplicado: o GSCASH mostra quanto rende pelo CDI, Selic ou IPCA de hoje e separa esse dinheiro do saldo do dia a dia.</p></div>${r ? indices : ''}`
      : `<span class="label">Total investido</span>
         <p class="mid-value num">${GS.moeda(total)}</p>
         <span class="inv-est">valor estimado de hoje, antes de impostos</span>
         <div class="inv-partes">
           <div><span>Pode resgatar hoje</span><b class="num">${GS.moeda(podeHoje)}</b></div>
           <div><span>Preso até uma data</span><b class="num">${GS.moeda(total - podeHoje)}</b></div>
           ${imposto > 0 ? `<div><span>Já sem impostos</span><b class="num">~${GS.moeda(total - imposto)}</b></div>` : ''}
           <div><span>Rendeu até hoje</span><b class="num ${rendeu >= 0 ? 'pos' : 'neg'}">${rendeu >= 0 ? '+' : '−'}${GS.moeda(Math.abs(rendeu))}</b></div>
         </div>
         ${indices}`;
  }

  function desenharLista(ativos, hojeIso) {
    const ordem = c => { const inv = ctx.investimento.get(c.id); return vencido(inv, hojeIso) ? '0' : inv && inv.vencimento ? '1' + inv.vencimento : '2'; };
    $('aplicacoes').innerHTML = ativos.slice().sort((a, b) => ordem(a).localeCompare(ordem(b))).map(c => {
      const inv = ctx.investimento.get(c.id);
      const e = estimativas.get(c.id);
      const tipo = tipoDe(inv ? inv.tipo : 'outro');
      const semTaxa = !inv || inv.indexador === 'sem_taxa';
      const inicio = ctx.transacoes.filter(t => t.destinoId === c.id).map(t => t.data).sort()[0] || (inv && inv.valorAtualEm);
      const liq = liquidos.get(c.id) || {};
      // "~R$ 5.043,07 sem IR" (ou "sem imposto (LCI/LCA)"), o número que o banco mostra
      const semImposto = l => (l.isento ? `<span class="inv-liq">sem imposto (${inv.indexador === 'poupanca' ? 'poupança' : 'LCI/LCA'})</span>`
        : `<b class="num">~${GS.moeda(l.valor)}</b> <span class="inv-liq">sem ${l.iof ? 'IOF e IR' : 'IR'}</span>`);
      const linhaLiq = rotulo => (liq.hoje ? `<div class="linha inv-liq-linha"><span>${rotulo}</span><span class="dir">${semImposto(liq.hoje)}</span></div>` : '');
      let prazo;
      if (vencido(inv, hojeIso)) {
        prazo = `<div class="linha"><span>Venceu em ${GS.dataMedia(GS.parseData(inv.vencimento))}</span><span class="estado-txt info">Confirme o resgate</span></div>${linhaLiq('No vencimento')}`;
      } else if (inv && inv.liquidez === 'vencimento') {
        const total = Math.max(1, GS.diasEntre(GS.parseData(inicio || hojeIso), GS.parseData(inv.vencimento)));
        const passou = Math.min(100, Math.max(0, (GS.diasEntre(GS.parseData(inicio || hojeIso), GS.hoje()) / total) * 100));
        prazo = `
          <div class="linha"><span>${inicio ? `Aplicado em ${GS.dataMedia(GS.parseData(inicio))}` : ''}</span><span class="estado-txt alerta">Até ${GS.dataMedia(GS.parseData(inv.vencimento))}</span></div>
          <div class="bar"><span style="width:${passou}%"></span></div>
          <div class="linha"><span>faltam ${falta(hojeIso, inv.vencimento)}</span><span class="dir">no vencimento<br><b class="num">~${GS.moeda(e.noVencimento || e.hoje)}</b>${liq.venc
            ? `<br><span class="inv-liq">${liq.venc.isento ? semImposto(liq.venc) : `<span class="num">~${GS.moeda(liq.venc.valor)}</span> sem impostos`}</span>` : ''}</span></div>`;
      } else {
        prazo = `<div class="linha"><span>${inicio ? `Aplicado em ${GS.dataMedia(GS.parseData(inicio))}` : 'Vinda das suas carteiras'}</span><span class="estado-txt ok">Resgate livre</span></div>${linhaLiq('Se resgatar hoje')}`;
      }
      const acao = vencido(inv, hojeIso)
        ? `<button type="button" class="btn btn-primary" data-confirmar="${c.id}">Confirmar resgate</button>`
        : livre(inv, hojeIso) && !semTaxa ? `<button type="button" class="btn btn-outline" data-resgatar="${c.id}">Resgatar</button>`
        : `<button type="button" class="btn btn-outline" data-valor="${c.id}">Atualizar valor</button>`;
      // vencido não recebe mais dinheiro: só falta confirmar o resgate
      const aplicar = vencido(inv, hojeIso) ? ''
        : `<button type="button" class="btn btn-primary" data-aplicar="${c.id}">${icone('plus')}Aplicar mais</button>`;
      return `
        <section class="card inv-apl" data-id="${c.id}">
          <div class="inv-topo">
            <span class="tile">${icone(tipo.icone)}</span>
            <div class="inv-nome"><b>${esc(c.nome)}</b><small>${esc(inv ? tipo.rotulo : 'Carteira de investimento')} · ${esc(comoRende(inv))}</small></div>
            <div class="inv-valor"><b class="num">${GS.moeda(e.hoje)}</b>${semTaxa
              ? `<small class="neutro">${inv && inv.valorAtualEm ? `informado em ${GS.dataCurta(GS.parseData(inv.valorAtualEm))}` : 'valor informado'}</small>`
              : `<small class="${e.ganho >= 0 ? 'pos' : 'neg'}">${e.ganho >= 0 ? '+' : '−'}${GS.moeda(Math.abs(e.ganho))}</small>`}</div>
          </div>
          <div class="inv-prazo">${prazo}</div>
          <div class="inv-pe">${aplicar}${acao}<button type="button" class="icon-btn" data-menu="${c.id}" aria-label="Mais opções de ${esc(c.nome)}">${icone('more')}</button></div>
        </section>`;
    }).join('');
  }

  // quanto um investimento já resgatado rendeu: tudo o que saiu dele menos tudo o que foi aplicado
  function rendeuTexto(c) {
    let aplicado = c.saldoInicial || 0, retirado = 0;
    ctx.transacoes.forEach(t => {
      if (t.tipo !== 'transferencia' || t.id.startsWith(`${c.id}-v`)) return;
      if (t.destinoId === c.id) aplicado += t.valor;
      else if (t.carteiraId === c.id) retirado += t.valor;
    });
    const r = retirado - aplicado;
    if (!retirado) return '';
    return r >= 0 ? ` · <b class="pos">rendeu ${GS.moeda(r)}</b>` : ` · <b class="neg">perdeu ${GS.moeda(-r)}</b>`;
  }

  function desenharResgatados() {
    const lista = ctx.carteiras.filter(c => c.tipo === 'investimento' && (ctx.investimento.get(c.id) || {}).resgatadoEm);
    $('resgatados').classList.toggle('hidden', !lista.length);
    $('resgatados').innerHTML = lista.length ? `
      <div class="card-head"><h2 class="card-title">Resgatados</h2><span class="card-sub">${GS.plural(lista.length, 'investimento', 'investimentos')}</span></div>
      <ul class="inv-resg">${lista.map(c => `<li><span class="txt"><b>${esc(c.nome)}</b><small>resgatado em ${GS.dataMedia(GS.parseData(ctx.investimento.get(c.id).resgatadoEm))}${rendeuTexto(c)}</small></span>
        <button type="button" class="icon-btn" data-menu="${c.id}" aria-label="Mais opções de ${esc(c.nome)}">${icone('more')}</button></li>`).join('')}</ul>` : '';
  }

  /* ---------- Cadastro e edição ---------- */

  const abrirForm = (carteira = null) => GS.formInvestimento.abrir({
    ctx, carteira, estimadoHoje: carteira ? (estimativas.get(carteira.id) || {}).hoje || 0 : 0,
  });

  /* ---------- Aplicar mais, atualizar valor, resgatar, confirmar vencimento ---------- */

  const hojeIsoAgora = () => GS.isoData(GS.hoje());

  // a mesma janela do Novo lançamento, já em "Aplicação" e com este investimento
  const aplicarMais = c => GS.abrirFormTransacao(null, { tipo: 'aplicacao', investimentoId: c.id });

  // antes: HTML acima do texto (ex.: o campo de data); rotuloValor e dicaValor: título e explicação do campo de valor
  function janelaValor({ titulo, texto, valorInicial, comConta, contaInicial, extra = '', antes = '', rotuloValor = '', dicaValor = '', botao, aoConfirmar }) {
    const contas = GS.calc.disponiveis(ctx.carteiras);
    const corpo = GS.el('div', 'inv-janela');
    const valorHtml = '<div class="input money"><span class="prefix">R$</span><input data-valor></div>';
    corpo.innerHTML = `
      ${antes}
      <p data-texto>${texto}</p>
      ${rotuloValor ? `<div class="field"><span class="field-label">${esc(rotuloValor)}</span>${valorHtml}${dicaValor ? `<small class="inv-dica">${esc(dicaValor)}</small>` : ''}</div>` : valorHtml}
      ${comConta ? '<div class="field"><span class="field-label">Entra em</span><div data-slot="conta"></div></div>' : ''}
      ${extra}
      <div class="inv-contas" data-contas></div>`;
    const modal = GS.abrirModal({
      titulo, corpo, tamanho: 'sm', rodapeClasse: 'even',
      rodape: `<button type="button" class="btn btn-outline" data-fechar>Cancelar</button><button type="button" class="btn btn-primary" data-ok>${icone('check')}${esc(botao)}</button>`,
    });
    const campo = GS.campoMoeda(corpo.querySelector('[data-valor]'), valorInicial);
    const conta = comConta ? GS.criarSelect({ opcoes: contas.map(c => ({ valor: c.id, rotulo: c.nome, cor: c.cor })), valor: contaInicial || (contas[0] && contas[0].id), rotuloAria: 'Entra em' }) : null;
    if (conta) corpo.querySelector('[data-slot="conta"]').append(conta.el);
    const ok = modal.foot.querySelector('[data-ok]');
    ok.addEventListener('click', async () => {
      GS.salvando(ok, true);
      try {
        await aoConfirmar({ valor: campo.valor, contaId: conta && conta.valor, corpo });
        modal.fechar();
        GS.notificarMudanca();
      } catch (e) {
        GS.toast(e.message, 'erro');
        GS.salvando(ok, false);
      }
    });
    return { corpo, campo, ok };
  }

  function atualizarValor(c) {
    const e = estimativas.get(c.id);
    janelaValor({
      titulo: 'Atualizar valor', botao: 'Salvar',
      texto: `Quanto <b>${esc(c.nome)}</b> vale hoje, segundo o banco ou a corretora? O cálculo segue a partir deste valor.`,
      valorInicial: e ? e.hoje : 0,
      aoConfirmar: async ({ valor }) => { await GS.api.informarValorAtual(c.id, valor, GS.isoData(GS.hoje())); GS.toast('Valor atualizado'); },
    });
  }

  // Resgate com a data em que o dinheiro saiu: o valor estimado, o rendimento e os lançamentos
  // (rendimento e transferência de volta) ficam todos nesse dia, e não no dia em que foi anotado.
  function resgatar(c) {
    const inv = ctx.investimento.get(c.id);
    const hojeIso = hojeIsoAgora();
    const previsto = t => t.id.startsWith(`${c.id}-v`);
    const semPrevistas = ctx.transacoes.filter(t => !previsto(t));
    // não dá para resgatar antes da última aplicação (ou do último valor informado à mão)
    const movimentos = semPrevistas.filter(t => t.tipo === 'transferencia' && (t.destinoId === c.id || t.carteiraId === c.id)).map(t => t.data);
    const minima = [...movimentos, inv && inv.valorAtualEm].filter(Boolean).sort().pop() || '';
    let data = hojeIso, mexeuNoValor = false;
    const estimadoEm = d => (GS.indices.estimar(inv, c, ctx.transacoes, d) || {}).hoje || 0;
    const contabilEm = d => GS.calc.saldoCarteira(c, semPrevistas, d);

    const { corpo, campo, ok } = janelaValor({
      titulo: `Resgatar ${c.nome}`, botao: 'Resgatar', comConta: true,
      antes: '<div class="field"><span class="field-label">Data do resgate</span><div data-slot="data"></div></div>',
      texto: '', rotuloValor: 'Valor retirado', dicaValor: 'O que caiu na conta, já com o imposto descontado. Confira no extrato.',
      valorInicial: estimadoEm(data),
      extra: '<label class="inv-tudo"><input type="checkbox" data-tudo checked> Resgatei tudo</label><p class="inv-aviso" data-aviso hidden></p>',
      aoConfirmar: async ({ valor, contaId, corpo: c2 }) => {
        const total = c2.querySelector('[data-tudo]').checked;
        const r = await GS.api.resgatarInvestimento(c.id, { valor, destinoId: contaId, total, estimado: estimadoEm(data), data });
        GS.toast(r.ganho > 0 ? `Resgate salvo · +${GS.moeda(r.ganho)} em Rendimentos` : 'Resgate salvo');
      },
    });
    const tudo = corpo.querySelector('[data-tudo]'), aviso = corpo.querySelector('[data-aviso]');

    function pintar() {
      const foraDoPrazo = data > hojeIso ? 'A data do resgate não pode ser no futuro.'
        : minima && data < minima ? `Escolha uma data a partir de ${GS.dataMedia(GS.parseData(minima))}, a última movimentação deste investimento.` : '';
      aviso.textContent = foraDoPrazo;
      aviso.hidden = !foraDoPrazo;
      ok.disabled = !!foraDoPrazo;
      const estimado = estimadoEm(data);
      const quando = data === hojeIso ? 'Hoje vale' : `Em ${GS.dataMedia(GS.parseData(data))} valia`;
      corpo.querySelector('[data-texto]').innerHTML = `${quando} cerca de <b>${GS.moeda(estimado)}</b> (antes de impostos).`;
      if (!mexeuNoValor) { campo.valor = estimado; tudo.checked = true; }
      // o mesmo cálculo do salvamento (resgatarInvestimento): tudo -> diferença do que estava aplicado; parte -> proporcional
      const contabil = contabilEm(data);
      const parcial = tudo.checked ? null
        : GS.indices.resgateParcial(inv, c, semPrevistas, { valor: campo.valor, estimado, contabil, data });
      const ganho = tudo.checked ? campo.valor - contabil : parcial.ganho;
      corpo.querySelector('[data-contas]').innerHTML = foraDoPrazo ? '' : `
        <div><span>Volta para a conta</span><b class="num">${GS.moeda(campo.valor - ganho)}</b></div>
        <div><span>${ganho >= 0 ? 'Rendimentos (receita)' : 'Perda'}</span><b class="num ${ganho >= 0 ? 'pos' : 'neg'}">${ganho >= 0 ? '+' : '−'}${GS.moeda(Math.abs(ganho))}</b></div>
        ${parcial && parcial.imposto ? `<div><span>Imposto retido (estimado)</span><b class="num">${GS.moeda(parcial.imposto)}</b></div>` : ''}
        <div><span>Tudo lançado em</span><b>${esc(GS.dataMedia(GS.parseData(data)))}</b></div>`;
    }
    const campoData = GS.campoData(data, iso => { data = iso; pintar(); });
    corpo.querySelector('[data-slot="data"]').append(campoData.el);
    corpo.querySelector('[data-valor]').addEventListener('input', () => {
      mexeuNoValor = true;
      tudo.checked = campo.valor >= estimadoEm(data) - 100;
      pintar();
    });
    tudo.addEventListener('change', () => { mexeuNoValor = true; pintar(); });
    pintar();
  }

  function confirmarVencimento(c) {
    const inv = ctx.investimento.get(c.id);
    const prevista = ctx.transacoes.find(t => t.id === `${c.id}-vt`);
    const estimado = prevista ? prevista.valor : estimativas.get(c.id).hoje;
    const contabil = GS.calc.saldoCarteira(c, ctx.transacoes.filter(t => !t.id.startsWith(`${c.id}-v`)), inv.vencimento);
    const destino = ctx.carteira.get(inv.destinoId);
    const { corpo, campo } = janelaValor({
      titulo: `${c.nome} venceu`, botao: 'Confirmar', comConta: true, contaInicial: inv.destinoId,
      texto: `Estimamos <b>${GS.moeda(estimado)}</b> antes de impostos. Quanto entrou na <b>${esc(destino ? destino.nome : 'conta')}</b>?`,
      valorInicial: estimado,
      aoConfirmar: async ({ valor, contaId }) => {
        const r = await GS.api.resgatarInvestimento(c.id, { valor, destinoId: contaId, total: true, data: inv.vencimento });
        GS.toast(r.ganho > 0 ? `Resgate confirmado · +${GS.moeda(r.ganho)} em Rendimentos` : 'Resgate confirmado');
      },
    });
    const pintar = () => {
      const ganho = campo.valor - contabil;
      corpo.querySelector('[data-contas]').innerHTML = `
        <div><span>Volta para a conta</span><b class="num">${GS.moeda(Math.min(campo.valor, contabil))}</b></div>
        <div><span>${ganho >= 0 ? 'Rendimentos (receita)' : 'Perda'}</span><b class="num ${ganho >= 0 ? 'pos' : 'neg'}">${ganho >= 0 ? '+' : '−'}${GS.moeda(Math.abs(ganho))}</b></div>`;
    };
    corpo.querySelector('[data-valor]').addEventListener('input', pintar);
    pintar();
  }

  async function excluir(c) {
    const n = ctx.transacoes.filter(t => (t.carteiraId === c.id || t.destinoId === c.id) && !t.id.startsWith(`${c.id}-v`)).length;
    const ok = await GS.confirmar({
      titulo: 'Excluir investimento?',
      mensagem: `<strong>${esc(c.nome)}</strong> sai do GSCASH${n ? `, com ${GS.plural(n, 'lançamento', 'lançamentos')} dele (aplicação, rendimentos e resgates)` : ''}. O saldo das contas volta a ser como se ele nunca tivesse existido. Não dá para desfazer.`,
    });
    if (!ok) return;
    try {
      await GS.api.excluirInvestimento(c.id);
      GS.toast('Investimento excluído');
      GS.notificarMudanca();
    } catch (e) {
      GS.toast(e.message, 'erro');
    }
  }

  /* ---------- Eventos ---------- */

  $('novaAplicacao').addEventListener('click', () => (GS.somenteLeitura ? GS.toast(GS.TEXTO_SO_LEITURA, 'erro') : abrirForm()));

  document.querySelector('main').addEventListener('click', e => {
    const alvo = e.target.closest('[data-aplicar], [data-resgatar], [data-valor], [data-confirmar], [data-menu]');
    if (!alvo) return;
    const id = alvo.dataset.aplicar || alvo.dataset.resgatar || alvo.dataset.valor || alvo.dataset.confirmar || alvo.dataset.menu;
    const c = ctx.carteira.get(id);
    if (!c) return;
    if (GS.somenteLeitura && !alvo.dataset.menu) return GS.toast(GS.TEXTO_SO_LEITURA, 'erro');
    if (alvo.dataset.aplicar) return aplicarMais(c);
    if (alvo.dataset.resgatar) return resgatar(c);
    if (alvo.dataset.valor) return atualizarValor(c);
    if (alvo.dataset.confirmar) return confirmarVencimento(c);
    const inv = ctx.investimento.get(c.id);
    const ativo = !(inv && inv.resgatadoEm);
    GS.abrirMenu(alvo, [
      ...(ativo ? [
        ...(vencido(inv, hojeIsoAgora()) ? [] : [{ rotulo: 'Aplicar mais', icone: 'plus', escrita: true, acao: () => aplicarMais(c) }]),
        { rotulo: 'Editar', icone: 'pencil', escrita: true, acao: () => abrirForm(c) },
        { rotulo: 'Atualizar valor', icone: 'trending', escrita: true, acao: () => atualizarValor(c) },
        { rotulo: 'Resgatar', icone: 'arrow-up', escrita: true, acao: () => resgatar(c) },
      ] : []),
      { rotulo: 'Ver lançamentos', icone: 'list', acao: () => { location.href = `transacoes.html?carteira=${encodeURIComponent(c.id)}`; } },
      { rotulo: 'Excluir', icone: 'trash', perigo: true, escrita: true, acao: () => excluir(c) },
    ]);
  });

  GS.iniciarPagina('investimentos', desenhar);
})();
