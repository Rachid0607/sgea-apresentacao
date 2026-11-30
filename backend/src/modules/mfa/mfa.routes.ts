import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autenticarEtapaMfa } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { mfaService } from "./mfa.service";
import { confirmarMfaSchema, desativarMfaSchema, verificarMfaSchema } from "./mfa.schemas";

export const mfaRouter = Router();

// ------------------------------------------------------------
// Rotas: verificação em duas etapas
// ------------------------------------------------------------
// Criação
mfaRouter.post(
  "/verificar",
  autenticarEtapaMfa("mfa_pendente"),
  validarCorpo(verificarMfaSchema),
  asyncHandler(async (req, res) => {
    res.status(200).json(await mfaService.verificarLogin(req.etapaMfa!.usuarioId, req.body));
  }),
);

// Criação
mfaRouter.post(
  "/configuracao",
  autenticar,
  asyncHandler(async (req, res) => {
    res.status(200).json(await mfaService.iniciarConfiguracao(req.usuario!.sub));
  }),
);

// Confirmação
mfaRouter.post(
  "/configuracao/confirmar",
  autenticar,
  validarCorpo(confirmarMfaSchema),
  asyncHandler(async (req, res) => {
    res.status(200).json(await mfaService.confirmarConfiguracao(req.usuario!.sub, req.body.codigo));
  }),
);

// Inativação
mfaRouter.post(
  "/desativar",
  autenticar,
  validarCorpo(desativarMfaSchema),
  asyncHandler(async (req, res) => {
    res.status(200).json(await mfaService.desativar(req.usuario!.sub, req.body));
  }),
);
