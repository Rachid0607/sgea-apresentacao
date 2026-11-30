import type { Evento, Feedback, Inscricao, Palestrante, Participante, Sala } from "../types";
import { api } from "./api";
import { createCrudService } from "./crud";

// ------------------------------------------------------------
// Entity services
// ------------------------------------------------------------
export const eventoService = {
  ...createCrudService<Evento>("eventos"),
  // Cancelamento
  cancelar(id: string, motivo: string): Promise<Evento> {
    return api.post<Evento>(`/eventos/${id}/cancelar`, { motivo });
  },
};
export const salaService = createCrudService<Sala>("salas");
export const palestranteService = createCrudService<Palestrante>("palestrantes");
export const participanteService = createCrudService<Participante>("participantes");
export const inscricaoService = createCrudService<Inscricao>("inscricoes");

export interface EventoParaAvaliar {
  id: string;
  titulo: string;
  horario: string;
}

export const feedbackService = {
  ...createCrudService<Feedback>("feedbacks"),

  // Conversão
  eventosParaAvaliar(): Promise<EventoParaAvaliar[]> {
    return api.get<EventoParaAvaliar[]>("/feedbacks/elegiveis");
  },

  // Avaliação
  avaliar(dados: { eventoId: string; nota: number; comentario: string }): Promise<Feedback> {
    return api.post<Feedback>("/feedbacks", dados);
  },

  // Exclusão
  excluirMeu(id: string): Promise<void> {
    return api.del<void>(`/feedbacks/${id}`);
  },

  // Exclusão
  excluirPelaEquipe(id: string, motivo: MotivoExclusaoFeedback): Promise<void> {
    return api.del<void>(`/feedbacks/${id}`, { motivo });
  },
};

export const MOTIVOS_EXCLUSAO_FEEDBACK = {
  CONTEUDO_OFENSIVO: "Conteúdo ofensivo ou desrespeitoso",
  DADO_PESSOAL_EXPOSTO: "Expõe dado pessoal de alguém",
  FORA_DO_TEMA: "Fora do tema ou spam",
  PEDIDO_DO_ALUNO: "A pedido do próprio aluno",
} as const;
export type MotivoExclusaoFeedback = keyof typeof MOTIVOS_EXCLUSAO_FEEDBACK;
