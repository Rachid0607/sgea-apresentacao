import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { dashboardService } from "./dashboard.service";

export const dashboardRouter = Router();

dashboardRouter.use(autenticar, autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"));

dashboardRouter.use(expirarCheckinsAntes);

// ------------------------------------------------------------
// Rotas: painel
// ------------------------------------------------------------
// Listagem
dashboardRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json(await dashboardService.resumo({ id: req.usuario!.sub, perfil: req.usuario!.perfil }));
  }),
);
