import type { Inscricao } from "../types";
import { api } from "./api";

export type InscricaoComConfirmacao = Inscricao & { emailConfirmacaoEnviado: boolean };

interface InscricaoAlunoService {
  inscrever(participanteId: string, eventoId: string): Promise<InscricaoComConfirmacao>;
  cancelar(eventoId: string): Promise<void>;
}

// ------------------------------------------------------------
// Serviço: inscrição aluno
// ------------------------------------------------------------
export const inscricaoAlunoService: InscricaoAlunoService = {
  // Inscrição
  async inscrever(_participanteId, eventoId) {
    return api.post<InscricaoComConfirmacao>(`/eventos/${eventoId}/inscricoes`, {});
  },
  // Cancelamento
  async cancelar(eventoId) {
    return api.del<void>(`/eventos/${eventoId}/inscricoes`);
  },
};
