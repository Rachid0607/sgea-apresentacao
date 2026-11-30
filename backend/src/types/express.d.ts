import type { Perfil } from "./domain";

export interface UsuarioAutenticado {
  sub: string;
  perfil: Perfil;
  participanteId: string | null;
  versaoToken?: number;
}

export type TipoTokenEtapa = "mfa_pendente";

declare global {
  namespace Express {
    interface Request {
      usuario?: UsuarioAutenticado;
      etapaMfa?: { usuarioId: string; tipo: TipoTokenEtapa };
    }
  }
}
