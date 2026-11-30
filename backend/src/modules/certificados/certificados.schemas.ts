import { z } from "zod";

export const ALFABETO_CODIGO_VALIDACAO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const TAMANHO_CODIGO_VALIDACAO = 12;

export const codigoValidacaoSchema = z
  .string()
  .transform((texto) =>
    texto
      .toUpperCase()
      .replace(/[\s-]/g, "")
      .replace(/O/g, "0")
      .replace(/[IL]/g, "1"),
  )
  .pipe(z.string().regex(new RegExp(`^[${ALFABETO_CODIGO_VALIDACAO}]{${TAMANHO_CODIGO_VALIDACAO}}$`)));
