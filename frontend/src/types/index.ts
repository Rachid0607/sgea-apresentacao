export type Perfil = "ADMINISTRADOR" | "SECRETARIA" | "ALUNO" | "PROFESSOR";

export type SituacaoAprovacao = "PENDENTE" | "APROVADO" | "RECUSADO";

export interface CamposAprovacao {
  situacao?: SituacaoAprovacao;
  motivoRecusa?: string | null;
  criadoPorId?: string | null;
}

export interface PassoAprovacao {
  acao:
    | "ENVIADO"
    | "APROVADO"
    | "RECUSADO"
    | "REENVIADO"
    | "PROPOSTA_ENVIADA"
    | "PROPOSTA_EDITADA"
    | "PROPOSTA_APROVADA"
    | "PROPOSTA_RECUSADA"
    | "PROPOSTA_REENVIADA"
    | "PROPOSTA_CANCELADA"
    | "TRANSFERIDO"
    | "CANCELADO";
  mensagem: string | null;
  autorNome: string | null;
  criadoEm: string;
}

export type TipoSala = "SALA_DE_AULA" | "LABORATORIO" | "AUDITORIO";

export interface Sala {
  id: string;
  nome: string;
  tipo: TipoSala;
  capacidade: number;
  eventosRealizados?: number;
  ocupacaoMedia?: number | null;
}

export interface Palestrante extends CamposAprovacao {
  id: string;
  nome: string;
  email?: string;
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
  situacao?: SituacaoAprovacao;
  motivoRecusa?: string | null;
  criadoPorId?: string | null;
  questionarioTravado?: boolean;
  checkinsPendentes?: number;
  proposta?: PropostaEvento | null;
  canceladoEm?: string | null;
  motivoCancelamento?: string | null;
  canceladoPorNome?: string | null;
  professorAvisado?: boolean;
  propostaEnviada?: boolean;
  avisoInscritos?: { inscritos: number; avisados: number } | null;
}

export interface Participante {
  id: string;
  nome: string;
  email: string;
  rgm: string;
  ativo?: boolean;
  motivoInativacao?: string | null;
  usuarioId?: string | null;
  mfaAtivo?: boolean;
  bloqueado?: boolean;
}

export type StatusPresenca = "PENDENTE" | "SOLICITADO" | "PRESENTE" | "RECUSADO" | "AUSENTE";

export interface Inscricao {
  id: string;
  participanteId: string;
  eventoId: string;
  statusPresenca: StatusPresenca;
  checkinSolicitadoEm?: string | null;
  dataCheckin: string | null;
  usuarioId: string | null;
}

export interface Pagina<T> {
  itens: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface Feedback {
  id: string;
  eventoId: string;
  participanteId: string;
  nota: number;
  comentario: string;
  participanteNome?: string;
  participanteAtivo?: boolean;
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
