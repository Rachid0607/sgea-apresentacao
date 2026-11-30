import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { MENSAGEM_SESSAO_EXPIRADA, useAuth } from "../context/AuthContext";
import type { Perfil } from "../types";

const HOME_POR_PERFIL: Record<Perfil, string> = {
  ALUNO: "/eventos",
  ADMINISTRADOR: "/",
  SECRETARIA: "/",
  PROFESSOR: "/",
};

interface ProtectedRouteProps {
  perfis?: Perfil[];
}

// ------------------------------------------------------------
// Protected route
// ------------------------------------------------------------
// Componente
export function ProtectedRoute({ perfis }: ProtectedRouteProps) {
  const { usuario, logout } = useAuth();
  const location = useLocation();
  const expirado = Boolean(usuario && usuario.expiraEm <= Date.now());

  useEffect(() => {
    if (expirado) logout(MENSAGEM_SESSAO_EXPIRADA);
  }, [location.pathname, expirado, logout]);

  if (!usuario || expirado) return <Navigate to="/login" replace />;

  if (perfis && !perfis.includes(usuario.perfil)) {
    return <Navigate to={HOME_POR_PERFIL[usuario.perfil]} replace />;
  }

  return <Outlet />;
}
