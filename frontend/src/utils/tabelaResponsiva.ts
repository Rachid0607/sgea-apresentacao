const SELETOR = "table.tabela-responsiva";

// ------------------------------------------------------------
// Tabela responsiva
// ------------------------------------------------------------
// Formatação
function rotularTabela(tabela: HTMLTableElement) {
  const rotulos = Array.from(tabela.querySelectorAll("thead th")).map((th) => th.textContent?.trim() ?? "");
  tabela.querySelectorAll("tbody tr").forEach((linha) => {
    let coluna = 0;
    Array.from(linha.children).forEach((celula) => {
      const largura = (celula as HTMLTableCellElement).colSpan || 1;
      const rotulo = largura > 1 ? "" : (rotulos[coluna] ?? "");
      if (celula.getAttribute("data-label") !== rotulo) celula.setAttribute("data-label", rotulo);
      coluna += largura;
    });
  });
}

// Formatação
export function rotularTabelasResponsivas(raiz: ParentNode = document) {
  raiz.querySelectorAll<HTMLTableElement>(SELETOR).forEach(rotularTabela);
}

// Configuração
export function observarTabelasResponsivas(): () => void {
  let agendado = false;
  // Formatação
  const rotular = () => {
    agendado = false;
    rotularTabelasResponsivas();
  };
  const observador = new MutationObserver(() => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(rotular);
  });
  observador.observe(document.body, { childList: true, subtree: true, characterData: true });
  rotularTabelasResponsivas();
  return () => observador.disconnect();
}
