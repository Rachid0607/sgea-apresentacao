import type { Evento, PassoAprovacao, Palestrante } from "../types";
import { api } from "./api";

export type TipoAprovacao = "EVENTO" | "PALESTRANTE";
export type AlvoAprovacao = "item" | "proposta";

const RECURSO: Record<TipoAprovacao, string> = { EVENTO: "eventos", PALESTRANTE: "palestrantes" };

// ------------------------------------------------------------
// Serviço: aprovação
// ------------------------------------------------------------
// Configuração
function caminho(tipo: TipoAprovacao, id: string, alvo: AlvoAprovacao, acao: string) {
  return `/${RECURSO[tipo]}/${id}${alvo === "proposta" ? "/proposta" : ""}/${acao}`;
}

export interface ContadoresAprovacao {
  eventosPendentes?: number;
  palestrantesPendentes?: number;
  eventosRecusados?: number;
  palestrantesRecusados?: number;
  recusas?: string[];
}

export const APROVACOES_ALTERADAS_EVENT = "sgea:aprovacoes-alteradas";

// Envio
export function avisarAprovacoesAlteradas() {
  window.dispatchEvent(new Event(APROVACOES_ALTERADAS_EVENT));
}

export interface DadosPropostaEvento {
  salaId?: string;
  horario?: string;
  cargaHoraria?: number;
  palestranteId?: string;
  resposta?: string;
}

export interface DadosPropostaPalestrante {
  nome?: string;
  email?: string;
  resposta?: string;
}

export const aprovacaoService = {
  // Cálculo
  contadores: () => api.get<ContadoresAprovacao>("/aprovacoes/contadores"),
  // Consulta
  historico: (tipo: TipoAprovacao, id: string) => api.get<PassoAprovacao[]>(`/${RECURSO[tipo]}/${id}/historico`),
  // Aprovação
  aprovar: (tipo: TipoAprovacao, id: string, alvo: AlvoAprovacao = "item") => api.post<Evento | Palestrante>(caminho(tipo, id, alvo, "aprovar")),
  // Recusa
  recusar: (tipo: TipoAprovacao, id: string, motivo: string, alvo: AlvoAprovacao = "item") =>
    api.post<unknown>(caminho(tipo, id, alvo, "recusar"), { motivo }),
  // Reenvio
  reenviar: (tipo: TipoAprovacao, id: string, resposta?: string) =>
    api.post<unknown>(`/${RECURSO[tipo]}/${id}/reenviar`, resposta?.trim() ? { resposta: resposta.trim() } : {}),
  // Edição
  editarPropostaEvento: (id: string, dados: DadosPropostaEvento) => api.put<Evento>(`/eventos/${id}/proposta`, dados),
  // Edição
  editarPropostaPalestrante: (id: string, dados: DadosPropostaPalestrante) => api.put<Palestrante>(`/palestrantes/${id}/proposta`, dados),
  // Cancelamento
  cancelarProposta: (tipo: TipoAprovacao, id: string) => api.del<unknown>(`/${RECURSO[tipo]}/${id}/proposta`),
};
