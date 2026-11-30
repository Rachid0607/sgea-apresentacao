import { randomUUID } from "crypto";
import type { Prisma, TentativaQuestionario as TentativaDb } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { garantirEventoNaoCancelado } from "../../utils/escopo";
import { registrarAuditoria } from "../../utils/auditoria";
import { atingiuNotaMinima, MAX_TENTATIVAS_QUESTIONARIO, PERCENTUAL_APROVACAO } from "../../utils/questionario";
import type { PerguntaQuestionario, TentativaQuestionario } from "../../types/domain";
import type { RespostasQuestionarioInput } from "./questionario.schemas";

// ------------------------------------------------------------
// Questionário
// ------------------------------------------------------------
// Conversão
function paraDominio(tentativa: TentativaDb): TentativaQuestionario {
  return {
    ...tentativa,
    criadoEm: tentativa.criadoEm.toISOString(),
    respostas: tentativa.respostas as unknown as number[],
  };
}

// Validação
async function buscarEventoOuFalhar(eventoId: string) {
  const evento = await prisma.evento.findFirst({ where: { id: eventoId, situacao: "APROVADO" } });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  return evento;
}

// Resposta
async function responder(eventoId: string, participanteId: string, dados: RespostasQuestionarioInput, atorId: string) {
  const evento = await buscarEventoOuFalhar(eventoId);
  garantirEventoNaoCancelado(evento);

  const participante = await prisma.participante.findUnique({ where: { id: participanteId }, select: { ativo: true } });
  if (!participante?.ativo) throw AppError.contaInativa();
  const inscricao = await prisma.inscricao.findUnique({
    where: { participanteId_eventoId: { participanteId, eventoId } },
    select: { statusPresenca: true },
  });
  if (inscricao?.statusPresenca !== "PRESENTE") {
    throw AppError.acessoNegado("Você só pode responder o questionário de eventos em que sua presença foi confirmada.");
  }

  const questionario = evento.questionario as unknown as PerguntaQuestionario[];
  if (dados.respostas.length !== questionario.length) {
    throw AppError.validacao("Responda todas as perguntas do questionário antes de enviar.");
  }

  const totalPerguntas = questionario.length;
  const acertos = questionario.reduce((total, pergunta, indice) => {
    const alternativa = pergunta.alternativas[dados.respostas[indice]];
    return alternativa?.correta ? total + 1 : total;
  }, 0);
  const percentual = totalPerguntas > 0 ? Math.round((acertos / totalPerguntas) * 100) : 0;

  const tentativa = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM inscricoes WHERE participanteId = ${participanteId} AND eventoId = ${eventoId} FOR UPDATE`;
    const tentativasAnteriores = await tx.$queryRaw<{ percentual: number }[]>`SELECT percentual FROM tentativas_questionario WHERE eventoId = ${eventoId} AND participanteId = ${participanteId} FOR UPDATE`;
    const jaAprovado = atingiuNotaMinima(tentativasAnteriores.map((t) => t.percentual));
    if (jaAprovado) {
      throw AppError.conflito(
        "QUESTIONARIO_JA_APROVADO",
        "Você já atingiu a nota mínima neste questionário e não pode refazê-lo.",
      );
    }
    if (tentativasAnteriores.length >= MAX_TENTATIVAS_QUESTIONARIO) {
      throw AppError.conflito(
        "LIMITE_TENTATIVAS_ATINGIDO",
        `Você já utilizou as ${MAX_TENTATIVAS_QUESTIONARIO} tentativas permitidas para este questionário.`,
      );
    }
    return tx.tentativaQuestionario.create({
      data: {
        id: randomUUID(),
        participanteId,
        eventoId,
        respostas: dados.respostas,
        acertos,
        totalPerguntas,
        percentual,
      },
    });
  });
  await registrarAuditoria(
    atorId,
    "QUESTIONARIO_RESPONDIDO",
    `tentativa ${tentativa.id} (evento ${eventoId}): ${percentual}% de acertos (${acertos}/${totalPerguntas}), ` +
      `atingiu os ${PERCENTUAL_APROVACAO}% que liberam o certificado: ${percentual >= PERCENTUAL_APROVACAO ? "sim" : "não"}`,
  );
  return paraDominio(tentativa);
}

// Listagem
async function listarTentativas(eventoId: string, participanteId: string) {
  await buscarEventoOuFalhar(eventoId);
  const tentativas = await prisma.tentativaQuestionario.findMany({
    where: { eventoId, participanteId },
    orderBy: { criadoEm: "asc" },
  });
  return tentativas.map(paraDominio);
}

// Listagem
async function listarTodas(participanteId?: string, escopoEvento?: Prisma.EventoWhereInput) {
  const tentativas = await prisma.tentativaQuestionario.findMany({
    where: { participanteId, ...(escopoEvento ? { evento: escopoEvento } : {}) },
    orderBy: { criadoEm: "asc" },
  });
  return tentativas.map(paraDominio);
}

export const questionarioService = { responder, listarTentativas, listarTodas };
