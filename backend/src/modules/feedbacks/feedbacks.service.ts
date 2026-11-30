import { randomUUID } from "crypto";
import { Prisma, type Feedback as FeedbackDb } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { registrarAuditoria } from "../../utils/auditoria";
import { garantirEventoNaoCancelado } from "../../utils/escopo";
import type { Feedback } from "../../types/domain";
import { COM_ALUNO_DA_INSCRICAO } from "../inscricoes/inscricoes.service";
import { MOTIVOS_EXCLUSAO_FEEDBACK, type MotivoExclusaoFeedback } from "./feedbacks.schemas";

interface FiltrosListagem {
  eventoId?: string;
  participanteId?: string;
  escopoEvento?: Prisma.EventoWhereInput;
}

// ------------------------------------------------------------
// Avaliações
// ------------------------------------------------------------
// Conversão
function paraDominio(feedback: FeedbackDb): Feedback {
  return { ...feedback, criadoEm: feedback.criadoEm.toISOString() };
}

// Listagem
async function listar(filtros: FiltrosListagem) {
  const feedbacks = await prisma.feedback.findMany({
    where: {
      eventoId: filtros.eventoId,
      participanteId: filtros.participanteId,
      ...(filtros.escopoEvento ? { evento: filtros.escopoEvento } : {}),
    },
    orderBy: { criadoEm: "desc" },
  });
  return feedbacks.map(paraDominio);
}

// Conversão
async function listarParaGestao(filtros: FiltrosListagem) {
  const feedbacks = await prisma.feedback.findMany({
    where: {
      eventoId: filtros.eventoId,
      participanteId: filtros.participanteId,
      ...(filtros.escopoEvento ? { evento: filtros.escopoEvento } : {}),
    },
    orderBy: { criadoEm: "desc" },
    include: { participante: { select: COM_ALUNO_DA_INSCRICAO } },
  });
  return feedbacks.map(({ participante, ...feedback }) => ({
    ...paraDominio(feedback),
    participanteNome: participante.usuarios[0]?.nome ?? "",
    participanteAtivo: participante.ativo,
  }));
}

// Validação
async function buscarOuFalhar(id: string) {
  const feedback = await prisma.feedback.findUnique({ where: { id } });
  if (!feedback) throw AppError.naoEncontrado("FEEDBACK_NAO_ENCONTRADO", "Feedback não encontrado.");
  return paraDominio(feedback);
}

export const MENSAGEM_SEM_PRESENCA = "Você só pode avaliar eventos em que sua presença foi confirmada.";

// Validação
async function validarPresencaConfirmada(eventoId: string, participanteId: string) {
  const inscricao = await prisma.inscricao.findUnique({
    where: { participanteId_eventoId: { participanteId, eventoId } },
    select: { statusPresenca: true, evento: { select: { canceladoEm: true } } },
  });
  if (inscricao) garantirEventoNaoCancelado(inscricao.evento);
  if (inscricao?.statusPresenca !== "PRESENTE") {
    throw new AppError(403, "PRESENCA_NAO_CONFIRMADA", MENSAGEM_SEM_PRESENCA);
  }
}

// Listagem
async function listarEventosElegiveis(participanteId: string) {
  const [presencas, jaAvaliados] = await Promise.all([
    prisma.inscricao.findMany({ where: { participanteId, statusPresenca: "PRESENTE" }, select: { eventoId: true } }),
    prisma.feedback.findMany({ where: { participanteId }, select: { eventoId: true } }),
  ]);
  const avaliados = new Set(jaAvaliados.map((feedback) => feedback.eventoId));
  const elegiveis = presencas.map((p) => p.eventoId).filter((eventoId) => !avaliados.has(eventoId));

  const eventos = await prisma.evento.findMany({
    where: { id: { in: elegiveis }, canceladoEm: null },
    orderBy: { horario: "desc" },
    select: { id: true, titulo: true, horario: true },
  });
  return eventos.map((evento) => ({ id: evento.id, titulo: evento.titulo, horario: evento.horario.toISOString() }));
}

// Criação
async function criar(eventoId: string, participanteId: string, nota: number, comentario: string, atorId: string) {
  const evento = await prisma.evento.findUnique({ where: { id: eventoId } });
  if (!evento) throw AppError.validacao("Dados inválidos.", [{ campo: "eventoId", mensagem: "Palestra não encontrada." }]);
  garantirEventoNaoCancelado(evento);

  let feedback: FeedbackDb;
  try {
    feedback = await prisma.feedback.create({
      data: { id: randomUUID(), eventoId, participanteId, nota, comentario },
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
      throw AppError.conflito("FEEDBACK_JA_ENVIADO", "Você já enviou feedback para esta palestra.");
    }
    throw erro;
  }
  await registrarAuditoria(atorId, "FEEDBACK_CRIADO", `feedback ${feedback.id} (evento ${eventoId}, participante ${participanteId})`);
  return paraDominio(feedback);
}

// Exclusão
async function excluirPeloAluno(id: string, participanteIdDoToken: string, atorId: string) {
  const feedback = await buscarOuFalhar(id);
  if (feedback.participanteId !== participanteIdDoToken) {
    throw AppError.acessoNegado("Você só pode excluir o seu próprio feedback.");
  }
  await prisma.feedback.delete({ where: { id } });
  await registrarAuditoria(
    atorId,
    "FEEDBACK_EXCLUIDO",
    `feedback ${id} (evento ${feedback.eventoId}, participante ${feedback.participanteId}) excluído pelo próprio aluno`,
  );
}

// Exclusão
async function excluirPelaEquipe(id: string, motivo: MotivoExclusaoFeedback, atorId: string) {
  const feedback = await buscarOuFalhar(id);
  await prisma.feedback.delete({ where: { id } });
  await registrarAuditoria(
    atorId,
    "FEEDBACK_EXCLUIDO",
    `feedback ${id} (evento ${feedback.eventoId}, participante ${feedback.participanteId}) excluído pela equipe — ` +
      `motivo: ${MOTIVOS_EXCLUSAO_FEEDBACK[motivo]}`,
  );
}

export const feedbacksService = {
  listarParaGestao,
  listar,
  buscarOuFalhar,
  validarPresencaConfirmada,
  listarEventosElegiveis,
  criar,
  excluirPeloAluno,
  excluirPelaEquipe,
};
