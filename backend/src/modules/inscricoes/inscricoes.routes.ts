import { Router, type Request } from "express";
import { eventosVisiveis, garantirFiltroDeEventoDoProfessor } from "../../utils/escopo";
import { z } from "zod";
import type { StatusPresenca } from "../../types/domain";
import { buscaSchema, lerConsulta, paginacaoSchema } from "../../utils/paginacao";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { inscricaoParaDTO } from "../../utils/dto";
import { inscricoesService } from "./inscricoes.service";
import { inscricaoSchema } from "./inscricoes.schemas";

export const inscricoesRouter = Router();

// ------------------------------------------------------------
// Rotas: inscrições
// ------------------------------------------------------------
// Consulta
function atorDe(req: Request) {
  return { id: req.usuario!.sub, perfil: req.usuario!.perfil, participanteId: req.usuario!.participanteId };
}

// Listagem
inscricoesRouter.get(
  "/",
  autenticar,
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const participanteIdQuery = typeof req.query.participanteId === "string" ? req.query.participanteId : undefined;

    const participanteId = req.usuario!.perfil === "ALUNO" ? req.usuario!.participanteId ?? undefined : participanteIdQuery;
    const eventoId = typeof req.query.eventoId === "string" ? req.query.eventoId : undefined;
    await garantirFiltroDeEventoDoProfessor(atorDe(req), eventoId);

    const inscricoes = await inscricoesService.listar({
      eventoId,
      participanteId,
      status: typeof req.query.status === "string" ? (req.query.status as StatusPresenca) : undefined,
      escopoEvento: eventosVisiveis(atorDe(req)),
    });
    res.json(inscricoes.map(inscricaoParaDTO));
  }),
);

const consultaGestaoSchema = paginacaoSchema.extend({
  eventoId: z.string().trim().min(1).max(64).optional(),
  status: z.enum(["PENDENTE", "SOLICITADO", "PRESENTE", "RECUSADO", "AUSENTE"]).optional(),
  busca: buscaSchema,
});
// Listagem
inscricoesRouter.get(
  "/gestao",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const consulta = lerConsulta(consultaGestaoSchema, req.query);
    await garantirFiltroDeEventoDoProfessor(atorDe(req), consulta.eventoId);
    res.json(await inscricoesService.listarParaGestao({ ...consulta, escopoEvento: eventosVisiveis(atorDe(req)) }));
  }),
);

// Criação
inscricoesRouter.post(
  "/",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  validarCorpo(inscricaoSchema),
  asyncHandler(async (req, res) => {
    const inscricao = await inscricoesService.criarManual(req.body, atorDe(req));
    res.status(201).json(inscricaoParaDTO(inscricao));
  }),
);

// Exclusão
inscricoesRouter.delete(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    await inscricoesService.remover(req.params.id, atorDe(req));
    res.status(204).send();
  }),
);
