import { randomUUID } from "crypto";
import { Prisma, type Evento as EventoDb, type PropostaAlteracao as PropostaDb, type SituacaoAprovacao } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../errors/AppError";
import { emailService, type MudancaEvento } from "../email/email.service";
import {
  criarInscricaoComVaga,
  enviarConfirmacaoPorEmail,
  garantirSemConflitoDeHorario,
  paraDominio as paraDominioInscricao,
} from "../inscricoes/inscricoes.service";
import { COM_CONTA_DO_ALUNO, paraDominio as participanteParaDominio } from "../participantes/participantes.service";
import { listarHistorico, registrarHistorico } from "../aprovacoes/aprovacoes.service";
import { camposInformados, registrarAuditoria } from "../../utils/auditoria";
import { rotuloSala } from "../../utils/salas";
import { emLotes, TAMANHO_LOTE_EMAIL } from "../../utils/lotes";
import { env } from "../../config/env";
import { ehEquipe, eventoDoAtorOuFalhar, eventoEncerrado, eventosVisiveis, garantirEventoNaoCancelado, palestrantesVisiveis, type Ator } from "../../utils/escopo";
import type { Evento, PerguntaQuestionario, PropostaEvento } from "../../types/domain";
import type { BuscaEventos, EventoInput, EventoUpdateInput, IntervaloEventos, PropostaEventoInput } from "./eventos.schemas";

const COM_EXTRAS = Prisma.validator<Prisma.EventoInclude>()({
  _count: { select: { inscricoes: true, tentativas: true } },
  propostas: { where: { situacao: { in: ["PENDENTE", "RECUSADO"] } }, orderBy: { criadoEm: "desc" }, take: 1 },
  canceladoPor: { select: { nome: true } },
});

type EventoComExtras = EventoDb & {
  _count?: { inscricoes: number; tentativas?: number };
  propostas?: PropostaDb[];
  canceladoPor?: { nome: string } | null;
};

// ------------------------------------------------------------
// Eventos
// ------------------------------------------------------------
// Conversão
function propostaParaDominio(proposta: PropostaDb): PropostaEvento {
  return {
    id: proposta.id,
    situacao: proposta.situacao,
    salaId: proposta.novaSalaId!,
    horario: proposta.novoHorario!.toISOString(),
    cargaHoraria: proposta.novaCargaHoraria!,
    palestranteId: proposta.novoPalestranteId!,
    motivoRecusa: proposta.motivoRecusa,
    criadoEm: proposta.criadoEm.toISOString(),
  };
}

// Conversão
function paraDominio(evento: EventoComExtras): Evento {
  const proposta = evento.propostas?.[0];
  return {
    id: evento.id,
    titulo: evento.titulo,
    horario: evento.horario.toISOString(),
    salaId: evento.salaId,
    palestranteId: evento.palestranteId,
    tema: evento.tema,
    cargaHoraria: evento.cargaHoraria,
    questionario: evento.questionario as unknown as PerguntaQuestionario[],
    inscritos: evento._count?.inscricoes,
    situacao: evento.situacao,
    motivoRecusa: evento.motivoRecusa,
    criadoPorId: evento.criadoPorId,
    criadoEm: evento.criadoEm.toISOString(),
    questionarioTravado: (evento._count?.tentativas ?? 0) > 0,
    proposta: proposta ? propostaParaDominio(proposta) : null,
    canceladoEm: evento.canceladoEm?.toISOString() ?? null,
    motivoCancelamento: evento.motivoCancelamento,
    canceladoPorNome: evento.canceladoPor?.nome ?? null,
  };
}

// Consulta
async function recarregar(id: string) {
  return paraDominio(await prisma.evento.findUniqueOrThrow({ where: { id }, include: COM_EXTRAS }));
}

// Tratamento de erro
function erroEncerrado(): AppError {
  return AppError.conflito("EVENTO_ENCERRADO", "Este evento já foi encerrado e não pode mais ser editado nem excluído.");
}

// Filtragem
function filtroSituacao(ator: Ator, situacao?: SituacaoAprovacao): Prisma.EventoWhereInput {
  if (!situacao) return {};
  if (situacao === "APROVADO" || ator.perfil === "ALUNO") return { situacao };
  return { OR: [{ situacao }, { propostas: { some: { situacao } } }] };
}

// Listagem
async function listar(ator: Ator, situacao?: SituacaoAprovacao) {
  const eventos = await prisma.evento.findMany({
    where: { AND: [eventosVisiveis(ator), filtroSituacao(ator, situacao)] },
    orderBy: { horario: "asc" },
    include: COM_EXTRAS,
  });
  return eventos.map(paraDominio);
}

// Consulta
async function comCheckinsPendentes(eventos: Evento[]): Promise<Evento[]> {
  if (eventos.length === 0) return eventos;
  const grupos = await prisma.inscricao.groupBy({
    by: ["eventoId"],
    where: { eventoId: { in: eventos.map((e) => e.id) }, statusPresenca: "SOLICITADO" },
    _count: { _all: true },
  });
  const porEvento = new Map(grupos.map((g) => [g.eventoId, g._count._all]));
  return eventos.map((evento) => ({ ...evento, checkinsPendentes: porEvento.get(evento.id) ?? 0 }));
}

export interface SalaOcupada {
  salaId: string;
  salaNome: string;
  inicio: string;
  fim: string;
}

// Consulta
function ocupacao(salaId: string, salaNome: string, inicio: Date, cargaHoraria: number): SalaOcupada {
  return { salaId, salaNome, inicio: inicio.toISOString(), fim: new Date(inicio.getTime() + cargaHoraria * HORA_MS).toISOString() };
}

// Consulta
async function calendario(ator: Ator, intervalo: IntervaloEventos) {
  const noIntervalo = { gte: intervalo.de, lt: intervalo.ate };
  const eventos = await prisma.evento.findMany({
    where: { AND: [eventosVisiveis(ator), filtroSituacao(ator, intervalo.situacao), { horario: noIntervalo }] },
    orderBy: { horario: "asc" },
    include: COM_EXTRAS,
  });
  const completos = await comCheckinsPendentes(eventos.map(paraDominio));
  if (ator.perfil !== "PROFESSOR") return { eventos: completos, salasOcupadas: [] as SalaOcupada[] };

  const deOutros: Prisma.EventoWhereInput = { OR: [{ criadoPorId: null }, { criadoPorId: { not: ator.id } }] };
  const [outros, propostas] = await Promise.all([
    prisma.evento.findMany({
      where: { AND: [deOutros, { situacao: { in: ["APROVADO", "PENDENTE"] }, canceladoEm: null, horario: noIntervalo }] },
      select: { horario: true, cargaHoraria: true, sala: { select: { id: true, nome: true, tipo: true } } },
    }),
    prisma.propostaAlteracao.findMany({
      where: { tipo: "EVENTO", situacao: "PENDENTE", novoHorario: noIntervalo, evento: deOutros },
      select: { novaSalaId: true, novoHorario: true, novaCargaHoraria: true },
    }),
  ]);
  const salasDasPropostas = await prisma.sala.findMany({
    where: { id: { in: propostas.map((p) => p.novaSalaId!).filter(Boolean) } },
    select: { id: true, nome: true, tipo: true },
  });
  const nomeDaSala = new Map(salasDasPropostas.map((s) => [s.id, rotuloSala(s)]));
  const salasOcupadas = [
    ...outros.map((e) => ocupacao(e.sala.id, rotuloSala(e.sala), e.horario, e.cargaHoraria)),
    ...propostas
      .filter((p) => p.novaSalaId && p.novoHorario && p.novaCargaHoraria)
      .map((p) => ocupacao(p.novaSalaId!, nomeDaSala.get(p.novaSalaId!) ?? "Sala", p.novoHorario!, p.novaCargaHoraria!)),
  ].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return { eventos: completos, salasOcupadas };
}

// Consulta
async function buscar(ator: Ator, busca: BuscaEventos) {
  const texto: Prisma.EventoWhereInput = busca.q
    ? {
        OR: [
          { titulo: { contains: busca.q } },
          { tema: { contains: busca.q } },
          { palestrante: { nome: { contains: busca.q } } },
          { sala: { nome: { contains: busca.q } } },
        ],
      }
    : {};
  const encontrados = await prisma.evento.findMany({
    where: { AND: [eventosVisiveis(ator), filtroSituacao(ator, busca.situacao), texto] },
    orderBy: [{ horario: "desc" }, { id: "asc" }],
    take: busca.limite + 1,
    include: COM_EXTRAS,
  });
  const itens = await comCheckinsPendentes(encontrados.slice(0, busca.limite).map(paraDominio));
  return { itens, limite: busca.limite, temMais: encontrados.length > busca.limite };
}

// Validação
async function buscarOuFalhar(id: string, ator: Ator) {
  const evento = await prisma.evento.findFirst({ where: { id, ...eventosVisiveis(ator) }, include: COM_EXTRAS });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  return paraDominio(evento);
}

// Validação
async function validarReferencias(dados: Partial<Pick<EventoInput, "salaId" | "palestranteId">>, ator: Ator) {
  const erros: { campo: string; mensagem: string }[] = [];

  if (dados.salaId && !(await prisma.sala.findUnique({ where: { id: dados.salaId } }))) {
    erros.push({ campo: "salaId", mensagem: "Sala informada não existe." });
  }
  if (dados.palestranteId) {
    const palestrante = await prisma.palestrante.findFirst({ where: { id: dados.palestranteId, ...palestrantesVisiveis(ator) } });
    if (!palestrante) {
      erros.push({ campo: "palestranteId", mensagem: "Palestrante informado não existe." });
    } else if (ehEquipe(ator.perfil) && palestrante.situacao !== "APROVADO") {
      erros.push({ campo: "palestranteId", mensagem: "Este palestrante ainda não foi aprovado. Aprove-o antes de usá-lo num evento." });
    }
  }

  if (erros.length > 0) {
    throw AppError.validacao("Dados inválidos.", erros);
  }
}

const HORA_MS = 60 * 60 * 1000;

// Validação
async function validarConflitoDeSala(salaId: string, inicio: Date, cargaHoraria: number, ignorarEventoId?: string) {
  const fim = new Date(inicio.getTime() + cargaHoraria * HORA_MS);
  const [candidatos, propostas] = await Promise.all([
    prisma.evento.findMany({
      where: {
        salaId,
        horario: { lt: fim },
        situacao: { in: ["PENDENTE", "APROVADO"] },
        canceladoEm: null,
        ...(ignorarEventoId ? { id: { not: ignorarEventoId } } : {}),
      },
      select: { titulo: true, horario: true, cargaHoraria: true },
      orderBy: { horario: "asc" },
    }),
    prisma.propostaAlteracao.findMany({
      where: {
        tipo: "EVENTO",
        situacao: "PENDENTE",
        novaSalaId: salaId,
        novoHorario: { lt: fim },
        evento: { canceladoEm: null },
        ...(ignorarEventoId ? { eventoId: { not: ignorarEventoId } } : {}),
      },
      select: { novoHorario: true, novaCargaHoraria: true, evento: { select: { titulo: true } } },
    }),
  ]);
  const conflito = candidatos.find((outro) => outro.horario.getTime() + outro.cargaHoraria * HORA_MS > inicio.getTime());
  if (conflito) {
    throw AppError.conflito("CONFLITO_DE_SALA", `A sala já está ocupada pelo evento "${conflito.titulo}" nesse horário.`);
  }
  const reservada = propostas.find((p) => p.novoHorario!.getTime() + p.novaCargaHoraria! * HORA_MS > inicio.getTime());
  if (reservada) {
    throw AppError.conflito(
      "CONFLITO_DE_SALA",
      `A sala já está reservada nesse horário por uma proposta de alteração do evento "${reservada.evento?.titulo ?? ""}", aguardando aprovação.`,
    );
  }
}

// Validação
async function validarCapacidade(salaId: string, eventoId: string) {
  const [sala, inscritos] = await Promise.all([
    prisma.sala.findUnique({ where: { id: salaId }, select: { nome: true, tipo: true, capacidade: true } }),
    prisma.inscricao.count({ where: { eventoId } }),
  ]);
  if (sala && inscritos > sala.capacidade) {
    throw AppError.conflito(
      "SALA_SEM_CAPACIDADE",
      `A sala ${rotuloSala(sala)} comporta ${sala.capacidade} pessoa(s), mas o evento já tem ${inscritos} inscrito(s). Escolha uma sala maior.`,
    );
  }
}

// Validação
function garantirHorarioNoFuturo(horario: Date) {
  if (horario.getTime() <= Date.now()) {
    throw AppError.validacao("Dados inválidos.", [{ campo: "horario", mensagem: "A data e o horário do evento precisam ser no futuro." }]);
  }
}

// Criação
async function criar(dados: EventoInput, ator: Ator) {
  garantirHorarioNoFuturo(new Date(dados.horario));
  await validarReferencias(dados, ator);
  await validarConflitoDeSala(dados.salaId, new Date(dados.horario), dados.cargaHoraria);
  const doProfessor = ator.perfil === "PROFESSOR";
  const evento = await prisma.evento.create({
    data: {
      id: randomUUID(),
      titulo: dados.titulo,
      horario: new Date(dados.horario),
      salaId: dados.salaId,
      palestranteId: dados.palestranteId,
      tema: dados.tema,
      cargaHoraria: dados.cargaHoraria,
      questionario: dados.questionario as unknown as Prisma.InputJsonValue,
      situacao: doProfessor ? "PENDENTE" : "APROVADO",
      criadoPorId: doProfessor ? ator.id : null,
    },
  });
  await registrarAuditoria(ator.id, "EVENTO_CRIADO", `evento ${evento.id}`);
  if (doProfessor) {
    await registrarHistorico("EVENTO", evento.id, "ENVIADO", ator.id);
    await registrarAuditoria(ator.id, "EVENTO_ENVIADO_PARA_APROVACAO", `evento ${evento.id}`);
  }
  return paraDominio(evento);
}

interface Agenda {
  salaId: string;
  horario: Date;
  cargaHoraria: number;
  palestranteId: string;
}

// Consulta
function agendaDe(evento: Pick<EventoDb, "salaId" | "horario" | "cargaHoraria" | "palestranteId">): Agenda {
  return { salaId: evento.salaId, horario: evento.horario, cargaHoraria: evento.cargaHoraria, palestranteId: evento.palestranteId };
}

// Consulta
function agendaDaProposta(proposta: PropostaDb): Agenda {
  return {
    salaId: proposta.novaSalaId!,
    horario: proposta.novoHorario!,
    cargaHoraria: proposta.novaCargaHoraria!,
    palestranteId: proposta.novoPalestranteId!,
  };
}

// Consulta
function agendaCom(base: Agenda, dados: Partial<Pick<EventoInput, "salaId" | "horario" | "cargaHoraria" | "palestranteId">>): Agenda {
  return {
    salaId: dados.salaId ?? base.salaId,
    horario: dados.horario ? new Date(dados.horario) : base.horario,
    cargaHoraria: dados.cargaHoraria ?? base.cargaHoraria,
    palestranteId: dados.palestranteId ?? base.palestranteId,
  };
}

// Conversão
function camposMudados(antes: Agenda, depois: Agenda): (keyof Agenda)[] {
  const mudou: (keyof Agenda)[] = [];
  if (antes.salaId !== depois.salaId) mudou.push("salaId");
  if (antes.horario.getTime() !== depois.horario.getTime()) mudou.push("horario");
  if (antes.cargaHoraria !== depois.cargaHoraria) mudou.push("cargaHoraria");
  if (antes.palestranteId !== depois.palestranteId) mudou.push("palestranteId");
  return mudou;
}

// Formatação
function formatarDataHora(data: Date): string {
  return data.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
}

// Formatação
function formatarCarga(horas: number): string {
  return `${String(horas).replace(".", ",")} h`;
}

// Formatação
async function descreverMudancas(antes: Agenda, depois: Agenda): Promise<MudancaEvento[]> {
  const mudou = camposMudados(antes, depois);
  const [salas, palestrantes] = await Promise.all([
    mudou.includes("salaId")
      ? prisma.sala.findMany({ where: { id: { in: [antes.salaId, depois.salaId] } }, select: { id: true, nome: true, tipo: true } })
      : [],
    mudou.includes("palestranteId")
      ? prisma.palestrante.findMany({ where: { id: { in: [antes.palestranteId, depois.palestranteId] } }, select: { id: true, nome: true } })
      : [],
  ]);
  // Formatação
  const nomeSala = (id: string) => {
    const sala = salas.find((s) => s.id === id);
    return sala ? rotuloSala(sala) : "—";
  };
  // Formatação
  const nomePalestrante = (id: string) => palestrantes.find((p) => p.id === id)?.nome ?? "—";
  return mudou.map((campo) => {
    if (campo === "salaId") return { rotulo: "Sala", antes: nomeSala(antes.salaId), depois: nomeSala(depois.salaId) };
    if (campo === "horario") return { rotulo: "Data/horário", antes: formatarDataHora(antes.horario), depois: formatarDataHora(depois.horario) };
    if (campo === "cargaHoraria") {
      return { rotulo: "Carga horária", antes: formatarCarga(antes.cargaHoraria), depois: formatarCarga(depois.cargaHoraria) };
    }
    return { rotulo: "Palestrante", antes: nomePalestrante(antes.palestranteId), depois: nomePalestrante(depois.palestranteId) };
  });
}

// Formatação
function textoDasMudancas(mudancas: MudancaEvento[]): string {
  return mudancas.map((m) => `${m.rotulo}: ${m.antes} → ${m.depois}`).join("; ");
}

// Envio
async function avisarInscritos(eventoId: string, eventoTitulo: string, mudancas: MudancaEvento[], atorId: string) {
  if (mudancas.length === 0) return { inscritos: 0, avisados: 0 };
  const inscricoes = await prisma.inscricao.findMany({
    where: { eventoId },
    select: { id: true, participante: { include: COM_CONTA_DO_ALUNO } },
  });
  const destinatarios = inscricoes
    .map((inscricao) => ({ inscricaoId: inscricao.id, participante: participanteParaDominio(inscricao.participante) }))
    .filter((d) => Boolean(d.participante.email));
  const resultados = await emLotes(destinatarios, TAMANHO_LOTE_EMAIL, (d) =>
    emailService.enviarAlteracaoEvento(d.participante.email!, { participanteNome: d.participante.nome, eventoTitulo, mudancas }),
  );
  let avisados = 0;
  let simulado = false;
  let suprimidos = 0;
  for (const [i, resultado] of resultados.entries()) {
    if (resultado.status === "rejected") {
      await registrarAuditoria(atorId, "EMAIL_FALHA", `aviso de alteração do evento ${eventoId}, inscrição ${destinatarios[i].inscricaoId}: falha no envio`);
      continue;
    }
    if (resultado.value === "suprimido") {
      suprimidos++;
      continue;
    }
    avisados++;
    if (resultado.value === "simulado") simulado = true;
  }
  if (avisados > 0) {
    await registrarAuditoria(
      atorId,
      "EMAIL_ENVIADO",
      `aviso de alteração do evento ${eventoId} a ${avisados} de ${inscricoes.length - suprimidos} inscrito(s)${simulado ? " (simulado: SendGrid não configurado)" : ""}`,
    );
  }
  return { inscritos: inscricoes.length - suprimidos, avisados };
}

// ------------------------------------------------------------
// Questionário travado
// ------------------------------------------------------------
// Conversão
function assinaturaDoQuestionario(questionario: unknown): string {
  return JSON.stringify(
    (questionario as PerguntaQuestionario[]).map((p) => [p.id, p.enunciado, p.alternativas.map((a) => [a.texto, a.correta])]),
  );
}

// Validação
async function garantirQuestionarioLiberado(evento: EventoDb, novo: unknown) {
  if (novo === undefined || assinaturaDoQuestionario(novo) === assinaturaDoQuestionario(evento.questionario)) return;
  if ((await prisma.tentativaQuestionario.count({ where: { eventoId: evento.id } })) > 0) {
    throw AppError.conflito("QUESTIONARIO_TRAVADO", "Questionário travado: já há respostas de alunos.");
  }
}

// ------------------------------------------------------------
// Edição
// ------------------------------------------------------------
// Consulta
async function propostaAbertaDe(eventoId: string) {
  return prisma.propostaAlteracao.findFirst({
    where: { eventoId, situacao: { in: ["PENDENTE", "RECUSADO"] } },
    orderBy: { criadoEm: "desc" },
  });
}

// Validação
async function validarProposta(evento: EventoDb, depois: Agenda, ator: Ator) {
  const agora = Date.now();
  if (evento.horario.getTime() <= agora) {
    throw AppError.conflito("EVENTO_JA_INICIADO", "Não é possível propor alteração: o evento já começou.");
  }
  if (depois.horario.getTime() <= agora) {
    throw AppError.validacao("Dados inválidos.", [{ campo: "horario", mensagem: "O novo horário precisa ser no futuro." }]);
  }
  const mudou = camposMudados(agendaDe(evento), depois);
  await validarReferencias(
    {
      salaId: mudou.includes("salaId") ? depois.salaId : undefined,
      palestranteId: mudou.includes("palestranteId") ? depois.palestranteId : undefined,
    },
    ator,
  );
  if (mudou.includes("salaId")) await validarCapacidade(depois.salaId, evento.id);
  await validarConflitoDeSala(depois.salaId, depois.horario, depois.cargaHoraria, evento.id);
}

// Conversão
function valoresDaProposta(agenda: Agenda) {
  return { novaSalaId: agenda.salaId, novoHorario: agenda.horario, novaCargaHoraria: agenda.cargaHoraria, novoPalestranteId: agenda.palestranteId };
}

// Envio
async function enviarProposta(evento: EventoDb, depois: Agenda, recusada: PropostaDb | null, ator: Ator, resposta?: string) {
  const resumo = textoDasMudancas(await descreverMudancas(agendaDe(evento), depois));
  if (recusada) {
    await prisma.propostaAlteracao.update({
      where: { id: recusada.id },
      data: { ...valoresDaProposta(depois), situacao: "PENDENTE", motivoRecusa: null, decididoEm: null, criadoPorId: ator.id },
    });
    const mensagem = resposta?.trim() ? `${resumo}\nResposta: ${resposta.trim()}` : resumo;
    await registrarHistorico("EVENTO", evento.id, "PROPOSTA_REENVIADA", ator.id, mensagem);
    await registrarAuditoria(ator.id, "EVENTO_PROPOSTA_REENVIADA", `evento ${evento.id}, proposta ${recusada.id}`);
    return;
  }
  const proposta = await prisma.propostaAlteracao.create({
    data: { id: randomUUID(), tipo: "EVENTO", eventoId: evento.id, ...valoresDaProposta(depois), criadoPorId: ator.id },
  });
  await registrarHistorico("EVENTO", evento.id, "PROPOSTA_ENVIADA", ator.id, resumo);
  await registrarAuditoria(ator.id, "EVENTO_PROPOSTA_ENVIADA", `evento ${evento.id}, proposta ${proposta.id}`);
}

// Edição
async function atualizar(id: string, dados: EventoUpdateInput, ator: Ator) {
  const atual = await eventoDoAtorOuFalhar(ator, id);
  garantirEventoNaoCancelado(atual);
  if (eventoEncerrado(atual)) throw erroEncerrado();
  await garantirQuestionarioLiberado(atual, dados.questionario);

  const antes = agendaDe(atual);
  const depois = agendaCom(antes, dados);
  const mudou = camposMudados(antes, depois);
  const viraProposta = ator.perfil === "PROFESSOR" && atual.situacao === "APROVADO" && mudou.length > 0;

  let recusada: PropostaDb | null = null;
  if (viraProposta) {
    const aberta = await propostaAbertaDe(id);
    if (aberta?.situacao === "PENDENTE") {
      throw AppError.conflito(
        "PROPOSTA_JA_PENDENTE",
        "Este evento já tem uma proposta de alteração aguardando aprovação. Edite ou cancele essa proposta antes de fazer outra.",
      );
    }
    recusada = aberta;
    await validarProposta(atual, depois, ator);
  } else if (mudou.length > 0) {
    if (mudou.includes("horario")) garantirHorarioNoFuturo(depois.horario);
    await validarReferencias(
      {
        salaId: mudou.includes("salaId") ? depois.salaId : undefined,
        palestranteId: mudou.includes("palestranteId") ? depois.palestranteId : undefined,
      },
      ator,
    );
    if (mudou.includes("salaId")) await validarCapacidade(depois.salaId, id);
    if (mudou.includes("salaId") || mudou.includes("horario") || mudou.includes("cargaHoraria")) {
      await validarConflitoDeSala(depois.salaId, depois.horario, depois.cargaHoraria, id);
    }
  }

  const diretos: EventoUpdateInput = viraProposta ? { titulo: dados.titulo, tema: dados.tema, questionario: dados.questionario } : dados;
  if (camposInformados(diretos) !== "nenhum") {
    await prisma.evento.update({
      where: { id },
      data: {
        titulo: diretos.titulo,
        horario: diretos.horario ? new Date(diretos.horario) : undefined,
        salaId: diretos.salaId,
        palestranteId: diretos.palestranteId,
        tema: diretos.tema,
        cargaHoraria: diretos.cargaHoraria,
        questionario: diretos.questionario as unknown as Prisma.InputJsonValue | undefined,
      },
    });
    await registrarAuditoria(ator.id, "EVENTO_ATUALIZADO", `evento ${id} (campos: ${camposInformados(diretos)})`);
  }

  let avisoInscritos: { inscritos: number; avisados: number } | null = null;
  if (viraProposta) {
    await enviarProposta(atual, depois, recusada, ator);
  } else if (mudou.length > 0 && atual.situacao === "APROVADO") {
    avisoInscritos = await avisarInscritos(id, dados.titulo ?? atual.titulo, await descreverMudancas(antes, depois), ator.id);
  }
  return { evento: await recarregar(id), propostaEnviada: viraProposta, avisoInscritos };
}

// ------------------------------------------------------------
// Proposta de alteração
// ------------------------------------------------------------
// Validação
function garantirDonoDoEvento(evento: EventoDb, ator: Ator) {
  if (ehEquipe(ator.perfil) && evento.criadoPorId) {
    throw AppError.acessoNegado("Só o professor responsável pelo evento pode fazer isto.");
  }
}

// Validação
async function propostaAbertaOuFalhar(eventoId: string) {
  const proposta = await propostaAbertaDe(eventoId);
  if (!proposta) throw AppError.naoEncontrado("PROPOSTA_NAO_ENCONTRADA", "Este evento não tem proposta de alteração em aberto.");
  return proposta;
}

// Edição
async function editarProposta(id: string, dados: PropostaEventoInput, ator: Ator) {
  const evento = await eventoDoAtorOuFalhar(ator, id);
  garantirEventoNaoCancelado(evento);
  if (eventoEncerrado(evento)) throw erroEncerrado();
  const proposta = await propostaAbertaOuFalhar(id);
  const depois = agendaCom(agendaDaProposta(proposta), dados);
  if (camposMudados(agendaDe(evento), depois).length === 0) {
    throw new AppError(
      422,
      "PROPOSTA_SEM_MUDANCA",
      "A proposta precisa mudar a sala, o horário, a carga horária ou o palestrante. Para desistir dela, cancele a proposta.",
    );
  }
  await validarProposta(evento, depois, ator);

  if (proposta.situacao === "RECUSADO") {
    await enviarProposta(evento, depois, proposta, ator, dados.resposta);
  } else {
    await prisma.propostaAlteracao.update({ where: { id: proposta.id }, data: valoresDaProposta(depois) });
    const resumo = textoDasMudancas(await descreverMudancas(agendaDe(evento), depois));
    await registrarHistorico("EVENTO", id, "PROPOSTA_EDITADA", ator.id, resumo);
    await registrarAuditoria(ator.id, "EVENTO_PROPOSTA_EDITADA", `evento ${id}, proposta ${proposta.id}`);
  }
  return recarregar(id);
}

// Cancelamento
async function cancelarProposta(id: string, ator: Ator) {
  const evento = await eventoDoAtorOuFalhar(ator, id);
  garantirDonoDoEvento(evento, ator);
  garantirEventoNaoCancelado(evento);
  const proposta = await propostaAbertaOuFalhar(id);
  await prisma.propostaAlteracao.delete({ where: { id: proposta.id } });
  await registrarHistorico("EVENTO", id, "PROPOSTA_CANCELADA", ator.id);
  await registrarAuditoria(ator.id, "EVENTO_PROPOSTA_CANCELADA", `evento ${id}, proposta ${proposta.id}`);
  return recarregar(id);
}

// Validação
async function propostaPendenteOuFalhar(eventoId: string) {
  const evento = await prisma.evento.findUnique({ where: { id: eventoId } });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  const proposta = await prisma.propostaAlteracao.findFirst({ where: { eventoId, situacao: "PENDENTE" } });
  if (!proposta) {
    throw AppError.conflito("PROPOSTA_NAO_PENDENTE", "Este evento não tem proposta de alteração aguardando aprovação.");
  }
  return { evento, proposta };
}

// Aprovação
async function aprovarProposta(id: string, ator: Ator) {
  const { evento, proposta } = await propostaPendenteOuFalhar(id);
  const antes = agendaDe(evento);
  const depois = agendaDaProposta(proposta);
  const agora = Date.now();
  if (evento.horario.getTime() <= agora) {
    throw AppError.conflito("EVENTO_JA_INICIADO", "O evento já começou: a proposta não pode mais ser aprovada. Recuse-a.");
  }
  if (depois.horario.getTime() <= agora) {
    throw AppError.conflito("PROPOSTA_VENCIDA", "O horário proposto já passou: a proposta não pode ser aprovada. Recuse-a.");
  }
  if (!(await prisma.sala.findUnique({ where: { id: depois.salaId } }))) {
    throw AppError.conflito("SALA_NAO_ENCONTRADA", "A sala proposta não existe mais. Recuse a proposta.");
  }
  const palestrante = await prisma.palestrante.findUnique({ where: { id: depois.palestranteId } });
  if (!palestrante) throw AppError.conflito("PALESTRANTE_NAO_ENCONTRADO", "O palestrante proposto não existe mais. Recuse a proposta.");
  if (palestrante.situacao !== "APROVADO") {
    throw AppError.conflito(
      "PALESTRANTE_NAO_APROVADO",
      `O palestrante "${palestrante.nome}" ainda não foi aprovado. Aprove o palestrante antes de aprovar a alteração.`,
    );
  }
  if (depois.salaId !== antes.salaId) await validarCapacidade(depois.salaId, id);
  await validarConflitoDeSala(depois.salaId, depois.horario, depois.cargaHoraria, id);

  const mudancas = await descreverMudancas(antes, depois);
  await prisma.$transaction([
    prisma.evento.update({ where: { id }, data: { ...depois } }),
    prisma.propostaAlteracao.update({ where: { id: proposta.id }, data: { situacao: "APROVADO", motivoRecusa: null, decididoEm: new Date() } }),
  ]);
  await registrarHistorico("EVENTO", id, "PROPOSTA_APROVADA", ator.id, textoDasMudancas(mudancas));
  await registrarAuditoria(ator.id, "EVENTO_PROPOSTA_APROVADA", `evento ${id}, proposta ${proposta.id}`);
  const avisoInscritos = await avisarInscritos(id, evento.titulo, mudancas, ator.id);
  return { evento: await recarregar(id), avisoInscritos };
}

// Recusa
async function recusarProposta(id: string, motivo: string, ator: Ator) {
  const { proposta } = await propostaPendenteOuFalhar(id);
  await prisma.propostaAlteracao.update({ where: { id: proposta.id }, data: { situacao: "RECUSADO", motivoRecusa: motivo, decididoEm: new Date() } });
  await registrarHistorico("EVENTO", id, "PROPOSTA_RECUSADA", ator.id, motivo);
  await registrarAuditoria(ator.id, "EVENTO_PROPOSTA_RECUSADA", `evento ${id}, proposta ${proposta.id}`);
  return recarregar(id);
}

// Exclusão
async function remover(id: string, ator: Ator) {
  const evento = await eventoDoAtorOuFalhar(ator, id);
  garantirEventoNaoCancelado(evento);
  if (eventoEncerrado(evento)) throw erroEncerrado();
  const inscricoes = await prisma.inscricao.count({ where: { eventoId: id } });
  if (inscricoes > 0) {
    throw AppError.conflito("EVENTO_COM_INSCRICOES", "Cancele as inscrições antes de excluir o evento.");
  }
  await prisma.$transaction([
    prisma.historicoAprovacao.deleteMany({ where: { tipo: "EVENTO", itemId: id } }),
    prisma.evento.delete({ where: { id } }),
  ]);
  await registrarAuditoria(ator.id, "EVENTO_REMOVIDO", `evento ${id}`);
}

// ------------------------------------------------------------
// Aprovação
// ------------------------------------------------------------
// Validação
async function eventoPendenteOuFalhar(id: string) {
  const evento = await prisma.evento.findUnique({ where: { id }, include: { palestrante: { select: { nome: true, situacao: true } } } });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  if (evento.situacao !== "PENDENTE") {
    throw AppError.conflito("EVENTO_NAO_PENDENTE", "Só é possível aprovar ou recusar um evento que está aguardando aprovação.");
  }
  return evento;
}

// Aprovação
async function aprovar(id: string, ator: Ator) {
  const evento = await eventoPendenteOuFalhar(id);
  if (evento.horario.getTime() <= Date.now()) {
    throw AppError.conflito(
      "EVENTO_JA_INICIADO",
      "Não é possível aprovar: o horário de início deste evento já passou. Recuse-o para o professor ajustar a data.",
    );
  }
  if (evento.palestrante.situacao !== "APROVADO") {
    throw AppError.conflito(
      "PALESTRANTE_NAO_APROVADO",
      `O palestrante "${evento.palestrante.nome}" ainda não foi aprovado. Aprove o palestrante antes de aprovar o evento.`,
    );
  }
  await validarConflitoDeSala(evento.salaId, evento.horario, evento.cargaHoraria, id);
  await prisma.evento.update({ where: { id }, data: { situacao: "APROVADO", motivoRecusa: null } });
  await registrarHistorico("EVENTO", id, "APROVADO", ator.id);
  await registrarAuditoria(ator.id, "EVENTO_APROVADO", `evento ${id}`);
  return recarregar(id);
}

// Recusa
async function recusar(id: string, motivo: string, ator: Ator) {
  await eventoPendenteOuFalhar(id);
  await prisma.evento.update({ where: { id }, data: { situacao: "RECUSADO", motivoRecusa: motivo } });
  await registrarHistorico("EVENTO", id, "RECUSADO", ator.id, motivo);
  await registrarAuditoria(ator.id, "EVENTO_RECUSADO", `evento ${id}`);
  return recarregar(id);
}

// Reenvio
async function reenviar(id: string, resposta: string | undefined, ator: Ator) {
  const evento = await eventoDoAtorOuFalhar(ator, id);
  garantirDonoDoEvento(evento, ator);
  if (evento.situacao !== "RECUSADO") {
    throw AppError.conflito("EVENTO_NAO_RECUSADO", "Só é possível reenviar um evento que foi recusado.");
  }
  if (eventoEncerrado(evento)) throw erroEncerrado();
  if (evento.horario.getTime() <= Date.now()) {
    throw AppError.conflito(
      "EVENTO_JA_INICIADO",
      "Não é possível reenviar: o horário de início deste evento já passou. Altere a data e o horário antes de reenviar.",
    );
  }
  await validarConflitoDeSala(evento.salaId, evento.horario, evento.cargaHoraria, id);
  await prisma.evento.update({ where: { id }, data: { situacao: "PENDENTE", motivoRecusa: null } });
  await registrarHistorico("EVENTO", id, "REENVIADO", ator.id, resposta);
  await registrarAuditoria(ator.id, "EVENTO_REENVIADO", `evento ${id}`);
  return recarregar(id);
}

// Consulta
async function historico(id: string, ator: Ator) {
  await eventoDoAtorOuFalhar(ator, id);
  return listarHistorico("EVENTO", id);
}

// Inscrição
async function autoinscrever(eventoId: string, participanteId: string, atorId: string) {
  const evento = await prisma.evento.findFirst({ where: { id: eventoId, situacao: "APROVADO" }, include: { sala: true } });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  garantirEventoNaoCancelado(evento);

  const participante = await prisma.participante.findUnique({ where: { id: participanteId }, select: { ativo: true } });
  if (!participante?.ativo) throw AppError.contaInativa();

  if (evento.horario <= new Date()) {
    throw AppError.conflito("EVENTO_JA_INICIADO", "Não é possível se inscrever: o evento já começou.");
  }

  const jaInscrito = await prisma.inscricao.findUnique({
    where: { participanteId_eventoId: { participanteId, eventoId } },
  });
  if (jaInscrito) {
    throw AppError.conflito("JA_INSCRITO", "Você já está inscrito neste evento.");
  }
  await garantirSemConflitoDeHorario(participanteId, evento, "ALUNO");

  const inscricao = await criarInscricaoComVaga(eventoId, participanteId, evento.sala.capacidade);
  await registrarAuditoria(
    atorId,
    "INSCRICAO_CRIADA",
    `inscrição ${inscricao.id} (evento ${eventoId}, participante ${participanteId}) feita pelo próprio aluno`,
  );
  const emailConfirmacaoEnviado = await enviarConfirmacaoPorEmail(inscricao.id, atorId);
  return { inscricao: paraDominioInscricao(inscricao), emailConfirmacaoEnviado };
}

const MOTIVO_PROPOSTA_DO_CANCELADO = "Evento cancelado";

// Cancelamento
async function cancelar(id: string, motivo: string, ator: Ator) {
  const evento = await prisma.evento.findUnique({
    where: { id },
    include: {
      sala: { select: { nome: true, tipo: true } },
      palestrante: { select: { nome: true } },
      criadoPor: { select: { nome: true, emailLogin: true } },
    },
  });
  if (!evento) throw AppError.naoEncontrado("EVENTO_NAO_ENCONTRADO", "Evento não encontrado.");
  if (evento.canceladoEm) throw AppError.conflito("EVENTO_CANCELADO", "Este evento já foi cancelado.");
  if (evento.situacao !== "APROVADO") {
    throw AppError.conflito("EVENTO_NAO_APROVADO", "Este evento ainda não foi aprovado; recuse-o pela tela de aprovações.");
  }
  if (evento.horario.getTime() <= Date.now()) {
    throw AppError.conflito("EVENTO_JA_INICIADO", "Não é possível cancelar um evento que já começou.");
  }

  const canceladoEm = new Date();
  const propostasPendentes = await prisma.propostaAlteracao.findMany({ where: { eventoId: id, situacao: "PENDENTE" }, select: { id: true } });
  await prisma.$transaction([
    prisma.evento.update({ where: { id }, data: { canceladoEm, motivoCancelamento: motivo, canceladoPorId: ator.id } }),
    prisma.propostaAlteracao.updateMany({
      where: { eventoId: id, situacao: "PENDENTE" },
      data: { situacao: "RECUSADO", motivoRecusa: MOTIVO_PROPOSTA_DO_CANCELADO, decididoEm: canceladoEm },
    }),
  ]);
  for (const _ of propostasPendentes) await registrarHistorico("EVENTO", id, "PROPOSTA_RECUSADA", ator.id, MOTIVO_PROPOSTA_DO_CANCELADO);
  if (evento.criadoPorId) await registrarHistorico("EVENTO", id, "CANCELADO", ator.id, motivo);

  const dados = {
    eventoTitulo: evento.titulo,
    eventoHorario: evento.horario,
    salaRotulo: rotuloSala(evento.sala),
    palestranteNome: evento.palestrante.nome,
    motivo,
    linkEventos: env.appUrl ? `${env.appUrl}/#/eventos` : null,
  };
  const inscricoes = await prisma.inscricao.findMany({ where: { eventoId: id }, select: { id: true, participante: { include: COM_CONTA_DO_ALUNO } } });
  await registrarAuditoria(
    ator.id,
    "EVENTO_CANCELADO",
    `evento ${id}: ${inscricoes.length} inscrito(s) a avisar por e-mail${evento.criadoPor ? ", e o professor responsável" : ""}` +
      `${propostasPendentes.length > 0 ? `; ${propostasPendentes.length} proposta(s) de alteração encerrada(s)` : ""}`,
  );

  const destinatarios: { inscricaoId: string | null; email: string; nome: string; tipo: "INSCRITO" | "PROFESSOR" }[] = [];
  for (const inscricao of inscricoes) {
    const participante = participanteParaDominio(inscricao.participante);
    if (participante.email) destinatarios.push({ inscricaoId: inscricao.id, email: participante.email, nome: participante.nome, tipo: "INSCRITO" });
  }
  if (evento.criadoPor) {
    destinatarios.push({ inscricaoId: null, email: evento.criadoPor.emailLogin, nome: evento.criadoPor.nome, tipo: "PROFESSOR" });
  }
  const resultados = await emLotes(destinatarios, TAMANHO_LOTE_EMAIL, (d) =>
    emailService.enviarCancelamentoEvento(d.email, { ...dados, nome: d.nome, destinatario: d.tipo }),
  );
  let avisados = 0;
  let suprimidos = 0;
  let simulado = false;
  let professorAvisado = false;
  for (const [i, resultado] of resultados.entries()) {
    const destino = destinatarios[i];
    if (resultado.status === "rejected") {
      await registrarAuditoria(
        ator.id,
        "EMAIL_FALHA",
        destino.tipo === "PROFESSOR"
          ? `aviso de cancelamento do evento ${id} ao professor responsável: falha no envio`
          : `aviso de cancelamento do evento ${id}, inscrição ${destino.inscricaoId}: falha no envio`,
      );
      continue;
    }
    if (resultado.value === "simulado") simulado = true;
    if (destino.tipo === "PROFESSOR") {
      professorAvisado = resultado.value !== "suprimido";
      continue;
    }
    if (resultado.value === "suprimido") {
      suprimidos++;
      continue;
    }
    avisados++;
  }
  const inscritosReais = inscricoes.length - suprimidos;
  if (avisados > 0 || professorAvisado) {
    await registrarAuditoria(
      ator.id,
      "EMAIL_ENVIADO",
      `aviso de cancelamento do evento ${id} a ${avisados} de ${inscritosReais} inscrito(s)${professorAvisado ? " e ao professor responsável" : ""}` +
        `${simulado ? " (simulado: SendGrid não configurado)" : ""}`,
    );
  }
  return { evento: await recarregar(id), avisoInscritos: { inscritos: inscritosReais, avisados }, professorAvisado };
}

export const eventosService = {
  cancelar,
  listar,
  calendario,
  buscar,
  buscarOuFalhar,
  criar,
  atualizar,
  remover,
  aprovar,
  recusar,
  reenviar,
  historico,
  editarProposta,
  cancelarProposta,
  aprovarProposta,
  recusarProposta,
  autoinscrever,
};
