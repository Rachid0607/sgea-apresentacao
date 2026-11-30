import { randomUUID } from "crypto";
import { prisma } from "../db/prisma";

export type AcaoAuditoria =
  | "LOGIN_SUCESSO"
  | "LOGIN_FALHA"
  | "CADASTRO_INICIADO"
  | "CADASTRO_CODIGO_REENVIADO"
  | "CADASTRO_CONCLUIDO"
  | "CONSENTIMENTO_LGPD_ACEITO"
  | "RECUPERACAO_SENHA_SOLICITADA"
  | "RECUPERACAO_SENHA_FALHA"
  | "SENHA_REDEFINIDA"
  | "SENHA_ALTERADA"
  | "SENHA_ALTERACAO_FALHA"
  | "EMAIL_ENVIADO"
  | "EMAIL_FALHA"
  | "ACESSO_NEGADO"
  | "BLOQUEIO_LOGIN_REMOVIDO"
  | "SALA_CRIADA"
  | "SALA_ATUALIZADA"
  | "SALA_REMOVIDA"
  | "PALESTRANTE_CRIADO"
  | "PALESTRANTE_ATUALIZADO"
  | "PALESTRANTE_REMOVIDO"
  | "EVENTO_CRIADO"
  | "EVENTO_ATUALIZADO"
  | "EVENTO_REMOVIDO"
  | "EVENTO_CANCELADO"
  | "EVENTO_ENVIADO_PARA_APROVACAO"
  | "EVENTO_APROVADO"
  | "EVENTO_RECUSADO"
  | "EVENTO_REENVIADO"
  | "PALESTRANTE_ENVIADO_PARA_APROVACAO"
  | "PALESTRANTE_APROVADO"
  | "PALESTRANTE_RECUSADO"
  | "PALESTRANTE_REENVIADO"
  | "EVENTO_PROPOSTA_ENVIADA"
  | "EVENTO_PROPOSTA_EDITADA"
  | "EVENTO_PROPOSTA_APROVADA"
  | "EVENTO_PROPOSTA_RECUSADA"
  | "EVENTO_PROPOSTA_REENVIADA"
  | "EVENTO_PROPOSTA_CANCELADA"
  | "PALESTRANTE_PROPOSTA_ENVIADA"
  | "PALESTRANTE_PROPOSTA_EDITADA"
  | "PALESTRANTE_PROPOSTA_APROVADA"
  | "PALESTRANTE_PROPOSTA_RECUSADA"
  | "PALESTRANTE_PROPOSTA_REENVIADA"
  | "PALESTRANTE_PROPOSTA_CANCELADA"
  | "EVENTO_TRANSFERIDO"
  | "PROFESSOR_CRIADO"
  | "PROFESSOR_CODIGO_REENVIADO"
  | "PROFESSOR_CONVITE_REENVIADO"
  | "PROFESSOR_INATIVADO"
  | "PROFESSOR_REATIVADO"
  | "SECRETARIA_CRIADA"
  | "SECRETARIA_CONVITE_REENVIADO"
  | "SECRETARIA_INATIVADA"
  | "SECRETARIA_REATIVADA"
  | "CONTA_EQUIPE_EXCLUIDA"
  | "CONTA_EQUIPE_PRESERVADA"
  | "PRIMEIRO_ACESSO_CONCLUIDO"
  | "PRIMEIRO_ACESSO_FALHA"
  | "PARTICIPANTE_ATUALIZADO"
  | "PARTICIPANTE_INATIVADO"
  | "PARTICIPANTE_REATIVADO"
  | "PARTICIPANTE_REMOVIDO"
  | "INSCRICAO_CRIADA"
  | "INSCRICAO_ATUALIZADA"
  | "INSCRICAO_REMOVIDA"
  | "INSCRICAO_CANCELADA"
  | "PRESENCA_CONFIRMADA"
  | "PRESENCA_MARCADA_AUSENTE"
  | "CHECKIN_SOLICITADO"
  | "CHECKIN_APROVADO"
  | "CHECKIN_RECUSADO"
  | "CHECKIN_REVERTIDO"
  | "CHECKIN_APROVADO_TODOS"
  | "CHECKIN_EXPIRADO"
  | "QUESTIONARIO_RESPONDIDO"
  | "CERTIFICADO_EMITIDO"
  | "FEEDBACK_CRIADO"
  | "FEEDBACK_EXCLUIDO"
  | "SENHA_HASH_ATUALIZADO"
  | "CONVERSAO_DADOS_PESSOAIS"
  | "TERMOS_REACEITOS"
  | "DADOS_EXPORTADOS"
  | "CONTA_ANONIMIZADA"
  | "SOLICITACAO_TITULAR_CRIADA"
  | "SOLICITACAO_TITULAR_ATENDIDA"
  | "RETENCAO_EXECUTADA"
  | "MFA_ATIVADO"
  | "MFA_DESATIVADO"
  | "MFA_VERIFICADO"
  | "MFA_FALHA"
  | "MFA_BLOQUEADO"
  | "MFA_RESETADO"
  | "CODIGO_RECUPERACAO_USADO"
  | "CARGA_DEMONSTRACAO";

// ------------------------------------------------------------
// Auditoria
// ------------------------------------------------------------
// Registro
export async function registrarAuditoria(
  usuarioId: string | null,
  acao: AcaoAuditoria,
  detalhe?: string,
  criadoEm?: Date,
): Promise<void> {
  try {
    const ator = usuarioId ? await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { nome: true } }) : null;
    await prisma.logAuditoria.create({
      data: { id: randomUUID(), usuarioId, atorNome: ator?.nome ?? null, acao, detalhe, criadoEm },
    });
  } catch (erro) {
    const codigo = erro instanceof Error ? ((erro as { code?: string }).code ?? erro.name) : "erro desconhecido";
    console.error(`[auditoria] falha ao registrar log ${acao}: ${codigo}`);
  }
}

// Conversão
export function camposInformados(dados: object): string {
  const campos = Object.entries(dados)
    .filter(([, valor]) => valor !== undefined)
    .map(([campo]) => campo);
  return campos.length > 0 ? campos.join(", ") : "nenhum";
}
