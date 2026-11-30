import { Router, type Request } from "express";
import { eventosVisiveis } from "../../utils/escopo";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { AppError } from "../../errors/AppError";
import { feedbackParaDTO } from "../../utils/dto";
import { feedbacksService } from "./feedbacks.service";
import { exclusaoPelaEquipeSchema, feedbackSchema } from "./feedbacks.schemas";

export const feedbacksRouter = Router();

// ------------------------------------------------------------
// Rotas: avaliações
// ------------------------------------------------------------
// Verificação
function ehEquipe(perfil: string) {
  return perfil === "ADMINISTRADOR" || perfil === "SECRETARIA";
}

// Consulta
function atorDe(req: Request) {
  return { id: req.usuario!.sub, perfil: req.usuario!.perfil };
}

// Listagem
feedbacksRouter.get(
  "/",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "ALUNO"),
  asyncHandler(async (req, res) => {
    const eventoId = typeof req.query.eventoId === "string" ? req.query.eventoId : undefined;
    const participanteIdQuery = typeof req.query.participanteId === "string" ? req.query.participanteId : undefined;

    const perfil = req.usuario!.perfil;
    const participanteId = ehEquipe(perfil) ? participanteIdQuery : req.usuario!.participanteId ?? undefined;
    if (perfil === "ALUNO" && !participanteId) throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");

    const filtros = { eventoId, participanteId, escopoEvento: eventosVisiveis(atorDe(req)) };
    if (perfil === "ALUNO") {
      res.json((await feedbacksService.listar(filtros)).map(feedbackParaDTO));
      return;
    }
    const feedbacks = await feedbacksService.listarParaGestao(filtros);
    res.json(feedbacks.map((f) => ({ ...feedbackParaDTO(f), participanteNome: f.participanteNome, participanteAtivo: f.participanteAtivo })));
  }),
);

// Listagem
feedbacksRouter.get(
  "/elegiveis",
  autenticar,
  autorizar("ALUNO"),
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    res.json(await feedbacksService.listarEventosElegiveis(participanteId));
  }),
);

// Consulta
feedbacksRouter.get(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "ALUNO"),
  asyncHandler(async (req, res) => {
    const feedback = await feedbacksService.buscarOuFalhar(req.params.id);
    if (!ehEquipe(req.usuario!.perfil) && feedback.participanteId !== req.usuario!.participanteId) {
      throw AppError.acessoNegado();
    }
    res.json(feedbackParaDTO(feedback));
  }),
);

// Criação
feedbacksRouter.post(
  "/",
  autenticar,
  autorizar("ALUNO"),
  validarCorpo(feedbackSchema),
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    await feedbacksService.validarPresencaConfirmada(req.body.eventoId, participanteId);

    const feedback = await feedbacksService.criar(
      req.body.eventoId,
      participanteId,
      req.body.nota,
      req.body.comentario,
      req.usuario!.sub,
    );
    res.status(201).json(feedbackParaDTO(feedback));
  }),
);

// Edição
feedbacksRouter.put(
  "/:id",
  autenticar,
  asyncHandler(async (req) => {
    throw AppError.acessoNegado(
      ehEquipe(req.usuario!.perfil)
        ? "A equipe não edita feedback de aluno — só pode excluí-lo, informando o motivo."
        : "O feedback não pode ser editado depois de enviado. Exclua e envie um novo.",
    );
  }),
);

// Exclusão
feedbacksRouter.delete(
  "/:id",
  autenticar,
  asyncHandler(async (req, res, next) => {
    if (ehEquipe(req.usuario!.perfil)) return next();
    if (req.usuario!.perfil === "PROFESSOR") throw AppError.acessoNegado("O professor não acessa as avaliações.");
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    await feedbacksService.excluirPeloAluno(req.params.id, participanteId, req.usuario!.sub);
    res.status(204).send();
  }),
  validarCorpo(exclusaoPelaEquipeSchema),
  asyncHandler(async (req, res) => {
    await feedbacksService.excluirPelaEquipe(req.params.id, req.body.motivo, req.usuario!.sub);
    res.status(204).send();
  }),
);
