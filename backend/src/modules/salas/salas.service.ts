import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { camposInformados, registrarAuditoria } from "../../utils/auditoria";
import { compararSalas } from "../../utils/salas";
import type { SalaInput, SalaUpdateInput } from "./salas.schemas";

// ------------------------------------------------------------
// Salas
// ------------------------------------------------------------
// Listagem
async function listar() {
  const salas = await prisma.sala.findMany();
  return salas.sort(compararSalas);
}

// Validação
async function buscarOuFalhar(id: string) {
  const sala = await prisma.sala.findUnique({ where: { id } });
  if (!sala) throw AppError.naoEncontrado("SALA_NAO_ENCONTRADA", "Sala não encontrada.");
  return sala;
}

// Tratamento de erro
function erroSalaDuplicada(codigo: string): AppError {
  return AppError.conflito("SALA_DUPLICADA", `Já existe uma sala ${codigo}.`);
}

// Verificação
async function garantirCodigoLivre(codigo: string, ignorarId?: string) {
  const existente = await prisma.sala.findUnique({ where: { nome: codigo }, select: { id: true } });
  if (existente && existente.id !== ignorarId) throw erroSalaDuplicada(codigo);
}

// Gravação
async function gravar<T>(codigo: string | undefined, operacao: () => Promise<T>): Promise<T> {
  try {
    return await operacao();
  } catch (erro) {
    if (codigo && erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") throw erroSalaDuplicada(codigo);
    throw erro;
  }
}

// Criação
async function criar(dados: SalaInput, atorId: string) {
  await garantirCodigoLivre(dados.nome);
  const sala = await gravar(dados.nome, () => prisma.sala.create({ data: { id: randomUUID(), ...dados } }));
  await registrarAuditoria(atorId, "SALA_CRIADA", `sala ${sala.id}`);
  return sala;
}

// Edição
async function atualizar(id: string, dados: SalaUpdateInput, atorId: string) {
  await buscarOuFalhar(id);
  if (dados.nome) await garantirCodigoLivre(dados.nome, id);
  const sala = await gravar(dados.nome, () => prisma.sala.update({ where: { id }, data: dados }));
  await registrarAuditoria(atorId, "SALA_ATUALIZADA", `sala ${id} (campos: ${camposInformados(dados)})`);
  return sala;
}
// Exclusão
async function remover(id: string, atorId: string) {
  await buscarOuFalhar(id);
  const temEventoVinculado =
    (await prisma.evento.count({ where: { salaId: id } })) > 0 ||
    (await prisma.propostaAlteracao.count({ where: { novaSalaId: id, situacao: { in: ["PENDENTE", "RECUSADO"] } } })) > 0;
  if (temEventoVinculado) {
    throw AppError.conflito("CONFLITO_DEPENDENCIA", "Não é possível remover: existem eventos vinculados a esta sala.");
  }
  try {
    await prisma.sala.delete({ where: { id } });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2003") {
      throw AppError.conflito("CONFLITO_DEPENDENCIA", "Não é possível remover: existem eventos vinculados a esta sala.");
    }
    throw erro;
  }
  await registrarAuditoria(atorId, "SALA_REMOVIDA", `sala ${id}`);
}

export const salasService = { listar, buscarOuFalhar, criar, atualizar, remover };
