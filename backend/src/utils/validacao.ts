export const REGEX_NOME = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'\s-]*$/;
export const REGEX_RGM = /^[0-9]{11}$/;

// ------------------------------------------------------------
// Validação
// ------------------------------------------------------------
// Conversão
export function normalizarRgm(valor: string): string {
  return valor.replace(/\D/g, "");
}

export const SENHA_MIN_CARACTERES = 8;
export const SENHA_MAX_CARACTERES = 64;
export const MENSAGEM_REGRA_SENHA =
  "A senha deve ter de 8 a 64 caracteres, com pelo menos uma letra maiúscula, um número e um caractere especial.";

export interface RequisitosSenha {
  minimo: boolean;
  maximo: boolean;
  maiuscula: boolean;
  numero: boolean;
  especial: boolean;
}

// Formatação
export function requisitosDaSenha(senha: string): RequisitosSenha {
  const tamanho = Array.from(senha).length;
  return {
    minimo: tamanho >= SENHA_MIN_CARACTERES,
    maximo: tamanho <= SENHA_MAX_CARACTERES,
    maiuscula: /\p{Lu}/u.test(senha),
    numero: /[0-9]/.test(senha),
    especial: /[^\p{L}\p{N}\s]/u.test(senha),
  };
}

// Formatação
export function senhaAtendeRegras(senha: string): boolean {
  return Object.values(requisitosDaSenha(senha)).every(Boolean);
}

// Conversão
export function normalizarEmail(valor: string): string {
  return valor.trim().toLowerCase();
}
