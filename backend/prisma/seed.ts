import "dotenv/config";
import { prisma } from "../src/db/prisma";
import { contasDeDemonstracao, garantirContasDeDemonstracao, lerSenhasDeDemonstracao, SenhaDeDemonstracaoInvalida } from "./contas-demonstracao";

// ------------------------------------------------------------
// Carga inicial
// ------------------------------------------------------------
// Execução
async function main() {
  const senhas = lerSenhasDeDemonstracao();
  await garantirContasDeDemonstracao(prisma, senhas);
  console.log(`[seed] contas de demonstração conferidas: ${contasDeDemonstracao().length} (administrador, secretaria e professor)`);
}

main()
  .catch((erro) => {
    console.error(erro instanceof SenhaDeDemonstracaoInvalida ? `[seed] ${erro.message}` : erro);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
