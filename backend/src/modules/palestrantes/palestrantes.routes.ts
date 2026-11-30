import { Router, type Request } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { palestranteParaDTO } from "../../utils/dto";
import { ehEquipe } from "../../utils/escopo";
import type { Palestrante } from "../../types/domain";
import { recusaSchema, reenvioSchema } from "../aprovacoes/aprovacoes.schemas";
import { palestrantesService } from "./palestrantes.service";
import { palestranteSchema, palestranteUpdateSchema, propostaPalestranteSchema } from "./palestrantes.schemas";

export const palestrantesRouter = Router();

// ------------------------------------------------------------
// Rotas: palestrantes
// ------------------------------------------------------------
// Consulta
function atorDe(req: Request) {
  return { id: req.usuario!.sub, perfil: req.usuario!.perfil };
}

// Conversão
function paraResposta(req: Request, palestrante: Palestrante) {
  const completo = ehEquipe(req.usuario!.perfil) || (req.usuario!.perfil === "PROFESSOR" && palestrante.criadoPorId === req.usuario!.sub);
  return palestranteParaDTO(palestrante, completo);
}

const SITUACOES = ["PENDENTE", "APROVADO", "RECUSADO"] as const;

// Listagem
palestrantesRouter.get(
  "/",
  autenticar,
  asyncHandler(async (req, res) => {
    const situacao = SITUACOES.find((s) => s === req.query.situacao);
    const palestrantes = await palestrantesService.listar(atorDe(req), situacao);
    res.json(palestrantes.map((p) => paraResposta(req, p)));
  }),
);

// Consulta
palestrantesRouter.get(
  "/:id",
  autenticar,
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.buscarOuFalhar(req.params.id, atorDe(req))));
  }),
);

// Listagem
palestrantesRouter.get(
  "/:id/historico",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  asyncHandler(async (req, res) => {
    res.json(await palestrantesService.historico(req.params.id, atorDe(req)));
  }),
);

// Criação
palestrantesRouter.post(
  "/",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  validarCorpo(palestranteSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(paraResposta(req, await palestrantesService.criar(req.body, atorDe(req))));
  }),
);

// Edição
palestrantesRouter.put(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  validarCorpo(palestranteUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.atualizar(req.params.id, req.body, atorDe(req))));
  }),
);

// Reenvio
palestrantesRouter.post(
  "/:id/reenviar",
  autenticar,
  autorizar("PROFESSOR"),
  validarCorpo(reenvioSchema),
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.reenviar(req.params.id, req.body.resposta, atorDe(req))));
  }),
);

// Edição
palestrantesRouter.put(
  "/:id/proposta",
  autenticar,
  autorizar("PROFESSOR"),
  validarCorpo(propostaPalestranteSchema),
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.editarProposta(req.params.id, req.body, atorDe(req))));
  }),
);
// Exclusão
palestrantesRouter.delete(
  "/:id/proposta",
  autenticar,
  autorizar("PROFESSOR"),
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.cancelarProposta(req.params.id, atorDe(req))));
  }),
);

palestrantesRouter.use(autenticar, autorizar("ADMINISTRADOR", "SECRETARIA"));

// Aprovação
palestrantesRouter.post(
  "/:id/proposta/aprovar",
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.aprovarProposta(req.params.id, atorDe(req))));
  }),
);

// Recusa
palestrantesRouter.post(
  "/:id/proposta/recusar",
  validarCorpo(recusaSchema),
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.recusarProposta(req.params.id, req.body.motivo, atorDe(req))));
  }),
);

// Aprovação
palestrantesRouter.post(
  "/:id/aprovar",
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.aprovar(req.params.id, atorDe(req))));
  }),
);

// Recusa
palestrantesRouter.post(
  "/:id/recusar",
  validarCorpo(recusaSchema),
  asyncHandler(async (req, res) => {
    res.json(paraResposta(req, await palestrantesService.recusar(req.params.id, req.body.motivo, atorDe(req))));
  }),
);

// Exclusão
palestrantesRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    await palestrantesService.remover(req.params.id, atorDe(req));
    res.status(204).send();
  }),
);
