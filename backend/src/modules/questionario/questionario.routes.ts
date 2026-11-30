import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { tentativaParaDTO } from "../../utils/dto";
import { eventosVisiveis } from "../../utils/escopo";
import { questionarioService } from "./questionario.service";

export const questionarioRouter = Router();

// ------------------------------------------------------------
// Rotas: questionário
// ------------------------------------------------------------
// Listagem
questionarioRouter.get(
  "/",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const participanteId = typeof req.query.participanteId === "string" ? req.query.participanteId : undefined;
    const tentativas = await questionarioService.listarTodas(participanteId, eventosVisiveis({ id: req.usuario!.sub, perfil: req.usuario!.perfil }));
    res.json(tentativas.map(tentativaParaDTO));
  }),
);
