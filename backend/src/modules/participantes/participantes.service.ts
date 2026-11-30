import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { registrarAuditoria } from "../../utils/auditoria";
import { chavesBloqueadasAgora, contaBloqueada } from "../../utils/limiteAcesso";
import type { Participante, SituacaoConta } from "../../types/domain";
import type { ParticipanteUpdateInput } from "./participantes.schemas";

export const COM_CONTA_DO_ALUNO = {
  usuarios: {
    where: { perfil: "ALUNO" },
    select: { id: true, nome: true, emailLogin: true, mfaAtivo: true },
    take: 1,
  },
} satisfies Prisma.ParticipanteInclude;

type ParticipanteComConta = Prisma.ParticipanteGetPayload<{ include: typeof COM_CONTA_DO_ALUNO }>;

// ------------------------------------------------------------
// Participantes
// ------------------------------------------------------------
// Conversão
export function paraDominio({ usuarios, ...participante }: ParticipanteComConta): Participante {
  const conta = usuarios[0];
  return {
    ...participante,
    nome: conta?.nome ?? "",
    email: conta?.emailLogin ?? "",
    criadoEm: participante.criadoEm.toISOString(),
  };
}

// Listagem
async function listar(): Promise<(Participante & SituacaoConta)[]> {
  const [participantes, chavesBloqueadas] = await Promise.all([
    prisma.participante.findMany({ include: COM_CONTA_DO_ALUNO }),
    chavesBloqueadasAgora(),
  ]);

  return participantes
    .map((participante) => {
      const conta = participante.usuarios[0];
      return {
        ...paraDominio(participante),
        usuarioId: conta?.id ?? null,
        mfaAtivo: conta?.mfaAtivo ?? false,
        bloqueado: conta ? contaBloqueada(chavesBloqueadas, conta) : false,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export const LIMITE_BUSCA_ALUNOS = 20;
export const LIMITE_MAXIMO_BUSCA_ALUNOS = 50;

// Listagem
async function listarAlunos(busca?: string, limite = LIMITE_BUSCA_ALUNOS) {
  const termo = busca?.trim();
  const contas = await prisma.usuario.findMany({
    where: {
      perfil: "ALUNO",
      participanteId: { not: null },
      ...(termo
        ? { OR: [{ nome: { contains: termo } }, { emailLogin: { contains: termo } }, { participante: { rgm: { contains: termo } } }] }
        : {}),
    },
    orderBy: { nome: "asc" },
    take: limite,
    select: { id: true, nome: true, emailLogin: true, mfaAtivo: true, participante: true },
  });
  return contas.map(({ participante, ...conta }) => paraDominio({ ...participante!, usuarios: [conta] }));
}

// Validação
async function buscarOuFalhar(id: string) {
  const participante = await prisma.participante.findUnique({ where: { id }, include: COM_CONTA_DO_ALUNO });
  if (!participante) throw AppError.naoEncontrado("PARTICIPANTE_NAO_ENCONTRADO", "Participante não encontrado.");
  return paraDominio(participante);
}

// Tratamento de erro
function relancarComoConflito(erro: unknown): never {
  if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
    throw AppError.conflito("DUPLICIDADE_PARTICIPANTE", "Já existe um participante com este RGM.");
  }
  throw erro;
}

// Cancelamento
async function cancelarInscricoesFuturas(participanteId: string, atorId: string): Promise<number> {
  const futuras = await prisma.inscricao.findMany({
    where: { participanteId, statusPresenca: "PENDENTE", evento: { horario: { gt: new Date() } } },
    select: { id: true, eventoId: true },
  });
  if (futuras.length === 0) return 0;

  await prisma.inscricao.deleteMany({ where: { id: { in: futuras.map((f) => f.id) } } });
  for (const inscricao of futuras) {
    await registrarAuditoria(
      atorId,
      "INSCRICAO_CANCELADA",
      `inscrição ${inscricao.id} (evento ${inscricao.eventoId}, participante ${participanteId}) cancelada pela inativação do aluno`,
    );
  }
  return futuras.length;
}

// Edição
async function atualizar(id: string, dados: ParticipanteUpdateInput, atorId: string) {
  const atual = await buscarOuFalhar(id);

  if (dados.ativo === false && !dados.motivoInativacao?.trim()) {
    throw AppError.validacao("Informe o motivo da inativação.", [
      { campo: "motivoInativacao", mensagem: "O motivo da inativação é obrigatório." },
    ]);
  }

  const { nome, ...dadosDoParticipante } = dados;

  try {
    const participante = await prisma.$transaction(async (tx) => {
      if (nome !== undefined) {
        await tx.usuario.updateMany({ where: { participanteId: id, perfil: "ALUNO" }, data: { nome } });
      }
      return tx.participante.update({
        where: { id },
        data: dados.ativo === true ? { ...dadosDoParticipante, motivoInativacao: null } : dadosDoParticipante,
        include: COM_CONTA_DO_ALUNO,
      });
    });

    const statusMudou = dados.ativo !== undefined && dados.ativo !== atual.ativo;
    if (statusMudou && dados.ativo === false) {
      await prisma.usuario.updateMany({ where: { participanteId: id }, data: { versaoToken: { increment: 1 } } });
      const canceladas = await cancelarInscricoesFuturas(id, atorId);
      await registrarAuditoria(
        atorId,
        "PARTICIPANTE_INATIVADO",
        `participante ${id} (motivo registrado no cadastro; ${canceladas} inscrição(ões) em eventos futuros cancelada(s))`,
      );
    } else if (statusMudou && dados.ativo === true) {
      await registrarAuditoria(atorId, "PARTICIPANTE_REATIVADO", `participante ${id}`);
    }

    const camposAlterados = (["nome", "rgm", "motivoInativacao"] as const).filter(
      (campo) => dados[campo] !== undefined && dados[campo] !== atual[campo] && !(campo === "motivoInativacao" && statusMudou),
    );
    if (camposAlterados.length > 0 || !statusMudou) {
      await registrarAuditoria(
        atorId,
        "PARTICIPANTE_ATUALIZADO",
        `participante ${id} (campos: ${camposAlterados.length > 0 ? camposAlterados.join(", ") : "nenhum alterado"})`,
      );
    }

    return paraDominio(participante);
  } catch (erro) {
    relancarComoConflito(erro);
  }
}

// Exclusão
async function remover(id: string, atorId: string) {
  const participante = await buscarOuFalhar(id);

  if (participante.ativo !== false) {
    throw AppError.conflito(
      "PARTICIPANTE_ATIVO",
      "Só é possível remover um aluno depois de inativá-lo.",
    );
  }

  const usuario = await prisma.usuario.findFirst({ where: { participanteId: id } });
  if (usuario && usuario.perfil !== "ALUNO") {
    throw AppError.conflito("USUARIO_PROTEGIDO", "Administrador e secretaria não podem ser removidos.");
  }

  const certificados = await prisma.certificado.count({ where: { inscricao: { participanteId: id } } });
  if (certificados > 0) {
    throw AppError.conflito(
      "PARTICIPANTE_COM_CERTIFICADO",
      "Não é possível remover: o aluno tem certificado emitido, que precisa continuar válido para consulta.",
    );
  }

  const [tentativas, feedbacks, inscricoes] = await prisma.$transaction([
    prisma.tentativaQuestionario.deleteMany({ where: { participanteId: id } }),
    prisma.feedback.deleteMany({ where: { participanteId: id } }),
    prisma.inscricao.deleteMany({ where: { participanteId: id } }),
    ...(usuario ? [prisma.usuario.delete({ where: { id: usuario.id } })] : []),
    prisma.participante.delete({ where: { id } }),
  ]);

  await registrarAuditoria(
    atorId,
    "PARTICIPANTE_REMOVIDO",
    `participante ${id} (removidos junto: ${inscricoes.count} inscrições, ${feedbacks.count} feedbacks, ` +
      `${tentativas.count} tentativas de questionário${usuario ? ", 1 conta de acesso" : ""})`,
  );
}

export const participantesService = { listar, listarAlunos, buscarOuFalhar, atualizar, remover };
