import { Router, type NextFunction, type Request, type Response } from "express";
import { AppError } from "../../errors/AppError";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { alunoParaProfessorDTO, participanteComContaParaDTO, participanteParaDTO } from "../../utils/dto";
import { LIMITE_BUSCA_ALUNOS, LIMITE_MAXIMO_BUSCA_ALUNOS, participantesService } from "./participantes.service";
import { MENSAGEM_EMAIL_FIXO, participanteUpdateSchema } from "./participantes.schemas";

export const participantesRouter = Router();

// ------------------------------------------------------------
// Rotas: participantes
// ------------------------------------------------------------
// Listagem
participantesRouter.get(
  "/alunos",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  asyncHandler(async (req, res) => {
    const busca = typeof req.query.busca === "string" ? req.query.busca : undefined;
    const limitePedido = Number(req.query.limite);
    const maximo = req.usuario!.perfil === "PROFESSOR" ? LIMITE_BUSCA_ALUNOS : LIMITE_MAXIMO_BUSCA_ALUNOS;
    const limite = Number.isInteger(limitePedido) && limitePedido > 0 ? Math.min(limitePedido, maximo) : LIMITE_BUSCA_ALUNOS;
    const alunos = await participantesService.listarAlunos(busca, limite);
    res.json(alunos.map(req.usuario!.perfil === "PROFESSOR" ? alunoParaProfessorDTO : participanteParaDTO));
  }),
);

participantesRouter.use(autenticar, autorizar("ADMINISTRADOR", "SECRETARIA"));


// Listagem
participantesRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const participantes = await participantesService.listar();
    res.json(participantes.map(participanteComContaParaDTO));
  }),
);


// Consulta
participantesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const participante = await participantesService.buscarOuFalhar(req.params.id);
    res.json(participanteParaDTO(participante));
  }),
);

// Recusa
function recusarEmail(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === "object" && "email" in req.body) {
    throw AppError.validacao(MENSAGEM_EMAIL_FIXO, [{ campo: "email", mensagem: MENSAGEM_EMAIL_FIXO }]);
  }
  next();
}

// Edição
participantesRouter.put(
  "/:id",
  recusarEmail,
  validarCorpo(participanteUpdateSchema),
  asyncHandler(async (req, res) => {
    const participante = await participantesService.atualizar(req.params.id, req.body, req.usuario!.sub);
    res.json(participanteParaDTO(participante));
  }),
);

// Exclusão
participantesRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    await participantesService.remover(req.params.id, req.usuario!.sub);
    res.status(204).send();
  }),
);
