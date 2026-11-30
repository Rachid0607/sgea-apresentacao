import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { authRouter } from "./modules/auth/auth.routes";
import { mfaRouter } from "./modules/mfa/mfa.routes";
import { usuariosRouter } from "./modules/usuarios/usuarios.routes";
import { eventosRouter } from "./modules/eventos/eventos.routes";
import { salasRouter } from "./modules/salas/salas.routes";
import { palestrantesRouter } from "./modules/palestrantes/palestrantes.routes";
import { participantesRouter } from "./modules/participantes/participantes.routes";
import { inscricoesRouter } from "./modules/inscricoes/inscricoes.routes";
import { feedbacksRouter } from "./modules/feedbacks/feedbacks.routes";
import { questionarioRouter } from "./modules/questionario/questionario.routes";
import { certificadosRouter } from "./modules/certificados/certificados.routes";
import { auditoriaRouter } from "./modules/auditoria/auditoria.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";
import { titularRouter } from "./modules/titular/titular.routes";
import { professoresRouter } from "./modules/professores/professores.routes";
import { aprovacoesRouter } from "./modules/aprovacoes/aprovacoes.routes";
import { checkinRouter } from "./modules/checkin/checkin.routes";

// ------------------------------------------------------------
// Aplicação Express
// ------------------------------------------------------------
// Criação
export function criarApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: "256kb" }));

  // Listagem
  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  const apiRouter = express.Router();
  apiRouter.use("/auth/2fa", mfaRouter);
  apiRouter.use("/auth", authRouter);
  apiRouter.use("/usuarios", usuariosRouter);
  apiRouter.use("/eventos", eventosRouter);
  apiRouter.use("/salas", salasRouter);
  apiRouter.use("/palestrantes", palestrantesRouter);
  apiRouter.use("/participantes", participantesRouter);
  apiRouter.use("/inscricoes", inscricoesRouter);
  apiRouter.use("/feedbacks", feedbacksRouter);
  apiRouter.use("/questionario-tentativas", questionarioRouter);
  apiRouter.use("/certificados", certificadosRouter);
  apiRouter.use("/logs-auditoria", auditoriaRouter);
  apiRouter.use("/dashboard", dashboardRouter);
  apiRouter.use("/meus-dados", titularRouter);
  apiRouter.use("/equipe", professoresRouter);
  apiRouter.use("/professores", professoresRouter);
  apiRouter.use("/aprovacoes", aprovacoesRouter);
  apiRouter.use("/checkin", checkinRouter);
  app.use("/api", apiRouter);

  app.use((req, res) => {
    res.status(404).json({
      timestamp: new Date().toISOString(),
      status: 404,
      code: "ROTA_NAO_ENCONTRADA",
      message: "Rota não encontrada.",
      path: req.originalUrl,
    });
  });

  app.use(errorHandler);

  return app;
}
