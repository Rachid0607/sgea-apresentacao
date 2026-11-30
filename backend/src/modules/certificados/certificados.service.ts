import { randomBytes, randomUUID } from "crypto";
import { Prisma, type Certificado as CertificadoDb } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { garantirEventoNaoCancelado } from "../../utils/escopo";
import { registrarAuditoria } from "../../utils/auditoria";
import { temCertificado } from "../../utils/certificado";
import { chaveIp, estaBloqueado, incrementarTentativa } from "../../utils/limiteAcesso";
import { PERCENTUAL_APROVACAO } from "../../utils/questionario";
import { COM_CONTA_DO_ALUNO, paraDominio as participanteParaDominio } from "../participantes/participantes.service";
import { COM_ALUNO_DA_INSCRICAO, filtroDoAluno } from "../inscricoes/inscricoes.service";
import { montarPagina } from "../../utils/paginacao";
import type { Certificado, Perfil } from "../../types/domain";
import { ALFABETO_CODIGO_VALIDACAO, codigoValidacaoSchema, TAMANHO_CODIGO_VALIDACAO } from "./certificados.schemas";

const LIMITE_VALIDACOES_POR_IP = 30;
const MAX_SORTEIOS_CODIGO = 3;

interface FiltrosListagem {
  eventoId?: string;
  participanteId?: string;
  escopoEvento?: Prisma.EventoWhereInput;
}

interface Solicitante {
  id: string;
  perfil: Perfil;
  participanteId: string | null;
}

const COM_INSCRICAO = { inscricao: { select: { eventoId: true, participanteId: true } } } as const;
type CertificadoComInscricao = CertificadoDb & { inscricao: { eventoId: string; participanteId: string } };

// ------------------------------------------------------------
// Certificados
// ------------------------------------------------------------
// Conversão
function paraDominio({ inscricao, ...certificado }: CertificadoComInscricao): Certificado {
  return {
    ...certificado,
    eventoId: inscricao.eventoId,
    participanteId: inscricao.participanteId,
    dataEvento: certificado.dataEvento.toISOString(),
    emitidoEm: certificado.emitidoEm.toISOString(),
  };
}

// Geração
export function gerarCodigoValidacao(): string {
  return Array.from(randomBytes(TAMANHO_CODIGO_VALIDACAO), (byte) => ALFABETO_CODIGO_VALIDACAO[byte % ALFABETO_CODIGO_VALIDACAO.length]).join("");
}

// Formatação
function descreverSolicitante(perfil: Perfil): string {
  if (perfil === "ALUNO") return "pelo próprio aluno";
  if (perfil === "PROFESSOR") return "pelo professor do evento";
  return perfil === "SECRETARIA" ? "pela secretaria" : "pelo administrador";
}

// Listagem
async function listar(filtros: FiltrosListagem) {
  const certificados = await prisma.certificado.findMany({
    where: {
      inscricao: {
        eventoId: filtros.eventoId,
        participanteId: filtros.participanteId,
        ...(filtros.escopoEvento ? { evento: filtros.escopoEvento } : {}),
      },
    },
    include: COM_INSCRICAO,
    orderBy: { emitidoEm: "desc" },
  });
  return certificados.map(paraDominio);
}

// Emissão
async function emitir(inscricaoId: string, solicitante: Solicitante): Promise<{ certificado: Certificado; novo: boolean }> {
  const inscricao = await prisma.inscricao.findUnique({
    where: { id: inscricaoId },
    include: {
      certificado: { include: COM_INSCRICAO },
      participante: { include: COM_CONTA_DO_ALUNO },
      evento: { include: { palestrante: { select: { nome: true } } } },
    },
  });
  if (!inscricao) throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Inscrição não encontrada.");
  if (solicitante.perfil === "ALUNO" && inscricao.participanteId !== solicitante.participanteId) {
    throw AppError.acessoNegado("Você só pode emitir o certificado das suas próprias inscrições.");
  }
  if (solicitante.perfil === "PROFESSOR" && inscricao.evento.criadoPorId !== solicitante.id) {
    throw AppError.naoEncontrado("INSCRICAO_NAO_ENCONTRADA", "Inscrição não encontrada.");
  }

  garantirEventoNaoCancelado(inscricao.evento);

  const referencia = `inscrição ${inscricaoId}, evento ${inscricao.eventoId}, participante ${inscricao.participanteId}`;
  const quem = descreverSolicitante(solicitante.perfil);

  if (inscricao.certificado) {
    await registrarAuditoria(
      solicitante.id,
      "CERTIFICADO_EMITIDO",
      `certificado ${inscricao.certificado.id} (${referencia}): nova via do certificado já emitido, baixada ${quem}`,
    );
    return { certificado: paraDominio(inscricao.certificado), novo: false };
  }

  if (!(await temCertificado(inscricao.participanteId, inscricao.eventoId))) {
    throw AppError.conflito(
      "CERTIFICADO_NAO_LIBERADO",
      inscricao.statusPresenca !== "PRESENTE"
        ? "O certificado só é liberado depois da confirmação de presença no check-in."
        : `O certificado só é liberado depois de atingir ${PERCENTUAL_APROVACAO}% de acertos no questionário do evento.`,
    );
  }

  const participante = participanteParaDominio(inscricao.participante);
  const dadosImpressos = {
    inscricaoId,
    nomeParticipante: participante.nome,
    rgm: participante.rgm,
    tituloEvento: inscricao.evento.titulo,
    temaEvento: inscricao.evento.tema,
    nomePalestrante: inscricao.evento.palestrante.nome,
    dataEvento: inscricao.evento.horario,
    cargaHoraria: inscricao.evento.cargaHoraria,
  };

  for (let sorteio = 1; ; sorteio++) {
    try {
      const certificado = await prisma.certificado.create({
        data: { id: randomUUID(), codigoValidacao: gerarCodigoValidacao(), ...dadosImpressos },
        include: COM_INSCRICAO,
      });
      await registrarAuditoria(solicitante.id, "CERTIFICADO_EMITIDO", `certificado ${certificado.id} (${referencia}): primeira emissão, ${quem}`);
      return { certificado: paraDominio(certificado), novo: true };
    } catch (erro) {
      if (!(erro instanceof Prisma.PrismaClientKnownRequestError) || erro.code !== "P2002") throw erro;
      const existente = await prisma.certificado.findUnique({ where: { inscricaoId }, include: COM_INSCRICAO });
      if (existente) return { certificado: paraDominio(existente), novo: false };
      if (sorteio >= MAX_SORTEIOS_CODIGO) throw erro;
    }
  }
}

// Validação
async function validar(codigoDigitado: string, ip: string): Promise<Certificado> {
  const chave = chaveIp("validacao", ip);
  if (await estaBloqueado(chave)) {
    throw new AppError(429, "MUITAS_TENTATIVAS", "Muitas consultas seguidas. Tente novamente em alguns minutos.");
  }
  await incrementarTentativa(chave, LIMITE_VALIDACOES_POR_IP);

  const codigo = codigoValidacaoSchema.safeParse(codigoDigitado);
  const certificado = codigo.success
    ? await prisma.certificado.findUnique({ where: { codigoValidacao: codigo.data }, include: COM_INSCRICAO })
    : null;
  if (!certificado) throw AppError.naoEncontrado("CERTIFICADO_NAO_ENCONTRADO", "Certificado não encontrado.");
  return paraDominio(certificado);
}

interface FiltrosSituacao {
  escopoEvento?: Prisma.EventoWhereInput;
  eventoId?: string;
  busca?: string;
  page: number;
  pageSize: number;
}

// Conversão
async function situacaoParaGestao(filtros: FiltrosSituacao) {
  const where: Prisma.InscricaoWhereInput = {
    statusPresenca: "PRESENTE",
    eventoId: filtros.eventoId,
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
      include: {
        participante: { select: COM_ALUNO_DA_INSCRICAO },
        evento: { select: { titulo: true, tema: true, horario: true, cargaHoraria: true } },
        certificado: { select: { codigoValidacao: true } },
      },
    }),
  ]);
  const tentativas = inscricoes.length
    ? await prisma.tentativaQuestionario.groupBy({
        by: ["participanteId", "eventoId"],
        where: { OR: inscricoes.map((i) => ({ participanteId: i.participanteId, eventoId: i.eventoId })) },
        _max: { percentual: true },
        _count: { _all: true },
      })
    : [];
  const itens = inscricoes.map((inscricao) => {
    const resultado = tentativas.find((t) => t.participanteId === inscricao.participanteId && t.eventoId === inscricao.eventoId);
    const melhorPercentual = resultado?._max.percentual ?? null;
    return {
      inscricaoId: inscricao.id,
      participanteId: inscricao.participanteId,
      participanteNome: inscricao.participante.usuarios[0]?.nome ?? "",
      participanteRgm: inscricao.participante.rgm,
      participanteAtivo: inscricao.participante.ativo,
      eventoId: inscricao.eventoId,
      eventoTitulo: inscricao.evento.titulo,
      tema: inscricao.evento.tema || inscricao.evento.titulo,
      data: inscricao.evento.horario.toISOString(),
      cargaHoraria: inscricao.evento.cargaHoraria,
      melhorPercentual,
      questionarioAprovado: melhorPercentual !== null && melhorPercentual >= PERCENTUAL_APROVACAO,
      tentativasUsadas: resultado?._count._all ?? 0,
      codigoValidacao: inscricao.certificado?.codigoValidacao ?? null,
    };
  });
  return montarPagina(itens, total, filtros.page, filtros.pageSize);
}

export const certificadosService = { listar, emitir, validar, situacaoParaGestao };
