import type { EventoDashboard } from "../../services";
import { GraficoBarrasPorEvento, type SegmentoGrafico } from "./GraficoBarrasPorEvento";

const SEGMENTOS: readonly SegmentoGrafico[] = [
  { chave: "aprovados", classe: "verde", rotulo: "Aprovados" },
  { chave: "podemResponder", classe: "cinza", rotulo: "Ainda podem responder" },
  { chave: "reprovados", classe: "vermelho", rotulo: "Reprovados" },
];

// ------------------------------------------------------------
// Gráfico aprendizagem por evento
// ------------------------------------------------------------
// Componente
export function GraficoAprendizagemPorEvento({ eventos }: { eventos: EventoDashboard[] }) {
  return (
    <GraficoBarrasPorEvento
      eventos={eventos.filter((evento) => evento.presentes > 0)}
      total="presentes"
      rotuloTotal="Presentes"
      segmentos={SEGMENTOS}
      vazio="Nenhum aluno com presença confirmada ainda."
    />
  );
}
