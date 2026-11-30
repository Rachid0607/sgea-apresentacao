export type Perfil = "ADMINISTRADOR" | "SECRETARIA" | "ALUNO" | "PROFESSOR";
export type SituacaoAprovacao = "PENDENTE" | "APROVADO" | "RECUSADO";
export type StatusPresenca = "PENDENTE" | "SOLICITADO" | "PRESENTE" | "RECUSADO" | "AUSENTE";

export interface Usuario {
  id: string;
  nome: string;
  emailLogin: string;
  senhaHash: string;
  perfil: Perfil;
  rgm: string | null;
  participanteId: string | null;
  consentimentoLgpdEm: string | null;
  versaoTermosAceitos: string | null;
  mfaAtivo: boolean;
  criadoEm: string;
}

export type TipoSolicitacaoTitular =
  | "ACESSO"
  | "CORRECAO"
  | "EXPORTACAO"
  | "EXCLUSAO"
  | "REVISAO_DECISAO_AUTOMATIZADA"
  | "OPOSICAO"
  | "OUTRO";
export type StatusSolicitacaoTitular = "ABERTA" | "EM_ANDAMENTO" | "ATENDIDA" | "NEGADA";

export interface SolicitacaoTitular {
  id: string;
  participanteId: string;
  tipo: TipoSolicitacaoTitular;
  status: StatusSolicitacaoTitular;
  descricao: string | null;
  resposta: string | null;
  atendidoPorId: string | null;
  criadoEm: string;
  atendidoEm: string | null;
}

export interface Participante {
  id: string;
  nome: string;
  email: string;
  rgm: string;
  ativo: boolean;
  motivoInativacao: string | null;
  criadoEm: string;
}

export interface SituacaoConta {
  usuarioId: string | null;
  mfaAtivo: boolean;
  bloqueado: boolean;
}

export interface Sala {
  id: string;
  nome: string;
  tipo: "SALA_DE_AULA" | "LABORATORIO" | "AUDITORIO";
  capacidade: number;
}

export interface Palestrante {
  id: string;
  nome: string;
  email: string;
  situacao: SituacaoAprovacao;
  motivoRecusa: string | null;
  criadoPorId: string | null;
  proposta?: PropostaPalestrante | null;
}

export interface PropostaPalestrante {
  id: string;
  situacao: SituacaoAprovacao;
  nome: string;
  email: string;
  motivoRecusa: string | null;
  criadoEm: string;
}

export interface PropostaEvento {
  id: string;
  situacao: SituacaoAprovacao;
  salaId: string;
  horario: string;
  cargaHoraria: number;
  palestranteId: string;
  motivoRecusa: string | null;
  criadoEm: string;
}

export interface AlternativaQuestionario {
  texto: string;
  correta: boolean;
}

export interface PerguntaQuestionario {
  id: string;
  enunciado: string;
  alternativas: AlternativaQuestionario[];
}

export interface Evento {
  id: string;
  titulo: string;
  horario: string;
  salaId: string;
  palestranteId: string;
  tema: string;
  cargaHoraria: number;
  questionario: PerguntaQuestionario[];
  inscritos?: number;
  situacao: SituacaoAprovacao;
  motivoRecusa: string | null;
  criadoPorId: string | null;
  criadoEm: string;
  questionarioTravado?: boolean;
  checkinsPendentes?: number;
  proposta?: PropostaEvento | null;
  canceladoEm: string | null;
  motivoCancelamento: string | null;
  canceladoPorNome?: string | null;
}

export interface Inscricao {
  id: string;
  participanteId: string;
  eventoId: string;
  statusPresenca: StatusPresenca;
  checkinSolicitadoEm: string | null;
  dataCheckin: string | null;
  usuarioId: string | null;
  dataInscricao: string;
}

export interface Certificado {
  id: string;
  inscricaoId: string;
  eventoId: string;
  participanteId: string;
  codigoValidacao: string;
  nomeParticipante: string;
  rgm: string;
  tituloEvento: string;
  temaEvento: string;
  nomePalestrante: string;
  dataEvento: string;
  cargaHoraria: number;
  emitidoEm: string;
}

export interface Feedback {
  id: string;
  eventoId: string;
  participanteId: string;
  nota: number;
  comentario: string;
  criadoEm: string;
}

export interface TentativaQuestionario {
  id: string;
  participanteId: string;
  eventoId: string;
  respostas: number[];
  acertos: number;
  totalPerguntas: number;
  percentual: number;
  criadoEm: string;
}
