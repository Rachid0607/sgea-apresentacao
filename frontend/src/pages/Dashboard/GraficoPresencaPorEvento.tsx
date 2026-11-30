import type { EventoDashboard } from "../../services";
import { GraficoBarrasPorEvento, type SegmentoGrafico } from "./GraficoBarrasPorEvento";

const SEGMENTOS: readonly SegmentoGrafico[] = [
  { chave: "presentes", classe: "verde", rotulo: "Presentes (check-in aprovado)" },
  { chave: "aguardando", classe: "cinza", rotulo: "Aguardando check-in ou aprovação" },
  { chave: "ausentes", classe: "vermelho", rotulo: "Ausentes ou recusados" },
];

// ------------------------------------------------------------
// Gráfico presença por evento
// ------------------------------------------------------------
// Componente
export function GraficoPresencaPorEvento({ eventos }: { eventos: EventoDashboard[] }) {
  return (
    <GraficoBarrasPorEvento
      eventos={eventos}
      total="inscritos"
      rotuloTotal="Inscrições"
      segmentos={SEGMENTOS}
      vazio="Nenhum evento cadastrado ainda."
    />
  );
}
