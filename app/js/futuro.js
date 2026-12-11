/* =========================================================
   GSCASH — tela Saldo futuro (a conta fica em js/saldo-futuro.js)
   Período no topo (90 dias, 1 ano, 3 anos); três valores e o aviso do vermelho; gráfico que se arrasta
   (por dia em 90 dias, por fim de mês em 1 e 3 anos); Entra e sai; ano a ano (3 anos); gasto do dia a
   dia (com o ajuste); calendário dos 90 dias só com cores e o "Ver saldo diário".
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

  // períodos: meses à frente, os três valores do topo (em meses; 0 = hoje) e os textos
  const PERIODOS = {
    d90: { rotulo: '90 dias', meses: 0, meta: 'Quanto você vai ter em cada dia dos próximos 90 dias', es: 'Nos próximos 90 dias' },
    a1: { rotulo: '1 ano', meses: 12, tres: [[0, 'Hoje'], [6, 'Em 6 meses'], [12, 'Em 1 ano']], meta: 'Quanto você vai ter no fim de cada mês do próximo ano', es: 'No próximo ano' },
    a3: { rotulo: '3 anos', meses: 36, tres: [[0, 'Hoje'], [12, 'Em 1 ano'], [36, 'Em 3 anos']], meta: 'Quanto você vai ter no fim de cada mês dos próximos 3 anos', es: 'Nos próximos 3 anos' },
  };
  const CHAVE_PERIODO = 'gscash:futuroPeriodo';
  const periodoSalvo = () => { try { const p = localStorage.getItem(CHAVE_PERIODO); return PERIODOS[p] ? p : 'd90'; } catch (e) { return 'd90'; } };

  // o que a pessoa abriu ou escolheu fica igual quando a tela se redesenha
  const ui = { esAberto: false, mes: null, sel: 0, valores: false, per: periodoSalvo() };
  let ultimo = null;   // { ctx, r } do último desenho (para o ajuste)
  let largura = 0;     // largura da coluna no último desenho (o gráfico é redesenhado se ela mudar)

  async function desenhar() {
    const [ctx, dividas, prefs] = await Promise.all([GS.carregarTudo(), GS.api.listarDividas(), GS.api.obterPreferencias()]);
    const hoje = GS.hoje(), per = PERIODOS[ui.per], longo = per.meses > 0;
    // os 90 dias sempre (calendário e ajuste); 1 ano e 3 anos só quando escolhidos
    const r90 = GS.futuro.calcular(ctx, dividas, hoje, prefs.saldoFuturo);
    if (longo) ctx.regras = await regrasDasSeries(ctx);
    const r = longo ? GS.futuro.calcular(ctx, dividas, hoje, prefs.saldoFuturo, GS.futuro.diasAte(hoje, per.meses)) : r90;
    ultimo = { ctx, r: r90, cfg: prefs.saldoFuturo || null };
    if (ui.sel > r90.dias.length - 1) ui.sel = 0;
    const meta = document.querySelector('.fut-head .page-meta');
    if (meta) meta.textContent = per.meta;

    // largura útil do cartão do gráfico: a da coluna menos borda e respiro (css/futuro.css)
    const respiro = matchMedia('(max-width: 640px)').matches ? 32 : 40;
    largura = $('futuro').clientWidth;
    const g = GS.futuro.grafico(r, { altura: 122, largura: largura - respiro - 2, porMes: longo });
    const dica = r.semEntrada ? 'Sem o que entra, a linha só desce' : `Toque no gráfico para ver cada ${longo ? 'mês' : 'dia'}`;
    $('futuro').innerHTML = [
      r.semEntrada ? avisoIncompleto() : '',
      `<div class="segmented fut-per" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([k, v]) =>
        `<button type="button" data-per="${k}" class="${k === ui.per ? 'active' : ''}" aria-pressed="${k === ui.per}">${v.rotulo}</button>`).join('')}</div>`,
      `<div class="${r.semEntrada ? 'fut-apagado' : ''}">${topo(r, per)}</div>`,
      `<section class="card fut-graf ${r.semEntrada ? 'fut-apagado' : ''}" id="futGraf">
        <p class="fut-toque" id="futToque">${dica}</p>${g.svg}
        ${longo ? '<p class="fut-nota">Conta feita com o que você já lançou, sem reajuste de salário nem de preços. A linha mostra o saldo no fim de cada mês.</p>' : ''}</section>`,
      entraSai(r, per),
      ui.per === 'a3' ? anoAAno(r) : '',
      cartaoFixos(GS.futuro.fixos(ctx, hoje), GS.futuro.parcelas(ctx, hoje)),
      r90.diario.convite ? convite() : blocoDiario(r90),
      '<div id="futCal"></div>',
    ].join('');

    $('futuro').querySelectorAll('[data-per]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.per === ui.per) return;
      ui.per = b.dataset.per;
      try { localStorage.setItem(CHAVE_PERIODO, ui.per); } catch (e) { /* sem armazenamento: vale só agora */ }
      desenhar();
    }));
    const toque = $('futToque'), padrao = toque.innerHTML;
    GS.futuro.ligarToque($('futGraf'), r, g, {
      mostra: i => {
        const d = longo ? g.perto(i) : r.dias[i];
        const quando = !d.i ? 'Hoje' : !longo ? curta(d.data)
          : d.i === r.dias.length - 1 ? GS.dataMedia(d.data) : `Fim de ${GS.mesAno(d.data).toLowerCase()}`;
        toque.innerHTML = `${quando} · <b class="num ${cls(d.saldo)}">${inteiro(d.saldo)}</b>`;
      },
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
    desenharCalendario(r90);
  }

  // a regra de cada série (frequência e se é "até eu cancelar"), para a conta continuar depois do que
  // está gravado; uma série que não responde fica sem regra e a conta usa as datas
  async function regrasDasSeries(ctx) {
    const umDeCada = new Map();
    ctx.transacoes.forEach(t => { if (t.recorrenciaId && !umDeCada.has(t.recorrenciaId)) umDeCada.set(t.recorrenciaId, t.id); });
    const regras = new Map();
    await Promise.all([...umDeCada].map(async ([rid, id]) => {
      try { const info = await GS.api.infoSerie(id); if (info) regras.set(rid, { frequencia: info.frequencia, semFim: info.semFim }); } catch (e) { /* sem regra: usa as datas */ }
    }));
    return regras;
  }

  /* ---------- Blocos ---------- */

  function avisoIncompleto() {
    return `<section class="fut-aviso">
      <strong>A previsão ainda não está completa</strong>
      <p>Não há nenhuma entrada com data nos próximos 60 dias. Lance seu salário e marque "Repetir todo mês": o saldo futuro passa a valer.</p>
      <button type="button" class="btn btn-primary" data-lancar>${icone('plus')}Lançar receita</button>
    </section>`;
  }

  // data de um aviso: com o ano quando não é o deste ano
  const dataAviso = iso => (iso.slice(0, 4) === GS.isoData(GS.hoje()).slice(0, 4) ? GS.dataCurta(iso) : GS.dataMedia(iso));

  function topo(r, per) {
    const em = n => r.dias[Math.min(n, r.dias.length - 1)].saldo;
    const hoje = GS.hoje(), longo = per.meses > 0;
    const tres = longo
      ? per.tres.map(([m, nome]) => [nome, em(m ? GS.futuro.diasAte(hoje, m) : 0)])
      : [['Hoje', r.saldoHoje], ['Em 30 dias', em(30)], ['Em 90 dias', em(90)]];
    let alerta;
    if (r.semEntrada) {
      alerta = '';
    } else if (r.primeiroNeg) {
      alerta = `<div class="fut-alerta">${icone('alert')}<div>
        <strong class="neg">Fica no vermelho a partir de ${dataAviso(r.primeiroNeg.data)}</strong>
        <span>${r.diasNeg} ${r.diasNeg === 1 ? 'dia fica' : longo ? 'dias ficam' : `dos ${GS.futuro.DIAS} dias ficam`} abaixo de zero${longo ? ` ${per.es.toLowerCase()}` : ''}. No pior dia, ${dataAviso(r.min.data)}, faltam <b class="neg num">${GS.moedaInteira(Math.round(-r.min.saldo / 100) * 100)}</b>.</span></div></div>`;
    } else {
      alerta = `<div class="fut-alerta ok">${icone('check')}<div>
        <strong>Nenhum dia no vermelho</strong>
        <span>Menor saldo: <b class="num">${inteiro(r.min.saldo)}</b> em ${dataAviso(r.min.data)}.</span></div></div>`;
    }
    return `<section class="card fut-topo">
      <div class="fut-tres${longo ? ' longo' : ''}">
        ${tres.map(([nome, v]) => `<div><small>${nome}</small><b class="num ${cls(v)}">${inteiro(v)}</b></div>`).join('')}
      </div>
      ${alerta}
    </section>`;
  }

  // quanto entra e sai no período, por nome (faturas juntas, dia a dia numa linha só)
  function entraSai(r, per) {
    const maior = Math.max(r.entra, r.sai, 1);
    const linha = g => `<div class="fut-es-it"><span>${esc(g.nome)}${g.diaADia
      ? ` <small>${r.dias.length - 1} × ${GS.moeda(r.diario.valor)}</small>` : ''}</span><b class="num ${g.valor > 0 ? 'pos' : ''}">${item(g.valor)}</b></div>`;
    const entra = r.grupos.filter(g => g.valor > 0), sai = r.grupos.filter(g => g.valor < 0);
    const res = r.entra - r.sai;
    return `<section class="card fut-es" id="futES">
      <button type="button" class="fut-es-cab" aria-expanded="${ui.esAberto}">
        <small>${per.es}</small>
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

  // 3 anos: o saldo no fim de cada ano (o último é o dia final) e quanto mudou desde o anterior.
  // O ano de agora só entra se faltar mais de 90 dias para acabar (antes disso, os 90 dias mostram)
  function anoAAno(r) {
    const linhas = [];
    let antes = r.saldoHoje;
    const anos = [...new Set(r.dias.slice(1).map(d => d.data.slice(0, 4)))];
    anos.forEach((ano, k) => {
      const doAno = r.dias.filter(d => d.i > 0 && d.data.startsWith(ano));
      const ult = doAno[doAno.length - 1], dif = ult.saldo - antes;
      const cheio = ult.data.endsWith('-12-31');
      if (!cheio && k < anos.length - 1) return;
      if (k === 0 && doAno.length <= 90) return;
      linhas.push(`<div class="fut-ano"><strong>${cheio ? `Fim de ${ano}` : GS.dataMedia(ult.data)}</strong><b class="num ${cls(ult.saldo)}">${inteiro(ult.saldo)}</b>
        <span>${cheio ? 'em 31 de dezembro' : 'daqui a 3 anos'}</span><em class="num ${dif < 0 ? 'neg' : 'pos'}">${dif < 0 ? '−' : '+'}${GS.moedaInteira(Math.round(Math.abs(dif) / 100) * 100)} ${linhas.length ? 'no ano' : 'desde hoje'}</em></div>`);
      antes = ult.saldo;
    });
    return `<section class="card fut-anos"><small>Ano a ano</small>${linhas.join('')}</section>`;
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
