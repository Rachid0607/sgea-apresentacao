import type { SituacaoAprovacao } from "../types";
import { api } from "./api";

export type PerfilEquipe = "PROFESSOR" | "SECRETARIA";
export type SituacaoConta = "AGUARDANDO_PRIMEIRO_ACESSO" | "ATIVO" | "INATIVO";

export interface ContaEquipe {
  id: string;
  nome: string;
  email: string;
  perfil: PerfilEquipe;
  situacao: SituacaoConta;
  motivoInativacao?: string | null;
  criadoEm: string;
  podeGerenciar: boolean;
}

export interface EnvioConvite {
  emailEnviado: boolean;
  linkConviteDemo?: string;
}

export interface EventoEmAberto {
  id: string;
  titulo: string;
  horario: string;
  situacao: SituacaoAprovacao;
}

export type ResultadoExclusao = { excluida: true } | { excluida: false; mensagem: string; conta: ContaEquipe };

// ------------------------------------------------------------
// Serviço: equipe
// ------------------------------------------------------------
export const equipeService = {
  // Listagem
  listar: () => api.get<ContaEquipe[]>("/equipe"),
  // Criação
  criar: (dados: { nomeCompleto: string; email: string; perfil: PerfilEquipe }) => api.post<EnvioConvite & { conta: ContaEquipe }>("/equipe", dados),
  // Reenvio
  reenviarConvite: (id: string) => api.post<EnvioConvite>(`/equipe/${id}/reenviar-convite`),
  // Consulta
  eventosEmAberto: (id: string) => api.get<EventoEmAberto[]>(`/equipe/${id}/eventos-em-aberto`),
  // Inativação
  inativar: (id: string, dados: { motivo: string; transferirPara?: string }) =>
    api.post<{ conta: ContaEquipe; eventosTransferidos: number }>(`/equipe/${id}/inativar`, dados),
  // Ativação
  reativar: (id: string) => api.post<ContaEquipe>(`/equipe/${id}/reativar`),
  // Exclusão
  excluir: (id: string) => api.del<ResultadoExclusao>(`/equipe/${id}`),
};
