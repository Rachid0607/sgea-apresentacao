import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { SESSAO_EXPIRADA_EVENT, SESSION_KEY } from "../services/api";
import { authService, type ResultadoLogin, type SessaoUsuario } from "../services/authService";

export const MENSAGEM_SESSAO_EXPIRADA = "Sua sessão expirou. Entre novamente.";

interface AuthContextValue {
  usuario: SessaoUsuario | null;
  carregando: boolean;
  erro: string | null;
  login: (email: string, senha: string) => Promise<ResultadoLogin>;
  definirSessao: (sessao: SessaoUsuario) => void;
  logout: (mensagem?: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ------------------------------------------------------------
// Contexto: autenticação
// ------------------------------------------------------------
// Autenticação
function sessaoSalvaValida(): SessaoUsuario | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const sessao = JSON.parse(raw) as SessaoUsuario;
    return sessao.expiraEm > Date.now() ? sessao : null;
  } catch {
    return null;
  }
}

// Componente
export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<SessaoUsuario | null>(sessaoSalvaValida);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Autenticação
  const logout = useCallback((mensagem?: string) => {
    setUsuario(null);
    localStorage.removeItem(SESSION_KEY);
    setErro(mensagem ?? null);
  }, []);

  useEffect(() => {
    if (!sessaoSalvaValida()) localStorage.removeItem(SESSION_KEY);
  }, []);

  useEffect(() => {
    // Ação da tela
    function aoExpirar() {
      logout(MENSAGEM_SESSAO_EXPIRADA);
    }
    window.addEventListener(SESSAO_EXPIRADA_EVENT, aoExpirar);
    return () => window.removeEventListener(SESSAO_EXPIRADA_EVENT, aoExpirar);
  }, [logout]);

  // Edição
  const definirSessao = useCallback((sessao: SessaoUsuario) => {
    setUsuario(sessao);
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessao));
    setErro(null);
  }, []);

  // Autenticação
  async function login(email: string, senha: string) {
    setCarregando(true);
    setErro(null);
    try {
      const resultado = await authService.login(email, senha);
      if (resultado.tipo === "sessao") definirSessao(resultado.sessao);
      return resultado;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao autenticar");
      throw e;
    } finally {
      setCarregando(false);
    }
  }

  return (
    <AuthContext.Provider value={{ usuario, carregando, erro, login, definirSessao, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return ctx;
}
