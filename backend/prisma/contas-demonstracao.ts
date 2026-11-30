import { randomUUID } from "crypto";
import type { Perfil, PrismaClient } from "@prisma/client";
import { VERSAO_TERMOS_ATUAL } from "../src/config/termos";
import { gerarHashSenha } from "../src/utils/password";
import { MENSAGEM_REGRA_SENHA, normalizarEmail, senhaAtendeRegras } from "../src/utils/validacao";

// ------------------------------------------------------------
// Contas demonstração
// ------------------------------------------------------------
// Classe
export class SenhaDeDemonstracaoInvalida extends Error {}

export interface SenhasDeDemonstracao {
  admin: string;
  secretaria: string;
  professor: string;
}

// Formatação
function senha(variavel: string): string {
  const valor = process.env[variavel] ?? "";
  if (valor.trim() === "" || /troque/i.test(valor)) {
    throw new SenhaDeDemonstracaoInvalida(
      `${variavel} está ausente, vazia ou com o valor de exemplo. Defina uma senha no .env (ver backend/.env.example).`,
    );
  }
  if (!senhaAtendeRegras(valor)) {
    throw new SenhaDeDemonstracaoInvalida(`${variavel} não segue a regra de senha. ${MENSAGEM_REGRA_SENHA}`);
  }
  return valor;
}

// Consulta
export function lerSenhasDeDemonstracao(): SenhasDeDemonstracao {
  const problemas: string[] = [];
  // Consulta
  const ler = (variavel: string) => {
    try {
      return senha(variavel);
    } catch (erro) {
      problemas.push(erro instanceof Error ? erro.message : String(erro));
      return "";
    }
  };
  const senhas = { admin: ler("SEED_ADMIN_SENHA"), secretaria: ler("SEED_SECRETARIA_SENHA"), professor: ler("SEED_PROFESSOR_SENHA") };
  if (problemas.length > 0) throw new SenhaDeDemonstracaoInvalida(problemas.join("\n"));
  return senhas;
}

export interface ContaDeDemonstracao {
  email: string;
  nome: string;
  perfil: Perfil;
  chave: keyof SenhasDeDemonstracao;
  semEnvioDeEmail: boolean;
}

// Consulta
function emailDoAdministrador(): string {
  const valor = normalizarEmail(process.env.SEED_ADMIN_EMAIL ?? "");
  if (!valor) return "admin@umc.br";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
    throw new SenhaDeDemonstracaoInvalida("SEED_ADMIN_EMAIL não é um e-mail válido. Corrija no .env (ver backend/.env.example).");
  }
  return valor;
}

// Consulta
export function contasDeDemonstracao(): ContaDeDemonstracao[] {
  const emailAdmin = emailDoAdministrador();
  return [
    { email: emailAdmin, nome: "Administrador", perfil: "ADMINISTRADOR", chave: "admin", semEnvioDeEmail: false },
    { email: "secretaria@umc.br", nome: "Secretaria", perfil: "SECRETARIA", chave: "secretaria", semEnvioDeEmail: true },
    { email: "professor@umc.br", nome: "Professor", perfil: "PROFESSOR", chave: "professor", semEnvioDeEmail: true },
  ];
}

// Validação
export async function garantirContasDeDemonstracao(
  prisma: PrismaClient,
  senhas: SenhasDeDemonstracao,
  criadaEm = new Date(),
  idsDesejados: Partial<Record<keyof SenhasDeDemonstracao, string>> = {},
): Promise<Record<keyof SenhasDeDemonstracao, string>> {
  const ids = {} as Record<keyof SenhasDeDemonstracao, string>;
  for (const conta of contasDeDemonstracao()) {
    const emailLogin = normalizarEmail(conta.email);
    const existente = await prisma.usuario.findUnique({ where: { emailLogin }, select: { id: true } });
    if (existente) {
      ids[conta.chave] = existente.id;
      continue;
    }
    const criada = await prisma.usuario.create({
      data: {
        id: idsDesejados[conta.chave] ?? randomUUID(),
        nome: conta.nome,
        emailLogin,
        senhaHash: await gerarHashSenha(senhas[conta.chave]),
        perfil: conta.perfil,
        ativo: true,
        ficticio: conta.semEnvioDeEmail,
        consentimentoLgpdEm: criadaEm,
        versaoTermosAceitos: VERSAO_TERMOS_ATUAL,
        criadoEm: criadaEm,
      },
    });
    ids[conta.chave] = criada.id;
  }
  return ids;
}
