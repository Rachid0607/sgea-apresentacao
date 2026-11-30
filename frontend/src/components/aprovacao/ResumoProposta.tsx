import { Badge } from "../ui/Badge";
import type { SituacaoAprovacao } from "../../types";

export interface Mudanca {
  rotulo: string;
  antes: string;
  depois: string;
}

// ------------------------------------------------------------
// Resumo proposta
// ------------------------------------------------------------
// Componente
export function ListaMudancas({ mudancas }: { mudancas: Mudanca[] }) {
  if (mudancas.length === 0) return null;
  return (
    <ul className="proposta-mudancas">
      {mudancas.map((m) => (
        <li key={m.rotulo}>
          <strong>{m.rotulo}:</strong> {m.antes} → <strong>{m.depois}</strong>
        </li>
      ))}
    </ul>
  );
}

// Componente
export function ResumoProposta({
  situacao,
  motivoRecusa,
  mudancas,
}: {
  situacao: SituacaoAprovacao;
  motivoRecusa: string | null;
  mudancas: Mudanca[];
}) {
  return (
    <div className="proposta-resumo">
      <Badge tone={situacao === "RECUSADO" ? "red" : "orange"}>
        {situacao === "RECUSADO" ? "Alteração recusada" : "Alteração aguardando aprovação"}
      </Badge>
      {situacao === "RECUSADO" && motivoRecusa && <p className="form-hint motivo-recusa">Motivo: {motivoRecusa}</p>}
      <ListaMudancas mudancas={mudancas} />
    </div>
  );
}
