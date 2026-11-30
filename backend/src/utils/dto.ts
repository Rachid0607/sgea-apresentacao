import type {
  Certificado,
  Evento,
  Feedback,
  Inscricao,
  Palestrante,
  Participante,
  Sala,
  SituacaoConta,
  SolicitacaoTitular,
  TentativaQuestionario,
  Usuario,
} from "../types/domain";

// ------------------------------------------------------------
// Conversão para DTO
// ------------------------------------------------------------
// Conversão
export function usuarioParaDTO(usuario: Usuario) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    emailLogin: usuario.emailLogin,
    perfil: usuario.perfil,
    rgm: usuario.rgm,
    participanteId: usuario.participanteId,
    consentimentoLgpdEm: usuario.consentimentoLgpdEm,
    versaoTermosAceitos: usuario.versaoTermosAceitos,
    mfaAtivo: usuario.mfaAtivo,
  };
}

// Conversão
export function solicitacaoParaDTO(solicitacao: SolicitacaoTitular & { participanteNome?: string }) {
  return {
    id: solicitacao.id,
    participanteId: solicitacao.participanteId,
    participanteNome: solicitacao.participanteNome,
    tipo: solicitacao.tipo,
    status: solicitacao.status,
    descricao: solicitacao.descricao,
    resposta: solicitacao.resposta,
    atendidoPorId: solicitacao.atendidoPorId,
    criadoEm: solicitacao.criadoEm,
    atendidoEm: solicitacao.atendidoEm,
  };
}

// Conversão
export function salaParaDTO(sala: Sala) {
  return {
    id: sala.id,
    nome: sala.nome,
    tipo: sala.tipo,
    capacidade: sala.capacidade,
  };
}

// Conversão
export function palestranteParaDTO(palestrante: Palestrante, completo: boolean) {
  const base = { id: palestrante.id, nome: palestrante.nome };
  return completo
    ? {
        ...base,
        email: palestrante.email,
        situacao: palestrante.situacao,
        motivoRecusa: palestrante.motivoRecusa,
        criadoPorId: palestrante.criadoPorId,
        proposta: palestrante.proposta ?? null,
      }
    : base;
}

// Conversão
export function participanteParaDTO(participante: Participante) {
  return {
    id: participante.id,
    nome: participante.nome,
    email: participante.email,
    rgm: participante.rgm,
    ativo: participante.ativo,
    motivoInativacao: participante.motivoInativacao,
  };
}

// Conversão
export function alunoParaProfessorDTO(participante: Participante) {
  return { id: participante.id, nome: participante.nome, rgm: participante.rgm };
}

// Conversão
export function participanteComContaParaDTO(participante: Participante & SituacaoConta) {
  return {
    ...participanteParaDTO(participante),
    usuarioId: participante.usuarioId,
    mfaAtivo: participante.mfaAtivo,
    bloqueado: participante.bloqueado,
  };
}

// Conversão
export function eventoParaDTO(evento: Evento, paraAluno: boolean) {
  return {
    id: evento.id,
    titulo: evento.titulo,
    horario: evento.horario,
    salaId: evento.salaId,
    palestranteId: evento.palestranteId,
    tema: evento.tema,
    cargaHoraria: evento.cargaHoraria,
    inscritos: evento.inscritos,
    canceladoEm: evento.canceladoEm,
    motivoCancelamento: evento.motivoCancelamento,
    ...(paraAluno
      ? {}
      : {
          situacao: evento.situacao,
          motivoRecusa: evento.motivoRecusa,
          criadoPorId: evento.criadoPorId,
          questionarioTravado: evento.questionarioTravado ?? false,
          proposta: evento.proposta ?? null,
          canceladoPorNome: evento.canceladoPorNome ?? null,
          ...(evento.checkinsPendentes !== undefined ? { checkinsPendentes: evento.checkinsPendentes } : {}),
        }),
    questionario: paraAluno
      ? evento.questionario.map((p) => ({
          id: p.id,
          enunciado: p.enunciado,
          alternativas: p.alternativas.map((a) => ({ texto: a.texto })),
        }))
      : evento.questionario,
  };
}

// Conversão
export function tentativaParaDTO(tentativa: TentativaQuestionario) {
  return {
    id: tentativa.id,
    participanteId: tentativa.participanteId,
    eventoId: tentativa.eventoId,
    respostas: tentativa.respostas,
    acertos: tentativa.acertos,
    totalPerguntas: tentativa.totalPerguntas,
    percentual: tentativa.percentual,
    criadoEm: tentativa.criadoEm,
  };
}

// Conversão
export function inscricaoParaDTO(inscricao: Inscricao) {
  return {
    id: inscricao.id,
    participanteId: inscricao.participanteId,
    eventoId: inscricao.eventoId,
    statusPresenca: inscricao.statusPresenca,
    checkinSolicitadoEm: inscricao.checkinSolicitadoEm,
    dataCheckin: inscricao.dataCheckin,
    usuarioId: inscricao.usuarioId,
    dataInscricao: inscricao.dataInscricao,
  };
}

// Conversão
export function certificadoParaDTO(certificado: Certificado) {
  return {
    id: certificado.id,
    inscricaoId: certificado.inscricaoId,
    eventoId: certificado.eventoId,
    participanteId: certificado.participanteId,
    codigoValidacao: certificado.codigoValidacao,
    nomeParticipante: certificado.nomeParticipante,
    rgm: certificado.rgm,
    tituloEvento: certificado.tituloEvento,
    temaEvento: certificado.temaEvento,
    nomePalestrante: certificado.nomePalestrante,
    dataEvento: certificado.dataEvento,
    cargaHoraria: certificado.cargaHoraria,
    emitidoEm: certificado.emitidoEm,
  };
}

// Conversão
export function certificadoPublicoParaDTO(certificado: Certificado) {
  return {
    nomeParticipante: certificado.nomeParticipante,
    tituloEvento: certificado.tituloEvento,
    dataEvento: certificado.dataEvento,
    cargaHoraria: certificado.cargaHoraria,
    emitidoEm: certificado.emitidoEm,
  };
}

// Conversão
export function feedbackParaDTO(feedback: Feedback) {
  return {
    id: feedback.id,
    eventoId: feedback.eventoId,
    participanteId: feedback.participanteId,
    nota: feedback.nota,
    comentario: feedback.comentario,
  };
}
