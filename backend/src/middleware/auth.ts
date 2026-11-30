import type { NextFunction, Request, Response } from "express";
import type { Perfil } from "../types/domain";
import type { TipoTokenEtapa } from "../types/express";
import { AppError } from "../errors/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { verificarToken, type PayloadToken } from "../utils/jwt";
import { prisma } from "../db/prisma";

// ------------------------------------------------------------
// Autenticação
// ------------------------------------------------------------
// Consulta
function lerToken(req: Request): PayloadToken {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    throw AppError.naoAutenticado("Token ausente. Envie o header Authorization: Bearer <token>.");
  }
  try {
    return verificarToken(header.slice("Bearer ".length));
  } catch {
    throw AppError.naoAutenticado();
  }
}

// Validação
async function conferirVersao(payload: PayloadToken) {
  const usuario = await prisma.usuario.findUnique({ where: { id: payload.sub }, select: { versaoToken: true } });
  if (!usuario || (payload.versaoToken ?? 1) !== usuario.versaoToken) {
    throw AppError.naoAutenticado("Sessão inválida. Faça login novamente.");
  }
}

// Autenticação
export const autenticar = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const payload = lerToken(req);
  if (payload.tipo) throw AppError.naoAutenticado("Token inválido para esta rota.");
  await conferirVersao(payload);
  req.usuario = payload;
  next();
});

// Autenticação
export function autenticarEtapaMfa(tipo: TipoTokenEtapa) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const payload = lerToken(req);
    if (payload.tipo !== tipo) throw AppError.naoAutenticado("Token inválido para esta etapa.");
    await conferirVersao(payload);
    req.etapaMfa = { usuarioId: payload.sub, tipo };
    next();
  });
}

// Autenticação
export function autorizar(...perfis: Perfil[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.usuario || !perfis.includes(req.usuario.perfil)) {
      throw AppError.acessoNegado();
    }
    next();
  };
}
