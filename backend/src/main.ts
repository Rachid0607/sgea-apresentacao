import { criarApp } from "./expressApp";
import { env } from "./config/env";
import { prisma } from "./db/prisma";

const app = criarApp();

if (require.main === module) {
  const server = app.listen(env.port, () => {
    console.log(`[sgea-backend] rodando em http://localhost:${env.port} (ambiente: ${env.nodeEnv})`);
    console.log("[sgea-backend] conectado ao banco via Prisma (ver backend/prisma/schema.prisma).");
  });

  // ------------------------------------------------------------
  // Inicialização do servidor
  // ------------------------------------------------------------
  // Interface
  const desligar = () => {
    console.log("[sgea-backend] encerrando...");
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  };

  process.on("SIGINT", desligar);
  process.on("SIGTERM", desligar);
}

export default app;
