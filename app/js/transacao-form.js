/* =========================================================
   GSCASH — modal "Novo gasto" / "Nova receita" (e "Editar …")
   Disponível em todas as telas pelo botão "Nova transação".
   ========================================================= */

window.GS = window.GS || {};

(function () {
  const { icone, esc } = GS;

  const FREQUENCIAS = [
    { valor: 'semanal', rotulo: 'Toda semana' },
    { valor: 'mensal', rotulo: 'Todo mês' },
    { valor: 'anual', rotulo: 'Todo ano' },
  ];

  const MAX_PARCELAS = 12;

  // transacao: objeto existente para editar (opcional)
  // padroes:   valores iniciais para uma nova transação (opcional)
  GS.abrirFormTransacao = async function (transacao = null, padroes = {}) {
    if (transacao && transacao.tipo === 'pagamento') {
      GS.toast('Pagamentos de fatura não podem ser editados.', 'erro');
      return;
    }
    const [categorias, todasCarteiras, serie, investimentos] = await Promise.all([
      GS.api.listarCategorias(), GS.api.listarCarteiras(),
      transacao && transacao.recorrenciaId ? GS.api.infoSerie(transacao.id) : null,
      GS.api.listarInvestimentos(),
    ]);
    // investimentos não entram na lista (a não ser que este lançamento já seja de um)
    const carteiras = todasCarteiras.filter(c => c.tipo !== 'investimento' || (transacao && c.id === transacao.carteiraId));
    const cartoes = GS.faturas.cartoes(carteiras);
    const editando = !!transacao;
    // "Aplicação" (dinheiro novo num investimento que já existe) só em lançamento novo;
    // editar uma aplicação é editar a transferência dela
    const comAplicacao = !editando;
    const infoInv = new Map(investimentos.map(v => [v.id, v]));
    const ativos = todasCarteiras.filter(c => c.tipo === 'investimento' && !(infoInv.get(c.id) || {}).resgatadoEm);
    const t = transacao || {
      tipo: 'despesa',
      titulo: '',
      descricao: '',
      valor: 0,
      data: GS.isoData(GS.hoje()),
      categoriaId: null,
      carteiraId: carteiras[0] ? carteiras[0].id : null,
      forma: 'debito',
      parcelas: 1,
      ...padroes,
    };
    // repetição como está ao abrir (editando um da série: conta a partir deste)
    const repInicial = serie
      ? { recorrente: true, frequencia: serie.frequencia, semFim: serie.semFim, vezes: serie.seguintes + 1 }
      : { recorrente: false, frequencia: 'mensal', semFim: true, vezes: 12 };
    let recorrente = repInicial.recorrente;
    let semFim = repInicial.semFim;

    const subcategoriasDe = id => ((categorias.find(c => c.id === id) || {}).subcategorias || []);
    // título igual ao nome da subcategoria = o usuário não escreveu um; o campo começa vazio
    const subInicial = subcategoriasDe(t.categoriaId).find(s => s.id === t.subcategoriaId);
    const tituloInicial = subInicial && t.titulo === subInicial.nome ? '' : t.titulo;

    const corpo = GS.el('form', 'modal-body-form');
    corpo.noValidate = true;
    corpo.style.display = 'contents';
    corpo.innerHTML = `
      <div class="toggle" role="group" aria-label="Frequência" data-so-lancamento>
        <button type="button" data-rec="0" class="active" aria-pressed="true">${icone('clock')}Única</button>
        <button type="button" data-rec="1" aria-pressed="false">${icone('repeat')}Recorrente</button>
      </div>

      <div class="recurring-box hidden" data-recbox data-so-lancamento>
        <div class="field"><span class="field-label">Repetir</span><div data-slot="freq"></div></div>
        <div class="field">
          <span class="field-label">Até quando</span>
          <div class="toggle" role="group" aria-label="Até quando">
            <button type="button" data-fim="sem">Até eu cancelar</button>
            <button type="button" data-fim="vezes">Número de vezes</button>
          </div>
        </div>
        <div class="field" data-campo-vezes>
          <label for="txVezes" data-rotulo-vezes>Quantas vezes</label>
          <div class="input"><input id="txVezes" type="number" min="2" max="120" value="12"></div>
        </div>
        <p class="hint" data-rechint></p>
      </div>

      <div class="field">
        <span class="field-label">Tipo</span>
        <div class="toggle${comAplicacao ? ' tres' : ''}" role="group" aria-label="Tipo">
          <button type="button" data-tipo="despesa">${icone('arrow-down')}Gasto</button>
          <button type="button" data-tipo="receita">${icone('arrow-up')}Receita</button>
          ${comAplicacao ? `<button type="button" data-tipo="aplicacao">${icone('trending')}Aplicação</button>` : ''}
        </div>
      </div>

      <div class="field hidden" data-campo-investimento>
        <span class="field-label">Investimento</span><div data-slot="investimento"></div>
        <div class="sem-carteira hidden" data-sem-investimento>
          <p>Você ainda não cadastrou nenhum investimento. Cadastre o primeiro dizendo como ele rende (CDI, Selic, IPCA...) e de qual conta o dinheiro saiu.</p>
          <button type="button" class="btn btn-primary" data-cadastrar-investimento>${icone('plus')}Cadastrar investimento</button>
        </div>
      </div>

      <div class="row-2 empilhar" data-so-lancamento>
        <div class="field"><span class="field-label">Categoria</span><div data-slot="categoria"></div></div>
        <div class="field"><span class="field-label">Subcategoria <span class="opt">(opcional)</span></span><div data-slot="subcategoria"></div></div>
      </div>

      <div class="field" data-so-lancamento>
        <label for="txTitulo" data-rotulo-titulo>Título</label>
        <div class="input" data-wrap="titulo"><input id="txTitulo" maxlength="80" placeholder="Ex.: Almoço, Uber, Mercado" value="${esc(tituloInicial)}" autofocus></div>
        <span class="field-hint hidden" data-dica-titulo></span>
        <span class="field-hint hidden" data-dica-receita>Recebe todo mês? Em <b>Mais opções</b>, escolha <b>Recorrente</b>: ela se repete até você cancelar.</span>
      </div>

      <div class="field" data-so-lancamento>
        <label for="txDesc">Descrição <span class="opt">(opcional)</span></label>
        <div class="input"><input id="txDesc" maxlength="200" placeholder="Adicione detalhes, se quiser" value="${esc(t.descricao)}"></div>
      </div>

      <div class="row-2">
        <div class="field">
          <label for="txValor">Valor</label>
          <div class="input money" data-wrap="valor"><span class="prefix">R$</span><input id="txValor" placeholder="0,00"></div>
        </div>
        <div class="field"><span class="field-label">Data</span><div data-slot="data"></div></div>
      </div>

      <div class="field" data-campo-forma>
        <span class="field-label">Forma de pagamento</span>
        <div class="toggle" role="group" aria-label="Forma de pagamento">
          <button type="button" data-forma="debito">${icone('wallet')}Débito</button>
          <button type="button" data-forma="credito">${icone('card')}Crédito</button>
        </div>
      </div>

      <div class="row-2" data-linha-carteira>
        <div class="field"><span class="field-label" data-rotulo-carteira>Carteira</span><div data-slot="carteira"></div>
          <div class="sem-carteira hidden" data-sem-carteira>
            <p>Você ainda não tem nenhuma carteira. Ela diz de onde saiu o dinheiro deste gasto.</p>
            <button type="button" class="btn btn-primary" data-criar-carteira>${icone('plus')}Criar minha primeira carteira</button>
          </div>
        </div>
        <div class="field" data-campo-parcelas><span class="field-label">Parcelas</span><div data-slot="parcelas"></div></div>
      </div>

      <div class="aviso-credito hidden" data-sem-cartao>
        ${icone('alert')}
        <span>Nenhuma carteira tem crédito ativo. <a class="link-btn" href="faturas.html?configurar=1">Configurar crédito</a></span>
      </div>

      <div class="info-fatura hidden" data-info-fatura>
        ${icone('calendar')}
        <div><strong data-info-titulo></strong><span data-info-texto></span></div>
      </div>

      <div class="info-aplicacao hidden" data-info-aplicacao>
        ${icone('wallet')}
        <span data-aplicacao-texto></span>
      </div>
    `;

    const rodape = `
      <button type="button" class="btn btn-outline" data-fechar>Cancelar</button>
      <button type="button" class="btn btn-primary" data-salvar>${icone('check')}<span data-rotulo-salvar>${editando ? 'Salvar alterações' : 'Salvar gasto'}</span></button>
      ${!editando && GS.importar && !GS.somenteLeitura ? `<p class="dica-importar" data-so-lancamento>Tem muitos para lançar? <button type="button" class="link-btn" data-ir-importar>${icone('subir')}Importe o extrato</button></p>` : ''}`;

    const modal = GS.abrirModal({
      titulo: 'Novo gasto', corpo, rodape, tamanho: 'lg form-gasto',
      avisoDescarte: () => (editando ? 'As alterações ainda não foram salvas.'
        : tipo === 'receita' ? 'A receita que você estava preenchendo ainda não foi salva.'
        : tipo === 'aplicacao' ? 'A aplicação que você estava preenchendo ainda não foi salva.'
        : 'O gasto que você estava preenchendo ainda não foi salvo.'),
    });
    const $ = sel => corpo.querySelector(sel);
    modal.foot.querySelector('[data-ir-importar]')?.addEventListener('click', () => { modal.fechar(); GS.importar.abrir(); });

    // celular (celular.css): Única/Recorrente e a descrição ficam atrás de "Mais opções"
    // (o resto fica à vista). Editando um lançamento recorrente ou com descrição, começa aberto.
    const janela = corpo.closest('.modal');
    [$('[data-rec]') && $('[data-rec]').parentElement, $('[data-recbox]'), $('#txDesc').closest('.field')]
      .forEach(c => c && c.classList.add('so-mais'));
    const botaoMais = GS.el('button', 'mais-opcoes', `${icone('chevron-down')}<span>Mais opções</span><small>repetir, descrição</small>`);
    botaoMais.type = 'button';
    botaoMais.dataset.soLancamento = '';
    botaoMais.setAttribute('aria-expanded', 'false');
    corpo.append(botaoMais);
    const abrirMais = aberto => {
      janela.classList.toggle('mais-aberto', aberto);
      botaoMais.setAttribute('aria-expanded', String(aberto));
      botaoMais.querySelector('span').textContent = aberto ? 'Menos opções' : 'Mais opções';
    };
    botaoMais.addEventListener('click', () => abrirMais(!janela.classList.contains('mais-aberto')));
    abrirMais(!!(t.recorrenciaId || t.descricao));

    /* campos */
    const valor = GS.campoMoeda($('#txValor'), t.valor);
    const data = GS.campoData(t.data, () => { atualizarDica(); atualizarFatura(); atualizarAplicacao(); });
    $('[data-slot="data"]').append(data.el);

    const opcoesCategoria = tipo => categorias
      .filter(c => (c.tipo || 'despesa') === tipo)
      .map(c => ({ valor: c.id, rotulo: c.nome, icone: c.icone }));

    const categoria = GS.criarSelect({
      opcoes: opcoesCategoria(t.tipo),
      valor: t.categoriaId,
      placeholder: 'Escolha uma categoria',
      rotuloAria: 'Categoria',
      busca: true,
      aoMudar: trocarSubcategorias,
      // "Nova categoria" no fim da lista: janela curta por cima do lançamento, e a nova já volta escolhida
      nova: {
        rotulo: 'Nova categoria',
        rotuloCriar: nome => `Criar categoria “${nome}”`,
        abrir: nome => abrirNovaCategoria(nome),
      },
    });
    $('[data-slot="categoria"]').append(categoria.el);
    if (!categoria.valor) categoria.definirOpcoes(opcoesCategoria(t.tipo), (opcoesCategoria(t.tipo)[0] || {}).valor ?? null);

    const opcoesSubcategoria = () => [
      { valor: null, rotulo: 'Nenhuma', apagado: true },
      ...subcategoriasDe(categoria.valor).map(s => ({ valor: s.id, rotulo: s.nome })),
    ];

    const subcategoria = GS.criarSelect({
      opcoes: opcoesSubcategoria(),
      valor: subInicial ? subInicial.id : null,
      placeholder: 'Nenhuma',
      rotuloAria: 'Subcategoria',
      busca: true,
      aoMudar: pintarTitulo,
      // "Nova subcategoria" no fim da lista abre a janela; digitou um nome que não existe: cria ali mesmo
      nova: {
        rotulo: 'Nova subcategoria',
        dica: () => { const c = categorias.find(x => x.id === categoria.valor); return c ? `em ${c.nome}` : ''; },
        rotuloCriar: nome => `Criar subcategoria “${nome}”`,
        abrir: nome => (nome ? criarSubcategoria(nome) : abrirNovaSubcategoria()),
      },
    });

    async function criarSubcategoria(nome) {
      try {
        const s = await GS.api.criarSubcategoria(categoria.valor, nome);
        const cat = categorias.find(c => c.id === categoria.valor);
        cat.subcategorias = [...(cat.subcategorias || []).filter(x => x.id !== s.id), s];
        GS.toast(`Subcategoria ${s.nome} criada`);
        GS.notificarMudanca();
        return { valor: s.id, rotulo: s.nome };
      } catch (e) {
        GS.toast(e.message, 'erro');
        return null;
      }
    }

    // janela "Nova subcategoria": só o nome. Devolve a opção criada ou null
    function abrirNovaSubcategoria() {
      const cat = categorias.find(c => c.id === categoria.valor);
      if (!cat) { GS.toast('Escolha a categoria primeiro', 'erro'); return Promise.resolve(null); }
      return new Promise(resolver => {
        let criada = null;
        const m = GS.abrirModal({
          titulo: 'Nova subcategoria',
          tamanho: 'sm centro',
          avisoDescarte: 'A subcategoria ainda não foi criada.',
          corpo: `
            <p class="nova-cat-onde">em ${icone(cat.icone || 'tag')}${esc(cat.nome)}</p>
            <div class="field">
              <label for="novaSubNome">Nome</label>
              <div class="input" data-wrap="nome"><input id="novaSubNome" maxlength="40" autocomplete="off" placeholder="Ex.: Mercado, Padaria, Delivery" data-autofoco></div>
            </div>`,
          rodapeClasse: 'even',
          rodape: `<button type="button" class="btn btn-outline" data-fechar>Cancelar</button>
                   <button type="button" class="btn btn-primary" data-salvar>${icone('check')}Criar e usar</button>`,
          aoFechar: () => resolver(criada),
        });
        const nome = m.body.querySelector('#novaSubNome');
        const salvar = async botao => {
          if (!nome.value.trim()) { erro(m.body.querySelector('[data-wrap="nome"]'), 'Dê um nome à subcategoria.'); nome.focus(); return; }
          GS.salvando(botao, true);
          criada = await criarSubcategoria(nome.value.trim());
          GS.salvando(botao, false);
          if (criada) m.fechar();
        };
        m.foot.querySelector('[data-salvar]').addEventListener('click', e => salvar(e.currentTarget));
        nome.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); salvar(m.foot.querySelector('[data-salvar]')); } });
        nome.addEventListener('input', () => erro(m.body.querySelector('[data-wrap="nome"]'), ''));
      });
    }

    // janela "Nova categoria": nome, ícone e cor; o tipo segue o do lançamento. Devolve a opção criada ou null
    function abrirNovaCategoria(nomeInicial = '') {
      const tipoCat = tipo === 'receita' ? 'receita' : 'despesa';
      const usadas = new Set(categorias.map(c => c.cor));
      let corSel = GS.CORES.find(c => !usadas.has(c)) || GS.CORES[categorias.length % GS.CORES.length];
      let iconeSel = 'tag';
      return new Promise(resolver => {
        let criada = null;
        const m = GS.abrirModal({
          titulo: 'Nova categoria',
          tamanho: 'sm centro',
          avisoDescarte: 'A categoria ainda não foi criada.',
          corpo: `
            <p class="nova-cat-onde">${icone(tipoCat === 'receita' ? 'arrow-up' : 'arrow-down')}${tipoCat === 'receita' ? 'Para receitas' : 'Para gastos'}</p>
            <div class="field">
              <label for="novaCatNome">Nome</label>
              <div class="input" data-wrap="nome"><input id="novaCatNome" maxlength="40" autocomplete="off" placeholder="Ex.: Pets, Viagens, Presentes" value="${esc(nomeInicial)}" data-autofoco></div>
            </div>
            <div class="field">
              <span class="field-label">Ícone</span>
              <div class="icon-pick" role="radiogroup" aria-label="Ícone">
                ${GS.ICONES_CATEGORIA.map(n => `<button type="button" role="radio" data-icone="${n}" aria-label="${n}">${icone(n)}</button>`).join('')}
              </div>
            </div>
            <div class="field">
              <span class="field-label">Cor</span>
              <div class="swatches" role="radiogroup" aria-label="Cor">
                ${GS.CORES.map(c => `<button type="button" role="radio" class="swatch" data-cor="${c}" style="background:${c}" aria-label="Cor ${c}"></button>`).join('')}
              </div>
            </div>`,
          rodapeClasse: 'even',
          rodape: `<button type="button" class="btn btn-outline" data-fechar>Cancelar</button>
                   <button type="button" class="btn btn-primary" data-salvar>${icone('check')}Criar e usar</button>`,
          aoFechar: () => resolver(criada),
        });
        const pintar = () => {
          m.body.querySelectorAll('[data-icone]').forEach(b => { b.classList.toggle('active', b.dataset.icone === iconeSel); b.setAttribute('aria-checked', b.dataset.icone === iconeSel); });
          m.body.querySelectorAll('[data-cor]').forEach(b => { b.classList.toggle('active', b.dataset.cor === corSel); b.setAttribute('aria-checked', b.dataset.cor === corSel); });
        };
        m.body.querySelectorAll('[data-icone]').forEach(b => b.addEventListener('click', () => { iconeSel = b.dataset.icone; pintar(); }));
        m.body.querySelectorAll('[data-cor]').forEach(b => b.addEventListener('click', () => { corSel = b.dataset.cor; pintar(); }));
        pintar();
        const nome = m.body.querySelector('#novaCatNome');
        const caixa = m.body.querySelector('[data-wrap="nome"]');
        nome.addEventListener('input', () => erro(caixa, ''));
        const salvar = async botao => {
          if (!nome.value.trim()) { erro(caixa, 'Dê um nome à categoria.'); nome.focus(); return; }
          GS.salvando(botao, true);
          try {
            const c = await GS.api.criarCategoria({ nome: nome.value.trim(), tipo: tipoCat, icone: iconeSel, cor: corSel });
            categorias.push(c);
            GS.toast(`Categoria ${c.nome} criada`);
            GS.notificarMudanca();
            criada = { valor: c.id, rotulo: c.nome, icone: c.icone };
            m.fechar();
          } catch (e) {
            GS.salvando(botao, false);
            erro(caixa, e.message);
          }
        };
        m.foot.querySelector('[data-salvar]').addEventListener('click', e => salvar(e.currentTarget));
        nome.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); salvar(m.foot.querySelector('[data-salvar]')); } });
      });
    }
    $('[data-slot="subcategoria"]').append(subcategoria.el);

    const nomeSubcategoria = () => (subcategoriasDe(categoria.valor).find(s => s.id === subcategoria.valor) || {}).nome || '';

    function trocarSubcategorias() {
      subcategoria.definirOpcoes(opcoesSubcategoria(), null);
      pintarTitulo();
    }

    // com subcategoria o título fica opcional: em branco, o gasto leva o nome dela
    function pintarTitulo() {
      const nome = nomeSubcategoria();
      $('[data-rotulo-titulo]').innerHTML = nome ? 'Título <span class="opt">(opcional)</span>' : 'Título';
      $('#txTitulo').placeholder = nome || 'Ex.: Almoço, Uber, Mercado';
      $('[data-dica-titulo]').textContent = nome ? `Se ficar em branco, aparece como “${nome}”.` : '';
      $('[data-dica-titulo]').classList.toggle('hidden', !nome);
      if (nome) erro($('[data-wrap="titulo"]'), '');
    }
    pintarTitulo();

    const carteira = GS.criarSelect({
      opcoes: [],
      valor: t.carteiraId,
      placeholder: 'Escolha uma carteira',
      rotuloAria: 'Carteira ou cartão',
      aoMudar: () => { atualizarFatura(); atualizarAplicacao(); },
    });
    $('[data-slot="carteira"]').append(carteira.el);

    /* aplicação: qual investimento recebe o dinheiro */
    const comoRende = GS.formInvestimento ? GS.formInvestimento.comoRende : () => '';
    const investimento = GS.criarSelect({
      opcoes: ativos.map(c => ({ valor: c.id, rotulo: `${c.nome} · ${comoRende(infoInv.get(c.id))}`, icone: 'trending' })),
      valor: ativos.some(c => c.id === t.investimentoId) ? t.investimentoId : (ativos[0] ? ativos[0].id : null),
      placeholder: 'Escolha o investimento',
      rotuloAria: 'Investimento',
      aoMudar: atualizarAplicacao,
    });
    $('[data-slot="investimento"]').append(investimento.el);
    investimento.el.classList.toggle('hidden', !ativos.length);
    $('[data-sem-investimento]').classList.toggle('hidden', !!ativos.length);

    // valor de hoje de cada investimento e saldo das contas (para a linha "Inter fica com…"): carrega ao entrar em Aplicação
    let extras = null;
    async function carregarExtras() {
      if (extras) return;
      extras = { transacoes: (await GS.carregarTudo()).transacoes, estimado: new Map() };
      try {
        const datas = extras.transacoes.filter(x => ativos.some(c => c.id === x.destinoId)).map(x => x.data)
          .concat(investimentos.map(v => v.valorAtualEm).filter(Boolean)).sort();
        await GS.indices.carregar(datas[0] || GS.isoData(GS.hoje()));
        ativos.forEach(c => extras.estimado.set(c.id, GS.indices.estimar(infoInv.get(c.id), c, extras.transacoes)));
      } catch (e) { /* sem os índices: a linha fala só da conta */ }
      atualizarAplicacao();
    }

    function atualizarAplicacao() {
      const caixa = $('[data-info-aplicacao]');
      const inv = ativos.find(c => c.id === investimento.valor);
      const conta = carteiras.find(c => c.id === carteira.valor);
      const v = valor.valor;
      if (tipo !== 'aplicacao' || !extras || !inv || !conta || !(v > 0)) { caixa.classList.add('hidden'); return; }
      const sobra = GS.calc.saldoCarteira(conta, extras.transacoes, data.valor) - v;
      const est = extras.estimado.get(inv.id);
      const info = infoInv.get(inv.id);
      const semTaxa = !info || info.indexador === 'sem_taxa';
      const quando = GS.dataMedia(GS.parseData(data.valor));
      let texto = `<b>${esc(conta.nome)}</b> fica com <b class="num">${GS.moeda(sobra)}</b>. `;
      texto += est
        ? `<b>${esc(inv.nome)}</b> passa a <b class="num">${GS.moeda(est.hoje + v)}</b>${semTaxa ? '.' : ` e os ${GS.moeda(v)} rendem a partir de ${quando}.`}`
        : `${GS.moeda(v)} vão para <b>${esc(inv.nome)}</b>${semTaxa ? '.' : ` e rendem a partir de ${quando}.`}`;
      $('[data-aplicacao-texto]').innerHTML = texto;
      caixa.classList.remove('hidden');
    }
    $('#txValor').addEventListener('input', atualizarAplicacao);

    // nenhum investimento ainda: o cadastro completo fica no formulário de investimento
    $('[data-cadastrar-investimento]').addEventListener('click', async () => {
      modal.fechar();
      GS.formInvestimento.abrir({ ctx: await GS.carregarTudo() });
    });

    const parcelas = GS.criarSelect({ opcoes: [], valor: t.parcelas || 1, rotuloAria: 'Parcelas', aoMudar: atualizarFatura });
    $('[data-slot="parcelas"]').append(parcelas.el);

    const frequencia = GS.criarSelect({ opcoes: FREQUENCIAS, valor: repInicial.frequencia, aoMudar: atualizarDica, rotuloAria: 'Repetir' });
    $('[data-slot="freq"]').append(frequencia.el);
    $('#txVezes').value = repInicial.vezes;
    $('#txVezes').addEventListener('input', atualizarDica);

    let tipo = t.tipo;
    let forma = t.tipo === 'despesa' && t.forma === 'credito' ? 'credito' : 'debito';

    /* tipo */
    function pintarTipo() {
      corpo.querySelectorAll('[data-tipo]').forEach(b => {
        const ativo = b.dataset.tipo === tipo;
        b.classList.toggle('active', ativo);
        b.classList.toggle('expense', ativo && tipo === 'despesa');
        b.classList.toggle('income', ativo && tipo === 'receita');
        b.classList.toggle('aplica', ativo && tipo === 'aplicacao');
        b.setAttribute('aria-pressed', ativo);
      });
      // aplicação: só investimento, valor, data e de qual conta saiu (o dinheiro muda de lugar, não é gasto)
      const aplicacao = tipo === 'aplicacao';
      janela.classList.toggle('modo-aplicacao', aplicacao);
      // sem investimento para receber: fica só o convite para cadastrar o primeiro
      janela.classList.toggle('sem-investimento', aplicacao && !ativos.length);
      $('[data-campo-investimento]').classList.toggle('hidden', !aplicacao);
      modal.foot.querySelector('[data-salvar]').classList.toggle('hidden', aplicacao && !ativos.length);
      if (aplicacao) { carregarExtras(); }
      atualizarAplicacao();
      // "transação" é o nome geral; aqui a janela diz o que a pessoa está fazendo
      const receita = tipo === 'receita';
      modal.el.querySelector('.modal-title').textContent = editando
        ? (receita ? 'Editar receita' : 'Editar gasto')
        : (aplicacao ? 'Nova aplicação' : receita ? 'Nova receita' : 'Novo gasto');
      if (!editando) modal.foot.querySelector('[data-rotulo-salvar]').textContent = aplicacao ? 'Salvar aplicação' : receita ? 'Salvar receita' : 'Salvar gasto';
      // receita: exemplos de renda e a dica de repetir o salário (quem só via "gasto" não sabia que dava)
      $('#txTitulo').placeholder = receita ? 'Ex.: Salário, freela, Pix recebido' : 'Ex.: Almoço, Uber, Mercado';
      $('[data-dica-receita]').classList.toggle('hidden', !receita || editando);
    }
    corpo.querySelectorAll('[data-tipo]').forEach(b => b.addEventListener('click', () => {
      if (tipo === b.dataset.tipo) return;
      tipo = b.dataset.tipo;
      // aplicação não se repete (a recorrência só sabe repetir gasto e receita)
      if (tipo === 'aplicacao' && recorrente) { recorrente = false; pintarRepeticao(); }
      const opcoes = opcoesCategoria(tipo);
      categoria.definirOpcoes(opcoes, opcoes[0] ? opcoes[0].valor : null);
      trocarSubcategorias();
      pintarTipo();
      pintarForma();
    }));

    /* forma de pagamento (débito / crédito) */
    const credito = () => tipo === 'despesa' && forma === 'credito';

    function opcoesParcelas() {
      const v = valor.valor;
      return Array.from({ length: MAX_PARCELAS }, (_, i) => {
        const n = i + 1;
        if (n === 1) return { valor: 1, rotulo: v ? `À vista · ${GS.moeda(v)}` : 'À vista' };
        return { valor: n, rotulo: v ? `${n}x de ${GS.moeda(Math.floor(v / n))}` : `${n}x` };
      });
    }

    function pintarForma() {
      corpo.querySelectorAll('[data-forma]').forEach(b => {
        const ativo = b.dataset.forma === forma;
        b.classList.toggle('active', ativo);
        b.classList.toggle('credit', ativo && forma === 'credito');
        b.setAttribute('aria-pressed', ativo);
      });
      $('[data-campo-forma]').classList.toggle('hidden', tipo !== 'despesa');

      const lista = credito() ? cartoes : carteiras;
      const atual = lista.some(c => c.id === carteira.valor) ? carteira.valor : (lista[0] ? lista[0].id : null);
      carteira.definirOpcoes(lista.map(c => ({ valor: c.id, rotulo: c.nome, cor: c.cor })), atual);
      // ainda sem nenhuma carteira: no lugar da lista vazia, o convite para criar a primeira
      const semCarteira = !credito() && !carteiras.length;
      carteira.el.classList.toggle('hidden', semCarteira);
      $('[data-sem-carteira]').classList.toggle('hidden', !semCarteira);

      $('[data-rotulo-carteira]').textContent = credito() ? 'Cartão' : tipo === 'aplicacao' ? 'Sai de' : 'Carteira';
      const comParcelas = credito() && !recorrente;
      $('[data-campo-parcelas]').classList.toggle('hidden', !comParcelas);
      $('[data-linha-carteira]').classList.toggle('single', !comParcelas);
      $('[data-linha-carteira]').classList.toggle('hidden', credito() && !cartoes.length);
      $('[data-sem-cartao]').classList.toggle('hidden', !(credito() && !cartoes.length));
      parcelas.definirOpcoes(opcoesParcelas(), parcelas.valor || 1);
      atualizarFatura();
    }

    corpo.querySelectorAll('[data-forma]').forEach(b => b.addEventListener('click', () => {
      if (forma === b.dataset.forma) return;
      forma = b.dataset.forma;
      pintarForma();
    }));

    // aviso "Entra na fatura de outubro"
    function atualizarFatura() {
      const caixa = $('[data-info-fatura]');
      const cartao = cartoes.find(c => c.id === carteira.valor);
      if (!credito() || !cartao) { caixa.classList.add('hidden'); return; }
      const chave = GS.faturas.cicloDe(cartao, data.valor);
      const { fechamento, vencimento } = GS.faturas.datas(cartao, chave);
      const nomeMes = k => GS.mesAnoDeIso(k).split(' ')[0].toLowerCase();
      const n = recorrente ? 1 : (parcelas.valor || 1);
      let texto = `Fecha em ${GS.dataCurta(fechamento)} · vence em ${GS.dataCurta(vencimento)}`;
      if (n > 1) texto += ` · última parcela em ${nomeMes(GS.faturas.somarMeses(chave, n - 1))}`;
      $('[data-info-titulo]').textContent = `Entra na fatura de ${nomeMes(chave)}`;
      $('[data-info-texto]').textContent = texto;
      caixa.classList.remove('hidden');
    }

    $('#txValor').addEventListener('input', () => parcelas.definirOpcoes(opcoesParcelas(), parcelas.valor || 1));

    /* única / recorrente */
    function pintarRepeticao() {
      corpo.querySelectorAll('[data-rec]').forEach(x => {
        const ativo = (x.dataset.rec === '1') === recorrente;
        x.classList.toggle('active', ativo);
        x.setAttribute('aria-pressed', ativo);
      });
      corpo.querySelectorAll('[data-fim]').forEach(x => {
        const ativo = (x.dataset.fim === 'sem') === semFim;
        x.classList.toggle('active', ativo);
        x.setAttribute('aria-pressed', ativo);
      });
      $('[data-recbox]').classList.toggle('hidden', !recorrente);
      $('[data-campo-vezes]').classList.toggle('hidden', semFim);
      $('[data-rotulo-vezes]').textContent = serie ? 'Quantas vezes, contando esta' : 'Quantas vezes';
      atualizarDica();
    }
    corpo.querySelectorAll('[data-rec]').forEach(b => b.addEventListener('click', () => {
      recorrente = b.dataset.rec === '1';
      pintarRepeticao();
      pintarForma();
    }));
    corpo.querySelectorAll('[data-fim]').forEach(b => b.addEventListener('click', () => {
      semFim = b.dataset.fim === 'sem';
      pintarRepeticao();
    }));

    // cada frequência tem o seu limite (pagar algo por 120 anos não faz sentido)
    const LIMITE_VEZES = { semanal: 260, mensal: 120, anual: 30 };
    const NOME_FREQ = { semanal: 'toda semana', mensal: 'todo mês', anual: 'todo ano' };

    function vezes() {
      const max = LIMITE_VEZES[frequencia.valor];
      $('#txVezes').max = max;
      return Math.max(2, Math.min(max, Math.floor(Number($('#txVezes').value)) || 2));
    }

    function atualizarDica() {
      if (!recorrente) return;
      const inicio = GS.parseData(data.valor);
      if (semFim) {
        $('[data-rechint]').textContent = `Repete ${NOME_FREQ[frequencia.valor]} a partir de ${GS.dataMedia(inicio)}, até você cancelar. Os próximos 12 meses já aparecem no app.`;
        return;
      }
      const n = vezes();
      const max = LIMITE_VEZES[frequencia.valor];
      let fim;
      if (frequencia.valor === 'semanal') fim = GS.somarDias(inicio, 7 * (n - 1));
      else if (frequencia.valor === 'anual') fim = new Date(inicio.getFullYear() + n - 1, inicio.getMonth(), inicio.getDate());
      else {
        const mes = new Date(inicio.getFullYear(), inicio.getMonth() + n - 1, 1);
        const ultimoDia = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
        fim = new Date(mes.getFullYear(), mes.getMonth(), Math.min(inicio.getDate(), ultimoDia));
      }
      const corte = Number($('#txVezes').value) > max ? ` (no máximo ${max})` : '';
      $('[data-rechint]').textContent = `Serão ${n} transações${corte}, de ${GS.dataMedia(inicio)} até ${GS.dataMedia(fim)}.`;
    }

    // a repetição mudou em relação a como estava ao abrir?
    const repeticaoMudou = () => recorrente !== repInicial.recorrente || (recorrente && (
      frequencia.valor !== repInicial.frequencia || semFim !== repInicial.semFim || (!semFim && vezes() !== repInicial.vezes)));

    pintarTipo();
    pintarForma();
    pintarRepeticao();

    // cria a carteira por cima deste formulário e volta com ela escolhida (o que já foi digitado fica)
    $('[data-criar-carteira]').addEventListener('click', () => GS.abrirFormCarteira(null, {
      quantas: carteiras.length,
      aoSalvar: nova => {
        carteiras.push(nova);
        pintarForma();
        erro(carteira.botao, '');
      },
    }));

    /* validação e envio */
    function erro(wrap, msg) {
      const alvo = wrap.closest('.field');
      alvo.querySelector('.field-error')?.remove();
      wrap.classList.toggle('invalid', !!msg);
      if (msg) alvo.append(GS.el('span', 'field-error', esc(msg)));
    }

    function validar() {
      const titulo = $('#txTitulo').value.trim() || nomeSubcategoria();
      erro($('[data-wrap="titulo"]'), titulo ? '' : 'Dê um nome ou escolha uma subcategoria.');
      erro($('[data-wrap="valor"]'), valor.valor > 0 ? '' : 'Informe um valor maior que zero.');
      erro(categoria.botao, categoria.valor ? '' : 'Escolha uma categoria.');
      erro(carteira.botao, carteira.valor ? '' : credito() ? 'Escolha um cartão.' : carteiras.length ? 'Escolha uma carteira.' : 'Crie uma carteira para continuar.');
      const ok = titulo && valor.valor > 0 && categoria.valor && carteira.valor;
      if (!ok) corpo.querySelector('.invalid')?.querySelector('input, button')?.focus?.();
      return ok;
    }

    $('#txTitulo').addEventListener('input', e => e.target.value.trim() && erro($('[data-wrap="titulo"]'), ''));
    $('#txValor').addEventListener('input', () => valor.valor > 0 && erro($('[data-wrap="valor"]'), ''));

    const botaoSalvar = modal.foot.querySelector('[data-salvar]');

    async function salvarAplicacao() {
      erro($('[data-wrap="valor"]'), valor.valor > 0 ? '' : 'Informe um valor maior que zero.');
      erro(investimento.botao, investimento.valor ? '' : 'Escolha o investimento.');
      erro(carteira.botao, carteira.valor ? '' : carteiras.length ? 'Escolha de qual conta saiu.' : 'Crie uma carteira para continuar.');
      if (!(valor.valor > 0 && investimento.valor && carteira.valor)) {
        corpo.querySelector('.invalid')?.querySelector('input, button')?.focus?.();
        return;
      }
      GS.salvando(botaoSalvar, true);
      try {
        await GS.api.aplicarInvestimento(investimento.valor, { valor: valor.valor, data: data.valor, origemId: carteira.valor });
        const inv = ativos.find(c => c.id === investimento.valor);
        GS.toast(`Aplicação salva · ${GS.moeda(valor.valor)} em ${inv.nome}`);
        modal.fechar();
        GS.notificarMudanca();
      } catch (e) {
        GS.toast(e.message, 'erro');
        GS.salvando(botaoSalvar, false);
      }
    }

    async function salvar() {
      if (tipo === 'aplicacao') return salvarAplicacao();
      if (!validar()) return;
      const dados = {
        tipo,
        titulo: $('#txTitulo').value,
        descricao: $('#txDesc').value,
        valor: valor.valor,
        data: data.valor,
        categoriaId: categoria.valor,
        subcategoriaId: subcategoria.valor,
        carteiraId: carteira.valor,
        forma: credito() ? 'credito' : 'debito',
        parcelas: credito() && !recorrente ? parcelas.valor : 1,
      };
      const repeticao = recorrente ? { frequencia: frequencia.valor, vezes: semFim ? null : vezes(), semFim } : null;

      // editando: mudar a repetição vale para esta e as próximas; sem mudar, pergunta onde salvar
      let escopo = 'esta';
      if (editando) {
        if (repeticaoMudou()) dados.recorrencia = repeticao;
        else if (serie) {
          escopo = await GS.escolherEdicaoRecorrente({ ...transacao, titulo: dados.titulo || transacao.titulo }, serie);
          if (!escopo) return;
        }
      } else if (repeticao) dados.recorrencia = repeticao;

      GS.salvando(botaoSalvar, true);
      try {
        if (editando) {
          await GS.api.atualizarTransacao(transacao.id, dados, escopo);
          const nome = tipo === 'receita' ? 'Receita' : 'Gasto';
          const atualizado = tipo === 'receita' ? 'Receita atualizada' : 'Gasto atualizado';
          GS.toast('recorrencia' in dados
            ? (repeticao ? `${atualizado}: a repetição vale a partir de ${GS.dataMedia(GS.parseData(dados.data))}` : `${nome} não se repete mais`)
            : escopo === 'proximas' ? `${atualizado} nesta e nas próximas`
            : atualizado);
        } else {
          const criadas = await GS.api.criarTransacao(dados);
          if (repeticao && repeticao.semFim) GS.toast(`${tipo === 'receita' ? 'Receita salva' : 'Gasto salvo'}: repete ${NOME_FREQ[repeticao.frequencia]} até você cancelar`);
          else GS.toast(tipo === 'receita'
            ? (criadas.length > 1 ? `${criadas.length} receitas salvas` : 'Receita salva')
            : (criadas.length > 1 ? `${criadas.length} gastos salvos` : 'Gasto salvo'));
        }
        modal.fechar();
        GS.notificarMudanca();
        // primeiro lançamento salvo no app instalado: convite para o lembrete diário (uma vez só)
        if (!editando && GS.lembrete && GS.lembrete.convidar) GS.lembrete.convidar();
        // depois de 7 dias com lançamentos: pede a avaliação na loja
        if (!editando && GS.avaliacao) GS.avaliacao.pedir('lancou');
      } catch (e) {
        GS.toast(e.message, 'erro');
        GS.salvando(botaoSalvar, false);
      }
    }

    botaoSalvar.addEventListener('click', salvar);
    corpo.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); salvar(); }
    });
  };
})();
