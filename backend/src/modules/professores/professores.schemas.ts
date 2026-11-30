import { z } from "zod";
import { REGEX_NOME, normalizarEmail } from "../../utils/validacao";

export const DOMINIO_EQUIPE = "@umc.br";

export const contaEquipeSchema = z.object({
  nomeCompleto: z.string().trim().min(1, "Informe o nome completo.").regex(REGEX_NOME, "Nome deve conter apenas letras."),
  email: z
    .string()
    .trim()
    .email("E-mail inválido.")
    .transform(normalizarEmail)
    .refine((email) => email.endsWith(DOMINIO_EQUIPE), {
      message: `O e-mail precisa ser institucional (terminar com ${DOMINIO_EQUIPE}).`,
    }),
  perfil: z.enum(["PROFESSOR", "SECRETARIA"], { message: "Escolha o perfil: Professor ou Secretaria." }).optional(),
});
export type ContaEquipeInput = z.infer<typeof contaEquipeSchema>;

export const filtroEquipeSchema = z.object({ perfil: z.enum(["PROFESSOR", "SECRETARIA"]).optional() });

export const inativacaoProfessorSchema = z.object({
  motivo: z.string().trim().min(3, "Informe o motivo da inativação.").max(500, "O motivo pode ter no máximo 500 caracteres."),
  transferirPara: z.union([z.literal("EQUIPE"), z.string().uuid("Professor de destino inválido.")]).optional(),
});
export type InativacaoProfessorInput = z.infer<typeof inativacaoProfessorSchema>;
