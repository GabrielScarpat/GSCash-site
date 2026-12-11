/* =========================================================
   GSCASH — tela Saldo futuro (a conta fica em js/saldo-futuro.js)
   Topo com hoje, 30 e 90 dias e o aviso do vermelho; gráfico que se arrasta; Entra e sai;
   gasto do dia a dia (com o ajuste); calendário só com cores e o "Ver saldo diário".
   ========================================================= */

(function () {
  const { icone, esc } = GS;
  const $ = id => document.getElementById(id);
  const { inteiro } = GS.futuro;
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const SEM_L = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

  // valor de um item, sem o símbolo: "+5.000,00" / "−1.800,00"
  const item = v => (v > 0 ? '+' : '−') + (GS.oculto ? '•••••' : GS.numero(Math.abs(v)));
  const cls = v => (v < 0 ? 'neg' : '');
  const curta = iso => { const d = GS.parseData(iso); return `${SEM[d.getDay()]}, ${GS.dataCurta(d)}`; };

  // o que a pessoa abriu ou escolheu fica igual quando a tela se redesenha
  const ui = { esAberto: false, mes: null, sel: 0, valores: false };
  let ultimo = null;   // { ctx, r } do último desenho (para o ajuste)
  let largura = 0;     // largura da coluna no último desenho (o gráfico é redesenhado se ela mudar)

  async function desenhar() {
    const [ctx, dividas, prefs] = await Promise.all([GS.carregarTudo(), GS.api.listarDividas(), GS.api.obterPreferencias()]);
    const r = GS.futuro.calcular(ctx, dividas, GS.hoje(), prefs.saldoFuturo);
    ultimo = { ctx, r, cfg: prefs.saldoFuturo || null };
    if (ui.sel > r.dias.length - 1) ui.sel = 0;

    // largura útil do cartão do gráfico: a da coluna menos borda e respiro (css/futuro.css)
    const respiro = matchMedia('(max-width: 640px)').matches ? 32 : 40;
    largura = $('futuro').clientWidth;
    const g = GS.futuro.grafico(r, { altura: 122, largura: largura - respiro - 2 });
    $('futuro').innerHTML = [
      r.semEntrada ? avisoIncompleto() : '',
      `<div class="${r.semEntrada ? 'fut-apagado' : ''}">${topo(r)}</div>`,
      `<section class="card fut-graf ${r.semEntrada ? 'fut-apagado' : ''}" id="futGraf">
        <p class="fut-toque" id="futToque">${r.semEntrada ? 'Sem o que entra, a linha só desce' : 'Toque no gráfico para ver cada dia'}</p>${g.svg}</section>`,
      entraSai(r),
      cartaoFixos(GS.futuro.fixos(ctx, GS.hoje()), GS.futuro.parcelas(ctx, GS.hoje())),
      r.diario.convite ? convite() : blocoDiario(r),
      '<div id="futCal"></div>',
    ].join('');

    const toque = $('futToque'), padrao = toque.innerHTML;
    GS.futuro.ligarToque($('futGraf'), r, g, {
      mostra: i => { const d = r.dias[i]; toque.innerHTML = `${i ? curta(d.data) : 'Hoje'} · <b class="num ${cls(d.saldo)}">${inteiro(d.saldo)}</b>`; },
      solta: () => { toque.innerHTML = padrao; },
    });
    const es = $('futES');
    es.toggleAttribute('data-aberto', ui.esAberto);
    es.querySelector('.fut-es-cab').addEventListener('click', () => {
      ui.esAberto = !ui.esAberto;
      es.toggleAttribute('data-aberto', ui.esAberto);
      es.querySelector('.fut-es-cab').setAttribute('aria-expanded', ui.esAberto);
    });
    $('futuro').querySelectorAll('[data-ajustar]').forEach(b => b.addEventListener('click', abrirAjuste));
    const lancar = $('futuro').querySelector('[data-lancar]');
    if (lancar) lancar.addEventListener('click', () => GS.abrirFormTransacao(null, { tipo: 'receita' }));
    desenharCalendario(r);
  }

  /* ---------- Blocos ---------- */

  function avisoIncompleto() {
    return `<section class="fut-aviso">
      <strong>A previsão ainda não está completa</strong>
      <p>Não há nenhuma entrada com data nos próximos 60 dias. Lance seu salário e marque "Repetir todo mês": o saldo futuro passa a valer.</p>
      <button type="button" class="btn btn-primary" data-lancar>${icone('plus')}Lançar receita</button>
    </section>`;
  }

  function topo(r) {
    const em = n => r.dias[Math.min(n, r.dias.length - 1)].saldo;
    let alerta;
    if (r.semEntrada) {
      alerta = '';
    } else if (r.primeiroNeg) {
      alerta = `<div class="fut-alerta">${icone('alert')}<div>
        <strong class="neg">Fica no vermelho a partir de ${GS.dataCurta(r.primeiroNeg.data)}</strong>
        <span>${r.diasNeg} ${r.diasNeg === 1 ? 'dia fica' : `dos ${GS.futuro.DIAS} dias ficam`} abaixo de zero. No pior dia, ${GS.dataCurta(r.min.data)}, faltam <b class="neg num">${GS.moedaInteira(Math.round(-r.min.saldo / 100) * 100)}</b>.</span></div></div>`;
    } else {
      alerta = `<div class="fut-alerta ok">${icone('check')}<div>
        <strong>Nenhum dia no vermelho</strong>
        <span>Menor saldo: <b class="num">${inteiro(r.min.saldo)}</b> em ${GS.dataCurta(r.min.data)}.</span></div></div>`;
    }
    return `<section class="card fut-topo">
      <div class="fut-tres">
        <div><small>Hoje</small><b class="num ${cls(r.saldoHoje)}">${inteiro(r.saldoHoje)}</b></div>
        <div><small>Em 30 dias</small><b class="num ${cls(em(30))}">${inteiro(em(30))}</b></div>
        <div><small>Em 90 dias</small><b class="num ${cls(em(90))}">${inteiro(em(90))}</b></div>
      </div>
      ${alerta}
    </section>`;
  }

  // quanto entra e sai nos 90 dias, por nome (faturas juntas, dia a dia numa linha só)
  function entraSai(r) {
    const maior = Math.max(r.entra, r.sai, 1);
    const linha = g => `<div class="fut-es-it"><span>${esc(g.nome)}${g.diaADia
      ? ` <small>${GS.futuro.DIAS} × ${GS.moeda(r.diario.valor)}</small>` : ''}</span><b class="num ${g.valor > 0 ? 'pos' : ''}">${item(g.valor)}</b></div>`;
    const entra = r.grupos.filter(g => g.valor > 0), sai = r.grupos.filter(g => g.valor < 0);
    const res = r.entra - r.sai;
    return `<section class="card fut-es" id="futES">
      <button type="button" class="fut-es-cab" aria-expanded="${ui.esAberto}">
        <small>Nos próximos ${GS.futuro.DIAS} dias</small>
        <span class="fut-es-tot">
          <span><small>Entra</small><b class="num pos">${inteiro(r.entra)}</b></span>
          <span><small>Sai</small><b class="num">${inteiro(r.sai)}</b></span>
          <span class="fut-es-seta">${icone('chevron-down')}</span>
        </span>
        <span class="fut-es-barras"><span class="e" style="width:${(r.entra / maior * 100).toFixed(1)}%"></span><span class="s" style="width:${(r.sai / maior * 100).toFixed(1)}%"></span></span>
      </button>
      <div class="fut-es-lista">
        ${entra.length ? entra.map(linha).join('') : '<div class="fut-es-it vazio"><span>Nada entra com data</span></div>'}
        <div class="fut-es-sep"></div>
        ${sai.length ? sai.map(linha).join('') : '<div class="fut-es-it vazio"><span>Nada sai com data</span></div>'}
        <div class="fut-es-res"><span>${res < 0 ? 'Sai mais do que entra' : 'Entra mais do que sai'}</span><b class="num ${res < 0 ? 'neg' : 'pos'}">${res < 0 ? '−' : '+'}${GS.moedaInteira(Math.round(Math.abs(res) / 100) * 100)}</b></div>
      </div>
    </section>`;
  }

  // atalho para a tela Fixos e parcelas (fixos.html)
  function cartaoFixos(fx, pc) {
    const n = fx.itens.length;
    return `<a class="card fut-fx" href="fixos.html">
      <span class="fut-fx-corpo">
        <strong>Gastos fixos e parcelas</strong>
        <span class="fut-fx-dois">
          <span><small>Fixos por mês</small><b class="num">${inteiro(fx.porMes)}</b><em>${n ? `${n} ${n === 1 ? 'gasto' : 'gastos'}` : 'nenhum ainda'}</em></span>
          <span><small>Parcelas a pagar</small><b class="num">${inteiro(pc.falta)}</b><em>${pc.compras.length ? `${inteiro(pc.em90)} em ${GS.futuro.DIAS} dias` : 'nenhuma'}</em></span>
        </span>
      </span>
      <span class="fut-es-seta" aria-hidden="true">${icone('chevron-right')}</span>
    </a>`;
  }

  function blocoDiario(r) {
    const d = r.diario;
    const titulo = d.modo === 'nenhum' ? 'Sem gasto do dia a dia' : `${GS.moeda(d.valor)} por dia`;
    const sub = d.modo === 'nenhum' ? 'só o que tem data entra na conta' : `gasto do dia a dia · ${d.base}`;
    return `<section class="card fut-diario">
      <span><b class="num">${titulo}</b><small>${sub}</small></span>
      <button type="button" class="fut-link" data-ajustar>Ajustar</button>
    </section>`;
  }

  function convite() {
    return `<section class="card fut-convite">
      <strong>Quanto você gasta no dia a dia?</strong>
      <p>Sua conta ainda tem pouco histórico para o GSCASH calcular sozinho. Diga quanto costuma gastar por dia com mercado, delivery, transporte e lazer. Até lá, só o que tem data entra na conta.</p>
      <button type="button" class="btn btn-outline" data-ajustar>Definir valor</button>
    </section>`;
  }

  /* ---------- Calendário: um mês por vez, só cores; toque num dia mostra o detalhe ---------- */

  function mesesDoPeriodo(r) {
    const lista = [];
    r.dias.forEach(d => { const m = d.data.slice(0, 7); if (!lista.includes(m)) lista.push(m); });
    return lista;
  }

  function celula(d, maxS, minS) {
    const neg = d.saldo < 0;
    const forca = neg ? 14 + 50 * Math.min(1, d.saldo / minS) : 8 + 42 * Math.min(1, d.saldo / maxS);
    const entra = d.itens.some(e => e.valor > 0);
    const marca = d.itens.length ? `<span class="fut-mk ${entra ? 'entra' : ''}"></span>` : '<span class="fut-mk vazio"></span>';
    const dia = Number(d.data.slice(8));
    return `<button type="button" class="c ${neg ? 'n' : 'p'}${d.i === 0 ? ' hoje' : ''}${d.i === ui.sel ? ' sel' : ''}" data-i="${d.i}"
      style="--p:${forca.toFixed(0)}%" aria-label="${dia}: ${GS.oculto ? 'valor oculto' : inteiro(d.saldo)}" aria-pressed="${d.i === ui.sel}">
      <i>${dia}</i>${ui.valores ? `<b class="num">${GS.oculto ? '•••' : inteiroCurto(d.saldo)}</b>` : ''}${marca}</button>`;
  }
  // número cheio sem símbolo, para caber na célula: "−1.080"
  const inteiroCurto = v => (v < 0 ? '−' : '') + Math.round(Math.abs(v) / 100).toLocaleString('pt-BR');

  function desenharCalendario(r) {
    const meses = mesesDoPeriodo(r);
    if (ui.mes === null || !meses.includes(ui.mes)) ui.mes = meses[0];
    const k = meses.indexOf(ui.mes);
    const [a, m] = ui.mes.split('-').map(Number);
    const porData = new Map(r.dias.map(d => [d.data, d]));
    const maxS = Math.max(...r.dias.map(d => d.saldo), 1), minS = Math.min(...r.dias.map(d => d.saldo), -1);
    const primeiro = new Date(a, m - 1, 1).getDay(), total = new Date(a, m, 0).getDate();
    const cel = [];
    for (let i = 0; i < primeiro; i++) cel.push('<span></span>');
    for (let dia = 1; dia <= total; dia++) {
      const d = porData.get(`${ui.mes}-${String(dia).padStart(2, '0')}`);
      cel.push(d ? celula(d, maxS, minS) : `<span class="c fora"><i>${dia}</i></span>`);
    }
    const sel = r.dias[ui.sel];
    const sd = GS.parseData(sel.data);
    const itens = [
      sel.i === 0 ? '<div class="fut-cd-it apag"><span>Saldo das carteiras agora</span><b class="num">' + GS.moeda(r.saldoHoje) + '</b></div>' : '',
      ...sel.itens.map(e => `<div class="fut-cd-it"><span>${esc(e.titulo)}</span><b class="num ${e.valor > 0 ? 'pos' : ''}">${item(e.valor)}</b></div>`),
      sel.i > 0 && r.diario.valor > 0 ? `<div class="fut-cd-it apag"><span>Gasto do dia a dia (estimado)</span><b class="num">${item(-r.diario.valor)}</b></div>` : '',
    ].join('');
    $('futCal').innerHTML = `<section class="card fut-cal${ui.valores ? ' com-v' : ''}">
      <div class="fut-cal-cab">
        <button type="button" class="icon-btn" data-mes="-1" ${k === 0 ? 'disabled' : ''} aria-label="Mês anterior">${icone('chevron-left')}</button>
        <b>${GS.mesAnoDeIso(ui.mes)}</b>
        <button type="button" class="icon-btn" data-mes="1" ${k === meses.length - 1 ? 'disabled' : ''} aria-label="Próximo mês">${icone('chevron-right')}</button>
      </div>
      <div class="fut-grade">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(s => `<span class="sem">${s}</span>`).join('')}${cel.join('')}</div>
      <div class="fut-cal-pe">
        <p class="fut-leg"><span class="li"><span>falta</span><span class="fut-esc"></span><span>sobra</span></span><span class="li"><span class="fut-mk entra"></span>entrada <span class="fut-mk"></span>conta</span></p>
        <button type="button" class="fut-link" data-valores aria-pressed="${ui.valores}">${ui.valores ? 'Esconder saldo diário' : 'Ver saldo diário'}</button>
      </div>
      <div class="fut-cd">
        <div class="fut-cd-cab"><span><small>${sel.i === 0 ? 'Hoje' : SEM_L[sd.getDay()]}</small><b>${sd.getDate()} de ${GS.mesAno(sd).split(' ')[0].toLowerCase()}</b></span>
          <span class="fut-cd-s"><small>saldo no fim do dia</small><b class="num ${cls(sel.saldo)}">${GS.moeda(sel.saldo)}</b></span></div>
        ${itens || '<div class="fut-cd-it apag"><span>Nada com data neste dia</span></div>'}
      </div>
    </section>`;

    const caixa = $('futCal');
    caixa.querySelectorAll('.c[data-i]').forEach(b => b.addEventListener('click', () => { ui.sel = +b.dataset.i; desenharCalendario(r); }));
    caixa.querySelector('[data-valores]').addEventListener('click', () => { ui.valores = !ui.valores; desenharCalendario(r); });
    caixa.querySelectorAll('[data-mes]').forEach(b => b.addEventListener('click', () => {
      ui.mes = meses[Math.max(0, Math.min(meses.length - 1, k + Number(b.dataset.mes)))];
      // ao trocar de mês, escolhe o primeiro dia dele dentro dos 90 dias
      const prim = r.dias.find(d => d.data.startsWith(ui.mes));
      if (prim) ui.sel = prim.i;
      desenharCalendario(r);
    }));
  }

  /* ---------- Ajustar o gasto do dia a dia ---------- */

  function abrirAjuste() {
    if (!ultimo) return;
    const { r, cfg } = ultimo;
    const d = r.diario;
    let modo = d.modo || 'fixo';
    const pouco = d.historico === null || d.historico < 30;
    const op = (valor, titulo, dica, direita = '') => `
      <button type="button" class="opcao-serie fut-op" role="radio" data-modo="${valor}">
        <span class="opcao-radio" aria-hidden="true"></span>
        <span><strong>${titulo}</strong><small>${dica}</small></span>
        <span class="fut-op-v num">${direita}</span>
      </button>`;
    const m = GS.abrirModal({
      titulo: 'Gasto do dia a dia',
      tamanho: 'sm',
      corpo: `
        <p>Mercado, delivery, transporte, lazer: o que não tem dia certo. Contas que se repetem e faturas já entram pela data.</p>
        <div class="opcoes-serie" role="radiogroup" aria-label="Gasto do dia a dia">
          ${op('media60', 'Média dos últimos 60 dias', pouco ? 'pouco histórico ainda' : 'sugerido pelo GSCASH', GS.moeda(d.medias.media60))}
          ${op('media30', 'Média dos últimos 30 dias', 'o que você gastou mais recentemente', GS.moeda(d.medias.media30))}
          ${op('fixo', 'Valor que eu defino', 'um valor por dia')}
          <div class="field fut-fixo" hidden>
            <div class="input money"><span class="prefix">R$</span><input id="futFixo" aria-label="Valor por dia"></div>
            <span class="field-hint" id="futFixoDica"></span>
          </div>
          ${op('nenhum', 'Não usar', 'só o que tem data')}
        </div>`,
      rodapeClasse: 'even',
      rodape: `<button type="button" class="btn btn-outline" data-fechar>Cancelar</button>
               <button type="button" class="btn btn-primary" data-salvar>${icone('check')}Salvar</button>`,
    });
    const caixaFixo = m.body.querySelector('.fut-fixo');
    const campo = GS.campoMoeda(m.body.querySelector('#futFixo'), cfg && cfg.modo === 'fixo' ? cfg.valor : 0);
    const dica = () => {
      m.body.querySelector('#futFixoDica').textContent = campo.valor
        ? `Dá ${GS.moedaVisivel(campo.valor * 30)} em 30 dias`
        : `Ex.: ${GS.moedaVisivel(150000)} no mês dá ${GS.moedaVisivel(5000)} por dia`;
    };
    m.body.querySelector('#futFixo').addEventListener('input', dica);
    const pintar = () => {
      m.body.querySelectorAll('.fut-op').forEach(b => {
        const on = b.dataset.modo === modo;
        b.classList.toggle('sel', on);
        b.setAttribute('aria-checked', on);
      });
      caixaFixo.hidden = modo !== 'fixo';
      dica();
    };
    m.body.querySelectorAll('.fut-op').forEach(b => b.addEventListener('click', () => {
      modo = b.dataset.modo;
      pintar();
      if (modo === 'fixo') m.body.querySelector('#futFixo').focus();
    }));
    pintar();

    m.foot.querySelector('[data-salvar]').addEventListener('click', async e => {
      if (modo === 'fixo' && !campo.valor) {
        GS.toast('Digite quanto você gasta por dia', 'erro');
        return;
      }
      const botao = e.currentTarget;
      GS.salvando(botao, true);
      try {
        await GS.api.salvarPreferencia('saldoFuturo', modo === 'fixo' ? { modo, valor: campo.valor } : { modo });
        m.fechar();
        GS.toast('Gasto do dia a dia atualizado');
        desenhar();
      } catch (err) {
        GS.salvando(botao, false);
        GS.toast(err.message, 'erro');
      }
    });
  }

  // girar o celular ou mudar o tamanho da janela: redesenha o gráfico na largura nova
  let espera;
  window.addEventListener('resize', () => {
    clearTimeout(espera);
    espera = setTimeout(() => { if (ultimo && $('futuro').clientWidth !== largura) desenhar(); }, 250);
  });

  GS.iniciarPagina('futuro', desenhar);
})();
