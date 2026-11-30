import { Router, type Request } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { inscricaoParaDTO } from "../../utils/dto";
import { checkinService } from "./checkin.service";

export const checkinRouter = Router();

checkinRouter.use(autenticar, autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"), expirarCheckinsAntes);

// ------------------------------------------------------------
// Rotas: check-in
// ------------------------------------------------------------
// Consulta
function atorDe(req: Request) {
  return { id: req.usuario!.sub, perfil: req.usuario!.perfil };
}

// Listagem
checkinRouter.get(
  "/eventos",
  asyncHandler(async (req, res) => {
    res.json(await checkinService.eventosComJanelaAberta(atorDe(req)));
  }),
);

// Consulta
checkinRouter.get(
  "/eventos/:eventoId",
  asyncHandler(async (req, res) => {
    res.json(await checkinService.painel(req.params.eventoId, atorDe(req)));
  }),
);

// Aprovação
checkinRouter.post(
  "/eventos/:eventoId/aprovar-todos",
  asyncHandler(async (req, res) => {
    res.json(await checkinService.aprovarTodos(req.params.eventoId, atorDe(req)));
  }),
);

// Aprovação
checkinRouter.post(
  "/inscricoes/:id/aprovar",
  asyncHandler(async (req, res) => {
    res.json(inscricaoParaDTO(await checkinService.decidir(req.params.id, "APROVAR", atorDe(req))));
  }),
);
// Recusa
checkinRouter.post(
  "/inscricoes/:id/recusar",
  asyncHandler(async (req, res) => {
    res.json(inscricaoParaDTO(await checkinService.decidir(req.params.id, "RECUSAR", atorDe(req))));
  }),
);
