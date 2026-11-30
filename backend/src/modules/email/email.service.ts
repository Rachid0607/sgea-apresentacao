import sgMail from "@sendgrid/mail";
import { env } from "../../config/env";
import { prisma } from "../../db/prisma";
import { normalizarEmail } from "../../utils/validacao";
import {
  conteudoAlteracaoEvento,
  conteudoCancelamentoEvento,
  conteudoCancelamentoInscricao,
  conteudoCodigoCadastro,
  conteudoCodigoRecuperacao,
  conteudoConfirmacaoInscricao,
  conteudoDoConvite,
  conteudoSenhaAlterada,
  type DadosAlteracaoEvento,
  type DadosCancelamentoEvento,
  type DadosCancelamentoInscricao,
  type DadosConfirmacaoInscricao,
  type EmailMontado,
} from "./conteudos-email";

export { conteudoDoConvite, dataHoraDeBrasilia, type MudancaEvento } from "./conteudos-email";

const sendgridPronto = Boolean(env.sendgrid.apiKey && env.sendgrid.from);
if (env.sendgrid.apiKey) sgMail.setApiKey(env.sendgrid.apiKey);

export type ResultadoEnvio = "enviado" | "simulado" | "suprimido";

// ------------------------------------------------------------
// E-mail
// ------------------------------------------------------------
// Formatação
export function observacaoDoEnvio(resultado: ResultadoEnvio): string {
  if (resultado === "simulado") return " (simulado: SendGrid não configurado)";
  if (resultado === "suprimido") return " (suprimido: conta fictícia)";
  return "";
}

// Consulta
async function destinatarioFicticio(destinatario: string): Promise<boolean> {
  const conta = await prisma.usuario.findUnique({ where: { emailLogin: normalizarEmail(destinatario) }, select: { ficticio: true } });
  return conta?.ficticio === true;
}

// Envio
async function enviar(tipo: string, destinatario: string, email: EmailMontado): Promise<ResultadoEnvio> {
  if (await destinatarioFicticio(destinatario)) {
    console.info(`[e-mail] envio suprimido (conta fictícia) tipo=${tipo}`);
    return "suprimido";
  }
  if (!sendgridPronto) {
    console.info(`[e-mail simulado] tipo=${tipo} (SendGrid nao configurado; destinatario e conteudo omitidos do log de proposito)`);
    return "simulado";
  }
  try {
    await sgMail.send({ from: env.sendgrid.from!, to: destinatario, subject: email.assunto, html: email.html, text: email.text });
    return "enviado";
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "erro desconhecido";
    console.error(`[email] falha ao enviar via SendGrid (tipo=${tipo}):`, mensagem);
    throw new Error(`Falha ao enviar e-mail via SendGrid: ${mensagem}`);
  }
}

// Envio
async function enviarConfirmacaoInscricao(destinatario: string, dados: DadosConfirmacaoInscricao): Promise<ResultadoEnvio> {
  return enviar("confirmacao-inscricao", destinatario, conteudoConfirmacaoInscricao(dados));
}

// Envio
async function enviarCancelamentoInscricao(destinatario: string, dados: DadosCancelamentoInscricao): Promise<ResultadoEnvio> {
  return enviar("cancelamento-inscricao", destinatario, conteudoCancelamentoInscricao(dados));
}

// Envio
async function enviarCodigoRecuperacao(destinatario: string, codigo: string): Promise<ResultadoEnvio> {
  return enviar("recuperacao-senha", destinatario, conteudoCodigoRecuperacao(codigo));
}

// Envio
async function enviarCodigoCadastro(destinatario: string, codigo: string): Promise<ResultadoEnvio> {
  return enviar("confirmacao-cadastro", destinatario, conteudoCodigoCadastro(codigo));
}

// Envio
async function enviarAvisoSenhaAlterada(destinatario: string, alteradaEm: Date): Promise<ResultadoEnvio> {
  return enviar("senha-alterada", destinatario, conteudoSenhaAlterada(alteradaEm));
}

// Envio
async function enviarConviteEquipe(destinatario: string, nome: string, link: string): Promise<ResultadoEnvio> {
  return enviar("convite-equipe", destinatario, conteudoDoConvite(nome, link));
}

// Envio
async function enviarAlteracaoEvento(destinatario: string, dados: DadosAlteracaoEvento): Promise<ResultadoEnvio> {
  return enviar("alteracao-evento", destinatario, conteudoAlteracaoEvento(dados));
}

// Envio
async function enviarCancelamentoEvento(destinatario: string, dados: DadosCancelamentoEvento): Promise<ResultadoEnvio> {
  return enviar("cancelamento-evento", destinatario, conteudoCancelamentoEvento(dados));
}

export const emailService = {
  enviarAlteracaoEvento,
  enviarCancelamentoEvento,
  enviarConviteEquipe,
  enviarConfirmacaoInscricao,
  enviarCancelamentoInscricao,
  enviarCodigoRecuperacao,
  enviarCodigoCadastro,
  enviarAvisoSenhaAlterada,
};
