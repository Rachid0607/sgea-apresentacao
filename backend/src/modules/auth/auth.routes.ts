import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar } from "../../middleware/auth";
import { validarCorpo } from "../../middleware/validate";
import { authController } from "./auth.controller";
import { professoresService } from "../professores/professores.service";
import { trocaSenhaService } from "./troca-senha.service";
import {
  alterarSenhaSchema,
  confirmarCadastroSchema,
  confirmarRecuperacaoSchema,
  loginSchema,
  consultaConviteSchema,
  primeiroAcessoSchema,
  reenviarCodigoCadastroSchema,
  registroSchema,
  solicitarRecuperacaoSchema,
} from "./auth.schemas";

export const authRouter = Router();

// ------------------------------------------------------------
// Rotas: autenticação
// ------------------------------------------------------------
// Criação
authRouter.post("/registro", validarCorpo(registroSchema), asyncHandler(authController.registrar));
// Confirmação
authRouter.post("/registro/confirmar", validarCorpo(confirmarCadastroSchema), asyncHandler(authController.confirmarCadastro));
// Reenvio
authRouter.post(
  "/registro/reenviar-codigo",
  validarCorpo(reenviarCodigoCadastroSchema),
  asyncHandler(authController.reenviarCodigoCadastro),
);
// Criação
authRouter.post(
  "/primeiro-acesso/convite",
  validarCorpo(consultaConviteSchema),
  asyncHandler(async (req, res) => {
    res.json(await professoresService.consultarConvite(req.body, req.ip ?? "desconhecido"));
  }),
);
// Criação
authRouter.post(
  "/primeiro-acesso",
  validarCorpo(primeiroAcessoSchema),
  asyncHandler(async (req, res) => {
    await professoresService.concluirPrimeiroAcesso(req.body, req.ip ?? "desconhecido");
    res.status(200).json({});
  }),
);
// Autenticação
authRouter.post("/login", validarCorpo(loginSchema), asyncHandler(authController.login));
// Criação
authRouter.post(
  "/recuperacao-senha",
  validarCorpo(solicitarRecuperacaoSchema),
  asyncHandler(authController.solicitarRecuperacao),
);
// Confirmação
authRouter.post(
  "/recuperacao-senha/confirmar",
  validarCorpo(confirmarRecuperacaoSchema),
  asyncHandler(authController.confirmarRecuperacao),
);
// Confirmação
authRouter.post("/aceitar-termos", autenticar, asyncHandler(authController.aceitarTermos));
// Criação
authRouter.post(
  "/alterar-senha",
  autenticar,
  validarCorpo(alterarSenhaSchema),
  asyncHandler(async (req, res) => {
    res.status(200).json(await trocaSenhaService.alterarSenha(req.usuario!.sub, req.body));
  }),
);
