import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { asyncHandler } from "../../utils/asyncHandler";
import { autenticar, autorizar } from "../../middleware/auth";
import { AppError } from "../../errors/AppError";
import { prisma } from "../../db/prisma";

export const auditoriaRouter = Router();

auditoriaRouter.use(autenticar, autorizar("ADMINISTRADOR"));

const SEM_RESPONSAVEL = "sem-responsavel";

const consultaSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
    acao: z.string().trim().min(1).max(60).optional(),
    usuarioId: z.string().trim().min(1).max(64).optional(),
    de: z.string().datetime({ offset: true }).optional(),
    ate: z.string().datetime({ offset: true }).optional(),
  })
  .refine((q) => !q.de || !q.ate || new Date(q.de) <= new Date(q.ate), {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["de"],
  });

// ------------------------------------------------------------
// Rotas: auditoria
// ------------------------------------------------------------
// Listagem
auditoriaRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const consulta = consultaSchema.safeParse(req.query);
    if (!consulta.success) {
      throw AppError.validacao(
        "Parâmetros de consulta inválidos.",
        consulta.error.issues.map((issue) => ({ campo: issue.path.join(".") || "(consulta)", mensagem: issue.message })),
      );
    }
    const { page, pageSize, acao, usuarioId, de, ate } = consulta.data;

    const where: Prisma.LogAuditoriaWhereInput = {
      acao,
      usuarioId: usuarioId === SEM_RESPONSAVEL ? null : usuarioId,
      criadoEm: de || ate ? { gte: de ? new Date(de) : undefined, lte: ate ? new Date(ate) : undefined } : undefined,
    };

    const [total, logs] = await prisma.$transaction([
      prisma.logAuditoria.count({ where }),
      prisma.logAuditoria.findMany({
        where,
        orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { usuario: true },
      }),
    ]);

    res.json({
      itens: logs.map((log) => {
        const copiaDoNome = log.atorNome;
        return {
          id: log.id,
          acao: log.acao,
          detalhe: log.detalhe,
          criadoEm: log.criadoEm.toISOString(),
          usuarioId: log.usuarioId,
          atorNome: log.usuario ? log.usuario.nome : copiaDoNome,
          atorRemovido: !log.usuario && Boolean(copiaDoNome),
        };
      }),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }),
);

// Listagem
auditoriaRouter.get(
  "/responsaveis",
  asyncHandler(async (_req, res) => {
    const grupos = await prisma.logAuditoria.groupBy({ by: ["usuarioId"], where: { usuarioId: { not: null } } });
    const ids = grupos.map((g) => g.usuarioId).filter((id): id is string => id !== null);
    const usuarios = await prisma.usuario.findMany({ where: { id: { in: ids } } });

    res.json(
      usuarios
        .map((u) => ({ id: u.id, nome: u.nome }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    );
  }),
);
