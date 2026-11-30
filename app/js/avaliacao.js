/* GSCASH — pedido de avaliação na loja (só no app do iPhone e do Android)
   Usa a janela nativa da loja (o sistema decide se mostra; a Apple limita a 3 vezes por ano).
   Pede só depois de algo dar certo:
   - ao terminar uma importação de extrato;
   - ao salvar um lançamento, quando a pessoa já lançou em 7 dias diferentes.
   Nunca no período só de leitura, e no máximo uma vez a cada 120 dias neste aparelho. */
(function () {
  if (!GS.nativo) { GS.avaliacao = { pedir() {} }; return; }

  const Avaliar = window.Capacitor.registerPlugin('InAppReview');
  const ULTIMO = 'gscash:avaliacao-pedida';
  const INTERVALO = 120 * 24 * 60 * 60 * 1000;
  const DIAS_MINIMOS = 7;

  function podePedir() {
    if (GS.somenteLeitura) return false;
    const ultimo = Number(localStorage.getItem(ULTIMO) || 0);
    return Date.now() - ultimo > INTERVALO;
  }

  async function diasComLancamento() {
    const dias = new Set();
    for (const t of await GS.api.listarTransacoes()) {
      const d = new Date(t.criadoEm);
      dias.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    }
    return dias.size;
  }

  // motivo: 'importou' (pede direto) ou 'lancou' (pede só com 7 dias de uso)
  async function pedir(motivo) {
    try {
      if (!podePedir()) return;
      if (motivo === 'lancou' && (await diasComLancamento()) < DIAS_MINIMOS) return;
      localStorage.setItem(ULTIMO, String(Date.now()));
      // espera o aviso de "salvo" aparecer antes da janela da loja
      setTimeout(() => Avaliar.requestReview().catch(() => {}), 1500);
    } catch (e) { /* sem avaliação, sem problema */ }
  }

  GS.avaliacao = { pedir };
})();
