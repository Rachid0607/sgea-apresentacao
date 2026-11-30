import { rotuloSala } from "../../utils/salas";
import { randomUUID } from "crypto";
import type { Inscricao as InscricaoDb, Prisma } from "@prisma/client";
import { montarPagina } from "../../utils/paginacao";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { dataHoraDeBrasilia, emailService, observacaoDoEnvio } from "../email/email.service";
import { COM_CONTA_DO_ALUNO, paraDominio as participanteParaDominio } from "../participantes/participantes.service";
import { registrarAuditoria } from "../../utils/auditoria";
import { garantirEventoDoProfessor, garantirEventoNaoCancelado, type Ator } from "../../utils/escopo";
import type { Inscricao, Perfil, StatusPresenca } from "../../types/domain";
import type { InscricaoInput } from "./inscricoes.schemas";

interface FiltrosListagem {
  eventoId?: string;
  participanteId?: string;
  status?: StatusPresenca;
  escopoEvento?: Prisma.EventoWhereInput;
}

// ------------------------------------------------------------
// Inscrições
// ------------------------------------------------------------
// Conversão
export function paraDominio(inscricao: InscricaoDb): Inscricao {
  return {
    ...inscricao,
    checkinSolicitadoEm: inscricao.checkinSolicitadoEm ? inscricao.checkinSolicitadoEm.toISOString() : null,
    dataCheckin: inscricao.dataCheckin ? inscricao.dataCheckin.toISOString() : null,
    dataInscricao: inscricao.dataInscricao.toISOString(),
  };
}

// Filtragem
export function filtroDoAluno(busca?: string): Prisma.InscricaoWhereInput {
  if (!busca) return {};
  return {
    participante: {
      OR: [
        { rgm: { contains: busca } },
        { usuarios: { some: { perfil: "ALUNO", OR: [{ nome: { contains: busca } }, { emailLogin: { contains: busca } }] } } },
      ],
    },
  };
}

export const COM_ALUNO_DA_INSCRICAO = {
  rgm: true,
  ativo: true,
  usuarios: { where: { perfil: "ALUNO" as const }, take: 1, select: { nome: true } },
} satisfies Prisma.ParticipanteSelect;

export interface FiltrosGestao {
  escopoEvento?: Prisma.EventoWhereInput;
  eventoId?: string;
  status?: StatusPresenca;
  busca?: string;
  page: number;
  pageSize: number;
}

// Conversão
async function listarParaGestao(filtros: FiltrosGestao) {
  const where: Prisma.InscricaoWhereInput = {
    eventoId: filtros.eventoId,
    statusPresenca: filtros.status,
    ...(filtros.escopoEvento ? { evento: filtros.escopoEvento } : {}),
    ...filtroDoAluno(filtros.busca),
  };
  const [total, inscricoes] = await prisma.$transaction([
    prisma.inscricao.count({ where }),
    prisma.inscricao.findMany({
      where,
      orderBy: [{ dataInscricao: "desc" }, { id: "desc" }],
      skip: (filtros.page - 1) * filtros.pageSize,
      take: filtros.pageSize,
      include: { participante: { select: COM_ALUNO_DA_INSCRICAO }, evento: { select: { titulo: true, horario: true, canceladoEm: true } } },
    }),
  ]);
  const itens = inscricoes.map(({ participante, evento, ...inscricao }) => ({
    ...paraDominio(inscricao),
    participanteNome: participante.usuarios[0]?.nome ?? "",
    participanteRgm: participante.rgm,
    participanteAtivo: participante.ativo,
    eventoTitulo: evento.titulo,
    eventoHorario: evento.horario.toISOString(),
    eventoCancelado: evento.canceladoEm !== null,
  }));
  return montarPagina(itens, total, filtros.page, filtros.pageSize);
}

// Listagem
async function listar(filtros: FiltrosListagem) {
  const inscricoes = await prisma.inscricao.findMany({
    where: {
      eventoId: filtros.eventoId,
      participanteId: filtros.participanteId,
      statusPresenca: filtros.status,
      ...(filtros.escopoEvento ? { evento: filtros.escopoEvento } : {}),
    },
    orderBy: { dataInscricao: "desc" },
  });
  return inscricoes.map(paraDominio);
}

// Validação
async function buscarOuFalhar(id: string) {
  const inscricao = await prisma.inscricao.findUnique({ where: { id } });
  if (!inscricao) throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Inscrição não encontrada.");
  return paraDominio(inscricao);
}

const HORA_MS = 60 * 60 * 1000;

// Validação
export async function garantirSemConflitoDeHorario(
  participanteId: string,
  evento: { id: string; horario: Date; cargaHoraria: number },
  quem: "ALUNO" | "EQUIPE",
) {
  const inicio = evento.horario.getTime();
  const fim = new Date(inicio + evento.cargaHoraria * HORA_MS);
  const candidatas = await prisma.inscricao.findMany({
    where: { participanteId, eventoId: { not: evento.id }, evento: { horario: { lt: fim }, canceladoEm: null } },
    select: { evento: { select: { titulo: true, horario: true, cargaHoraria: true } } },
    orderBy: { evento: { horario: "asc" } },
  });
  const conflito = candidatas.find((i) => i.evento.horario.getTime() + i.evento.cargaHoraria * HORA_MS > inicio);
  if (!conflito) return;
  const quando = dataHoraDeBrasilia(conflito.evento.horario).replace(", ", " às ");
  const mensagem =
    quem === "ALUNO"
      ? `Você já está inscrito em ${conflito.evento.titulo}, que acontece no mesmo horário (${quando}). Cancele aquela inscrição para se inscrever nesta.`
      : `O aluno já está inscrito em ${conflito.evento.titulo}, que acontece no mesmo horário (${quando}). Cancele aquela inscrição para inscrevê-lo nesta.`;
  throw AppError.conflito("CONFLITO_DE_HORARIO", mensagem);
}

// Criação
export async function criarInscricaoComVaga(eventoId: string, participanteId: string, capacidade: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM eventos WHERE id = ${eventoId} FOR UPDATE`;
    const ocupadas = (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM inscricoes WHERE eventoId = ${eventoId} FOR UPDATE`).length;
    if (ocupadas >= capacidade) {
      throw AppError.conflito("EVENTO_LOTADO", "Evento sem vagas disponíveis.");
    }
    return tx.inscricao.create({ data: { id: randomUUID(), participanteId, eventoId, statusPresenca: "PENDENTE" } });
  });
}

// Criação
async function criarManual(dados: InscricaoInput, ator: Ator) {
  const [participante, evento] = await Promise.all([
    prisma.participante.findUnique({ where: { id: dados.participanteId } }),
    prisma.evento.findUnique({ where: { id: dados.eventoId }, include: { sala: true } }),
  ]);

  const erros: { campo: string; mensagem: string }[] = [];
  if (!participante) erros.push({ campo: "participanteId", mensagem: "Participante não encontrado." });
  if (!evento) erros.push({ campo: "eventoId", mensagem: "Evento não encontrado." });
  if (erros.length > 0) throw AppError.validacao("Dados inválidos.", erros);
  garantirEventoDoProfessor(ator, evento!, "Você só pode inscrever alunos nos seus próprios eventos.");
  garantirEventoNaoCancelado(evento!);
  if (evento!.situacao !== "APROVADO") {
    throw AppError.conflito("EVENTO_NAO_APROVADO", "Este evento ainda não foi aprovado e não aceita inscrições.");
  }
  if (!participante!.ativo) {
    throw AppError.conflito("PARTICIPANTE_INATIVO", "Aluno inativo: não é possível inscrevê-lo em eventos.");
  }

  const jaInscrito = await prisma.inscricao.findUnique({
    where: { participanteId_eventoId: { participanteId: dados.participanteId, eventoId: dados.eventoId } },
  });
  if (jaInscrito) throw AppError.conflito("JA_INSCRITO", "Este participante já está inscrito neste evento.");
  await garantirSemConflitoDeHorario(dados.participanteId, evento!, "EQUIPE");

  const inscricao = await criarInscricaoComVaga(dados.eventoId, dados.participanteId, evento!.sala.capacidade);
  const quem = descreverQuem(ator.perfil);
  await registrarAuditoria(
    ator.id,
    "INSCRICAO_CRIADA",
    `inscrição ${inscricao.id} (evento ${dados.eventoId}, participante ${dados.participanteId}) feita ${quem}`,
  );
  if (evento!.horario > new Date()) {
    await enviarConfirmacaoPorEmail(inscricao.id, ator.id);
  }
  return paraDominio(inscricao);
}

// Validação
export async function garantirPresencaDestravada(participanteId: string, eventoId: string) {
  const tentativas = await prisma.tentativaQuestionario.count({ where: { participanteId, eventoId } });
  if (tentativas > 0) {
    throw AppError.conflito("PRESENCA_TRAVADA", "A presença não pode mais ser alterada: o aluno já respondeu o questionário.");
  }
}

type QuemCancela = Ator;

// Formatação
function descreverQuem(perfil: Perfil): string {
  if (perfil === "ALUNO") return "pelo próprio aluno";
  if (perfil === "PROFESSOR") return "pelo professor do evento";
  return perfil === "SECRETARIA" ? "pela secretaria" : "pelo administrador";
}

// Envio
async function avisarCancelamentoPorEmail(
  inscricao: { id: string; participanteId: string; evento: { titulo: string; horario: Date } },
  atorId: string,
) {
  try {
    const participante = await prisma.participante.findUnique({
      where: { id: inscricao.participanteId },
      include: COM_CONTA_DO_ALUNO,
    });
    const dados = participante ? participanteParaDominio(participante) : null;
    if (!dados?.email) return;

    const resultado = await emailService.enviarCancelamentoInscricao(dados.email, {
      participanteNome: dados.nome,
      eventoTitulo: inscricao.evento.titulo,
      eventoHorario: inscricao.evento.horario,
    });
    await registrarAuditoria(
      atorId,
      "EMAIL_ENVIADO",
      `aviso de cancelamento de inscrição, inscrição ${inscricao.id}${observacaoDoEnvio(resultado)}`,
    );
  } catch {
    await registrarAuditoria(atorId, "EMAIL_FALHA", `aviso de cancelamento de inscrição, inscrição ${inscricao.id}: falha no envio`);
  }
}

// Cancelamento
async function cancelar(id: string, ator: QuemCancela) {
  const inscricao = await prisma.inscricao.findUnique({
    where: { id },
    include: { evento: { select: { titulo: true, horario: true, canceladoEm: true } } },
  });
  if (!inscricao) throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Inscrição não encontrada.");
  garantirEventoNaoCancelado(inscricao.evento);

  await garantirPresencaDestravada(inscricao.participanteId, inscricao.eventoId);
  if (inscricao.evento.horario <= new Date()) {
    throw AppError.conflito("EVENTO_JA_INICIADO", "Não é possível cancelar: o evento já começou.");
  }
  if (inscricao.statusPresenca === "SOLICITADO") {
    throw AppError.conflito(
      "CHECKIN_JA_SOLICITADO",
      "Não é possível cancelar: o check-in desta inscrição já foi pedido (o aluno já está no evento).",
    );
  }
  if (inscricao.statusPresenca !== "PENDENTE") {
    throw AppError.conflito(
      "PRESENCA_JA_REGISTRADA",
      "Não é possível cancelar: o check-in desta inscrição já foi decidido.",
    );
  }
  await prisma.inscricao.delete({ where: { id } });

  const pelaEquipe = ator.perfil !== "ALUNO";
  const quem = descreverQuem(ator.perfil);
  await registrarAuditoria(
    ator.id,
    "INSCRICAO_CANCELADA",
    `inscrição ${id} (evento ${inscricao.eventoId}, participante ${inscricao.participanteId}) cancelada ${quem}`,
  );
  if (pelaEquipe) await avisarCancelamentoPorEmail(inscricao, ator.id);
}

// Exclusão
async function remover(id: string, ator: QuemCancela) {
  const inscricao = await prisma.inscricao.findUnique({ where: { id }, select: { evento: { select: { criadoPorId: true } } } });
  if (!inscricao) throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Inscrição não encontrada.");
  garantirEventoDoProfessor(ator, inscricao.evento, "Você só pode cancelar inscrições dos seus próprios eventos.");
  await cancelar(id, ator);
}

// Cancelamento
async function cancelarPeloAluno(eventoId: string, participanteId: string, atorId: string) {
  const inscricao = await prisma.inscricao.findUnique({
    where: { participanteId_eventoId: { participanteId, eventoId } },
    select: { id: true },
  });
  if (!inscricao) throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Você não está inscrito neste evento.");
  await cancelar(inscricao.id, { id: atorId, perfil: "ALUNO" });
}

// Envio
export async function enviarConfirmacaoPorEmail(inscricaoId: string, atorId: string): Promise<boolean> {
  try {
    const inscricao = await prisma.inscricao.findUnique({
      where: { id: inscricaoId },
      include: { participante: { include: COM_CONTA_DO_ALUNO }, evento: { include: { palestrante: true, sala: true } } },
    });
    const participante = inscricao ? participanteParaDominio(inscricao.participante) : null;
    if (!inscricao || !participante?.email) return false;

    const resultado = await emailService.enviarConfirmacaoInscricao(participante.email, {
      participanteNome: participante.nome,
      eventoTitulo: inscricao.evento.titulo,
      eventoTema: inscricao.evento.tema,
      palestranteNome: inscricao.evento.palestrante.nome,
      eventoHorario: inscricao.evento.horario,
      salaRotulo: rotuloSala(inscricao.evento.sala),
    });
    await registrarAuditoria(
      atorId,
      "EMAIL_ENVIADO",
      `confirmação de inscrição, inscrição ${inscricaoId}${observacaoDoEnvio(resultado)}`,
    );
    return true;
  } catch {
    await registrarAuditoria(atorId, "EMAIL_FALHA", `confirmação de inscrição, inscrição ${inscricaoId}: falha no envio`);
    return false;
  }
}

export const inscricoesService = {
  listar,
  listarParaGestao,
  buscarOuFalhar,
  criarManual,
  remover,
  cancelarPeloAluno,
};
