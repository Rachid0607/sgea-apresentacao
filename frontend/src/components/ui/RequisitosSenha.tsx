import { requisitosDaSenha, SENHA_MAX_CARACTERES } from "../../utils/validacao";

interface RequisitosSenhaProps {
  senha: string;
  id?: string;
}

const ITENS = [
  { chave: "minimo", texto: "Mínimo de 8 caracteres" },
  { chave: "maiuscula", texto: "Uma letra maiúscula" },
  { chave: "numero", texto: "Um número" },
  { chave: "especial", texto: "Um caractere especial (ex.: ! @ # $ %)" },
] as const;

// ------------------------------------------------------------
// Requisitos senha
// ------------------------------------------------------------
// Componente
export function RequisitosSenha({ senha, id }: RequisitosSenhaProps) {
  const requisitos = requisitosDaSenha(senha);

  return (
    <div className="requisitos-senha" id={id}>
      <p className="requisitos-senha-titulo">A senha precisa ter:</p>
      <ul aria-live="polite">
        {ITENS.map((item) => {
          const ok = requisitos[item.chave];
          return (
            <li key={item.chave} className={ok ? "requisito-ok" : "requisito-pendente"}>
              <span className="requisito-icone" aria-hidden="true">
                {ok ? "✓" : "•"}
              </span>
              {item.texto}
              <span className="visualmente-oculto">{ok ? " (cumprido)" : " (pendente)"}</span>
            </li>
          );
        })}
      </ul>
      {!requisitos.maximo && (
        <p className="form-error" role="alert">
          A senha pode ter no máximo {SENHA_MAX_CARACTERES} caracteres.
        </p>
      )}
    </div>
  );
}
