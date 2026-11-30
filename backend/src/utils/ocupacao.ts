import { prisma } from "../db/prisma";
import { eventoEncerrado } from "./escopo";

export interface EventoParaOcupacao {
  horario: Date;
  cargaHoraria: number;
  capacidade: number;
  presentes: number;
}

export interface ResumoOcupacao {
  eventosRealizados: number;
  ocupacaoMedia: number | null;
}


// ------------------------------------------------------------
// Ocupação
// ------------------------------------------------------------
// Formatação
export function resumoDeOcupacao(eventos: EventoParaOcupacao[], agora: Date): ResumoOcupacao {
  const encerrados = eventos.filter((evento) => eventoEncerrado(evento, agora));
  const comCapacidade = encerrados.filter((evento) => evento.capacidade > 0);
  const ocupacaoMedia =
    comCapacidade.length > 0
      ? comCapacidade.reduce((soma, evento) => soma + (evento.presentes / evento.capacidade) * 100, 0) / comCapacidade.length
      : null;
  return { eventosRealizados: encerrados.length, ocupacaoMedia };
}

// Consulta
export async function ocupacaoPorSala(agora = new Date()): Promise<Map<string, ResumoOcupacao>> {
  const eventos = await prisma.evento.findMany({
    where: { horario: { lte: agora }, situacao: "APROVADO", canceladoEm: null },
    select: { id: true, horario: true, cargaHoraria: true, salaId: true, sala: { select: { capacidade: true } } },
  });
  const encerrados = eventos.filter((evento) => eventoEncerrado(evento, agora));
  const presentes =
    encerrados.length > 0
      ? await prisma.inscricao.groupBy({
          by: ["eventoId"],
          where: { statusPresenca: "PRESENTE", eventoId: { in: encerrados.map((evento) => evento.id) } },
          _count: { _all: true },
        })
      : [];
  const presentesPorEvento = new Map(presentes.map((linha) => [linha.eventoId, linha._count._all]));

  const eventosPorSala = new Map<string, EventoParaOcupacao[]>();
  for (const evento of encerrados) {
    const lista = eventosPorSala.get(evento.salaId) ?? [];
    lista.push({
      horario: evento.horario,
      cargaHoraria: evento.cargaHoraria,
      capacidade: evento.sala.capacidade,
      presentes: presentesPorEvento.get(evento.id) ?? 0,
    });
    eventosPorSala.set(evento.salaId, lista);
  }

  return new Map([...eventosPorSala].map(([salaId, lista]) => [salaId, resumoDeOcupacao(lista, agora)]));
}
