import type { EventoDashboard } from "../../services";

type CampoNumerico = { [K in keyof EventoDashboard]: EventoDashboard[K] extends number ? K : never }[keyof EventoDashboard];

export interface SegmentoGrafico {
  chave: CampoNumerico;
  classe: "verde" | "cinza" | "vermelho";
  rotulo: string;
}

interface GraficoBarrasPorEventoProps {
  eventos: EventoDashboard[];
  total: CampoNumerico;
  rotuloTotal: string;
  segmentos: readonly SegmentoGrafico[];
  vazio: string;
}

const ESPACO_TOTAL_PX = 40;

// ------------------------------------------------------------
// Gráfico barras por evento
// ------------------------------------------------------------
// Datas
function dataCurta(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Componente
export function GraficoBarrasPorEvento({ eventos, total, rotuloTotal, segmentos, vazio }: GraficoBarrasPorEventoProps) {
  if (eventos.length === 0) {
    return <p className="empty-cell">{vazio}</p>;
  }

  const maiorTotal = Math.max(...eventos.map((e) => e[total]), 1);

  return (
    <div>
      <ul className="grafico-legenda" aria-label="Legenda">
        {segmentos.map((s) => (
          <li key={s.chave}>
            <span className={`grafico-amostra ${s.classe}`} aria-hidden="true" />
            {s.rotulo}
          </li>
        ))}
      </ul>

      <ul className="grafico-linhas list-scroll">
        {eventos.map((evento) => {
          const descricao =
            `${evento.titulo}: ${evento[total]} ${rotuloTotal.toLowerCase()} — ` +
            segmentos.map((s) => `${evento[s.chave]} ${s.rotulo.toLowerCase()}`).join(", ");
          return (
            <li key={evento.id} className="grafico-linha">
              <div className="grafico-rotulo">
                {evento.titulo}
                <span>{dataCurta(evento.horario)}</span>
              </div>
              <div className="grafico-trilho" role="img" aria-label={descricao} title={descricao}>
                <div className="grafico-barra" style={{ width: `calc((100% - ${ESPACO_TOTAL_PX}px) * ${evento[total] / maiorTotal})` }}>
                  {segmentos
                    .filter((s) => evento[s.chave] > 0)
                    .map((s) => (
                      <span
                        key={s.chave}
                        className={`grafico-segmento ${s.classe}`}
                        style={{ flexGrow: evento[s.chave], flexBasis: 0 }}
                        title={`${s.rotulo}: ${evento[s.chave]}`}
                      />
                    ))}
                </div>
                <span className="grafico-total">{evento[total]}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <details className="grafico-tabela">
        <summary>Ver dados em tabela</summary>
        <div className="table-scroll">
          <table className="table tabela-responsiva">
            <thead>
              <tr>
                <th>Evento</th>
                <th>Data</th>
                <th>{rotuloTotal}</th>
                {segmentos.map((s) => (
                  <th key={s.chave}>{s.rotulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {eventos.map((evento) => (
                <tr key={evento.id}>
                  <td>{evento.titulo}</td>
                  <td>{dataCurta(evento.horario)}</td>
                  <td>{evento[total]}</td>
                  {segmentos.map((s) => (
                    <td key={s.chave}>{evento[s.chave]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
