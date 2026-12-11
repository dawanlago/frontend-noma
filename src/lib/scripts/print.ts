/**
 * Impressão dos roteiros exportados (onde a pessoa escolhe "Salvar como PDF").
 *
 * Diferente do `printHtml` genérico: o iframe fica fora da tela mas com tamanho de página
 * (num iframe 0×0 o `vh` vira zero e alguns navegadores imprimem em branco), e a espera pelas
 * fotos tem limite — uma foto que nunca responde não trava mais a impressão de vários roteiros.
 */
export function printScriptHtml(html: string, { maxWaitMs = 8000 }: { maxWaitMs?: number } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.style.cssText = "position:fixed;left:-12000px;top:0;width:1100px;height:900px;border:0;opacity:0;pointer-events:none";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      reject(new Error("Não foi possível preparar a impressão."));
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    let done = false;
    const cleanup = () => frame.remove();
    const run = () => {
      if (done) return;
      done = true;
      try {
        win.focus();
        win.addEventListener("afterprint", () => window.setTimeout(cleanup, 500));
        win.print();
        resolve();
      } catch (error) {
        cleanup();
        reject(error instanceof Error ? error : new Error("Não foi possível abrir a impressão."));
        return;
      }
      // Navegadores que não avisam o fim da impressão.
      window.setTimeout(cleanup, 120_000);
    };

    const pending = Array.from(doc.images)
      .filter((img) => !img.complete)
      .map(
        (img) =>
          new Promise<void>((done) => {
            img.addEventListener("load", () => done(), { once: true });
            img.addEventListener("error", () => done(), { once: true });
          }),
      );
    void Promise.all(pending).then(() => window.setTimeout(run, 150));
    window.setTimeout(run, maxWaitMs);
  });
}
