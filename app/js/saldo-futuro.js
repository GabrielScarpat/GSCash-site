/* =========================================================
   GSCASH — Saldo futuro: quanto a pessoa vai ter em cada dia dos próximos 90 dias

   saldo do dia = saldo de hoje + o que tem data até o dia − gasto do dia a dia × dias

   · Saldo de hoje: o mesmo "Saldo disponível" do Painel (carteiras visíveis, sem investimentos).
   · Com data: lançamentos com data futura (salário e contas que se repetem), faturas dos cartões no
     vencimento (o que falta pagar, com as parcelas futuras) e dívidas com vencimento ("Eu devo" sai,
     "Me devem" entra). Compra no crédito sai só no vencimento da fatura, como no Painel.
     Fatura vencida e não paga entra hoje.
   · Dia a dia: o que não tem dia certo (mercado, delivery, transporte...). Por padrão é a média dos
     gastos sem repetição dos últimos 60 dias, no débito e no crédito; a pessoa pode usar a de 30 dias,
     pôr um valor fixo ou desligar. Conta com menos de 30 dias de lançamentos começa sem dia a dia.
     Ele sai de cada dia a partir de amanhã (o gasto de hoje já está no saldo).

   Até 3 anos: a tela deixa ver 1 ano e 3 anos. O que repete "até eu cancelar" só está gravado até
   12 meses à frente (data.js completa a série aos poucos), então daí em diante a conta continua a série
   sozinha, sem gravar nada (continuarSeries).

   Valores em centavos, datas em 'AAAA-MM-DD'. O gráfico também mora aqui, porque a tela (futuro.js)
   e o cartão do Painel (painel.js) usam o mesmo.
   ========================================================= */

window.GS = window.GS || {};

(function () {
  const DIAS = 90;
  const POUCO_HISTORICO = 30;   // dias de lançamentos para sugerir a média sozinho
  const SEM_ENTRADA = 60;       // sem nenhuma entrada com data nesse prazo, a previsão está incompleta
  const MODOS = ['media60', 'media30', 'fixo', 'nenhum'];
  const GRAVADO_MESES = 12;     // até onde as séries "até eu cancelar" ficam gravadas (HORIZONTE_MESES em data.js)

  // dias de hoje até a mesma data daqui a `meses` meses (1 ano = 365 ou 366)
  const diasAte = (hoje, meses) => GS.diasEntre(hoje, new Date(hoje.getFullYear(), hoje.getMonth() + meses, hoje.getDate()));

  // a n-ésima repetição depois de `iso` (mesma conta de data.js: dia 31 vira o último dia do mês)
  function somarPeriodo(iso, frequencia, n) {
    const [a, m, d] = iso.split('-').map(Number);
    if (frequencia === 'semanal') return GS.isoData(new Date(a, m - 1, d + 7 * n));
    const alvo = frequencia === 'anual' ? new Date(a + n, m - 1, 1) : new Date(a, m - 1 + n, 1);
    const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
    return GS.isoData(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(d, ultimo)));
  }

  // carteiras que formam o saldo (as mesmas do "Saldo disponível" do Painel)
  const doSaldo = ctx => new Set(GS.calc.disponiveis(ctx.carteiras).map(c => c.id));

  // fatura de cartão entra se quem paga é uma carteira do saldo (mesma regra do "Previsto" do Painel)
  const pagaPeloSaldo = (ctx, cartao) => !(ctx.carteira.get(cartao.credito.pagarComId) || cartao).oculta;

  function saldoHoje(ctx, hojeIso) {
    return GS.calc.disponiveis(ctx.carteiras).reduce((s, c) => s + GS.calc.saldoCarteira(c, ctx.transacoes, hojeIso), 0);
  }

  // quanto um lançamento mexe no saldo (igual a GS.calc.saldoCarteira, somando as carteiras do saldo)
  function efeito(t, vis) {
    if (t.tipo === 'transferencia') return (vis.has(t.destinoId) ? t.valor : 0) - (vis.has(t.carteiraId) ? t.valor : 0);
    if (!vis.has(t.carteiraId)) return 0;
    if (t.tipo === 'receita') return t.valor;
    if (t.tipo === 'despesa' && t.forma === 'credito') return 0;
    return -t.valor;
  }

  function nomeDe(ctx, t) {
    if (t.titulo) return t.titulo;
    const sub = t.subcategoriaId && ctx.subcategoria && ctx.subcategoria.get(t.subcategoriaId);
    if (sub) return sub.nome;
    const cat = ctx.categoria && ctx.categoria.get(t.categoriaId);
    if (cat) return cat.nome;
    if (t.tipo === 'transferencia') return 'Transferência';
    return t.tipo === 'receita' ? 'Receita' : 'Gasto';
  }

  // tudo o que tem data, de hoje até o fim do horizonte: [{ data, valor, titulo, origem, id }]
  // origem: 'lancamento' | 'fatura' | 'divida'
  function eventos(ctx, dividas, hoje, dias = DIAS) {
    const hojeIso = GS.isoData(hoje);
    const fimIso = GS.isoData(GS.somarDias(hoje, dias));
    const vis = doSaldo(ctx);
    const lista = [];

    // lançamentos com data depois de hoje (os de hoje já estão no saldo)
    ctx.transacoes.forEach(t => {
      if (t.data <= hojeIso || t.data > fimIso) return;
      const v = efeito(t, vis);
      if (v) lista.push({ data: t.data, valor: v, titulo: nomeDe(ctx, t), origem: 'lancamento', id: t.id, recorrenciaId: t.recorrenciaId || null });
    });

    // faturas: o que falta pagar, no vencimento (vencida e não paga: hoje)
    GS.faturas.cartoes(ctx.carteiras).filter(c => pagaPeloSaldo(ctx, c)).forEach(cartao => {
      GS.faturas.listar(cartao, ctx.transacoes, hoje).forEach(f => {
        if (f.restante <= 0) return;
        const venc = GS.isoData(f.vencimento);
        if (venc > fimIso) return;
        lista.push({
          data: venc < hojeIso ? hojeIso : venc, valor: -f.restante, titulo: `Fatura ${cartao.nome}${venc < hojeIso ? ' vencida' : ''}`,
          origem: 'fatura', id: `${cartao.id}:${f.chave}`, vencida: venc < hojeIso,
        });
      });
    });

    // depois do que está gravado: as séries "até eu cancelar" continuam só na conta
    if (fimIso > GS.isoData(new Date(hoje.getFullYear(), hoje.getMonth() + GRAVADO_MESES, hoje.getDate()))) {
      continuarSeries(ctx, hoje, fimIso, vis).forEach(e => lista.push(e));
    }

    // dívidas com vencimento de hoje em diante: o que falta pagar ou receber
    (dividas || []).forEach(d => {
      if (!d.vencimento || d.vencimento < hojeIso || d.vencimento > fimIso) return;
      const falta = d.valor - (d.pagamentos || []).reduce((s, p) => s + p.valor, 0);
      if (falta <= 0) return;
      const recebe = d.lado === 'me_devem';
      lista.push({
        data: d.vencimento, valor: recebe ? falta : -falta,
        titulo: recebe ? `Receber de ${d.pessoa}` : `Pagar ${d.pessoa}`, origem: 'divida', id: d.id,
      });
    });

    return lista.sort((a, b) => a.data.localeCompare(b.data) || b.valor - a.valor);
  }

  // repetições que ainda não foram gravadas, de depois da última gravada até fimIso. Só séries
  // "até eu cancelar": com ctx.regras (Map recorrenciaId -> { frequencia, semFim }, de GS.api.infoSerie)
  // vale a regra (cancelar vira semFim falso); sem ela, sai das datas: sem total de vezes, duas ou mais
  // datas e a próxima passaria do que está gravado. Compra no crédito sai no vencimento da fatura dela.
  function continuarSeries(ctx, hoje, fimIso, vis) {
    const gravadoAte = GS.isoData(new Date(hoje.getFullYear(), hoje.getMonth() + GRAVADO_MESES, hoje.getDate()));
    const grupos = new Map();
    ctx.transacoes.forEach(t => {
      if (!t.recorrenciaId) return;
      if (!grupos.has(t.recorrenciaId)) grupos.set(t.recorrenciaId, []);
      grupos.get(t.recorrenciaId).push(t);
    });
    const lista = [];
    grupos.forEach((serie, rid) => {
      if (serie.some(t => t.totalParcelas)) return;
      serie.sort((a, b) => a.data.localeCompare(b.data));
      const ultimo = serie[serie.length - 1], inicio = serie[0].data;
      let frequencia;
      if (ctx.regras && ctx.regras.has(rid)) {
        const regra = ctx.regras.get(rid);
        if (!regra || !regra.semFim) return;
        frequencia = regra.frequencia;
      } else {
        if (serie.length < 2) return;
        frequencia = frequenciaDe(serie.map(t => t.data));
        // a próxima depois da última já passaria do que é gravado (com um mês de folga): a série está viva
        if (somarPeriodo(ultimo.data, frequencia, 1) <= GS.isoData(GS.somarDias(GS.parseData(gravadoAte), -31))) return;
      }
      const credito = ultimo.tipo === 'despesa' && ultimo.forma === 'credito';
      const cartao = credito ? ctx.carteira.get(ultimo.carteiraId) : null;
      if (credito && !(cartao && GS.faturas.temCredito(cartao) && pagaPeloSaldo(ctx, cartao))) return;
      const v = credito ? -ultimo.valor : efeito(ultimo, vis);
      if (!v) return;
      const titulo = nomeDe(ctx, ultimo);
      for (let n = 1; ; n++) {
        const data = somarPeriodo(inicio, frequencia, n);
        if (data <= ultimo.data) continue;
        if (data > fimIso) break;
        if (credito) {
          const venc = GS.isoData(GS.faturas.datas(cartao, GS.faturas.cicloDe(cartao, data)).vencimento);
          if (venc <= fimIso) lista.push({ data: venc, valor: v, titulo: `Fatura ${cartao.nome}`, origem: 'fatura', id: `${ultimo.recorrenciaId}:${data}`, estimado: true });
        } else {
          lista.push({ data, valor: v, titulo, origem: 'lancamento', id: `${ultimo.recorrenciaId}:${data}`, recorrenciaId: ultimo.recorrenciaId, estimado: true });
        }
      }
    });
    return lista;
  }

  // dias desde o primeiro lançamento (até hoje); null = nenhum lançamento
  function diasDeHistorico(ctx, hoje) {
    const hojeIso = GS.isoData(hoje);
    let primeiro = null;
    ctx.transacoes.forEach(t => { if (t.data <= hojeIso && (!primeiro || t.data < primeiro)) primeiro = t.data; });
    return primeiro ? GS.diasEntre(GS.parseData(primeiro), hoje) + 1 : null;
  }

  // média por dia dos gastos sem repetição nos últimos `janela` dias (hoje incluído).
  // Compra parcelada conta pelo valor de uma parcela (as outras já estão nas faturas futuras).
  function mediaDiaria(ctx, hoje, janela) {
    const fimIso = GS.isoData(hoje);
    const iniIso = GS.isoData(GS.somarDias(hoje, -(janela - 1)));
    const vis = doSaldo(ctx);
    const cartaoNoSaldo = new Set(GS.faturas.cartoes(ctx.carteiras).filter(c => pagaPeloSaldo(ctx, c)).map(c => c.id));
    const total = ctx.transacoes.reduce((s, t) => {
      if (t.tipo !== 'despesa' || t.recorrenciaId || t.data < iniIso || t.data > fimIso) return s;
      const credito = t.forma === 'credito';
      if (credito ? !cartaoNoSaldo.has(t.carteiraId) : !vis.has(t.carteiraId)) return s;
      return s + (credito && t.parcelas > 1 ? Math.round(t.valor / t.parcelas) : t.valor);
    }, 0);
    return Math.round(total / janela);
  }

  // o gasto do dia a dia em uso: { valor, modo, base, convite, medias: { media60, media30 } }
  //   cfg = preferência 'saldoFuturo' ({ modo, valor }) ou nada (= padrão)
  //   convite = conta nova sem escolha feita: sem dia a dia, com o convite para definir o valor
  function diario(ctx, hoje, cfg) {
    const medias = { media60: mediaDiaria(ctx, hoje, 60), media30: mediaDiaria(ctx, hoje, 30) };
    const hist = diasDeHistorico(ctx, hoje);
    const modo = cfg && MODOS.includes(cfg.modo) ? cfg.modo : null;
    if (!modo) {
      if (hist === null || hist < POUCO_HISTORICO) return { valor: 0, modo: null, base: '', convite: true, medias, historico: hist };
      return { valor: medias.media60, modo: 'media60', base: 'média dos últimos 60 dias', convite: false, medias, historico: hist };
    }
    if (modo === 'fixo') return { valor: Math.max(0, Math.round(cfg.valor || 0)), modo, base: 'valor que você definiu', convite: false, medias, historico: hist };
    if (modo === 'nenhum') return { valor: 0, modo, base: 'desligado', convite: false, medias, historico: hist };
    return { valor: medias[modo], modo, base: modo === 'media30' ? 'média dos últimos 30 dias' : 'média dos últimos 60 dias', convite: false, medias, historico: hist };
  }

  // a conta dia a dia. Entrada: { saldoHoje, eventos, diario, hoje, dias }
  // Saída: { dias: [{ i, data, saldo, itens }], min, primeiroNeg, diasNeg, entra, sai, grupos }
  function projetar({ saldoHoje: s0, eventos: evs, diario: d, hoje, dias = DIAS }) {
    const porData = new Map();
    evs.forEach(e => { if (!porData.has(e.data)) porData.set(e.data, []); porData.get(e.data).push(e); });
    const lista = [];
    let saldo = s0;
    for (let i = 0; i <= dias; i++) {
      const data = GS.isoData(GS.somarDias(hoje, i));
      const itens = porData.get(data) || [];
      if (i > 0) saldo -= d;
      itens.forEach(e => { saldo += e.valor; });
      lista.push({ i, data, saldo, itens });
    }
    const min = lista.reduce((a, b) => (b.saldo < a.saldo ? b : a));
    const primeiroNeg = lista.find(x => x.saldo < 0) || null;
    const diasNeg = lista.filter(x => x.saldo < 0).length;

    // Entra e sai do período: lançamentos pelo nome, faturas juntas, dia a dia numa linha
    const grupos = new Map();
    const somar = (nome, v, extra) => {
      const g = grupos.get(nome) || { nome, valor: 0, ...extra };
      g.valor += v;
      grupos.set(nome, g);
    };
    evs.forEach(e => somar(e.origem === 'fatura' ? 'Faturas do cartão' : e.titulo, e.valor));
    if (d > 0) somar('Gasto do dia a dia', -d * dias, { diaADia: true });
    const itens = [...grupos.values()].filter(g => g.valor !== 0);
    const entra = itens.filter(g => g.valor > 0).reduce((s, g) => s + g.valor, 0);
    const sai = -itens.filter(g => g.valor < 0).reduce((s, g) => s + g.valor, 0);
    return {
      dias: lista, min, primeiroNeg, diasNeg, entra, sai,
      grupos: [...itens.filter(g => g.valor > 0).sort((a, b) => b.valor - a.valor), ...itens.filter(g => g.valor < 0).sort((a, b) => a.valor - b.valor)],
    };
  }

  // tudo junto, para as telas: { hoje, saldoHoje, diario, eventos, ...projetar(), semEntrada }
  function calcular(ctx, dividas, hoje, cfg, dias = DIAS) {
    const hojeIso = GS.isoData(hoje);
    const s0 = saldoHoje(ctx, hojeIso);
    const evs = eventos(ctx, dividas, hoje, dias);
    const dd = diario(ctx, hoje, cfg);
    const r = projetar({ saldoHoje: s0, eventos: evs, diario: dd.valor, hoje, dias });
    const limiteEntrada = GS.isoData(GS.somarDias(hoje, SEM_ENTRADA));
    const semEntrada = !evs.some(e => e.valor > 0 && e.origem !== 'fatura' && e.data <= limiteEntrada);
    return { hoje, saldoHoje: s0, diario: dd, eventos: evs, semEntrada, ...r };
  }

  /* ---------- Desenho ---------- */

  // valor sem centavos, com o sinal de menos tipográfico: "−R$ 1.840"
  const inteiro = v => (v < 0 ? '−' : '') + GS.moedaInteira(Math.round(Math.abs(v) / 100) * 100);
  const mesCurto = iso => GS.dataCurta(iso).split(' ')[1];
  let ids = 0;

  // gráfico "linha com marcos" dos 90 dias: linha acima de zero numa cor, abaixo noutra, zero tracejado,
  // pontos em hoje, no fim e no pior dia (com o valor embaixo do ponto: a linha nunca passa abaixo do
  // dia mais baixo, então o número não fica sob ela; a faixa extra embaixo é o lugar dele). As cores vêm das variáveis --f-* (css/futuro.css),
  // que o cartão azul do Painel troca no celular. Devolve { svg, ponto(i) } (ponto = marca do toque).
  // largura = a do cartão em pixels, para as letras saírem no tamanho certo também no computador.
  function grafico(r, { altura = 112, largura = 311, porMes = false } = {}) {
    if (porMes) return graficoMeses(r, { altura, largura });
    const W = Math.max(240, Math.round(largura)), H = altura + 14, top = 18, base = H - 36, n = r.dias.length - 1;
    const id = 'fg' + (++ids);
    const vals = r.dias.map(d => d.saldo);
    const max = Math.max(...vals, 0), mn = Math.min(...vals, 0);
    const y = v => top + (max - v) / ((max - mn) || 1) * (base - top);
    const x = i => i / n * W;
    const linha = r.dias.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.saldo).toFixed(1)}`).join(' ');
    const z = y(0), area = `${linha} L${W} ${z.toFixed(1)} L0 ${z.toFixed(1)} Z`;
    const temNeg = r.min.saldo < 0, fim = r.dias[n];
    const cor = v => (v < 0 ? 'var(--f-neg)' : 'var(--f-pos)');
    const ponto = (d, raio) => `<circle cx="${x(d.i).toFixed(1)}" cy="${y(d.saldo).toFixed(1)}" r="${raio}" fill="${cor(d.saldo)}" stroke="var(--f-anel)" stroke-width="2"/>`;
    // nome do mês ao lado da linha do dia 1; sai se for encostar no "hoje" (o mês vira nos primeiros dias,
    // como no último dia do mês, que escrevia "hojet") ou passar da borda direita. A linha fica.
    const HOJE_LARG = 26, MES_LARG = 22;
    const meses = r.dias.filter(d => d.i > 0 && d.data.endsWith('-01')).map(d => {
      const tx = x(d.i) + 3, cabe = tx >= HOJE_LARG && tx + MES_LARG <= W;
      return `<line x1="${x(d.i).toFixed(1)}" x2="${x(d.i).toFixed(1)}" y1="0" y2="${H - 14}" stroke="var(--f-linha)"/>`
        + (cabe ? `<text class="eixo" x="${tx.toFixed(1)}" y="${H - 2}">${mesCurto(d.data)}</text>` : '');
    }).join('');
    // valor do pior dia: centrado embaixo do ponto; perto das pontas, encosta na borda
    const txt = inteiro(r.min.saldo), larg = txt.length * 6.2, mx = x(r.min.i), ty = y(r.min.saldo) + 17;
    let tx = mx, anc = 'middle';
    if (mx - larg / 2 < 0) { tx = 0; anc = 'start'; } else if (mx + larg / 2 > W) { tx = W; anc = 'end'; }
    const ini = anc === 'start' ? tx : anc === 'end' ? tx - larg : tx - larg / 2;
    const zero = GS.moedaAbs(0).replace(/[.,]00$/, '');
    // o "R$ 0" da linha tracejada sai se for ficar embaixo do valor do pior dia, de um ponto ou da
    // própria linha (saldo quase em zero ou cruzando o zero logo no começo)
    const zeroLarg = zero.length * 5.6 + 4;
    const cobre = d => x(d.i) - 7 < zeroLarg && y(d.saldo) + 7 > z + 3 && y(d.saldo) - 7 < z + 13;
    const cruza = r.dias.some((d, i) => i && x(i - 1) < zeroLarg && (d.saldo < 0) !== (r.dias[i - 1].saldo < 0));
    const zeroLivre = !(ini < zeroLarg && ty - 9 < z + 13 && ty + 1 > z + 3) && !cruza && !r.dias.some(cobre);
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo de cada dia nos próximos ${n} dias">
      <defs>
        <linearGradient id="${id}a" x1="0" y1="${top}" x2="0" y2="${z.toFixed(1)}" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:var(--f-pos)" stop-opacity=".26"/><stop offset="1" style="stop-color:var(--f-pos)" stop-opacity="0"/></linearGradient>
        <linearGradient id="${id}b" x1="0" y1="${z.toFixed(1)}" x2="0" y2="${base}" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:var(--f-neg)" stop-opacity="0"/><stop offset="1" style="stop-color:var(--f-neg)" stop-opacity=".32"/></linearGradient>
        <clipPath id="${id}c"><rect x="-6" y="-20" width="${W + 12}" height="${(z + 20).toFixed(1)}"/></clipPath>
        <clipPath id="${id}d"><rect x="-6" y="${z.toFixed(1)}" width="${W + 12}" height="${H}"/></clipPath>
      </defs>
      ${meses}<text class="eixo" x="0" y="${H - 2}">hoje</text>
      <path d="${area}" fill="url(#${id}a)" clip-path="url(#${id}c)"/><path d="${area}" fill="url(#${id}b)" clip-path="url(#${id}d)"/>
      ${temNeg ? `<line x1="0" x2="${W}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}" stroke="var(--f-zero)" stroke-dasharray="2 4"/>${zeroLivre ? `<text class="eixo" x="0" y="${(z + 12).toFixed(1)}">${zero}</text>` : ''}` : ''}
      <path d="${linha}" fill="none" stroke="var(--f-pos)" stroke-width="2" stroke-linejoin="round" clip-path="url(#${id}c)"/>
      <path d="${linha}" fill="none" stroke="var(--f-neg)" stroke-width="2" stroke-linejoin="round" clip-path="url(#${id}d)"/>
      ${ponto(r.dias[0], 3.5)}${ponto(fim, 3.5)}${ponto(r.min, 4.5)}
      <text class="marca${temNeg ? ' neg' : ''}" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anc}">${txt}</text>
      <g class="toque-marca"></g>
    </svg>`;
    const marca = i => {
      const d = r.dias[i];
      return `<line x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${top - 8}" y2="${base}" stroke="var(--f-txt)" stroke-opacity=".4"/>${ponto(d, 5)}`;
    };
    return { svg, ponto: marca };
  }

  // 1 ano e 3 anos: um ponto por dia viraria um serrote, então a linha passa pelo saldo do fim de cada
  // mês (mais hoje e o último dia), com o valor final escrito na ponta. Até 13 meses o eixo mostra os
  // meses de 3 em 3 (janeiro com o ano); acima disso, só os anos. perto(i) = o ponto mais perto do dia i.
  const MES_LONGO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function graficoMeses(r, { altura, largura }) {
    const W = Math.max(240, Math.round(largura)), H = altura + 14, top = 26, base = H - 22, n = r.dias.length - 1;
    const id = 'fg' + (++ids);
    const pts = r.dias.filter((d, k) => k === 0 || k === n || r.dias[k + 1].data.endsWith('-01'));
    const vals = pts.map(d => d.saldo);
    const max = Math.max(...vals, 0), mn = Math.min(...vals, 0);
    const y = v => top + (max - v) / ((max - mn) || 1) * (base - top);
    const x = i => i / n * W;
    const linha = pts.map((d, k) => `${k ? 'L' : 'M'}${x(d.i).toFixed(1)} ${y(d.saldo).toFixed(1)}`).join(' ');
    const z = y(0), area = `${linha} L${W} ${z.toFixed(1)} L0 ${z.toFixed(1)} Z`;
    const fim = pts[pts.length - 1];
    const cor = v => (v < 0 ? 'var(--f-neg)' : 'var(--f-pos)');
    const ponto = (d, raio) => `<circle cx="${x(d.i).toFixed(1)}" cy="${y(d.saldo).toFixed(1)}" r="${raio}" fill="${cor(d.saldo)}" stroke="var(--f-anel)" stroke-width="2"/>`;
    const anos = n > 400;
    const marcas = r.dias.filter(d => d.i > 0 && d.data.endsWith('-01')).map(d => {
      const mes = +d.data.slice(5, 7) - 1, tx = x(d.i) + 3;
      const nome = anos ? (mes === 0 ? d.data.slice(0, 4) : '') : (mes % 3 === 0 ? (mes === 0 ? d.data.slice(0, 4) : MES_LONGO[mes]) : '');
      if (anos && mes !== 0) return '';
      const larg = nome.length * 6 + 2;
      return `<line x1="${x(d.i).toFixed(1)}" x2="${x(d.i).toFixed(1)}" y1="0" y2="${H - 14}" stroke="var(--f-linha)"${nome || anos ? '' : ' stroke-opacity=".5"'}/>`
        + (nome && tx >= 26 && tx + larg <= W ? `<text class="eixo" x="${tx.toFixed(1)}" y="${H - 2}">${nome}</text>` : '');
    }).join('');
    // valor final em cima do último ponto, encostado na borda direita
    const fy = Math.max(11, y(fim.saldo) - 10);
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo no fim de cada mês">
      <defs>
        <linearGradient id="${id}a" x1="0" y1="${top}" x2="0" y2="${z.toFixed(1)}" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:var(--f-pos)" stop-opacity=".26"/><stop offset="1" style="stop-color:var(--f-pos)" stop-opacity="0"/></linearGradient>
        <linearGradient id="${id}b" x1="0" y1="${z.toFixed(1)}" x2="0" y2="${base}" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:var(--f-neg)" stop-opacity="0"/><stop offset="1" style="stop-color:var(--f-neg)" stop-opacity=".32"/></linearGradient>
        <clipPath id="${id}c"><rect x="-6" y="-20" width="${W + 12}" height="${(z + 20).toFixed(1)}"/></clipPath>
        <clipPath id="${id}d"><rect x="-6" y="${z.toFixed(1)}" width="${W + 12}" height="${H}"/></clipPath>
      </defs>
      ${marcas}<text class="eixo" x="0" y="${H - 2}">hoje</text>
      <path d="${area}" fill="url(#${id}a)" clip-path="url(#${id}c)"/><path d="${area}" fill="url(#${id}b)" clip-path="url(#${id}d)"/>
      ${mn < 0 ? `<line x1="0" x2="${W}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}" stroke="var(--f-zero)" stroke-dasharray="2 4"/>` : ''}
      <path d="${linha}" fill="none" stroke="var(--f-pos)" stroke-width="2" stroke-linejoin="round" clip-path="url(#${id}c)"/>
      <path d="${linha}" fill="none" stroke="var(--f-neg)" stroke-width="2" stroke-linejoin="round" clip-path="url(#${id}d)"/>
      ${ponto(pts[0], 3.5)}${ponto(fim, 4.5)}
      <text class="marca${fim.saldo < 0 ? ' neg' : ''}" x="${W}" y="${fy.toFixed(1)}" text-anchor="end">${inteiro(fim.saldo)}</text>
      <g class="toque-marca"></g>
    </svg>`;
    const perto = i => pts.reduce((a, b) => (Math.abs(b.i - i) < Math.abs(a.i - i) ? b : a));
    const marca = i => {
      const d = perto(i);
      return `<line x1="${x(d.i).toFixed(1)}" x2="${x(d.i).toFixed(1)}" y1="${top - 8}" y2="${base}" stroke="var(--f-txt)" stroke-opacity=".4"/>${ponto(d, 5)}`;
    };
    return { svg, ponto: marca, perto };
  }

  // arrastar o dedo (ou o mouse) no gráfico: mostra(i) a cada dia, solta() ao largar.
  // toque rápido sem arrastar chama aoTocar (o Painel usa para abrir a tela).
  function ligarToque(caixa, r, g, { mostra, solta, aoTocar }) {
    const el = caixa.querySelector('svg');
    const marca = el.querySelector('.toque-marca');
    const n = r.dias.length - 1;
    let ini = null;
    const dia = ev => {
      const b = el.getBoundingClientRect();
      return Math.max(0, Math.min(n, Math.round((ev.clientX - b.left) / b.width * n)));
    };
    const ver = ev => { const i = dia(ev); marca.innerHTML = g.ponto(i); mostra(i); };
    const parar = () => { if (ini === null) return; ini = null; marca.innerHTML = ''; solta(); };
    el.addEventListener('pointerdown', ev => {
      ini = { x: ev.clientX, t: Date.now(), moveu: false };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura: segue sem ela */ }
      ver(ev);
    });
    el.addEventListener('pointermove', ev => {
      if (ini === null) { if (ev.pointerType === 'mouse') { ver(ev); } return; }
      if (Math.abs(ev.clientX - ini.x) > 6) ini.moveu = true;
      ver(ev);
    });
    el.addEventListener('pointerup', () => {
      const rapido = ini && !ini.moveu && Date.now() - ini.t < 350;
      parar();
      if (rapido && aoTocar) aoTocar();
    });
    el.addEventListener('pointercancel', parar);
    el.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') { marca.innerHTML = ''; solta(); ini = null; } });
  }

  /* ---------- Gastos fixos e parcelas (tela fixos.html) ---------- */

  // de quanto em quanto tempo uma série se repete, pela distância entre as datas
  // (a regra não vem com os lançamentos; é a mesma conta do infoSerie das séries antigas)
  function frequenciaDe(datas) {
    if (datas.length < 2) return 'mensal';
    const passos = [];
    for (let i = 1; i < datas.length; i++) passos.push(GS.diasEntre(GS.parseData(datas[i - 1]), GS.parseData(datas[i])));
    passos.sort((a, b) => a - b);
    const meio = passos[Math.floor(passos.length / 2)];
    return meio < 15 ? 'semanal' : meio > 200 ? 'anual' : 'mensal';
  }
  const POR_MES = { semanal: 52 / 12, mensal: 1, anual: 1 / 12 };

  // séries com repetição de um tipo ('despesa' ou 'receita') que ainda têm lançamento de hoje em diante
  function series(ctx, hoje, tipo, dias) {
    const hojeIso = GS.isoData(hoje);
    const fimIso = GS.isoData(GS.somarDias(hoje, dias));
    const vis = doSaldo(ctx);
    const cartaoNoSaldo = new Set(GS.faturas.cartoes(ctx.carteiras).filter(c => pagaPeloSaldo(ctx, c)).map(c => c.id));
    const conta = t => (t.tipo === 'despesa' && t.forma === 'credito' ? cartaoNoSaldo.has(t.carteiraId) : vis.has(t.carteiraId));
    const grupos = new Map();
    ctx.transacoes.forEach(t => {
      if (!t.recorrenciaId || t.tipo !== tipo || !conta(t)) return;
      if (!grupos.has(t.recorrenciaId)) grupos.set(t.recorrenciaId, []);
      grupos.get(t.recorrenciaId).push(t);
    });
    const lista = [];
    grupos.forEach((serie, id) => {
      serie.sort((a, b) => a.data.localeCompare(b.data));
      const vindo = serie.filter(t => t.data >= hojeIso);
      if (!vindo.length) return;
      const prox = vindo[0];
      const frequencia = frequenciaDe(serie.map(t => t.data));
      const comFim = serie.some(t => t.totalParcelas);
      lista.push({
        id, transacao: prox, titulo: nomeDe(ctx, prox), valor: prox.valor, proxima: prox.data, frequencia,
        porMes: Math.round(prox.valor * POR_MES[frequencia]),
        em90: vindo.filter(t => t.data > hojeIso && t.data <= fimIso).reduce((s, t) => s + t.valor, 0),
        faltam: comFim ? vindo.length : null,
        ultima: comFim ? vindo[vindo.length - 1].data : null,
      });
    });
    return lista.sort((a, b) => a.proxima.localeCompare(b.proxima) || b.valor - a.valor);
  }

  // gastos com repetição: { itens, porMes, em90, receitaPorMes }
  //   itens: [{ id, transacao (a próxima), titulo, valor, proxima, frequencia, porMes, em90, faltam, ultima }]
  //   faltam/ultima: só nas séries com fim (contando a de hoje)
  function fixos(ctx, hoje, dias = DIAS) {
    const itens = series(ctx, hoje, 'despesa', dias);
    return {
      itens,
      porMes: itens.reduce((s, i) => s + i.porMes, 0),
      em90: itens.reduce((s, i) => s + i.em90, 0),
      receitaPorMes: series(ctx, hoje, 'receita', dias).reduce((s, i) => s + i.porMes, 0),
    };
  }

  // compras parceladas no cartão (2x ou mais) com parcela em fatura ainda não paga:
  //   { compras, porCartao: [{ cartao, compras, falta }], falta, em90, ultima, mediaPorFatura }
  //   compra: { transacao, cartao, total, valorParcela, pagas, faltam, falta, em90, ultima, partes }
  //   parte:  { n, chave, vencimento ('AAAA-MM-DD'), valor, estado: 'paga'|'vencida'|'proxima'|'apagar' }
  function parcelas(ctx, hoje, dias = DIAS) {
    const fimIso = GS.isoData(GS.somarDias(hoje, dias));
    const compras = [];
    const faturasComParcela = new Set();
    GS.faturas.cartoes(ctx.carteiras).forEach(cartao => {
      const faturas = new Map(GS.faturas.listar(cartao, ctx.transacoes, hoje).map(f => [f.chave, f]));
      ctx.transacoes.forEach(t => {
        if (t.tipo !== 'despesa' || t.forma !== 'credito' || t.carteiraId !== cartao.id || !(t.parcelas > 1)) return;
        let achouProxima = false;
        const partes = GS.faturas.parcelas(t, cartao).map(p => {
          const f = faturas.get(p.chave);
          const vencimento = GS.isoData(f ? f.vencimento : GS.faturas.datas(cartao, p.chave).vencimento);
          let estado = 'apagar';
          if (f && f.status === 'paga') estado = 'paga';
          else if (f && f.status === 'vencida') estado = 'vencida';
          else if (!achouProxima) { estado = 'proxima'; achouProxima = true; }
          return { n: p.n, chave: p.chave, vencimento, valor: p.valor, estado };
        });
        const abertas = partes.filter(p => p.estado !== 'paga');
        if (!abertas.length) return;
        abertas.forEach(p => faturasComParcela.add(`${cartao.id}:${p.chave}`));
        compras.push({
          transacao: t, cartao, partes,
          total: partes.length,
          valorParcela: partes[partes.length - 1].valor,
          pagas: partes.length - abertas.length,
          faltam: abertas.length,
          falta: abertas.reduce((s, p) => s + p.valor, 0),
          em90: abertas.filter(p => p.vencimento <= fimIso).reduce((s, p) => s + p.valor, 0),
          ultima: partes[partes.length - 1].chave,
        });
      });
    });
    compras.sort((a, b) => a.ultima.localeCompare(b.ultima) || b.falta - a.falta);
    const porCartao = [];
    compras.forEach(c => {
      let g = porCartao.find(x => x.cartao.id === c.cartao.id);
      if (!g) porCartao.push(g = { cartao: c.cartao, compras: [], falta: 0 });
      g.compras.push(c);
      g.falta += c.falta;
    });
    const falta = compras.reduce((s, c) => s + c.falta, 0);
    return {
      compras, porCartao, falta,
      em90: compras.reduce((s, c) => s + c.em90, 0),
      ultima: compras.reduce((m, c) => (c.ultima > m ? c.ultima : m), ''),
      mediaPorFatura: faturasComParcela.size ? Math.round(falta / faturasComParcela.size) : 0,
    };
  }

  GS.futuro = { DIAS, diasAte, calcular, projetar, eventos, diario, mediaDiaria, saldoHoje, diasDeHistorico, grafico, ligarToque, inteiro, fixos, parcelas, frequenciaDe };
})();
