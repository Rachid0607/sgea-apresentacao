import { Router, type Request } from "express";
import { AppError } from "../../errors/AppError";
import { autenticar, autorizar } from "../../middleware/auth";
import { asyncHandler } from "../../utils/asyncHandler";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { titularService } from "./titular.service";

export const titularRouter = Router();

titularRouter.use(autenticar, autorizar("ALUNO"), (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// ------------------------------------------------------------
// Rotas: direitos do titular
// ------------------------------------------------------------
// Consulta
function participanteDoToken(req: Request): string {
  const participanteId = req.usuario!.participanteId;
  if (!participanteId) {
    throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
  }
  return participanteId;
}

// Listagem
titularRouter.get(
  "/",
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    res.json(await titularService.meusDados(participanteDoToken(req)));
  }),
);
