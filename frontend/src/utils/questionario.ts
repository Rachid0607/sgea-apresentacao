import type { PerguntaQuestionario } from "../types";

export const QUESTIONARIO_TAMANHO = 10;
export const ALTERNATIVAS_POR_PERGUNTA = 4;
export const PERCENTUAL_APROVACAO = 60;
export const MAX_TENTATIVAS_QUESTIONARIO = 2;

// ------------------------------------------------------------
// Questionário
// ------------------------------------------------------------
// Montagem
export function perguntaVazia(): PerguntaQuestionario {
  return {
    id: crypto.randomUUID(),
    enunciado: "",
    alternativas: Array.from({ length: ALTERNATIVAS_POR_PERGUNTA }, () => ({ texto: "", correta: false })),
  };
}

// Montagem
export function questionarioVazio(): PerguntaQuestionario[] {
  return Array.from({ length: QUESTIONARIO_TAMANHO }, perguntaVazia);
}
