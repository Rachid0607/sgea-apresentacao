import type { TipoSala } from "@prisma/client";

export const REGEX_CODIGO_SALA = /^[1-3][T1-3]-(0[1-9]|1[0-9]|2[01])$/;
export const MENSAGEM_CODIGO_SALA =
  "Código de sala inválido. Use prédio (1 a 3), andar (T, 1, 2 ou 3), hífen e número de 01 a 21, ex.: 1T-01.";

export const ROTULO_TIPO_SALA: Record<TipoSala, string> = {
  SALA_DE_AULA: "Sala de aula",
  LABORATORIO: "Laboratório",
  AUDITORIO: "Auditório",
};

// ------------------------------------------------------------
// Salas
// ------------------------------------------------------------
// Conversão
export function normalizarCodigoSala(codigo: string): string {
  return codigo.trim().toUpperCase();
}

// Formatação
export function rotuloSala(sala: { nome: string; tipo: TipoSala }): string {
  return `${sala.nome} · ${ROTULO_TIPO_SALA[sala.tipo]}`;
}

// Conversão
function chaveDeOrdem(nome: string): string {
  if (!REGEX_CODIGO_SALA.test(nome)) return `9${nome}`;
  const andar = nome[1] === "T" ? "0" : nome[1];
  return `${nome[0]}${andar}${nome.slice(3)}`;
}

// Validação
export function compararSalas(a: { nome: string }, b: { nome: string }): number {
  return chaveDeOrdem(a.nome).localeCompare(chaveDeOrdem(b.nome));
}
