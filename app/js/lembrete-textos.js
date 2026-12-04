/* GSCASH: os textos do lembrete diário (à noite, entre 18h30 e 20h), o horário e a regra de qual vai em cada dia.
   Lista aprovada em 04/12/2026 (relatorio-notificacoes.md). Usado pelo app do iPhone (js/lembrete.js,
   que agenda 14 dias de uma vez) e, numa cópia igual, pelo servidor que avisa no navegador
   (supabase/functions/lembrete/textos.js). Mudou aqui, copie lá: testes/lembrete/rodar.cjs confere.

   Regras: nunca valores nem nada da pessoa (a notificação aparece na tela bloqueada), sem emoji,
   sem travessão, sem culpa. O mesmo texto não se repete em 14 dias.
   Ordem de escolha: retorno (quem está sumido) > datas do ano e do mês > dia da semana > comuns. */

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// qualquer dia: um por dia, numa ordem fixa por pessoa (só repete depois de 20 dias)
export const COMUNS = [
  { id: 'c01', titulo: 'Lançou seus gastos de hoje?', texto: 'Toque para anotar em segundos.' },
  { id: 'c02', titulo: 'Como foi o dia no bolso?', texto: 'Anote o que saiu enquanto ainda lembra.' },
  { id: 'c03', titulo: 'Alguma compra hoje?', texto: 'Leva menos de 10 segundos para anotar.' },
  { id: 'c04', titulo: 'O que saiu da carteira hoje?', texto: 'Um toque e fica anotado.' },
  { id: 'c05', titulo: 'Ainda lembra quanto foi o almoço?', texto: 'Anote agora, amanhã fica mais difícil.' },
  { id: 'c06', titulo: 'Café, mercado, transporte?', texto: 'Os gastos pequenos são os que mais somem.' },
  { id: 'c07', titulo: 'O Pix de hoje já está anotado?', texto: 'Toque para lançar.' },
  { id: 'c08', titulo: 'Aquele gasto pequeno também conta', texto: 'Anote antes que ele vire mistério no fim do mês.' },
  { id: 'c09', titulo: 'Dez segundos agora, mês organizado depois', texto: 'Anote o gasto de hoje.' },
  { id: 'c10', titulo: 'Só falta o de hoje', texto: 'Abra e anote antes de esquecer.' },
  { id: 'c11', titulo: 'Um minuto para as contas antes de descansar', texto: 'Seus gastos do dia num lugar só.' },
  { id: 'c12', titulo: 'Nem precisa ser exato', texto: 'Anote do jeito que lembrar e ajuste depois.' },
  { id: 'c13', titulo: 'Para onde foi o dinheiro hoje?', texto: 'Anote e veja no Painel.' },
  { id: 'c14', titulo: 'Seu mês está mais leve ou mais pesado?', texto: 'Lance o de hoje e confira.' },
  { id: 'c15', titulo: 'Gastando menos que no mês passado?', texto: 'Descubra anotando o de hoje.' },
  { id: 'c16', titulo: 'Qual categoria está levando mais?', texto: 'Atualize hoje e veja.' },
  { id: 'c17', titulo: 'Pequenos registros, grande controle', texto: 'Mais um dia anotado?' },
  { id: 'c18', titulo: 'Hábito se faz um dia de cada vez', texto: 'Anote o de hoje.' },
  { id: 'c19', titulo: 'Mantenha o mês em dia', texto: 'Leva segundos.' },
  { id: 'c20', titulo: 'Seu bolso quer saber do seu dia', texto: 'Conte para ele o que saiu hoje.' },
];

// datas: vale só no dia (e ganha dos comuns)
export const CALENDARIO = {
  segunda: { id: 'k01', titulo: 'Semana nova, bolso organizado', texto: 'Comece anotando o de hoje.' },
  sexta: { id: 'k02', titulo: 'A sexta chegou', texto: 'Anote antes de o fim de semana começar.' },
  sabado: { id: 'k03', titulo: 'Fim de semana também conta', texto: 'O que saiu hoje?' },
  domingo: { id: 'k04', titulo: 'Feche a semana com tudo anotado', texto: 'Leva um minuto.' },
  dia1: { id: 'k05', titulo: 'Mês novo, página em branco', texto: 'Comece {mês} anotando o de hoje.' },
  comecoDoMes: { id: 'k06', titulo: 'Começo de mês é quando tudo sai', texto: 'Anote as contas que já foram pagas.' },
  fimDoMes: { id: 'k07', titulo: 'O mês está acabando', texto: 'Deixe tudo anotado para fechar {mês}.' },
  presentes: { id: 'k08', titulo: 'Presentes de fim de ano também contam', texto: 'Anote antes de perder a conta.' },
  fimDoAno: { id: 'k09', titulo: 'Último gasto do ano?', texto: 'Anote e feche o ano em dia.' },
  blackFriday: { id: 'k10', titulo: 'Comprou alguma coisa hoje?', texto: 'Anote enquanto a nota ainda está fresca.' },
};

// quem está há alguns dias sem lançar: um destes no 3º, 6º, 9º e 12º dia
export const RETORNO = [
  { id: 'r01', titulo: 'Faz uns dias que você não aparece', texto: 'Retome de onde parou: anote o de hoje.' },
  { id: 'r02', titulo: 'Sem pressão', texto: 'Quando quiser voltar, seus dados estão aqui.' },
  { id: 'r03', titulo: 'Recomeçar é só anotar um gasto', texto: 'Toque para lançar o de hoje.' },
  { id: 'r04', titulo: 'Ficou alguma coisa para trás?', texto: 'Dá para lançar com a data certa.' },
];

// Black Friday: a quarta sexta-feira de novembro
function diaDaBlackFriday(ano) {
  const semana = new Date(Date.UTC(ano, 10, 1)).getUTCDay();
  return 1 + ((5 - semana + 7) % 7) + 21;
}

// número estável a partir do id da conta: cada pessoa começa a lista num ponto diferente
function numeroDe(texto) {
  let h = 0;
  for (const c of String(texto || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

// horário: muda a cada dia e para cada pessoa, entre 18h30 e 20h, em passos de 15 minutos
// (o servidor roda a cada 15 minutos; no iPhone o celular avisa no minuto certo)
export const HORARIOS = ['18:30', '18:45', '19:00', '19:15', '19:30', '19:45', '20:00'];
export function horarioDoLembrete({ dia, semente = '' }) {
  // mistura bem os bits (finalizador do MurmurHash3): sem isso o horário se repetia a cada 7 dias
  let x = numeroDe(`${semente}|${dia}|hora`);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  const [h, m] = HORARIOS[x % HORARIOS.length].split(':').map(Number);
  return { hora: h, minuto: m };
}

/* dia: 'AAAA-MM-DD' (dia de Brasília); diasSemLancar: dias desde o último lançamento
   (0 = lançou hoje ou nunca lançou); semente: o id da conta.
   Devolve { id, titulo, texto } */
export function escolherLembrete({ dia, diasSemLancar = 0, semente = '' }) {
  const [a, m, d] = String(dia).split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  const semana = data.getUTCDay();
  const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const numeroDoDia = Math.floor(data.getTime() / 864e5);
  const mes = MESES[m - 1];
  const pronto = t => ({ id: t.id, titulo: t.titulo.replace('{mês}', mes), texto: t.texto.replace('{mês}', mes) });

  // sumido: retorno no 3º, 6º, 9º e 12º dia sem lançar (nos outros dias segue a regra comum)
  if (diasSemLancar >= 3 && diasSemLancar <= 12 && diasSemLancar % 3 === 0) {
    return pronto(RETORNO[(diasSemLancar / 3 - 1) % RETORNO.length]);
  }
  // datas do ano e do mês (cada uma em um dia só, para não repetir)
  if (m === 12 && d === 31) return pronto(CALENDARIO.fimDoAno);
  if (m === 11 && d === diaDaBlackFriday(a)) return pronto(CALENDARIO.blackFriday);
  if (d === 1) return pronto(CALENDARIO.dia1);
  if (d === 3) return pronto(CALENDARIO.comecoDoMes);
  if (d === ultimoDia - 1) return pronto(CALENDARIO.fimDoMes);
  if (m === 12 && d === 15) return pronto(CALENDARIO.presentes);
  // dia da semana: uma semana sim, outra não (assim cada um só volta depois de 14 dias)
  const semanaPar = Math.floor((numeroDoDia + 4) / 7) % 2 === 0;
  if (semanaPar) {
    const porSemana = { 1: 'segunda', 5: 'sexta', 6: 'sabado', 0: 'domingo' }[semana];
    if (porSemana) return pronto(CALENDARIO[porSemana]);
  }
  // comuns: um por dia, numa ordem que só repete depois de 20 dias
  return pronto(COMUNS[(numeroDoDia + numeroDe(semente)) % COMUNS.length]);
}
