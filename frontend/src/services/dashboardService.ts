import { api } from "./api";

export interface TotaisDashboard {
  eventos: number;
  eventosCancelados?: number;
  eventosFuturos: number;
  inscricoes: number;
  presentes: number;
  ausentes: number;
  aguardando: number;
  taxaPresenca: number | null;
  certificadosLiberados?: number;
  aprovadosQuestionario: number;
  reprovadosQuestionario: number;
  podemResponderQuestionario: number;
  taxaAprovacao: number | null;
  ocupacaoMediaSalas: number | null;
  mediaFeedback?: number | null;
  totalFeedbacks?: number;
}

export interface ProximoEventoDashboard {
  id: string;
  titulo: string;
  horario: string;
  salaNome: string;
  capacidade: number;
  inscritos: number;
}

export interface EventoDashboard {
  id: string;
  titulo: string;
  horario: string;
  inscritos: number;
  presentes: number;
  ausentes: number;
  aguardando: number;
  aprovados: number;
  reprovados: number;
  podemResponder: number;
}

export interface ResumoDashboard {
  totais: TotaisDashboard;
  proximosEventos: ProximoEventoDashboard[];
  eventos: EventoDashboard[];
}

// ------------------------------------------------------------
// Serviço: painel
// ------------------------------------------------------------
export const dashboardService = {
  // Formatação
  resumo: () => api.get<ResumoDashboard>("/dashboard"),
};
