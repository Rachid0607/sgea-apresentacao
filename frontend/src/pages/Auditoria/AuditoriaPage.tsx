import { useEffect, useState } from "react";
import { PageHeader } from "../../components/ui/PageHeader";
import { auditoriaService, SEM_RESPONSAVEL } from "../../services";
import type { PaginaAuditoria, ResponsavelAuditoria } from "../../services";

const ACAO_LABEL: Record<string, string> = {
  LOGIN_SUCESSO: "Login realizado",
  LOGIN_FALHA: "Falha de login",
  ACESSO_NEGADO: "Acesso negado",
  BLOQUEIO_LOGIN_REMOVIDO: "Bloqueio de acesso removido",
  CADASTRO_INICIADO: "Cadastro iniciado (código enviado)",
  CADASTRO_CODIGO_REENVIADO: "Código do cadastro reenviado",
  CADASTRO_CONCLUIDO: "Cadastro concluído (e-mail confirmado)",
  USUARIO_REGISTRADO: "Conta registrada (registro antigo)",
  CONSENTIMENTO_LGPD_ACEITO: "Termos de Uso aceitos no cadastro",
  TERMOS_REACEITOS: "Termos de Uso aceitos de novo",
  RECUPERACAO_SENHA_SOLICITADA: "Recuperação de senha solicitada",
  RECUPERACAO_SENHA_FALHA: "Falha na recuperação de senha",
  SENHA_REDEFINIDA: "Senha redefinida",
  SENHA_ALTERADA: "Senha alterada pelo próprio titular",
  SENHA_ALTERACAO_FALHA: "Falha na troca de senha",
  SENHA_HASH_ATUALIZADO: "Hash da senha atualizado",
  MFA_ATIVADO: "2FA ativado",
  MFA_DESATIVADO: "2FA desativado",
  MFA_VERIFICADO: "Código do 2FA verificado",
  MFA_FALHA: "Falha no código do 2FA",
  MFA_BLOQUEADO: "2FA bloqueado por tentativas",
  MFA_RESETADO: "2FA resetado",
  CODIGO_RECUPERACAO_USADO: "Código de recuperação do 2FA usado",
  EMAIL_ENVIADO: "E-mail enviado",
  EMAIL_FALHA: "Falha no envio de e-mail",
  SALA_CRIADA: "Sala criada",
  SALA_ATUALIZADA: "Sala atualizada",
  SALA_REMOVIDA: "Sala removida",
  PALESTRANTE_CRIADO: "Palestrante criado",
  PALESTRANTE_ATUALIZADO: "Palestrante atualizado",
  PALESTRANTE_REMOVIDO: "Palestrante removido",
  EVENTO_CRIADO: "Evento criado",
  EVENTO_ATUALIZADO: "Evento atualizado",
  EVENTO_REMOVIDO: "Evento removido",
  EVENTO_CANCELADO: "Evento cancelado",
  EVENTO_ENVIADO_PARA_APROVACAO: "Evento enviado para aprovação",
  EVENTO_APROVADO: "Evento aprovado",
  EVENTO_RECUSADO: "Evento recusado",
  EVENTO_REENVIADO: "Evento reenviado para aprovação",
  PALESTRANTE_ENVIADO_PARA_APROVACAO: "Palestrante enviado para aprovação",
  PALESTRANTE_APROVADO: "Palestrante aprovado",
  PALESTRANTE_RECUSADO: "Palestrante recusado",
  PALESTRANTE_REENVIADO: "Palestrante reenviado para aprovação",
  PROFESSOR_CRIADO: "Conta de professor criada",
  PROFESSOR_CODIGO_REENVIADO: "Código de primeiro acesso reenviado",
  PROFESSOR_CONVITE_REENVIADO: "Convite do professor reenviado",
  PROFESSOR_INATIVADO: "Professor inativado",
  PROFESSOR_REATIVADO: "Professor reativado",
  SECRETARIA_CRIADA: "Conta de secretaria criada",
  SECRETARIA_CONVITE_REENVIADO: "Convite da secretaria reenviado",
  SECRETARIA_INATIVADA: "Secretaria inativada",
  SECRETARIA_REATIVADA: "Secretaria reativada",
  CONTA_EQUIPE_EXCLUIDA: "Conta da equipe excluída",
  CONTA_EQUIPE_PRESERVADA: "Conta da equipe mantida como inativa (tem histórico)",
  PRIMEIRO_ACESSO_CONCLUIDO: "Primeiro acesso pelo convite concluído",
  PRIMEIRO_ACESSO_FALHA: "Falha no primeiro acesso pelo convite",
  PARTICIPANTE_ATUALIZADO: "Participante atualizado",
  PARTICIPANTE_INATIVADO: "Participante inativado",
  PARTICIPANTE_REATIVADO: "Participante reativado",
  PARTICIPANTE_REMOVIDO: "Participante removido",
  INSCRICAO_CRIADA: "Inscrição criada",
  INSCRICAO_ATUALIZADA: "Inscrição atualizada",
  INSCRICAO_CANCELADA: "Inscrição cancelada",
  INSCRICAO_REMOVIDA: "Inscrição removida (registro antigo)",
  PRESENCA_CONFIRMADA: "Presença confirmada (registro antigo)",
  PRESENCA_MARCADA_AUSENTE: "Presença marcada como ausente (registro antigo)",
  CHECKIN_SOLICITADO: "Check-in pedido pelo aluno",
  CHECKIN_APROVADO: "Check-in aprovado",
  CHECKIN_RECUSADO: "Check-in recusado",
  CHECKIN_REVERTIDO: "Decisão do check-in revertida",
  CHECKIN_APROVADO_TODOS: "Check-ins aprovados em lote",
  CHECKIN_EXPIRADO: "Check-ins expirados (janela encerrada)",
  CARGA_DEMONSTRACAO: "Carga de demonstração executada",
  QUESTIONARIO_RESPONDIDO: "Questionário respondido",
  CERTIFICADO_EMITIDO: "Certificado emitido",
  FEEDBACK_CRIADO: "Feedback criado",
  FEEDBACK_EXCLUIDO: "Feedback excluído",
  FEEDBACK_ATUALIZADO: "Feedback atualizado (registro antigo)",
  FEEDBACK_REMOVIDO: "Feedback removido (registro antigo)",
  CONVERSAO_DADOS_PESSOAIS: "Conversão de dados pessoais",
};

const TAMANHOS_PAGINA = [25, 50, 100];
const FILTROS_VAZIOS = { acao: "", usuarioId: "", dataInicial: "", dataFinal: "" };

// ------------------------------------------------------------
// Tela: Auditoria
// ------------------------------------------------------------
// Datas
function inicioDoDia(data: string): string {
  const [ano, mes, dia] = data.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 0, 0, 0, 0).toISOString();
}
// Datas
function fimDoDia(data: string): string {
  const [ano, mes, dia] = data.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 23, 59, 59, 999).toISOString();
}

// Tela
export function AuditoriaPage() {
  const [pagina, setPagina] = useState<PaginaAuditoria | null>(null);
  const [responsaveis, setResponsaveis] = useState<ResponsavelAuditoria[]>([]);
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  const periodoInvalido = Boolean(filtros.dataInicial && filtros.dataFinal && filtros.dataInicial > filtros.dataFinal);

  useEffect(() => {
    auditoriaService.responsaveis().then(setResponsaveis).catch(() => setResponsaveis([]));
  }, []);

  useEffect(() => {
    if (periodoInvalido) return;
    let descartar = false;
    setCarregando(true);
    setErroCarga(null);
    auditoriaService
      .listar({
        page,
        pageSize,
        acao: filtros.acao || undefined,
        usuarioId: filtros.usuarioId || undefined,
        de: filtros.dataInicial ? inicioDoDia(filtros.dataInicial) : undefined,
        ate: filtros.dataFinal ? fimDoDia(filtros.dataFinal) : undefined,
      })
      .then((resposta) => {
        if (descartar) return;
        if (resposta.page > resposta.totalPages) setPage(resposta.totalPages);
        else setPagina(resposta);
      })
      .catch((e) => {
        if (descartar) return;
        setErroCarga(e instanceof Error ? e.message : "Não foi possível carregar a trilha de auditoria.");
      })
      .finally(() => {
        if (!descartar) setCarregando(false);
      });
    return () => {
      descartar = true;
    };
  }, [filtros, page, pageSize, periodoInvalido, tentativa]);

  // Edição
  function alterarFiltro(campo: keyof typeof FILTROS_VAZIOS, valor: string) {
    setFiltros((atual) => ({ ...atual, [campo]: valor }));
    setPage(1);
  }

  // Exclusão
  function limparFiltros() {
    setFiltros(FILTROS_VAZIOS);
    setPage(1);
  }

  const filtrosAtivos = Object.values(filtros).some(Boolean);
  const itens = pagina?.itens ?? [];
  const total = pagina?.total ?? 0;
  const totalPages = pagina?.totalPages ?? 1;
  const primeiro = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const ultimo = Math.min(page * pageSize, total);

  return (
    <div>
      <PageHeader title="Auditoria" />
      <div className="card">
        <p className="form-hint" style={{ marginBottom: 14 }}>
          Registro de tudo que grava, altera ou apaga dados no sistema, além de logins, recuperações de senha, envios de
          e-mail e acessos negados. Os registros não podem ser editados nem apagados.
        </p>

        <div className="field-row" style={{ flexWrap: "wrap", marginBottom: 14 }}>
          <label className="field" style={{ minWidth: 200 }}>
            <span>Ação</span>
            <select value={filtros.acao} onChange={(e) => alterarFiltro("acao", e.target.value)}>
              <option value="">Todas as ações</option>
              {Object.entries(ACAO_LABEL).map(([codigo, rotulo]) => (
                <option key={codigo} value={codigo}>
                  {rotulo}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ minWidth: 200 }}>
            <span>Responsável</span>
            <select value={filtros.usuarioId} onChange={(e) => alterarFiltro("usuarioId", e.target.value)}>
              <option value="">Todos</option>
              <option value={SEM_RESPONSAVEL}>Sem responsável (ações públicas)</option>
              {responsaveis.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ minWidth: 150 }}>
            <span>Data inicial</span>
            <input type="date" value={filtros.dataInicial} onChange={(e) => alterarFiltro("dataInicial", e.target.value)} />
          </label>
          <label className="field" style={{ minWidth: 150 }}>
            <span>Data final</span>
            <input type="date" value={filtros.dataFinal} onChange={(e) => alterarFiltro("dataFinal", e.target.value)} />
          </label>
          <div className="field" style={{ justifyContent: "flex-end" }}>
            <span>&nbsp;</span>
            <button type="button" className="btn btn-ghost" onClick={limparFiltros} disabled={!filtrosAtivos}>
              Limpar filtros
            </button>
          </div>
        </div>
        {periodoInvalido && <p className="form-error">A data inicial não pode ser posterior à data final.</p>}

        <div style={{ overflowX: "auto" }}>
          <table className="table tabela-responsiva">
            <thead>
              <tr>
                <th>Data/hora</th>
                <th>Responsável</th>
                <th>Ação</th>
                <th>Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {erroCarga ? (
                <tr>
                  <td colSpan={4} className="empty-cell" role="alert">
                    <p className="form-error" style={{ marginBottom: 10 }}>
                      {erroCarga}
                    </p>
                    <button type="button" className="btn btn-primary" onClick={() => setTentativa((n) => n + 1)}>
                      Tentar novamente
                    </button>
                  </td>
                </tr>
              ) : carregando && !pagina ? (
                <tr>
                  <td colSpan={4} className="empty-cell">
                    Carregando…
                  </td>
                </tr>
              ) : (
                <>
                  {itens.map((log) => (
                    <tr key={log.id}>
                      <td>{new Date(log.criadoEm).toLocaleString("pt-BR")}</td>
                      <td>
                        {log.atorNome ?? "—"}
                        {log.atorRemovido && <span className="form-hint"> (conta removida)</span>}
                      </td>
                      <td>{ACAO_LABEL[log.acao] ?? log.acao}</td>
                      <td>{log.detalhe ?? "—"}</td>
                    </tr>
                  ))}
                  {itens.length === 0 && (
                    <tr>
                      <td colSpan={4} className="empty-cell">
                        {filtrosAtivos ? "Nenhum registro encontrado com esses filtros." : "Nenhum registro de auditoria ainda."}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        {!erroCarga && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginTop: 14,
          }}
        >
          <span className="form-hint">
            {total === 0 ? "0 registros" : `Mostrando ${primeiro}–${ultimo} de ${total} registro${total === 1 ? "" : "s"}`}
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <label className="form-hint" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              Por página
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                {TAMANHOS_PAGINA.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => setPage(page - 1)} disabled={page <= 1 || carregando}>
              Anterior
            </button>
            <span className="form-hint">
              Página {Math.min(page, totalPages)} de {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages || carregando}
            >
              Próxima
            </button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
