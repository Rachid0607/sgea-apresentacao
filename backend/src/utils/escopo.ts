import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { AppError } from "../errors/AppError";
import type { Perfil } from "../types/domain";

export interface Ator {
  id: string;
  perfil: Perfil;
  participanteId?: string | null;
}

// ------------------------------------------------------------
// Escopo de acesso
// ------------------------------------------------------------
// Verificação
export function ehEquipe(perfil: Perfil): boolean {
  return perfil === "ADMINISTRADOR" || perfil === "SECRETARIA";
}

// Consulta
export function eventosVisiveis(ator: Ator): Prisma.EventoWhereInput {
  if (ator.perfil === "PROFESSOR") return { criadoPorId: ator.id };
  if (ator.perfil === "ALUNO") return { situacao: "APROVADO" };
  return {};
}

// Consulta
export function eventosDoDashboard(ator: Ator): Prisma.EventoWhereInput {
  return { ...eventosVisiveis(ator), situacao: "APROVADO", canceladoEm: null };
}

// Consulta
export function palestrantesVisiveis(ator: Ator): Prisma.PalestranteWhereInput {
  if (ator.perfil === "ALUNO") return { situacao: "APROVADO" };
  if (ator.perfil === "PROFESSOR") return { OR: [{ situacao: "APROVADO" }, { criadoPorId: ator.id }] };
  return {};
}

// Validação
export async function eventoDoAtorOuFalhar(ator: Ator, eventoId: string) {
  const evento = await prisma.evento.findFirst({ where: { id: eventoId, ...eventosVisiveis(ator) } });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  return evento;
}

// Validação
export async function inscricaoDoAtorOuFalhar(ator: Ator, inscricaoId: string) {
  const inscricao = await prisma.inscricao.findFirst({ where: { id: inscricaoId, evento: eventosVisiveis(ator) } });
  if (!inscricao) throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Inscrição não encontrada.");
  return inscricao;
}

// Validação
export function garantirEventoDoProfessor(ator: Ator, evento: { criadoPorId: string | null }, mensagem: string) {
  if (ator.perfil === "PROFESSOR" && evento.criadoPorId !== ator.id) {
    throw new AppError(403, "EVENTO_DE_OUTRO_PROFESSOR", mensagem);
  }
}

// Validação
export async function garantirFiltroDeEventoDoProfessor(ator: Ator, eventoId: string | undefined) {
  if (ator.perfil !== "PROFESSOR" || !eventoId) return;
  const evento = await prisma.evento.findUnique({ where: { id: eventoId }, select: { criadoPorId: true } });
  if (evento) garantirEventoDoProfessor(ator, evento, "Você só pode ver as inscrições dos seus próprios eventos.");
}

// Validação
export function garantirEventoNaoCancelado(evento: { canceladoEm: Date | null }) {
  if (evento.canceladoEm) throw AppError.conflito("EVENTO_CANCELADO", "Este evento foi cancelado.");
}

// Consulta
export function eventoEncerrado(evento: { horario: Date; cargaHoraria: number }, agora = new Date()): boolean {
  return evento.horario.getTime() + evento.cargaHoraria * 3600 * 1000 <= agora.getTime();
}
