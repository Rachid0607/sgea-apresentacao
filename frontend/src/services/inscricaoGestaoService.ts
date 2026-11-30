import type { Inscricao, Pagina, StatusPresenca } from "../types";
import { api } from "./api";

export interface InscricaoGestao extends Inscricao {
  dataInscricao: string;
  participanteNome: string;
  participanteRgm: string;
  participanteAtivo: boolean;
  eventoTitulo: string;
  eventoHorario: string;
  eventoCancelado?: boolean;
}

export interface FiltrosInscricoesGestao {
  eventoId?: string;
  status?: StatusPresenca | "";
  busca?: string;
  page: number;
}

// ------------------------------------------------------------
// Serviço: inscrição gestão
// ------------------------------------------------------------
export const inscricaoGestaoService = {
  // Listagem
  listar(filtros: FiltrosInscricoesGestao): Promise<Pagina<InscricaoGestao>> {
    const params = new URLSearchParams({ page: String(filtros.page), pageSize: "50" });
    if (filtros.eventoId) params.set("eventoId", filtros.eventoId);
    if (filtros.status) params.set("status", filtros.status);
    if (filtros.busca?.trim()) params.set("busca", filtros.busca.trim());
    return api.get<Pagina<InscricaoGestao>>(`/inscricoes/gestao?${params.toString()}`);
  },
};
