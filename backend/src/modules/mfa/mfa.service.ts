import { randomInt, randomUUID } from "crypto";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { criptografar, descriptografar, indiceBusca } from "../../utils/criptografia";
import { conferirSenha } from "../../utils/password";
import { registrarAuditoria } from "../../utils/auditoria";
import { chaveConta, estaBloqueado, incrementarTentativa, limparTentativas } from "../../utils/limiteAcesso";
import { COM_RGM, emitirSessao } from "../auth/auth.service";
import type { DesativarMfaInput, VerificarMfaInput } from "./mfa.schemas";

const EMISSOR = "SGEA";
const DIGITOS = 6;
const PERIODO_S = 30;
const TOLERANCIA_S = 30;
const QTD_CODIGOS_RECUPERACAO = 8;
const ALFABETO_RECUPERACAO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const MFA_ZERADO = { mfaAtivo: false, mfaSegredoCifrado: null, mfaUltimoPasso: null, mfaAtivadoEm: null };

type ResultadoCodigo = "ok" | "invalido" | "reusado";

// ------------------------------------------------------------
// Verificação em duas etapas
// ------------------------------------------------------------
// Conversão
function chaveMfa(usuarioId: string): string {
  return chaveConta("mfa", usuarioId);
}

// Tratamento de erro
function erroCodigoInvalido(): AppError {
  return new AppError(422, "CODIGO_MFA_INVALIDO", "Código inválido.");
}

// Formatação
function descreverFalha(resultado: ResultadoCodigo): string {
  return resultado === "reusado" ? "código já utilizado" : "código incorreto";
}

// Geração
function gerarCodigoRecuperacao(): string {
  let codigo = "";
  for (let i = 0; i < 10; i++) codigo += ALFABETO_RECUPERACAO[randomInt(ALFABETO_RECUPERACAO.length)];
  return `${codigo.slice(0, 5)}-${codigo.slice(5)}`;
}

// Conversão
function hashCodigoRecuperacao(codigo: string): string {
  return indiceBusca(`mfa-recuperacao:${codigo.replace(/[^a-z0-9]/gi, "").toUpperCase()}`);
}

// Validação
async function garantirNaoBloqueado(usuarioId: string, contexto: string) {
  if (await estaBloqueado(chaveMfa(usuarioId))) {
    await registrarAuditoria(usuarioId, "MFA_BLOQUEADO", `${contexto}: bloqueado temporariamente (limite de tentativas)`);
    throw new AppError(429, "MUITAS_TENTATIVAS", "Muitas tentativas. Tente novamente em alguns minutos.");
  }
}

// Registro
async function registrarFalha(usuarioId: string, contexto: string, motivo: string) {
  await registrarAuditoria(usuarioId, "MFA_FALHA", `${contexto}: ${motivo}`);
  await incrementarTentativa(chaveMfa(usuarioId));
  if (await estaBloqueado(chaveMfa(usuarioId))) {
    await registrarAuditoria(usuarioId, "MFA_BLOQUEADO", `${contexto}: limite de tentativas atingido`);
  }
}

// Validação
async function conferirCodigoTotp(
  usuario: { id: string; mfaSegredoCifrado: string | null; mfaUltimoPasso: number | null },
  codigo: string,
): Promise<ResultadoCodigo> {
  if (!usuario.mfaSegredoCifrado) return "invalido";

  let resultado;
  try {
    resultado = await verify({
      secret: descriptografar(usuario.mfaSegredoCifrado),
      token: codigo,
      digits: DIGITOS,
      period: PERIODO_S,
      epochTolerance: TOLERANCIA_S,
    });
  } catch {
    return "invalido";
  }
  if (!resultado.valid || !("timeStep" in resultado)) return "invalido";
  const passo = resultado.timeStep;
  if (usuario.mfaUltimoPasso !== null && passo <= usuario.mfaUltimoPasso) return "reusado";

  const { count } = await prisma.usuario.updateMany({
    where: { id: usuario.id, OR: [{ mfaUltimoPasso: null }, { mfaUltimoPasso: { lt: passo } }] },
    data: { mfaUltimoPasso: passo },
  });
  return count === 1 ? "ok" : "reusado";
}

// Execução
async function iniciarConfiguracao(usuarioId: string) {
  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario) throw AppError.naoAutenticado();
  if (usuario.mfaAtivo) throw AppError.conflito("MFA_JA_ATIVO", "A autenticação em dois fatores já está ativa.");

  let segredo: string;
  if (usuario.mfaSegredoCifrado) {
    segredo = descriptografar(usuario.mfaSegredoCifrado);
  } else {
    const novo = generateSecret();
    const { count } = await prisma.usuario.updateMany({
      where: { id: usuarioId, mfaAtivo: false, mfaSegredoCifrado: null },
      data: { mfaSegredoCifrado: criptografar(novo), mfaUltimoPasso: null },
    });
    if (count === 1) {
      segredo = novo;
    } else {
      const atual = await prisma.usuario.findUnique({ where: { id: usuarioId } });
      if (!atual?.mfaSegredoCifrado || atual.mfaAtivo) {
        throw AppError.conflito("MFA_JA_ATIVO", "A autenticação em dois fatores já está ativa.");
      }
      segredo = descriptografar(atual.mfaSegredoCifrado);
    }
  }

  const uri = generateURI({
    issuer: EMISSOR,
    label: usuario.emailLogin,
    secret: segredo,
    digits: DIGITOS,
    period: PERIODO_S,
  });
  const qrCode = await QRCode.toDataURL(uri, { errorCorrectionLevel: "M", margin: 1, width: 240 });

  return { qrCode, segredo };
}

// Confirmação
async function confirmarConfiguracao(usuarioId: string, codigo: string) {
  await garantirNaoBloqueado(usuarioId, "configuração");

  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario) throw AppError.naoAutenticado();
  if (usuario.mfaAtivo) throw AppError.conflito("MFA_JA_ATIVO", "A autenticação em dois fatores já está ativa.");
  if (!usuario.mfaSegredoCifrado) throw AppError.conflito("MFA_NAO_INICIADO", "Gere o QR code antes de confirmar.");

  const resultado = await conferirCodigoTotp(usuario, codigo);
  if (resultado !== "ok") {
    await registrarFalha(usuarioId, "configuração", descreverFalha(resultado));
    throw erroCodigoInvalido();
  }
  await limparTentativas(chaveMfa(usuarioId));

  const codigosRecuperacao = Array.from({ length: QTD_CODIGOS_RECUPERACAO }, gerarCodigoRecuperacao);
  await prisma.$transaction([
    prisma.codigoRecuperacaoMfa.deleteMany({ where: { usuarioId } }),
    prisma.codigoRecuperacaoMfa.createMany({
      data: codigosRecuperacao.map((c) => ({ id: randomUUID(), usuarioId, codigoHash: hashCodigoRecuperacao(c) })),
    }),
    prisma.usuario.update({ where: { id: usuarioId }, data: { mfaAtivo: true, mfaAtivadoEm: new Date() } }),
  ]);
  await registrarAuditoria(
    usuarioId,
    "MFA_ATIVADO",
    `aplicativo autenticador configurado; ${QTD_CODIGOS_RECUPERACAO} códigos de recuperação gerados`,
  );

  return { codigosRecuperacao };
}

// Validação
async function verificarLogin(usuarioId: string, dados: VerificarMfaInput) {
  await garantirNaoBloqueado(usuarioId, "login");

  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId }, include: { participante: { select: COM_RGM } } });
  if (!usuario || !usuario.mfaAtivo) throw AppError.naoAutenticado("Sessão inválida. Faça login novamente.");

  let codigosRecuperacaoRestantes: number | undefined;
  if (dados.codigoRecuperacao) {
    const { count } = await prisma.codigoRecuperacaoMfa.updateMany({
      where: { usuarioId, codigoHash: hashCodigoRecuperacao(dados.codigoRecuperacao), usadoEm: null },
      data: { usadoEm: new Date() },
    });
    if (count !== 1) {
      await registrarFalha(usuarioId, "login", "código de recuperação inválido ou já utilizado");
      throw erroCodigoInvalido();
    }
    codigosRecuperacaoRestantes = await prisma.codigoRecuperacaoMfa.count({ where: { usuarioId, usadoEm: null } });
    await registrarAuditoria(usuarioId, "CODIGO_RECUPERACAO_USADO", `restam ${codigosRecuperacaoRestantes} código(s)`);
  } else {
    const resultado = await conferirCodigoTotp(usuario, dados.codigo ?? "");
    if (resultado !== "ok") {
      await registrarFalha(usuarioId, "login", descreverFalha(resultado));
      throw erroCodigoInvalido();
    }
  }

  await limparTentativas(chaveMfa(usuarioId));
  await registrarAuditoria(
    usuarioId,
    "MFA_VERIFICADO",
    dados.codigoRecuperacao ? "login: código de recuperação" : "login: aplicativo autenticador",
  );
  await registrarAuditoria(usuarioId, "LOGIN_SUCESSO");

  return { ...emitirSessao(usuario), codigosRecuperacaoRestantes };
}

// Inativação
async function desativar(usuarioId: string, dados: DesativarMfaInput) {
  await garantirNaoBloqueado(usuarioId, "desativação");

  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario) throw AppError.naoAutenticado();
  if (!usuario.mfaAtivo) throw AppError.conflito("MFA_INATIVO", "A autenticação em dois fatores não está ativa.");

  const senhaOk = await conferirSenha(dados.senha, usuario.senhaHash);
  const resultado: ResultadoCodigo = senhaOk ? await conferirCodigoTotp(usuario, dados.codigo) : "invalido";
  if (!senhaOk || resultado !== "ok") {
    await registrarFalha(usuarioId, "desativação", senhaOk ? descreverFalha(resultado) : "senha incorreta");
    throw new AppError(422, "CREDENCIAIS_MFA_INVALIDAS", "Senha ou código incorretos.");
  }
  await limparTentativas(chaveMfa(usuarioId));

  const [, atualizado] = await prisma.$transaction([
    prisma.codigoRecuperacaoMfa.deleteMany({ where: { usuarioId } }),
    prisma.usuario.update({
      where: { id: usuarioId },
      data: { ...MFA_ZERADO, versaoToken: { increment: 1 } },
      include: { participante: { select: COM_RGM } },
    }),
  ]);
  await registrarAuditoria(usuarioId, "MFA_DESATIVADO", "desativado pelo próprio titular; outras sessões encerradas");

  return emitirSessao(atualizado);
}

// Validação
async function conferirSegundoFator(
  usuario: { id: string; mfaSegredoCifrado: string | null; mfaUltimoPasso: number | null },
  dados: { codigo?: string; codigoRecuperacao?: string },
): Promise<{ ok: true; usouRecuperacao: boolean } | { ok: false; motivo: string }> {
  if (dados.codigoRecuperacao) {
    const { count } = await prisma.codigoRecuperacaoMfa.updateMany({
      where: { usuarioId: usuario.id, codigoHash: hashCodigoRecuperacao(dados.codigoRecuperacao), usadoEm: null },
      data: { usadoEm: new Date() },
    });
    if (count !== 1) return { ok: false, motivo: "código de recuperação inválido ou já utilizado" };
    const restantes = await prisma.codigoRecuperacaoMfa.count({ where: { usuarioId: usuario.id, usadoEm: null } });
    await registrarAuditoria(usuario.id, "CODIGO_RECUPERACAO_USADO", `restam ${restantes} código(s)`);
    return { ok: true, usouRecuperacao: true };
  }
  const resultado = await conferirCodigoTotp(usuario, dados.codigo ?? "");
  return resultado === "ok" ? { ok: true, usouRecuperacao: false } : { ok: false, motivo: descreverFalha(resultado) };
}

// Edição
async function resetar(alvoId: string, atorId: string | null, origem: string) {
  const usuario = await prisma.usuario.findUnique({ where: { id: alvoId }, select: { id: true } });
  if (!usuario) throw AppError.naoEncontrado("USUARIO_NAO_ENCONTRADO", "Usuário não encontrado.");

  await prisma.$transaction([
    prisma.codigoRecuperacaoMfa.deleteMany({ where: { usuarioId: alvoId } }),
    prisma.usuario.update({ where: { id: alvoId }, data: { ...MFA_ZERADO, versaoToken: { increment: 1 } } }),
  ]);
  await limparTentativas(chaveMfa(alvoId));
  await registrarAuditoria(atorId, "MFA_RESETADO", `usuário ${alvoId} (${origem})`);
}

export const mfaService = {
  chaveMfa,
  iniciarConfiguracao,
  confirmarConfiguracao,
  verificarLogin,
  desativar,
  conferirSegundoFator,
  resetar,
};
