import { useState, type InputHTMLAttributes } from "react";
import { OlhoFechadoIcon, OlhoIcon } from "./icons";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value: string;
  onChange: (valor: string) => void;
}

// ------------------------------------------------------------
// Password input
// ------------------------------------------------------------
// Componente
export function PasswordInput({ value, onChange, ...resto }: PasswordInputProps) {
  const [visivel, setVisivel] = useState(false);

  return (
    <div className="password-field">
      <input {...resto} type={visivel ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisivel((v) => !v)}
        aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
        tabIndex={-1}
      >
        {visivel ? <OlhoFechadoIcon /> : <OlhoIcon />}
      </button>
    </div>
  );
}
