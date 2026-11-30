import { api } from "./api";

export interface LogAuditoria {
  id: string;
  acao: string;
  detalhe: string | null;
  criadoEm: string;
  usuarioId: string | null;
  atorNome: string | null;
  atorRemovido: boolean;
}

export interface PaginaAuditoria {
  itens: LogAuditoria[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ResponsavelAuditoria {
  id: string;
  nome: string;
}

export interface FiltrosAuditoria {
  page: number;
  pageSize: number;
  acao?: string;
  usuarioId?: string;
  de?: string;
  ate?: string;
}

export const SEM_RESPONSAVEL = "sem-responsavel";

// ------------------------------------------------------------
// Serviço: auditoria
// ------------------------------------------------------------
export const auditoriaService = {
  // Listagem
  listar(filtros: FiltrosAuditoria): Promise<PaginaAuditoria> {
    const params = new URLSearchParams();
    Object.entries(filtros).forEach(([chave, valor]) => {
      if (valor !== undefined && valor !== "") params.set(chave, String(valor));
    });
    return api.get<PaginaAuditoria>(`/logs-auditoria?${params.toString()}`);
  },

  // Consulta
  responsaveis(): Promise<ResponsavelAuditoria[]> {
    return api.get<ResponsavelAuditoria[]>("/logs-auditoria/responsaveis");
  },
};
