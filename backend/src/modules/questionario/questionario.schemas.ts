import { z } from "zod";

export const respostasQuestionarioSchema = z.object({
  respostas: z.array(z.number().int().min(0).max(3)).min(1, "Envie ao menos uma resposta."),
});
export type RespostasQuestionarioInput = z.infer<typeof respostasQuestionarioSchema>;
