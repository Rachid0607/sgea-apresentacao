import { randomUUID } from "crypto";
import { prisma } from "../db/prisma";
import { indiceBusca } from "./criptografia";

const MAX_TENTATIVAS = 5;
export const MAX_TENTATIVAS_POR_IP = 20;
const BLOQUEIO_MS = 15 * 60 * 1000;

// ------------------------------------------------------------
// Limite de tentativas
// ------------------------------------------------------------
// Conversão
export function chaveConta(
  fluxo: "login" | "recuperacao" | "mfa" | "cadastro" | "primeiro-acesso" | "troca-senha",
  identificador: string,
): string {
  return `${fluxo}:conta:${identificador}`;
}
// Conversão
export function chaveIp(fluxo: "login" | "recuperacao" | "validacao" | "cadastro" | "primeiro-acesso", ip: string): string {
  return `${fluxo}:ip:${ip}`;
}

// Verificação
export async function estaBloqueado(chave: string): Promise<boolean> {
  const registro = await prisma.limiteAcesso.findUnique({ where: { chave } });
  if (!registro?.bloqueadoAte) return false;
  if (registro.bloqueadoAte > new Date()) return true;

  await prisma.limiteAcesso.update({ where: { chave }, data: { tentativas: 0, bloqueadoAte: null } });
  return false;
}

// Cálculo
export async function incrementarTentativa(chave: string, limite = MAX_TENTATIVAS): Promise<void> {
  const registro = await prisma.limiteAcesso.upsert({
    where: { chave },
    create: { id: randomUUID(), chave, tentativas: 1 },
    update: { tentativas: { increment: 1 } },
  });
  if (registro.tentativas >= limite && !registro.bloqueadoAte) {
    await prisma.limiteAcesso.update({ where: { chave }, data: { bloqueadoAte: new Date(Date.now() + BLOQUEIO_MS) } });
  }
}

// Exclusão
export async function limparTentativas(chave: string): Promise<void> {
  await prisma.limiteAcesso.deleteMany({ where: { chave } });
}

// Conversão
export function idDoEmail(email: string): string {
  return indiceBusca(email);
}

// Conversão
export function chavesDaConta(usuario: { id: string; emailLogin: string }): string[] {
  return [
    chaveConta("login", idDoEmail(usuario.emailLogin)),
    chaveConta("recuperacao", idDoEmail(usuario.emailLogin)),
    chaveConta("mfa", usuario.id),
    chaveConta("troca-senha", usuario.id),
  ];
}

// Conversão
export async function chavesBloqueadasAgora(): Promise<Set<string>> {
  const bloqueios = await prisma.limiteAcesso.findMany({ where: { bloqueadoAte: { gt: new Date() } }, select: { chave: true } });
  return new Set(bloqueios.map((bloqueio) => bloqueio.chave));
}

// Consulta
export function contaBloqueada(chavesBloqueadas: Set<string>, usuario: { id: string; emailLogin: string }): boolean {
  return chavesDaConta(usuario).some((chave) => chavesBloqueadas.has(chave));
}
