import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { AppError } from "../../errors/AppError";
import { prisma } from "../../db/prisma";
import { usuarioParaDTO } from "../../utils/dto";
import { COM_RGM, usuarioParaDominio } from "../auth/auth.service";
import { mfaService } from "../mfa/mfa.service";
import { registrarAuditoria } from "../../utils/auditoria";
import { chavesDaConta, limparTentativas } from "../../utils/limiteAcesso";

export const usuariosRouter = Router();

// ------------------------------------------------------------
// Rotas: usuários
// ------------------------------------------------------------
// Listagem
usuariosRouter.get(
  "/me",
  autenticar,
  asyncHandler(async (req, res) => {
    const usuario = await prisma.usuario.findUnique({
      where: { id: req.usuario!.sub },
      include: { participante: { select: COM_RGM } },
    });
    if (!usuario) throw AppError.naoAutenticado();
    res.status(200).json(usuarioParaDTO(usuarioParaDominio(usuario)));
  }),
);

// Exclusão
usuariosRouter.delete(
  "/:id/bloqueio",
  autenticar,
  autorizar("ADMINISTRADOR"),
  asyncHandler(async (req, res) => {
    const usuario = await prisma.usuario.findUnique({ where: { id: req.params.id } });
    if (!usuario) throw AppError.naoEncontrado("USUARIO_NAO_ENCONTRADO", "Usuário não encontrado.");

    await Promise.all(chavesDaConta(usuario).map(limparTentativas));
    await registrarAuditoria(req.usuario!.sub, "BLOQUEIO_LOGIN_REMOVIDO", `usuário ${usuario.id}`);

    res.status(204).send();
  }),
);

// Exclusão
usuariosRouter.delete(
  "/:id/2fa",
  autenticar,
  autorizar("ADMINISTRADOR"),
  asyncHandler(async (req, res) => {
    await mfaService.resetar(req.params.id, req.usuario!.sub, "resetado por administrador");
    res.status(204).send();
  }),
);
