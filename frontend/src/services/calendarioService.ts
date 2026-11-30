import type { Evento, SituacaoAprovacao } from "../types";
import { api } from "./api";

export interface SalaOcupada {
  salaId: string;
  salaNome: string;
  inicio: string;
  fim: string;
}

export interface MesDoCalendario {
  eventos: Evento[];
  salasOcupadas: SalaOcupada[];
}

export interface ResultadoBuscaEventos {
  itens: Evento[];
  limite: number;
  temMais: boolean;
}

// ------------------------------------------------------------
// Serviço: calendário
// ------------------------------------------------------------
export const calendarioService = {
  // Datas
  intervalo(de: Date, ate: Date): Promise<MesDoCalendario> {
    const params = new URLSearchParams({ de: de.toISOString(), ate: ate.toISOString() });
    return api.get<MesDoCalendario>(`/eventos?${params.toString()}`);
  },

  // Consulta
  buscar(filtros: { q?: string; situacao?: SituacaoAprovacao | ""; limite?: number }): Promise<ResultadoBuscaEventos> {
    const params = new URLSearchParams();
    if (filtros.q?.trim()) params.set("q", filtros.q.trim());
    if (filtros.situacao) params.set("situacao", filtros.situacao);
    if (filtros.limite) params.set("limite", String(filtros.limite));
    return api.get<ResultadoBuscaEventos>(`/eventos/busca?${params.toString()}`);
  },
};
