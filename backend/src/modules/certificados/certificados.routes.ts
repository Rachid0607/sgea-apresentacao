import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { expirarCheckinsAntes } from "../../utils/checkin";
import { buscaSchema, lerConsulta, paginacaoSchema } from "../../utils/paginacao";
import { AppError } from "../../errors/AppError";
import { certificadoParaDTO, certificadoPublicoParaDTO } from "../../utils/dto";
import { eventosVisiveis } from "../../utils/escopo";
import { certificadosService } from "./certificados.service";

export const certificadosRouter = Router();

const SEM_PROFESSOR = ["ADMINISTRADOR", "SECRETARIA", "ALUNO"] as const;

// ------------------------------------------------------------
// Rotas: certificados
// ------------------------------------------------------------
// Consulta
certificadosRouter.get(
  "/validar/:codigo",
  asyncHandler(async (req, res) => {
    const certificado = await certificadosService.validar(req.params.codigo, req.ip ?? "desconhecido");
    res.json(certificadoPublicoParaDTO(certificado));
  }),
);

// Listagem
certificadosRouter.get(
  "/",
  autenticar,
  autorizar(...SEM_PROFESSOR),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const eventoId = typeof req.query.eventoId === "string" ? req.query.eventoId : undefined;
    let participanteId: string | undefined;
    if (req.usuario!.perfil === "ALUNO") {
      if (!req.usuario!.participanteId) {
        throw AppError.acessoNegado("Esta conta não está vinculada a um participante.");
      }
      participanteId = req.usuario!.participanteId;
    }
    const certificados = await certificadosService.listar({
      eventoId,
      participanteId,
      escopoEvento: eventosVisiveis({ id: req.usuario!.sub, perfil: req.usuario!.perfil }),
    });
    res.json(certificados.map(certificadoParaDTO));
  }),
);

const consultaSituacaoSchema = paginacaoSchema.extend({
  eventoId: z.string().trim().min(1).max(64).optional(),
  busca: buscaSchema,
});
// Listagem
certificadosRouter.get(
  "/situacao",
  autenticar,
  autorizar("ADMINISTRADOR", "SECRETARIA"),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    res.json(
      await certificadosService.situacaoParaGestao({
        ...lerConsulta(consultaSituacaoSchema, req.query),
        escopoEvento: eventosVisiveis({ id: req.usuario!.sub, perfil: req.usuario!.perfil }),
      }),
    );
  }),
);

// Criação
certificadosRouter.post(
  "/emitir/:inscricaoId",
  autenticar,
  autorizar(...SEM_PROFESSOR),
  expirarCheckinsAntes,
  asyncHandler(async (req, res) => {
    const { certificado, novo } = await certificadosService.emitir(req.params.inscricaoId, {
      id: req.usuario!.sub,
      perfil: req.usuario!.perfil,
      participanteId: req.usuario!.participanteId,
    });
    res.status(novo ? 201 : 200).json(certificadoParaDTO(certificado));
  }),
);
