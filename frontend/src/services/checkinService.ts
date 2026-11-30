import type { Inscricao, Participante, StatusPresenca } from "../types";
import type { SituacaoJanela } from "../utils/presenca";
import { api } from "./api";

export interface JanelaCheckin {
  abre: string;
  fecha: string;
  situacao: SituacaoJanela;
}

export interface EventoCheckin {
  id: string;
  titulo: string;
  horario: string;
  cargaHoraria: number;
  salaNome: string;
  janela: JanelaCheckin;
  inscritos: number;
  solicitados: number;
  presentes: number;
  recusados: number;
  semPedido: number;
}

export interface PedidoCheckin {
  inscricaoId: string;
  participanteNome: string;
  participanteRgm: string;
  participanteAtivo: boolean;
  statusPresenca: StatusPresenca;
  checkinSolicitadoEm: string | null;
  decididoEm: string | null;
  decididoPor: string | null;
  presencaTravada: boolean;
  avaliou?: boolean;
}

export interface PainelCheckin {
  evento: { id: string; titulo: string; horario: string; cargaHoraria: number; salaNome: string; cancelado?: boolean };
  janela: JanelaCheckin;
  pedidos: PedidoCheckin[];
  decididos: PedidoCheckin[];
  semPedido: number;
  ausentes: number;
}

export const LIMITE_BUSCA_ALUNOS = 20;

// ------------------------------------------------------------
// Serviço: check-in
// ------------------------------------------------------------
// Listagem
function listarAlunos(busca = ""): Promise<Participante[]> {
  const params = new URLSearchParams({ limite: String(LIMITE_BUSCA_ALUNOS) });
  if (busca.trim()) params.set("busca", busca.trim());
  return api.get<Participante[]>(`/participantes/alunos?${params.toString()}`);
}

export const checkinService = {
  listarAlunos,

  // Solicitação
  solicitar(eventoId: string): Promise<Inscricao> {
    return api.post<Inscricao>(`/eventos/${eventoId}/checkin`, {});
  },

  // Consulta
  eventosAbertos(): Promise<EventoCheckin[]> {
    return api.get<EventoCheckin[]>("/checkin/eventos");
  },

  // Consulta
  painel(eventoId: string): Promise<PainelCheckin> {
    return api.get<PainelCheckin>(`/checkin/eventos/${eventoId}`);
  },

  // Aprovação
  aprovar(inscricaoId: string): Promise<Inscricao> {
    return api.post<Inscricao>(`/checkin/inscricoes/${inscricaoId}/aprovar`, {});
  },

  // Recusa
  recusar(inscricaoId: string): Promise<Inscricao> {
    return api.post<Inscricao>(`/checkin/inscricoes/${inscricaoId}/recusar`, {});
  },

  // Aprovação
  aprovarTodos(eventoId: string): Promise<{ aprovados: number }> {
    return api.post<{ aprovados: number }>(`/checkin/eventos/${eventoId}/aprovar-todos`, {});
  },
};
