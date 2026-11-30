import { Router, type Request } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { AppError } from "../../errors/AppError";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import type { Ator } from "../../utils/escopo";
import { professoresService } from "./professores.service";
import { contaEquipeSchema, filtroEquipeSchema, inativacaoProfessorSchema } from "./professores.schemas";

export const professoresRouter = Router();

professoresRouter.use(autenticar, autorizar("ADMINISTRADOR", "SECRETARIA"));

// ------------------------------------------------------------
// Rotas: equipe e professores
// ------------------------------------------------------------
// Consulta
function atorDe(req: Request): Ator {
  return { id: req.usuario!.sub, perfil: req.usuario!.perfil };
}

// Listagem
professoresRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const filtro = filtroEquipeSchema.safeParse(req.query);
    if (!filtro.success) throw AppError.validacao("Filtro inválido.", [{ campo: "perfil", mensagem: "Perfil inválido." }]);
    res.json(await professoresService.listar(atorDe(req), filtro.data.perfil));
  }),
);

// Criação
professoresRouter.post(
  "/",
  validarCorpo(contaEquipeSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await professoresService.criar(req.body, atorDe(req)));
  }),
);

// Reenvio
professoresRouter.post(
  "/:id/reenviar-convite",
  asyncHandler(async (req, res) => {
    res.json(await professoresService.reenviarConvite(req.params.id, atorDe(req)));
  }),
);

// Listagem
professoresRouter.get(
  "/:id/eventos-em-aberto",
  asyncHandler(async (req, res) => {
    res.json(await professoresService.listarEventosEmAberto(req.params.id, atorDe(req)));
  }),
);

// Inativação
professoresRouter.post(
  "/:id/inativar",
  validarCorpo(inativacaoProfessorSchema),
  asyncHandler(async (req, res) => {
    res.json(await professoresService.inativar(req.params.id, req.body, atorDe(req)));
  }),
);

// Ativação
professoresRouter.post(
  "/:id/reativar",
  asyncHandler(async (req, res) => {
    res.json(await professoresService.reativar(req.params.id, atorDe(req)));
  }),
);

// Exclusão
professoresRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json(await professoresService.excluir(req.params.id, atorDe(req)));
  }),
);
