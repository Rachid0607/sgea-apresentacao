import type { Perfil } from "../types";
import { api } from "./api";

export interface UsuarioPerfil {
  id: string;
  nome: string;
  emailLogin: string;
  perfil: Perfil;
  rgm: string | null;
  participanteId: string | null;
  mfaAtivo: boolean;
  consentimentoLgpdEm?: string | null;
  versaoTermosAceitos?: string | null;
}

export interface SessaoUsuario extends UsuarioPerfil {
  token: string;
  expiraEm: number;
}

export interface CadastroAlunoInput {
  nomeCompleto: string;
  rgm: string;
  emailInstitucional: string;
  senha: string;
  aceiteLgpd: boolean;
}

export interface SolicitarRecuperacaoResult {
  codigoDemo?: string;
}

export interface EnvioCodigoCadastro {
  emailInstitucional: string;
  expiraEm: string;
  codigoDemo?: string;
}

export type ResultadoLogin = { tipo: "sessao"; sessao: SessaoUsuario } | { tipo: "mfa_pendente"; tokenEtapa: string };

export interface ConfiguracaoMfa {
  qrCode: string;
  segredo: string;
}

export interface ConfirmacaoMfa {
  codigosRecuperacao: string[];
}

export type CodigoSegundaEtapa = { codigo: string } | { codigoRecuperacao: string };

interface LoginResponseDTO {
  token: string;
  tokenType: string;
  expiresIn: number;
  usuario: UsuarioPerfil;
}

interface EtapaMfaDTO {
  mfa: "PENDENTE";
  tokenEtapa: string;
  expiresIn: number;
}

// ------------------------------------------------------------
// Serviço: autenticação
// ------------------------------------------------------------
// Conversão
function paraSessao(res: LoginResponseDTO): SessaoUsuario {
  return { ...res.usuario, token: res.token, expiraEm: Date.now() + res.expiresIn * 1000 };
}

export const authService = {
  // Autenticação
  async login(emailLogin: string, senha: string): Promise<ResultadoLogin> {
    const res = await api.post<LoginResponseDTO | EtapaMfaDTO>("/auth/login", { emailLogin, senha });
    if ("mfa" in res) return { tipo: "mfa_pendente", tokenEtapa: res.tokenEtapa };
    return { tipo: "sessao", sessao: paraSessao(res) };
  },

  // Validação
  async verificarMfa(tokenEtapa: string, codigo: CodigoSegundaEtapa) {
    const res = await api.post<LoginResponseDTO & { codigosRecuperacaoRestantes?: number }>(
      "/auth/2fa/verificar",
      codigo,
      tokenEtapa,
    );
    return { sessao: paraSessao(res), codigosRecuperacaoRestantes: res.codigosRecuperacaoRestantes };
  },

  // Execução
  iniciarConfiguracaoMfa() {
    return api.post<ConfiguracaoMfa>("/auth/2fa/configuracao");
  },

  // Confirmação
  confirmarConfiguracaoMfa(codigo: string): Promise<ConfirmacaoMfa> {
    return api.post<ConfirmacaoMfa>("/auth/2fa/configuracao/confirmar", { codigo });
  },

  // Inativação
  async desativarMfa(senha: string, codigo: string): Promise<SessaoUsuario> {
    return paraSessao(await api.post<LoginResponseDTO>("/auth/2fa/desativar", { senha, codigo }));
  },

  // Edição
  async alterarSenha(dados: {
    senhaAtual: string;
    novaSenha: string;
    confirmacaoSenha: string;
    codigo?: string;
    codigoRecuperacao?: string;
  }): Promise<SessaoUsuario> {
    return paraSessao(await api.post<LoginResponseDTO>("/auth/alterar-senha", dados));
  },

  // Consulta
  obterMe() {
    return api.get<UsuarioPerfil>("/usuarios/me");
  },

  // Criação
  cadastrarAluno(dados: CadastroAlunoInput) {
    return api.post<EnvioCodigoCadastro>("/auth/registro", dados);
  },
  // Confirmação
  confirmarCadastro(emailInstitucional: string, codigo: string) {
    return api.post<UsuarioPerfil>("/auth/registro/confirmar", { emailInstitucional, codigo });
  },
  // Reenvio
  reenviarCodigoCadastro(emailInstitucional: string) {
    return api.post<EnvioCodigoCadastro>("/auth/registro/reenviar-codigo", { emailInstitucional });
  },
  // Consulta
  consultarConvite(convite: string) {
    return api.post<{ email: string }>("/auth/primeiro-acesso/convite", { convite });
  },
  // Consulta
  primeiroAcesso(dados: { convite: string; novaSenha: string; aceiteLgpd: boolean }) {
    return api.post<void>("/auth/primeiro-acesso", dados);
  },
  // Solicitação
  solicitarRecuperacaoSenha(email: string) {
    return api.post<SolicitarRecuperacaoResult>("/auth/recuperacao-senha", { email });
  },
  // Confirmação
  confirmarRecuperacaoSenha(email: string, codigo: string, novaSenha: string) {
    return api.post<void>("/auth/recuperacao-senha/confirmar", { email, codigo, novaSenha });
  },
};
