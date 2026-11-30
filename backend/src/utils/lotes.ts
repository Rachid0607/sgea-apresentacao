export const TAMANHO_LOTE_EMAIL = 10;

// ------------------------------------------------------------
// Envio em lotes
// ------------------------------------------------------------
// Agrupamento
export async function emLotes<T, R>(itens: T[], tamanho: number, executar: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const resultados: PromiseSettledResult<R>[] = [];
  for (let inicio = 0; inicio < itens.length; inicio += tamanho) {
    resultados.push(...(await Promise.allSettled(itens.slice(inicio, inicio + tamanho).map(executar))));
  }
  return resultados;
}
