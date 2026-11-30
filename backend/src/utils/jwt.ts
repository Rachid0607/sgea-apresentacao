import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { TipoTokenEtapa, UsuarioAutenticado } from "../types/express";

export type PayloadToken = UsuarioAutenticado & { tipo?: TipoTokenEtapa };

// ------------------------------------------------------------
// Token JWT
// ------------------------------------------------------------
// Autenticação
export function assinarToken(payload: UsuarioAutenticado): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresInSegundos });
}

// Autenticação
export function assinarTokenEtapa(
  usuario: { id: string; perfil: UsuarioAutenticado["perfil"]; participanteId: string | null; versaoToken: number },
  tipo: TipoTokenEtapa,
  expiraEmSegundos: number,
): string {
  const payload: PayloadToken = {
    sub: usuario.id,
    perfil: usuario.perfil,
    participanteId: usuario.participanteId,
    versaoToken: usuario.versaoToken,
    tipo,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: expiraEmSegundos });
}

// Validação
export function verificarToken(token: string): PayloadToken {
  return jwt.verify(token, env.jwtSecret) as PayloadToken;
}
