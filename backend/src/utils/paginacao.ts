import { z, type ZodType } from "zod";
import { AppError } from "../errors/AppError";

export const TAMANHO_PAGINA_PADRAO = 50;
export const TAMANHO_PAGINA_MAXIMO = 100;

export const paginacaoSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(TAMANHO_PAGINA_MAXIMO).default(TAMANHO_PAGINA_PADRAO),
});

export const buscaSchema = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((valor) => valor || undefined);

export interface Pagina<T> {
  itens: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ------------------------------------------------------------
// Paginação
// ------------------------------------------------------------
// Montagem
export function montarPagina<T>(itens: T[], total: number, page: number, pageSize: number): Pagina<T> {
  return { itens, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

// Consulta
export function lerConsulta<T>(schema: ZodType<T, z.ZodTypeDef, unknown>, query: unknown): T {
  const consulta = schema.safeParse(query);
  if (!consulta.success) {
    throw AppError.validacao(
      "Parâmetros de consulta inválidos.",
      consulta.error.issues.map((issue) => ({ campo: issue.path.join(".") || "(consulta)", mensagem: issue.message })),
    );
  }
  return consulta.data;
}
