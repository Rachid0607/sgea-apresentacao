export const PERCENTUAL_APROVACAO = 60;
export const MAX_TENTATIVAS_QUESTIONARIO = 2;

// ------------------------------------------------------------
// Questionário
// ------------------------------------------------------------
// Cálculo
export function atingiuNotaMinima(percentuais: number[]): boolean {
  return percentuais.some((percentual) => percentual >= PERCENTUAL_APROVACAO);
}
