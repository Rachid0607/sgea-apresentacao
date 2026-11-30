import { aguardaConvite } from "../professores/professores.service";
import { randomInt, randomUUID } from "crypto";
import { Prisma, type Usuario as UsuarioDb } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { conferirSenha, CUSTO_HASH, custoDoHash, gerarHashSenha, precisaRefazerHash } from "../../utils/password";
import { assinarToken, assinarTokenEtapa } from "../../utils/jwt";
import { usuarioParaDTO } from "../../utils/dto";
import { normalizarEmail } from "../../utils/validacao";
import { registrarAuditoria } from "../../utils/auditoria";
import {
  chaveConta,
  chaveIp,
  estaBloqueado,
  idDoEmail,
  incrementarTentativa,
  limparTentativas,
  MAX_TENTATIVAS_POR_IP,
} from "../../utils/limiteAcesso";
import { env } from "../../config/env";
import { VERSAO_TERMOS_ATUAL } from "../../config/termos";
import { emailService, observacaoDoEnvio } from "../email/email.service";
import type { Usuario } from "../../types/domain";
import type {
  ConfirmarCadastroInput,
  ConfirmarRecuperacaoInput,
  LoginInput,
  ReenviarCodigoCadastroInput,
  RegistroInput,
  SolicitarRecuperacaoInput,
} from "./auth.schemas";

const CODIGO_VALIDADE_MS = 15 * 60 * 1000;
const MAX_TENTATIVAS_CODIGO = 5;
const VALIDADE_TOKEN_MFA_PENDENTE_S = 5 * 60;

export const COM_RGM = { rgm: true, ativo: true } as const;
export type UsuarioComParticipante = UsuarioDb & { participante: { rgm: string; ativo: boolean } | null };

// ------------------------------------------------------------
// Autenticação
// ------------------------------------------------------------
// Conversão
export function usuarioParaDominio(usuario: UsuarioComParticipante): Usuario {
  const { mfaSegredoCifrado, participante, ...semSegredo } = usuario;
  void mfaSegredoCifrado;
  return {
    ...semSegredo,
    rgm: participante?.rgm ?? null,
    consentimentoLgpdEm: usuario.consentimentoLgpdEm ? usuario.consentimentoLgpdEm.toISOString() : null,
    versaoTermosAceitos: usuario.versaoTermosAceitos,
    criadoEm: usuario.criadoEm.toISOString(),
  };
}

const CADASTRO_VALIDADE_MS = 15 * 60 * 1000;
const INTERVALO_REENVIO_MS = 60 * 1000;

// Tratamento de erro
function erroBloqueado(): AppError {
  return new AppError(429, "MUITAS_TENTATIVAS", "Muitas tentativas. Tente novamente em alguns minutos.");
}

// Tratamento de erro
function erroCodigoExpirado(): AppError {
  return new AppError(422, "CODIGO_EXPIRADO", "O código expirou. Preencha o cadastro novamente.");
}

// Validação
async function conferirEmailERgmLivres(emailLogin: string, rgm: string, cliente: Prisma.TransactionClient = prisma) {
  if (await cliente.usuario.findUnique({ where: { emailLogin }, select: { id: true } })) {
    throw AppError.conflito("EMAIL_DUPLICADO", "Já existe uma conta com este e-mail.");
  }
  if (await cliente.participante.findUnique({ where: { rgm }, select: { id: true } })) {
    throw AppError.conflito("RGM_DUPLICADO", "Já existe um cadastro com este RGM.");
  }
}

// Conversão
function chavesDeEnvio(emailLogin: string, ip: string) {
  return { conta: chaveConta("cadastro", idDoEmail(emailLogin)), ip: chaveIp("cadastro", ip) };
}

// Recusa
async function recusarSeLimiteDeEnvios(chaves: { conta: string; ip: string }) {
  if ((await estaBloqueado(chaves.conta)) || (await estaBloqueado(chaves.ip))) {
    throw new AppError(429, "MUITAS_TENTATIVAS", "Limite de envios de código atingido. Tente novamente em 15 minutos.");
  }
}

// Cálculo
async function contarEnvio(chaves: { conta: string; ip: string }) {
  await incrementarTentativa(chaves.conta);
  await incrementarTentativa(chaves.ip, MAX_TENTATIVAS_POR_IP);
}

// Exclusão
async function apagarCadastrosExpirados(): Promise<number> {
  const { count } = await prisma.cadastroPendente.deleteMany({ where: { expiraEm: { lte: new Date() } } });
  return count;
}

// Exclusão
async function apagarCadastrosExpiradosSemFalhar() {
  try {
    await apagarCadastrosExpirados();
  } catch (erro) {
    const codigo = erro instanceof Error ? ((erro as { code?: string }).code ?? erro.name) : "erro desconhecido";
    console.error(`[cadastro] falha ao apagar cadastros pendentes expirados: ${codigo}`);
  }
}

// Envio
async function enviarCodigoDoCadastro(pendenteId: string, destinatario: string, codigo: string) {
  let motivoFalha: string;
  try {
    const resultado = await emailService.enviarCodigoCadastro(destinatario, codigo);
    if (resultado !== "simulado" || !env.isProduction) {
      await registrarAuditoria(
        null,
        "EMAIL_ENVIADO",
        `código de confirmação do cadastro ${pendenteId}${observacaoDoEnvio(resultado)}`,
      );
      return;
    }
    motivoFalha = "SendGrid não configurado";
  } catch {
    motivoFalha = "falha no envio";
  }

  console.error(`[cadastro] o código de confirmação do e-mail não foi enviado (${motivoFalha})`);
  await registrarAuditoria(null, "EMAIL_FALHA", `código de confirmação do cadastro ${pendenteId}: ${motivoFalha}`);
  if (env.isProduction) {
    throw new AppError(
      503,
      "EMAIL_INDISPONIVEL",
      "Não foi possível enviar o código agora. Aguarde um minuto e clique em \"Reenviar código\".",
    );
  }
}

// Auxiliar
function respostaDoEnvio(emailLogin: string, expiraEm: Date, codigo: string) {
  return {
    emailInstitucional: emailLogin,
    expiraEm: expiraEm.toISOString(),
    ...(env.isProduction ? {} : { codigoDemo: codigo }),
  };
}

// Execução
async function iniciarCadastro(dados: RegistroInput, ip: string) {
  const emailLogin = normalizarEmail(dados.emailInstitucional);
  const chaves = chavesDeEnvio(emailLogin, ip);
  await recusarSeLimiteDeEnvios(chaves);
  await conferirEmailERgmLivres(emailLogin, dados.rgm);

  const agora = new Date();
  await prisma.cadastroPendente.deleteMany({
    where: { OR: [{ expiraEm: { lte: agora } }, { emailLogin }, { rgm: dados.rgm }] },
  });

  await contarEnvio(chaves);
  const codigo = gerarCodigoNumerico();
  const expiraEm = new Date(agora.getTime() + CADASTRO_VALIDADE_MS);
  let pendente;
  try {
    pendente = await prisma.cadastroPendente.create({
      data: {
        id: randomUUID(),
        nome: dados.nomeCompleto,
        emailLogin,
        rgm: dados.rgm,
        senhaHash: await gerarHashSenha(dados.senha),
        codigoHash: await gerarHashSenha(codigo),
        ultimoEnvioEm: agora,
        aceiteEm: agora,
        versaoTermos: VERSAO_TERMOS_ATUAL,
        expiraEm,
      },
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
      throw AppError.conflito("CADASTRO_EM_ANDAMENTO", "Já existe um cadastro em andamento com este e-mail. Tente novamente.");
    }
    throw erro;
  }

  await registrarAuditoria(null, "CADASTRO_INICIADO", `cadastro pendente ${pendente.id}: código enviado, validade de 15 minutos`);
  await enviarCodigoDoCadastro(pendente.id, emailLogin, codigo);
  return respostaDoEnvio(emailLogin, expiraEm, codigo);
}

// Consulta
async function buscarPendenteValido(emailLogin: string) {
  const pendente = await prisma.cadastroPendente.findUnique({ where: { emailLogin } });
  if (!pendente) throw erroCodigoExpirado();
  if (pendente.expiraEm <= new Date()) {
    await prisma.cadastroPendente.deleteMany({ where: { id: pendente.id } });
    throw erroCodigoExpirado();
  }
  return pendente;
}

// Confirmação
async function confirmarCadastro(dados: ConfirmarCadastroInput) {
  const emailLogin = normalizarEmail(dados.emailInstitucional);
  const pendente = await buscarPendenteValido(emailLogin);

  const mensagemCodigoEsgotado = `Você errou o código ${MAX_TENTATIVAS_CODIGO} vezes. Clique em "Reenviar código" para receber outro.`;
  if (pendente.tentativas >= MAX_TENTATIVAS_CODIGO) {
    throw new AppError(422, "CODIGO_INVALIDO", mensagemCodigoEsgotado);
  }
  if (!(await conferirSenha(dados.codigo, pendente.codigoHash))) {
    const tentativas = pendente.tentativas + 1;
    await prisma.cadastroPendente.update({ where: { id: pendente.id }, data: { tentativas } });
    throw new AppError(422, "CODIGO_INVALIDO", tentativas >= MAX_TENTATIVAS_CODIGO ? mensagemCodigoEsgotado : "Código inválido.");
  }

  let usuario: UsuarioComParticipante;
  try {
    usuario = await prisma.$transaction(async (tx) => {
      await conferirEmailERgmLivres(pendente.emailLogin, pendente.rgm, tx);
      const participanteId = randomUUID();
      await tx.participante.create({ data: { id: participanteId, rgm: pendente.rgm } });
      const criado = await tx.usuario.create({
        data: {
          id: randomUUID(),
          nome: pendente.nome,
          emailLogin: pendente.emailLogin,
          senhaHash: pendente.senhaHash,
          perfil: "ALUNO",
          participanteId,
          consentimentoLgpdEm: pendente.aceiteEm,
          versaoTermosAceitos: pendente.versaoTermos,
        },
        include: { participante: { select: COM_RGM } },
      });
      await tx.cadastroPendente.delete({ where: { id: pendente.id } });
      return criado;
    });
  } catch (erro) {
    if (erro instanceof AppError) {
      await prisma.cadastroPendente.deleteMany({ where: { id: pendente.id } });
      throw erro;
    }
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
      await prisma.cadastroPendente.deleteMany({ where: { id: pendente.id } });
      throw AppError.conflito("EMAIL_DUPLICADO", "Já existe uma conta com este e-mail ou RGM.");
    }
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2025") throw erroCodigoExpirado();
    throw erro;
  }

  await limparTentativas(chaveConta("cadastro", idDoEmail(emailLogin)));
  await registrarAuditoria(usuario.id, "CADASTRO_CONCLUIDO", `conta ${usuario.id} criada após a confirmação do e-mail (cadastro pendente ${pendente.id})`);
  await registrarAuditoria(
    usuario.id,
    "CONSENTIMENTO_LGPD_ACEITO",
    `termos de uso e política de privacidade (versão ${pendente.versaoTermos}) aceitos em ${pendente.aceiteEm.toISOString()}`,
    pendente.aceiteEm,
  );

  return usuarioParaDTO(usuarioParaDominio(usuario));
}

// Reenvio
async function reenviarCodigoCadastro(dados: ReenviarCodigoCadastroInput, ip: string) {
  const emailLogin = normalizarEmail(dados.emailInstitucional);
  const chaves = chavesDeEnvio(emailLogin, ip);
  await recusarSeLimiteDeEnvios(chaves);
  const pendente = await buscarPendenteValido(emailLogin);

  const desdeUltimoEnvio = Date.now() - pendente.ultimoEnvioEm.getTime();
  if (desdeUltimoEnvio < INTERVALO_REENVIO_MS) {
    const segundos = Math.ceil((INTERVALO_REENVIO_MS - desdeUltimoEnvio) / 1000);
    throw new AppError(429, "AGUARDE_REENVIO", `Aguarde ${segundos} segundos para pedir um novo código.`);
  }

  await contarEnvio(chaves);
  const codigo = gerarCodigoNumerico();
  const agora = new Date();
  const expiraEm = new Date(agora.getTime() + CADASTRO_VALIDADE_MS);
  const atualizado = await prisma.cadastroPendente.update({
    where: { id: pendente.id },
    data: { codigoHash: await gerarHashSenha(codigo), tentativas: 0, envios: { increment: 1 }, ultimoEnvioEm: agora, expiraEm },
  });

  await registrarAuditoria(
    null,
    "CADASTRO_CODIGO_REENVIADO",
    `cadastro pendente ${pendente.id}: novo código enviado (envio ${atualizado.envios}), validade renovada para 15 minutos`,
  );
  await enviarCodigoDoCadastro(pendente.id, emailLogin, codigo);
  return respostaDoEnvio(emailLogin, expiraEm, codigo);
}

// Autenticação
async function login(dados: LoginInput, ip: string) {
  await apagarCadastrosExpiradosSemFalhar();

  const chaveDaConta = chaveConta("login", idDoEmail(dados.emailLogin));
  const chaveDoIp = chaveIp("login", ip);

  if ((await estaBloqueado(chaveDaConta)) || (await estaBloqueado(chaveDoIp))) {
    await registrarAuditoria(null, "LOGIN_FALHA", "bloqueado temporariamente (limite de tentativas)");
    throw erroBloqueado();
  }

  const usuario = await prisma.usuario.findUnique({
    where: { emailLogin: normalizarEmail(dados.emailLogin) },
    include: { participante: { select: COM_RGM } },
  });
  const senhaOk = usuario ? await conferirSenha(dados.senha, usuario.senhaHash) : false;
  const primeiroAcessoPendente = !!usuario && aguardaConvite(usuario);
  if (!usuario || !senhaOk || primeiroAcessoPendente) {
    await registrarAuditoria(usuario?.id ?? null, "LOGIN_FALHA", usuario ? "senha incorreta" : "e-mail nao encontrado");
    await incrementarTentativa(chaveDaConta);
    await incrementarTentativa(chaveDoIp, MAX_TENTATIVAS_POR_IP);
    throw new AppError(401, "CREDENCIAIS_INVALIDAS", "E-mail ou senha inválidos.");
  }

  const alunoInativo = usuario.perfil === "ALUNO" && usuario.participante && !usuario.participante.ativo;
  if (alunoInativo || !usuario.ativo) {
    await registrarAuditoria(usuario.id, "LOGIN_FALHA", "conta inativa");
    throw AppError.contaInativa();
  }

  await limparTentativas(chaveDaConta);

  if (precisaRefazerHash(usuario.senhaHash)) {
    const custoAnterior = custoDoHash(usuario.senhaHash);
    await prisma.usuario.update({ where: { id: usuario.id }, data: { senhaHash: await gerarHashSenha(dados.senha) } });
    await registrarAuditoria(usuario.id, "SENHA_HASH_ATUALIZADO", `hash da senha refeito no login: custo ${custoAnterior} → ${CUSTO_HASH}`);
  }

  if (usuario.mfaAtivo) {
    return {
      mfa: "PENDENTE" as const,
      tokenEtapa: assinarTokenEtapa(usuario, "mfa_pendente", VALIDADE_TOKEN_MFA_PENDENTE_S),
      expiresIn: VALIDADE_TOKEN_MFA_PENDENTE_S,
    };
  }

  await registrarAuditoria(usuario.id, "LOGIN_SUCESSO");
  return emitirSessao(usuario);
}

// Emissão
export function emitirSessao(usuario: UsuarioComParticipante) {
  const token = assinarToken({
    sub: usuario.id,
    perfil: usuario.perfil,
    participanteId: usuario.participanteId,
    versaoToken: usuario.versaoToken,
  });

  return {
    token,
    tokenType: "Bearer",
    expiresIn: env.jwtExpiresInSegundos,
    usuario: usuarioParaDTO(usuarioParaDominio(usuario)),
    precisaAceitarTermos: usuario.versaoTermosAceitos !== VERSAO_TERMOS_ATUAL,
  };
}

// Confirmação
async function aceitarTermos(usuarioId: string) {
  await prisma.usuario.update({
    where: { id: usuarioId },
    data: { consentimentoLgpdEm: new Date(), versaoTermosAceitos: VERSAO_TERMOS_ATUAL },
  });
  await registrarAuditoria(usuarioId, "TERMOS_REACEITOS", `versão ${VERSAO_TERMOS_ATUAL}`);
}

// Consulta
async function buscarUsuarioPorEmail(email: string) {
  const usuario = await prisma.usuario.findUnique({ where: { emailLogin: normalizarEmail(email) } });
  if (usuario && aguardaConvite(usuario)) return null;
  return usuario;
}

// Geração
export function gerarCodigoNumerico(): string {
  return String(randomInt(100000, 1000000));
}

// Solicitação
async function solicitarRecuperacaoSenha(dados: SolicitarRecuperacaoInput, ip: string) {
  const chaveDaConta = chaveConta("recuperacao", idDoEmail(dados.email));
  const chaveDoIp = chaveIp("recuperacao", ip);

  if ((await estaBloqueado(chaveDaConta)) || (await estaBloqueado(chaveDoIp))) {
    await registrarAuditoria(null, "RECUPERACAO_SENHA_FALHA", "bloqueado temporariamente (limite de tentativas)");
    throw erroBloqueado();
  }
  await incrementarTentativa(chaveDaConta);
  await incrementarTentativa(chaveDoIp, MAX_TENTATIVAS_POR_IP);

  const usuario = await buscarUsuarioPorEmail(dados.email);
  if (!usuario) {
    await registrarAuditoria(null, "RECUPERACAO_SENHA_FALHA", "e-mail não cadastrado");
    return {};
  }

  const codigo = gerarCodigoNumerico();
  await prisma.recuperacaoSenha.create({
    data: {
      id: randomUUID(),
      usuarioId: usuario.id,
      codigoHash: await gerarHashSenha(codigo),
      expiraEm: new Date(Date.now() + CODIGO_VALIDADE_MS),
    },
  });
  await registrarAuditoria(usuario.id, "RECUPERACAO_SENHA_SOLICITADA", "código de verificação gerado, validade de 15 minutos");

  try {
    const resultado = await emailService.enviarCodigoRecuperacao(dados.email, codigo);
    await registrarAuditoria(
      usuario.id,
      "EMAIL_ENVIADO",
      `recuperação de senha, usuário ${usuario.id}${observacaoDoEnvio(resultado)}`,
    );
  } catch (erro) {
    console.error("[recuperacao-senha] falha ao enviar e-mail de recuperacao");
    await registrarAuditoria(usuario.id, "EMAIL_FALHA", `recuperação de senha, usuário ${usuario.id}: falha no envio`);
  }

  return env.isProduction ? {} : { codigoDemo: codigo };
}

// Confirmação
async function confirmarRecuperacaoSenha(dados: ConfirmarRecuperacaoInput) {
  const usuario = await buscarUsuarioPorEmail(dados.email);
  if (!usuario) {
    await registrarAuditoria(null, "RECUPERACAO_SENHA_FALHA", "confirmação: e-mail não cadastrado");
    throw new AppError(422, "CODIGO_INVALIDO", "Código inválido ou expirado.");
  }

  const pendente = await prisma.recuperacaoSenha.findFirst({
    where: { usuarioId: usuario.id, usadoEm: null, expiraEm: { gt: new Date() } },
    orderBy: { criadoEm: "desc" },
  });
  if (!pendente) {
    await registrarAuditoria(usuario.id, "RECUPERACAO_SENHA_FALHA", "confirmação: código inexistente, expirado ou já utilizado");
    throw new AppError(422, "CODIGO_INVALIDO", "Código inválido ou expirado.");
  }
  if (pendente.tentativas >= MAX_TENTATIVAS_CODIGO) {
    await registrarAuditoria(usuario.id, "RECUPERACAO_SENHA_FALHA", `confirmação: limite de ${MAX_TENTATIVAS_CODIGO} tentativas excedido`);
    throw new AppError(422, "CODIGO_INVALIDO", "Código inválido ou expirado.");
  }

  if (!(await conferirSenha(dados.codigo, pendente.codigoHash))) {
    await prisma.recuperacaoSenha.update({ where: { id: pendente.id }, data: { tentativas: { increment: 1 } } });
    await registrarAuditoria(
      usuario.id,
      "RECUPERACAO_SENHA_FALHA",
      `confirmação: código incorreto (tentativa ${pendente.tentativas + 1} de ${MAX_TENTATIVAS_CODIGO})`,
    );
    throw new AppError(422, "CODIGO_INVALIDO", "Código inválido ou expirado.");
  }

  const novaSenhaHash = await gerarHashSenha(dados.novaSenha);
  await prisma.$transaction([
    prisma.usuario.update({ where: { id: usuario.id }, data: { senhaHash: novaSenhaHash, versaoToken: { increment: 1 } } }),
    prisma.recuperacaoSenha.update({ where: { id: pendente.id }, data: { usadoEm: new Date() } }),
  ]);
  await registrarAuditoria(usuario.id, "SENHA_REDEFINIDA", "senha redefinida com código de recuperação");
}

export const authService = {
  iniciarCadastro,
  confirmarCadastro,
  reenviarCodigoCadastro,
  login,
  aceitarTermos,
  solicitarRecuperacaoSenha,
  confirmarRecuperacaoSenha,
};
