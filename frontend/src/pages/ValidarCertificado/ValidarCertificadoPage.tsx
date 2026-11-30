import { Link, useSearchParams } from "react-router-dom";
import { ValidacaoCertificado } from "../../components/certificados/ValidacaoCertificado";

// ------------------------------------------------------------
// Tela: Validar certificado
// ------------------------------------------------------------
// Tela
export function ValidarCertificadoPage() {
  const [parametros] = useSearchParams();

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <p>Validar certificado</p>
          <p style={{ fontSize: 14, fontWeight: 400, color: "var(--gray-500)", margin: "4px 0 0" }}>
            Sistema de Gestão de Eventos Acadêmicos — UMC
          </p>
        </div>

        <ValidacaoCertificado codigoInicial={parametros.get("codigo")} botaoLargo autoFocus />

        <div className="login-links">
          <Link to="/login">Ir para o login</Link>
        </div>
      </div>
    </div>
  );
}
