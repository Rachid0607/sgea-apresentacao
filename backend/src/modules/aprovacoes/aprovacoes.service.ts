import { randomUUID } from "crypto";
import { prisma } from "../../db/prisma";
import { ehEquipe, type Ator } from "../../utils/escopo";

export type TipoItemAprovacao = "EVENTO" | "PALESTRANTE";
export type AcaoAprovacao =
  | "ENVIADO"
  | "APROVADO"
  | "RECUSADO"
  | "REENVIADO"
  | "PROPOSTA_ENVIADA"
  | "PROPOSTA_EDITADA"
  | "PROPOSTA_APROVADA"
  | "PROPOSTA_RECUSADA"
  | "PROPOSTA_REENVIADA"
  | "PROPOSTA_CANCELADA"
  | "TRANSFERIDO"
  | "CANCELADO";

// ------------------------------------------------------------
// Aprovações
// ------------------------------------------------------------
// Registro
export async function registrarHistorico(
  tipo: TipoItemAprovacao,
  itemId: string,
  acao: AcaoAprovacao,
  autorId: string,
  mensagem?: string | null,
) {
  const autor = await prisma.usuario.findUnique({ where: { id: autorId }, select: { nome: true } });
  await prisma.historicoAprovacao.create({
    data: { id: randomUUID(), tipo, itemId, acao, mensagem: mensagem?.trim() || null, autorId, autorNome: autor?.nome ?? null },
  });
}

// Listagem
export async function listarHistorico(tipo: TipoItemAprovacao, itemId: string) {
  const linhas = await prisma.historicoAprovacao.findMany({ where: { tipo, itemId }, orderBy: { criadoEm: "asc" } });
  return linhas.map((linha) => ({
    acao: linha.acao as AcaoAprovacao,
    mensagem: linha.mensagem,
    autorNome: linha.autorNome,
    criadoEm: linha.criadoEm.toISOString(),
  }));
}

// Cálculo
export async function contadores(ator: Ator) {
  if (ehEquipe(ator.perfil)) {
    const [eventos, propostasEvento, palestrantes, propostasPalestrante] = await Promise.all([
      prisma.evento.count({ where: { situacao: "PENDENTE" } }),
      prisma.propostaAlteracao.count({ where: { tipo: "EVENTO", situacao: "PENDENTE" } }),
      prisma.palestrante.count({ where: { situacao: "PENDENTE" } }),
      prisma.propostaAlteracao.count({ where: { tipo: "PALESTRANTE", situacao: "PENDENTE" } }),
    ]);
    return { eventosPendentes: eventos + propostasEvento, palestrantesPendentes: palestrantes + propostasPalestrante };
  }
  if (ator.perfil === "PROFESSOR") {
    const [eventos, propostasEvento, palestrantes, propostasPalestrante] = await Promise.all([
      prisma.evento.findMany({ where: { situacao: "RECUSADO", criadoPorId: ator.id }, select: { id: true } }),
      prisma.propostaAlteracao.findMany({
        where: { tipo: "EVENTO", situacao: "RECUSADO", evento: { criadoPorId: ator.id, canceladoEm: null } },
        select: { eventoId: true },
      }),
      prisma.palestrante.findMany({ where: { situacao: "RECUSADO", criadoPorId: ator.id }, select: { id: true } }),
      prisma.propostaAlteracao.findMany({
        where: { tipo: "PALESTRANTE", situacao: "RECUSADO", palestrante: { criadoPorId: ator.id } },
        select: { palestranteId: true },
      }),
    ]);
    return {
      eventosRecusados: eventos.length + propostasEvento.length,
      palestrantesRecusados: palestrantes.length + propostasPalestrante.length,
      recusas: await identificarRecusas([
        ...eventos.map((e) => ({ tipo: "EVENTO", itemId: e.id, acao: "RECUSADO" })),
        ...propostasEvento.flatMap((p) => (p.eventoId ? [{ tipo: "EVENTO", itemId: p.eventoId, acao: "PROPOSTA_RECUSADA" }] : [])),
        ...palestrantes.map((p) => ({ tipo: "PALESTRANTE", itemId: p.id, acao: "RECUSADO" })),
        ...propostasPalestrante.flatMap((p) =>
          p.palestranteId ? [{ tipo: "PALESTRANTE", itemId: p.palestranteId, acao: "PROPOSTA_RECUSADA" }] : [],
        ),
      ]),
    };
  }
  return {};
}

// Validação
async function identificarRecusas(abertas: { tipo: string; itemId: string; acao: string }[]) {
  if (abertas.length === 0) return [];
  const linhas = await prisma.historicoAprovacao.findMany({
    where: { OR: abertas },
    select: { id: true, tipo: true, itemId: true, acao: true },
    orderBy: { criadoEm: "desc" },
  });
  return abertas.map(
    ({ tipo, itemId, acao }) =>
      linhas.find((l) => l.tipo === tipo && l.itemId === itemId && l.acao === acao)?.id ?? `${tipo}-${acao}-${itemId}`,
  );
}

export const aprovacoesService = { registrarHistorico, listarHistorico, contadores };
