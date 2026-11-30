import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

// ------------------------------------------------------------
// Voltar da página legal
// ------------------------------------------------------------
// Componente
export function VoltarDaPaginaLegal() {
  const { usuario } = useAuth();
  return usuario ? <Link to="/minha-conta">Voltar para Minha conta</Link> : <Link to="/cadastro">Voltar para o cadastro</Link>;
}
