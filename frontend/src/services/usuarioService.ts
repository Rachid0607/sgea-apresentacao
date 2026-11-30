import { api } from "./api";

// ------------------------------------------------------------
// Serviço: usuário
// ------------------------------------------------------------
export const usuarioService = {
  // Edição
  resetarMfa: (usuarioId: string) => api.del<void>(`/usuarios/${usuarioId}/2fa`),
  // Exclusão
  removerBloqueio: (usuarioId: string) => api.del<void>(`/usuarios/${usuarioId}/bloqueio`),
};
