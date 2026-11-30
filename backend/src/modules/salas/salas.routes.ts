import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { salaParaDTO } from "../../utils/dto";
import { ocupacaoPorSala } from "../../utils/ocupacao";
import { salasService } from "./salas.service";
import { salaSchema, salaUpdateSchema } from "./salas.schemas";

export const salasRouter = Router();

// ------------------------------------------------------------
// Rotas: salas
// ------------------------------------------------------------
// Listagem
salasRouter.get(
  "/",
  autenticar,
  asyncHandler(async (req, res) => {
    const salas = await salasService.listar();
    const perfil = req.usuario!.perfil;
    if (perfil !== "ADMINISTRADOR" && perfil !== "SECRETARIA") {
      res.json(salas.map(salaParaDTO));
      return;
    }
    const ocupacao = await ocupacaoPorSala();
    res.json(
      salas.map((sala) => ({
        ...salaParaDTO(sala),
        eventosRealizados: ocupacao.get(sala.id)?.eventosRealizados ?? 0,
        ocupacaoMedia: ocupacao.get(sala.id)?.ocupacaoMedia ?? null,
      })),
    );
  }),
);

// Consulta
salasRouter.get(
  "/:id",
  autenticar,
  asyncHandler(async (req, res) => {
    const sala = await salasService.buscarOuFalhar(req.params.id);
    res.json(salaParaDTO(sala));
  }),
);

// Criação
salasRouter.post(
  "/",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  validarCorpo(salaSchema),
  asyncHandler(async (req, res) => {
    const sala = await salasService.criar(req.body, req.usuario!.sub);
    res.status(201).json(salaParaDTO(sala));
  }),
);

// Edição
salasRouter.put(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  validarCorpo(salaUpdateSchema),
  asyncHandler(async (req, res) => {
    const sala = await salasService.atualizar(req.params.id, req.body, req.usuario!.sub);
    res.json(salaParaDTO(sala));
  }),
);

// Exclusão
salasRouter.delete(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  asyncHandler(async (req, res) => {
    await salasService.remover(req.params.id, req.usuario!.sub);
    res.status(204).send();
  }),
);
