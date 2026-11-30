import type { TentativaQuestionario } from "../types";
import { api } from "./api";

export interface PerguntaSemGabarito {
  id: string;
  enunciado: string;
  alternativas: { texto: string }[];
}

interface QuestionarioService {
  obterQuestionario(eventoId: string): Promise<PerguntaSemGabarito[]>;
  enviarRespostas(eventoId: string, participanteId: string, respostas: number[]): Promise<TentativaQuestionario>;
  listarTentativas(eventoId: string, participanteId: string): Promise<TentativaQuestionario[]>;
}

// ------------------------------------------------------------
// Serviço: questionário
// ------------------------------------------------------------
export const questionarioService: QuestionarioService = {
  // Consulta
  obterQuestionario(eventoId) {
    return api.get<PerguntaSemGabarito[]>(`/eventos/${eventoId}/questionario`);
  },
  // Envio
  enviarRespostas(eventoId, _participanteId, respostas) {
    return api.post<TentativaQuestionario>(`/eventos/${eventoId}/questionario/respostas`, { respostas });
  },
  // Listagem
  listarTentativas(eventoId, _participanteId) {
    return api.get<TentativaQuestionario[]>(`/eventos/${eventoId}/questionario/tentativas`);
  },
};
