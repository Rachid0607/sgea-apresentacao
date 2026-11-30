import { Router, type Request } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { eventoParaDTO, inscricaoParaDTO, tentativaParaDTO } from "../../utils/dto";
import { AppError } from "../../errors/AppError";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { checkinService } from "../checkin/checkin.service";
import { inscricoesService } from "../inscricoes/inscricoes.service";
import { questionarioService } from "../questionario/questionario.service";
import { respostasQuestionarioSchema } from "../questionario/questionario.schemas";
import { recusaSchema, reenvioSchema } from "../aprovacoes/aprovacoes.schemas";
import { eventosService } from "./eventos.service";
import { lerConsulta } from "../../utils/paginacao";
import { expirarCheckins } from "../../utils/checkin";
import { buscaEventosSchema, cancelamentoEventoSchema, eventoSchema, eventoUpdateSchema, intervaloEventosSchema, propostaEventoSchema } from "./eventos.schemas";

export const eventosRouter = Router();

// ------------------------------------------------------------
// Rotas: eventos
// ------------------------------------------------------------
// Consulta
function atorDe(req: Request) {
  return { id: req.usuario!.sub, perfil: req.usuario!.perfil, participanteId: req.usuario!.participanteId };
}

const SITUACOES = ["PENDENTE", "APROVADO", "RECUSADO"] as const;

// Listagem
eventosRouter.get(
  "/",
  autenticar,
  asyncHandler(async (req, res) => {
    const paraAluno = req.usuario!.perfil === "ALUNO";
    if (!paraAluno && (req.query.de !== undefined || req.query.ate !== undefined)) {
      const intervalo = lerConsulta(intervaloEventosSchema, req.query);
      await expirarCheckins(req.usuario!.sub);
      const { eventos, salasOcupadas } = await eventosService.calendario(atorDe(req), intervalo);
      res.json({ eventos: eventos.map((e) => eventoParaDTO(e, false)), salasOcupadas });
      return;
    }
    const situacao = SITUACOES.find((s) => s === req.query.situacao);
    const eventos = await eventosService.listar(atorDe(req), situacao);
    res.json(eventos.map((e) => eventoParaDTO(e, paraAluno)));
  }),
);

// Listagem
eventosRouter.get(
  "/busca",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  asyncHandler(async (req, res) => {
    const busca = lerConsulta(buscaEventosSchema, req.query);
    await expirarCheckins(req.usuario!.sub);
    const { itens, limite, temMais } = await eventosService.buscar(atorDe(req), busca);
    res.json({ itens: itens.map((e) => eventoParaDTO(e, false)), limite, temMais });
  }),
);

// Consulta
eventosRouter.get(
  "/:id",
  autenticar,
  asyncHandler(async (req, res) => {
    const evento = await eventosService.buscarOuFalhar(req.params.id, atorDe(req));
    const paraAluno = req.usuario!.perfil === "ALUNO";
    res.json(eventoParaDTO(evento, paraAluno));
  }),
);

// Criação
eventosRouter.post(
  "/",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  validarCorpo(eventoSchema),
  asyncHandler(async (req, res) => {
    const evento = await eventosService.criar(req.body, atorDe(req));
    res.status(201).json(eventoParaDTO(evento, false));
  }),
);

// Edição
eventosRouter.put(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  validarCorpo(eventoUpdateSchema),
  asyncHandler(async (req, res) => {
    const { evento, propostaEnviada, avisoInscritos } = await eventosService.atualizar(req.params.id, req.body, atorDe(req));
    res.json({ ...eventoParaDTO(evento, false), propostaEnviada, avisoInscritos });
  }),
);

// Edição
eventosRouter.put(
  "/:id/proposta",
  autenticar,
  autorizar("PROFESSOR"),
  validarCorpo(propostaEventoSchema),
  asyncHandler(async (req, res) => {
    res.json(eventoParaDTO(await eventosService.editarProposta(req.params.id, req.body, atorDe(req)), false));
  }),
);
// Exclusão
eventosRouter.delete(
  "/:id/proposta",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  asyncHandler(async (req, res) => {
    res.json(eventoParaDTO(await eventosService.cancelarProposta(req.params.id, atorDe(req)), false));
  }),
);
// Aprovação
eventosRouter.post(
  "/:id/proposta/aprovar",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  asyncHandler(async (req, res) => {
    const { evento, avisoInscritos } = await eventosService.aprovarProposta(req.params.id, atorDe(req));
    res.json({ ...eventoParaDTO(evento, false), avisoInscritos });
  }),
);
// Recusa
eventosRouter.post(
  "/:id/proposta/recusar",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  validarCorpo(recusaSchema),
  asyncHandler(async (req, res) => {
    res.json(eventoParaDTO(await eventosService.recusarProposta(req.params.id, req.body.motivo, atorDe(req)), false));
  }),
);

// Exclusão
eventosRouter.delete(
  "/:id",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  asyncHandler(async (req, res) => {
    await eventosService.remover(req.params.id, atorDe(req));
    res.status(204).send();
  }),
);

// Aprovação
eventosRouter.post(
  "/:id/aprovar",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  asyncHandler(async (req, res) => {
    res.json(eventoParaDTO(await eventosService.aprovar(req.params.id, atorDe(req)), false));
  }),
);
// Recusa
eventosRouter.post(
  "/:id/recusar",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  validarCorpo(recusaSchema),
  asyncHandler(async (req, res) => {
    res.json(eventoParaDTO(await eventosService.recusar(req.params.id, req.body.motivo, atorDe(req)), false));
  }),
);
// Cancelamento
eventosRouter.post(
  "/:id/cancelar",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  validarCorpo(cancelamentoEventoSchema),
  asyncHandler(async (req, res) => {
    const { evento, avisoInscritos, professorAvisado } = await eventosService.cancelar(req.params.id, req.body.motivo, atorDe(req));
    res.json({ ...eventoParaDTO(evento, false), avisoInscritos, professorAvisado });
  }),
);
// Reenvio
eventosRouter.post(
  "/:id/reenviar",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  validarCorpo(reenvioSchema),
  asyncHandler(async (req, res) => {
    res.json(eventoParaDTO(await eventosService.reenviar(req.params.id, req.body.resposta, atorDe(req)), false));
  }),
);
// Listagem
eventosRouter.get(
  "/:id/historico",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA", "PROFESSOR"),
  asyncHandler(async (req, res) => {
    res.json(await eventosService.historico(req.params.id, atorDe(req)));
  }),
);

// Criação
eventosRouter.post(
  "/:eventoId/inscricoes",
  autenticar,
  autorizar("ALUNO"),
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    const { inscricao, emailConfirmacaoEnviado } = await eventosService.autoinscrever(
      req.params.eventoId,
      participanteId,
      req.usuario!.sub,
    );
    res.status(201).json({ ...inscricaoParaDTO(inscricao), emailConfirmacaoEnviado });
  }),
);

// Exclusão
eventosRouter.delete(
  "/:eventoId/inscricoes",
  autenticar,
  autorizar("ALUNO"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    await inscricoesService.cancelarPeloAluno(req.params.eventoId, participanteId, req.usuario!.sub);
    res.status(204).send();
  }),
);

// Criação
eventosRouter.post(
  "/:eventoId/checkin",
  autenticar,
  autorizar("ALUNO"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    const inscricao = await checkinService.solicitar(req.params.eventoId, participanteId, req.usuario!.sub);
    res.json(inscricaoParaDTO(inscricao));
  }),
);

// Listagem
eventosRouter.get(
  "/:eventoId/questionario",
  autenticar,
  asyncHandler(async (req, res) => {
    const evento = await eventosService.buscarOuFalhar(req.params.eventoId, atorDe(req));
    res.json(eventoParaDTO(evento, true).questionario);
  }),
);

// Criação
eventosRouter.post(
  "/:eventoId/questionario/respostas",
  autenticar,
  autorizar("ALUNO"),
  expirarCheckinsAntes,
  validarCorpo(respostasQuestionarioSchema),
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    const tentativa = await questionarioService.responder(req.params.eventoId, participanteId, req.body, req.usuario!.sub);
    res.status(201).json(tentativaParaDTO(tentativa));
  }),
);

// Listagem
eventosRouter.get(
  "/:eventoId/questionario/tentativas",
  autenticar,
  autorizar("ALUNO"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const participanteId = req.usuario!.participanteId;
    if (!participanteId) {
      throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
    }
    const tentativas = await questionarioService.listarTentativas(req.params.eventoId, participanteId);
    res.json(tentativas.map(tentativaParaDTO));
  }),
);
