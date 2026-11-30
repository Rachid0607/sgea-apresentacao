import { config, parse } from "dotenv";
import { createHash, randomBytes, randomUUID } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import type { AcaoAuditoria } from "../src/utils/auditoria";

const producao = process.argv.includes("--producao");
const aplicar = process.argv.includes("--aplicar");
const indiceApresentacao = process.argv.indexOf("--evento-apresentacao");
const textoApresentacao = indiceApresentacao >= 0 ? process.argv[indiceApresentacao + 1] : "2026-11-13T21:00";

const SENHAS_EXIGIDAS = ["SEED_ADMIN_SENHA", "SEED_SECRETARIA_SENHA", "SEED_PROFESSOR_SENHA"];
let faltamNoArquivoDeProducao: string[] = [];
if (producao) {
  if (!existsSync(".env.production.local")) {
    console.error("[carga] .env.production.local não encontrado (rode de dentro de backend/). Nada foi feito.");
    process.exit(1);
  }
  const doArquivo = parse(readFileSync(".env.production.local"));
  faltamNoArquivoDeProducao = [...SENHAS_EXIGIDAS, "SEED_ADMIN_EMAIL"].filter((v) => !doArquivo[v]?.trim());
  config({ path: ".env.production.local", override: true });
}

const PREFIXO = "[carga]";
const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
const TAMANHO_DO_LOTE = 500;
const PALAVRAS_PROIBIDAS = ["teste", "demo", "fake", "exemplo"];

const APRESENTACAO = {
  titulo: "Palestra: Desenvolvimento de aplicativos web",
  tema: "Como funcionam os aplicativos web: navegador, servidor, API e segurança",
  perguntas: [
    ["O que é uma aplicação web?", "Um programa acessado pelo navegador, que roda em parte num servidor", "Um programa que só funciona sem internet", "Um arquivo de texto salvo no computador", "Um tipo de cabo de rede"],
    ["Qual linguagem define a estrutura de uma página web?", "HTML", "SQL", "Python", "C"],
    ["Para que serve o CSS?", "Definir a aparência da página (cores, fontes e layout)", "Guardar os dados no banco", "Criptografar as senhas", "Enviar e-mails"],
    ["Qual linguagem roda direto no navegador para deixar a página interativa?", "JavaScript", "Java", "COBOL", "Assembly"],
    ["O que o HTTPS acrescenta ao HTTP?", "Criptografia da comunicação entre o navegador e o servidor", "Mais velocidade de download", "Imagens em alta resolução", "Acesso sem login"],
    ["Qual método HTTP costuma ser usado para enviar os dados de um formulário?", "POST", "GET", "PRINT", "OPEN"],
    ["O que é uma API REST?", "Uma forma de o frontend conversar com o servidor por rotas HTTP", "Um banco de dados sem internet", "Um editor de imagens", "Um tipo de vírus"],
    ["O que o código de resposta HTTP 404 indica?", "Recurso não encontrado", "Operação concluída com sucesso", "Servidor reiniciando", "Senha alterada"],
    ["Por que a senha do usuário é guardada como hash no banco?", "Para ninguém conseguir ler a senha original, nem quem acessa o banco", "Para ocupar menos espaço", "Para a senha expirar sozinha", "Para o usuário não precisar digitá-la"],
    ["O que é um layout responsivo?", "Um layout que se adapta a telas de celular, tablet e computador", "Uma página que responde e-mails", "Um site que só abre no computador", "Um servidor que nunca cai"],
  ] as [string, string, string, string, string][],
};

// ------------------------------------------------------------
// Aleatório com semente
// ------------------------------------------------------------
// Sorteio
function gerador(semente: number) {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const aleatorio = gerador(20261109);
// Sorteio
const entre = (min: number, max: number) => min + aleatorio() * (max - min);
// Sorteio
const inteiro = (min: number, max: number) => Math.floor(entre(min, max + 1));
// Sorteio
const chance = (p: number) => aleatorio() < p;
// Sorteio
const sortear = <T>(lista: readonly T[]): T => lista[Math.floor(aleatorio() * lista.length)];
// Sorteio
function embaralhar<T>(lista: T[]): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}
// Sorteio
function sortearPeso<T>(opcoes: [T, number][]): T {
  const total = opcoes.reduce((s, [, p]) => s + p, 0);
  let x = aleatorio() * total;
  for (const [valor, peso] of opcoes) {
    x -= peso;
    if (x <= 0) return valor;
  }
  return opcoes[opcoes.length - 1][0];
}
// Sorteio
const entreDatas = (de: Date, ate: Date) => new Date(de.getTime() + aleatorio() * Math.max(0, ate.getTime() - de.getTime()));
// Datas
const minData = (...datas: Date[]) => new Date(Math.min(...datas.map((d) => d.getTime())));
// Datas
const maxData = (...datas: Date[]) => new Date(Math.max(...datas.map((d) => d.getTime())));

const FORMATO_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

// Datas
function partesSP(data: Date) {
  const p = Object.fromEntries(FORMATO_SP.formatToParts(data).map((x) => [x.type, x.value]));
  return { ano: Number(p.year), mes: Number(p.month), dia: Number(p.day), hora: Number(p.hour), minuto: Number(p.minute), domingo: p.weekday === "Sun" };
}

// Datas
function dataSP(ano: number, mes: number, dia: number, hora = 0, minuto = 0): Date {
  const desejado = Date.UTC(ano, mes - 1, dia, hora, minuto);
  let instante = desejado + 3 * HORA;
  for (let i = 0; i < 2; i++) {
    const p = partesSP(new Date(instante));
    instante += desejado - Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto);
  }
  return new Date(instante);
}

// Datas
function carimbo(data: Date): string {
  const p = partesSP(data);
  // Auxiliar
  const d2 = (n: number) => String(n).padStart(2, "0");
  return `${p.ano}-${d2(p.mes)}-${d2(p.dia)}_${d2(p.hora)}-${d2(p.minuto)}`;
}

// Formatação
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

interface Usuario {
  id: string;
  nome: string;
  emailLogin: string;
  senhaHash: string;
  perfil: "PROFESSOR" | "ALUNO" | "SECRETARIA";
  participanteId: string | null;
  consentimentoLgpdEm: Date | null;
  versaoTermosAceitos: string | null;
  ativo: boolean;
  motivoInativacao?: string | null;
  ficticio: boolean;
  criadoEm: Date;
}
interface EventoGerado {
  id: string;
  titulo: string;
  tema: string;
  horario: Date;
  cargaHoraria: number;
  salaId: string;
  palestranteId: string;
  questionario: { id: string; enunciado: string; alternativas: { texto: string; correta: boolean }[] }[];
  criadoEm: Date;
  situacao: "PENDENTE" | "APROVADO" | "RECUSADO";
  motivoRecusa: string | null;
  criadoPorId: string | null;
  aprovadoEm: Date | null;
  passado: boolean;
  apresentacao: boolean;
  capacidade: number;
}

// Execução
async function main() {
  const inicioDaExecucao = Date.now();
  const { prisma } = await import("../src/db/prisma");
  const { SENHA_INUTILIZAVEL } = await import("../src/utils/password");
  const { VERSAO_TERMOS_ATUAL } = await import("../src/config/termos");
  const { gerarCodigoValidacao } = await import("../src/modules/certificados/certificados.service");
  const { PERCENTUAL_APROVACAO, MAX_TENTATIVAS_QUESTIONARIO } = await import("../src/utils/questionario");
  const { janelaDoCheckin } = await import("../src/utils/checkin");
  const { REGEX_CODIGO_SALA, rotuloSala } = await import("../src/utils/salas");
  const { normalizarEmail } = await import("../src/utils/validacao");
  const contas = await import("../prisma/contas-demonstracao");
  const dados = await import("./carga-demonstracao-dados");

  try {
    const banco = (() => {
      try {
        return decodeURIComponent(new URL(process.env.DATABASE_URL ?? "").pathname.replace(/^\//, "")) || "(sem nome)";
      } catch {
        return "(DATABASE_URL inválida)";
      }
    })();
    console.log(`${PREFIXO} banco de destino: ${banco} (${producao ? "PRODUÇÃO, .env.production.local" : "desenvolvimento, .env"})`);
    console.log(aplicar ? `${PREFIXO} MODO REAL: vai apagar todos os dados e carregar a demonstração` : `${PREFIXO} SIMULAÇÃO: nada será alterado`);

    let senhas: Awaited<ReturnType<typeof contas.lerSenhasDeDemonstracao>> | null = null;
    try {
      if (faltamNoArquivoDeProducao.length > 0) {
        throw new Error(`faltam no .env.production.local: ${faltamNoArquivoDeProducao.join(", ")}`);
      }
      senhas = contas.lerSenhasDeDemonstracao();
      console.log(`${PREFIXO} senhas das contas de demonstração: ok (SEED_ADMIN_SENHA, SEED_SECRETARIA_SENHA, SEED_PROFESSOR_SENHA)`);
    } catch (erro) {
      console.error(`${PREFIXO} ${erro instanceof Error ? erro.message : erro}`);
      if (aplicar) {
        console.error(`${PREFIXO} nada foi apagado.`);
        process.exitCode = 1;
        return;
      }
    }

    const agora = new Date();
    const hoje = partesSP(agora);
    // Datas
    const diaSP = (deslocamento: number, hora = 0, minuto = 0) => dataSP(hoje.ano, hoje.mes, hoje.dia + deslocamento, hora, minuto);
    // Datas
    const ateAgora = (desejado: Date, depoisDe: Date) =>
      desejado.getTime() <= agora.getTime() - MIN ? desejado : entreDatas(new Date(depoisDe.getTime() + MIN), new Date(agora.getTime() - MIN));
    const inicioDaCarga = dataSP(2026, 7, 1, 8, 0);
    const casamento = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(textoApresentacao ?? "");
    if (!casamento) throw new Error('--evento-apresentacao no formato "AAAA-MM-DDTHH:MM" (horário de São Paulo)');
    const horarioApresentacao = dataSP(Number(casamento[1]), Number(casamento[2]), Number(casamento[3]), Number(casamento[4]), Number(casamento[5]));
    if (horarioApresentacao <= agora) console.warn(`${PREFIXO} atenção: o evento da apresentação ficou no passado`);

    const idAdmin = randomUUID();
    const idSecretaria = randomUUID();
    const idProfessorDemo = randomUUID();
    const contaSecretariaEm = dataSP(2026, 7, 1, 8, 20);
    const ativacaoSecretaria = dataSP(2026, 7, 1, 8, 47);
    const contaProfessorEm = dataSP(2026, 7, 1, 9, 10);
    const ativacaoProfessor = dataSP(2026, 7, 1, 10, 4);
    const nomeDaEquipe: Record<string, string> = { [idAdmin]: "Administrador", [idSecretaria]: "Secretaria", [idProfessorDemo]: "Professor" };
    // Sorteio
    const equipeQueAprova = () => (chance(0.65) ? idSecretaria : idAdmin);

    const salas = dados.SALAS.map((s) => ({ id: randomUUID(), nome: s.nome, tipo: s.tipo, capacidade: s.capacidade }));
    const palestrantes: { id: string; nome: string; email: string; situacao: "APROVADO" }[] = [];
    const emailsPalestrantes = new Set<string>();
    while (palestrantes.length < 40) {
      const nome = sortear(dados.PRIMEIROS_NOMES);
      const sobrenome = sortear(dados.SOBRENOMES);
      const email = normalizarEmail(`${semAcento(nome)}.${semAcento(sobrenome)}@${sortear(dados.DOMINIOS_PALESTRANTES)}`);
      if (emailsPalestrantes.has(email) || palestrantes.some((p) => p.nome === `${nome} ${sobrenome}`)) continue;
      emailsPalestrantes.add(email);
      palestrantes.push({ id: randomUUID(), nome: `${nome} ${sobrenome}`, email, situacao: "APROVADO" });
    }

    const usuarios: Usuario[] = [];
    const emailsUsados = new Set(contas.contasDeDemonstracao().map((c) => normalizarEmail(c.email)));
    const repeticoes = new Map<string, number>();
    const professores: Usuario[] = [];
    for (let i = 0; i < 150; i++) {
      const nome = sortear(dados.PRIMEIROS_NOMES);
      const base = semAcento(nome).toLowerCase();
      const vez = (repeticoes.get(base) ?? 0) + 1;
      repeticoes.set(base, vez);
      const emailLogin = normalizarEmail(`${base}${vez === 1 ? "" : vez}@umc.br`);
      emailsUsados.add(emailLogin);
      const criadoEm = entreDatas(dataSP(2026, 7, 1, 10, 30), dataSP(2026, 7, 10, 18));
      const professor: Usuario = {
        id: randomUUID(),
        nome,
        emailLogin,
        senhaHash: SENHA_INUTILIZAVEL,
        perfil: "PROFESSOR",
        participanteId: null,
        consentimentoLgpdEm: new Date(criadoEm.getTime() + inteiro(15, 20 * 60) * MIN),
        versaoTermosAceitos: VERSAO_TERMOS_ATUAL,
        ativo: true,
        ficticio: true,
        criadoEm,
      };
      professores.push(professor);
      usuarios.push(professor);
    }

    const participantes: { id: string; rgm: string; ativo: boolean; motivoInativacao?: string | null; criadoEm: Date }[] = [];
    const alunos: (Usuario & { participanteId: string })[] = [];
    for (let i = 1; i <= 1000; i++) {
      let emailLogin: string;
      do {
        emailLogin = normalizarEmail(`${String(inteiro(0, 9999999999)).padStart(10, "0")}${"abcdefghijklmnopqrstuvwxyz"[inteiro(0, 25)]}@alunos.umc.br`);
      } while (emailsUsados.has(emailLogin));
      emailsUsados.add(emailLogin);
      const sobrenomes = chance(0.6) ? `${sortear(dados.SOBRENOMES)} ${sortear(dados.SOBRENOMES)}` : sortear(dados.SOBRENOMES);
      const participante = { id: randomUUID(), rgm: `09${String(i).padStart(9, "0")}`, ativo: true, criadoEm: inicioDaCarga };
      participantes.push(participante);
      const aluno = {
        id: randomUUID(),
        nome: `${sortear(dados.PRIMEIROS_NOMES)} ${sobrenomes}`,
        emailLogin,
        senhaHash: SENHA_INUTILIZAVEL,
        perfil: "ALUNO" as const,
        participanteId: participante.id,
        consentimentoLgpdEm: inicioDaCarga,
        versaoTermosAceitos: VERSAO_TERMOS_ATUAL,
        ativo: true,
        ficticio: true,
        criadoEm: inicioDaCarga,
      };
      alunos.push(aluno);
      usuarios.push(aluno);
    }

    const MOTIVOS_INATIVACAO_ALUNO = [
      "Trancou a matrícula neste semestre.",
      "Pedido do próprio aluno pelo canal de privacidade.",
      "Transferência para outro campus.",
      "Dados cadastrais em revisão pela secretaria.",
    ];
    const alunosInativos = new Set<string>();
    embaralhar(participantes)
      .slice(0, 4)
      .forEach((p, i) => {
        p.ativo = false;
        p.motivoInativacao = MOTIVOS_INATIVACAO_ALUNO[i];
        alunosInativos.add(p.id);
      });

    const areas = Object.keys(dados.TEMAS) as (keyof typeof dados.TEMAS)[];
    const titulosUsados = new Set<string>([APRESENTACAO.titulo]);
    const vezesDoAssunto = new Map<string, number>();
    // Formatação
    function assuntoNovo(tipoDaSala: keyof typeof dados.FORMATOS_POR_TIPO) {
      for (;;) {
        const area = sortear(areas);
        const topico = sortear(dados.TEMAS[area]);
        const titulo = `${sortear(dados.FORMATOS_POR_TIPO[tipoDaSala])}: ${topico.assunto}`;
        if (titulosUsados.has(titulo) || (vezesDoAssunto.get(topico.assunto) ?? 0) >= 3) continue;
        titulosUsados.add(titulo);
        vezesDoAssunto.set(topico.assunto, (vezesDoAssunto.get(topico.assunto) ?? 0) + 1);
        return { area, titulo, tema: topico.tema };
      }
    }
    // Consulta
    function questionarioDa(area: keyof typeof dados.PERGUNTAS) {
      return embaralhar(dados.PERGUNTAS[area])
        .slice(0, 10)
        .map((pergunta, i) => {
          const ordem = embaralhar([0, 1, 2, 3]);
          return {
            id: `q${i + 1}`,
            enunciado: pergunta.enunciado,
            alternativas: ordem.map((original) => ({ texto: pergunta.alternativas[original], correta: original === 0 })),
          };
        });
    }

    const ocupacao = new Map<string, [number, number][]>();
    // Verificação
    const salaLivre = (salaId: string, inicio: Date, carga: number) => {
      const fim = inicio.getTime() + carga * HORA;
      return (ocupacao.get(salaId) ?? []).every(([a, b]) => !(inicio.getTime() < b && fim > a));
    };
    // Reserva de sala
    const reservar = (salaId: string, inicio: Date, carga: number) => {
      ocupacao.set(salaId, [...(ocupacao.get(salaId) ?? []), [inicio.getTime(), inicio.getTime() + carga * HORA]]);
    };
    const CARGAS = [1, 1.5, 2, 2, 2.5, 3, 3, 4];
    // Reserva de sala
    function alocar(dias: number[], depoisDe: Date | null, capacidadeMinima = 0) {
      for (let tentativa = 0; tentativa < 2000; tentativa++) {
        const deslocamento = sortear(dias);
        const meiaHora = inteiro(16, 42);
        const horario = diaSP(deslocamento, Math.floor(meiaHora / 2), (meiaHora % 2) * 30);
        if (depoisDe && horario <= depoisDe) continue;
        if (partesSP(horario).domingo) continue;
        const carga = sortear(CARGAS);
        const sala = sortear(salas.filter((s) => s.capacidade >= capacidadeMinima));
        if (!salaLivre(sala.id, horario, carga)) continue;
        reservar(sala.id, horario, carga);
        return { horario, carga, sala };
      }
      throw new Error("não foi possível encaixar um evento sem conflito de sala");
    }

    const primeiroDiaPassado = Math.round((dataSP(2026, 8, 1).getTime() - diaSP(0).getTime()) / DIA);
    const diasPassados = Array.from({ length: -primeiroDiaPassado }, (_, i) => primeiroDiaPassado + i);
    const diaDaApresentacao = Math.max(0, Math.round((dataSP(Number(casamento[1]), Number(casamento[2]), Number(casamento[3])).getTime() - diaSP(0).getTime()) / DIA));
    const diasProximos = [0, 1, 2, 3].map((d) => diaDaApresentacao + d);
    const diasDistantes = Array.from({ length: 37 }, (_, i) => diaDaApresentacao + 4 + i);
    const minimoFuturo = maxData(new Date(agora.getTime() + 3 * HORA), new Date(horarioApresentacao.getTime() + 30 * MIN));

    const eventos: EventoGerado[] = [];
    const historico: { id: string; tipo: string; itemId: string; acao: string; mensagem: string | null; autorId: string; autorNome: string; criadoEm: Date }[] = [];
    // Formatação
    const nomeDe = (id: string) => nomeDaEquipe[id] ?? professores.find((p) => p.id === id)?.nome ?? "";
    // Auxiliar
    const criadoEmDe = (id: string | null) => (id ? (professores.find((p) => p.id === id)?.criadoEm ?? inicioDaCarga) : inicioDaCarga);

    // Criação
    function criarEvento(
      dono: string | null,
      situacao: "PENDENTE" | "APROVADO" | "RECUSADO",
      agenda: { horario: Date; carga: number; sala: (typeof salas)[number] },
      opcoes: { passado: boolean; apresentacao?: boolean; criadoEmFixo?: Date } = { passado: false },
    ) {
      const sorteado = assuntoNovo(agenda.sala.tipo);
      const { area, titulo, tema } = opcoes.apresentacao ? { ...sorteado, titulo: APRESENTACAO.titulo, tema: APRESENTACAO.tema } : sorteado;
      const limiteCriacao = minData(new Date(agenda.horario.getTime() - 2 * DIA), new Date(agora.getTime() - 2 * HORA));
      const criacaoDesejada = new Date(agenda.horario.getTime() - inteiro(10, 25) * DIA - inteiro(0, 10) * HORA);
      const criadoEm =
        opcoes.criadoEmFixo ??
        maxData(
          criacaoDesejada <= limiteCriacao ? criacaoDesejada : entreDatas(new Date(limiteCriacao.getTime() - 12 * DIA), limiteCriacao),
          new Date(criadoEmDe(dono).getTime() + DIA),
        );
      let aprovadoEm: Date | null = null;
      let motivoRecusa: string | null = null;
      if (situacao === "APROVADO") {
        aprovadoEm = dono ? minData(new Date(criadoEm.getTime() + inteiro(3, 60) * HORA), new Date(agenda.horario.getTime() - DIA)) : criadoEm;
        if (dono && aprovadoEm > new Date(agora.getTime() - HORA)) aprovadoEm = entreDatas(new Date(criadoEm.getTime() + 30 * MIN), new Date(agora.getTime() - HORA));
        if (aprovadoEm < criadoEm) aprovadoEm = new Date(criadoEm.getTime() + 30 * MIN);
      }
      const evento: EventoGerado = {
        id: randomUUID(),
        titulo,
        tema,
        horario: agenda.horario,
        cargaHoraria: agenda.carga,
        salaId: agenda.sala.id,
        palestranteId: sortear(palestrantes).id,
        questionario: opcoes.apresentacao
          ? APRESENTACAO.perguntas.map(([enunciado, ...alternativas], i) => ({
              id: `q${i + 1}`,
              enunciado,
              alternativas: alternativas.map((texto, j) => ({ texto, correta: j === 0 })),
            }))
          : questionarioDa(area),
        criadoEm,
        situacao,
        motivoRecusa: null,
        criadoPorId: dono,
        aprovadoEm,
        passado: opcoes.passado,
        apresentacao: !!opcoes.apresentacao,
        capacidade: agenda.sala.capacidade,
      };
      if (dono) {
        historico.push({ id: randomUUID(), tipo: "EVENTO", itemId: evento.id, acao: "ENVIADO", mensagem: null, autorId: dono, autorNome: nomeDe(dono), criadoEm });
        if (situacao === "APROVADO") {
          const quem = equipeQueAprova();
          historico.push({ id: randomUUID(), tipo: "EVENTO", itemId: evento.id, acao: "APROVADO", mensagem: null, autorId: quem, autorNome: nomeDe(quem), criadoEm: aprovadoEm! });
        } else if (situacao === "RECUSADO") {
          const quem = equipeQueAprova();
          motivoRecusa = sortear(dados.MOTIVOS_RECUSA);
          const recusaDesejada = new Date(criadoEm.getTime() + inteiro(3, 40) * HORA);
          const recusadoEm = recusaDesejada <= new Date(agora.getTime() - 30 * MIN) ? recusaDesejada : entreDatas(new Date(criadoEm.getTime() + 30 * MIN), new Date(agora.getTime() - 30 * MIN));
          historico.push({ id: randomUUID(), tipo: "EVENTO", itemId: evento.id, acao: "RECUSADO", mensagem: motivoRecusa, autorId: quem, autorNome: nomeDe(quem), criadoEm: recusadoEm });
        }
      }
      evento.motivoRecusa = motivoRecusa;
      eventos.push(evento);
      return evento;
    }

    // Consulta
    const professorFicticio = () => sortear(professores).id;
    // Sorteio
    const donoComum = () => (chance(0.75) ? professorFicticio() : null);

    const propostas: {
      id: string;
      tipo: "EVENTO";
      eventoId: string;
      situacao: "PENDENTE" | "RECUSADO";
      novaSalaId: string;
      novoHorario: Date;
      novaCargaHoraria: number;
      novoPalestranteId: string;
      motivoRecusa: string | null;
      criadoPorId: string;
      criadoEm: Date;
      decididoEm: Date | null;
    }[] = [];
    const MOTIVOS_RECUSA_PROPOSTA = [
      "A sala proposta já está combinada com outra atividade da coordenação nesse dia.",
      "Mantenha o palestrante original: ele já confirmou a agenda com a coordenação.",
      "A troca precisa vir com pelo menos uma semana de antecedência. Proponha outra data.",
    ];
    // Criação
    function criarProposta(evento: EventoGerado, situacao: "PENDENTE" | "RECUSADO") {
      const salaAtual = salas.find((s) => s.id === evento.salaId)!;
      const outraSala = embaralhar(salas.filter((s) => s.id !== evento.salaId && s.capacidade >= salaAtual.capacidade)).find((s) =>
        salaLivre(s.id, evento.horario, evento.cargaHoraria),
      );
      const outroPalestrante = sortear(palestrantes.filter((p) => p.id !== evento.palestranteId));
      const novaSala = outraSala ?? salaAtual;
      const novoPalestranteId = outraSala ? evento.palestranteId : outroPalestrante.id;
      if (situacao === "PENDENTE" && outraSala) reservar(outraSala.id, evento.horario, evento.cargaHoraria);
      const resumo = outraSala
        ? `Sala: ${rotuloSala(salaAtual)} → ${rotuloSala(outraSala)}`
        : `Palestrante: ${palestrantes.find((p) => p.id === evento.palestranteId)?.nome ?? ""} → ${outroPalestrante.nome}`;
      const enviadaEm = maxData(
        minData(new Date(evento.aprovadoEm!.getTime() + inteiro(1, 4) * DIA), new Date(agora.getTime() - inteiro(3, 20) * HORA)),
        new Date(evento.aprovadoEm!.getTime() + 30 * MIN),
      );
      const proposta = {
        id: randomUUID(),
        tipo: "EVENTO" as const,
        eventoId: evento.id,
        situacao,
        novaSalaId: novaSala.id,
        novoHorario: evento.horario,
        novaCargaHoraria: evento.cargaHoraria,
        novoPalestranteId,
        motivoRecusa: null as string | null,
        criadoPorId: evento.criadoPorId!,
        criadoEm: enviadaEm,
        decididoEm: null as Date | null,
      };
      historico.push({ id: randomUUID(), tipo: "EVENTO", itemId: evento.id, acao: "PROPOSTA_ENVIADA", mensagem: resumo, autorId: evento.criadoPorId!, autorNome: nomeDe(evento.criadoPorId!), criadoEm: enviadaEm });
      if (situacao === "RECUSADO") {
        const quem = equipeQueAprova();
        proposta.motivoRecusa = sortear(MOTIVOS_RECUSA_PROPOSTA);
        const decisaoDesejada = new Date(enviadaEm.getTime() + inteiro(2, 20) * HORA);
        proposta.decididoEm = decisaoDesejada <= new Date(agora.getTime() - HORA) ? decisaoDesejada : entreDatas(new Date(enviadaEm.getTime() + 30 * MIN), new Date(agora.getTime() - HORA));
        historico.push({ id: randomUUID(), tipo: "EVENTO", itemId: evento.id, acao: "PROPOSTA_RECUSADA", mensagem: proposta.motivoRecusa, autorId: quem, autorNome: nomeDe(quem), criadoEm: proposta.decididoEm });
      }
      propostas.push(proposta);
    }

    const cenarioDo = new Map<string, "LOTADO" | "UMA_VAGA" | "CONFLITO">();
    const cancelamentos = new Map<string, { em: Date; motivo: string; porId: string }>();

    const salaApresentacao = embaralhar(salas.filter((s) => s.tipo === "AUDITORIO")).find((s) => salaLivre(s.id, horarioApresentacao, 2));
    if (!salaApresentacao) throw new Error("nenhuma sala livre para o evento da apresentação");
    reservar(salaApresentacao.id, horarioApresentacao, 2);
    criarEvento(idProfessorDemo, "APROVADO", { horario: horarioApresentacao, carga: 2, sala: salaApresentacao }, { passado: false, apresentacao: true });

    for (let i = 0; i < 6; i++) criarEvento(idProfessorDemo, "APROVADO", alocar(diasPassados.slice(10), null), { passado: true });
    criarEvento(idProfessorDemo, "APROVADO", alocar(diasProximos.slice(1), minimoFuturo), { passado: false });
    criarProposta(criarEvento(idProfessorDemo, "APROVADO", alocar(diasDistantes, minimoFuturo), { passado: false }), "RECUSADO");
    criarProposta(criarEvento(idProfessorDemo, "APROVADO", alocar(diasDistantes, minimoFuturo), { passado: false }), "PENDENTE");
    criarEvento(idProfessorDemo, "PENDENTE", alocar(diasDistantes.slice(0, 7), minimoFuturo), { passado: false });
    criarEvento(idProfessorDemo, "RECUSADO", alocar(diasDistantes, minimoFuturo), { passado: false });

    {
      const horarioConflito = diaSP(diaDaApresentacao + 1, 14, 0);
      const salasLivres = embaralhar(salas.filter((s) => s.tipo === "SALA_DE_AULA" && salaLivre(s.id, horarioConflito, 2))).slice(0, 2);
      if (salasLivres.length < 2) throw new Error("sem duas salas livres para o cenário de conflito de horário");
      for (const sala of salasLivres) {
        reservar(sala.id, horarioConflito, 2);
        cenarioDo.set(criarEvento(null, "APROVADO", { horario: horarioConflito, carga: 2, sala }, { passado: false }).id, "CONFLITO");
      }
      cenarioDo.set(criarEvento(null, "APROVADO", alocar(diasProximos.slice(1), minimoFuturo), { passado: false }).id, "LOTADO");
      cenarioDo.set(criarEvento(null, "APROVADO", alocar(diasProximos.slice(1), minimoFuturo), { passado: false }).id, "UMA_VAGA");
    }

    cancelamentos.set(criarEvento(null, "APROVADO", alocar(diasDistantes, minimoFuturo), { passado: false }).id, {
      em: new Date(agora.getTime() - HORA),
      motivo: "O palestrante teve um imprevisto de saúde e não poderá comparecer.",
      porId: idSecretaria,
    });

    for (let i = 0; i < 144; i++) criarEvento(donoComum(), "APROVADO", alocar(diasPassados, null), { passado: true });
    for (let i = 0; i < 4; i++) criarEvento(donoComum(), "APROVADO", alocar(diasProximos, minimoFuturo), { passado: false });
    for (let i = 0; i < 14; i++) criarEvento(donoComum(), "APROVADO", alocar(diasDistantes, minimoFuturo), { passado: false });
    for (let i = 0; i < 4; i++) criarProposta(criarEvento(professorFicticio(), "APROVADO", alocar(diasDistantes, minimoFuturo), { passado: false }), "PENDENTE");
    for (let i = 0; i < 14; i++) criarEvento(professorFicticio(), "PENDENTE", alocar(diasDistantes, minimoFuturo), { passado: false });
    for (let i = 0; i < 4; i++) criarEvento(professorFicticio(), "RECUSADO", alocar(diasDistantes, minimoFuturo), { passado: false });

    const palestrantesPendentes: { id: string; nome: string; email: string; situacao: "PENDENTE"; criadoPorId: string }[] = [];
    {
      const donos = [idProfessorDemo, ...embaralhar(professores.map((p) => p.id)).slice(0, 2)];
      for (const dono of donos) {
        let nome: string;
        let email: string;
        do {
          nome = `${sortear(dados.PRIMEIROS_NOMES)} ${sortear(dados.SOBRENOMES)}`;
          const [primeiro, ultimo] = [nome.split(" ")[0], nome.split(" ").slice(-1)[0]];
          email = normalizarEmail(`${semAcento(primeiro)}.${semAcento(ultimo)}@${sortear(dados.DOMINIOS_PALESTRANTES)}`);
        } while (emailsPalestrantes.has(email) || palestrantes.some((p) => p.nome === nome));
        emailsPalestrantes.add(email);
        const palestrante = { id: randomUUID(), nome, email, situacao: "PENDENTE" as const, criadoPorId: dono };
        palestrantesPendentes.push(palestrante);
        historico.push({ id: randomUUID(), tipo: "PALESTRANTE", itemId: palestrante.id, acao: "ENVIADO", mensagem: null, autorId: dono, autorNome: nomeDe(dono), criadoEm: new Date(agora.getTime() - inteiro(5, 40) * HORA) });
      }
    }

    const inscricoes: {
      id: string;
      participanteId: string;
      eventoId: string;
      statusPresenca: "PENDENTE" | "SOLICITADO" | "PRESENTE" | "RECUSADO" | "AUSENTE";
      checkinSolicitadoEm: Date | null;
      dataCheckin: Date | null;
      usuarioId: string | null;
      dataInscricao: Date;
    }[] = [];
    const tentativas: { id: string; participanteId: string; eventoId: string; respostas: number[]; acertos: number; totalPerguntas: number; percentual: number; criadoEm: Date }[] = [];
    const certificados: {
      id: string;
      inscricaoId: string;
      codigoValidacao: string;
      nomeParticipante: string;
      rgm: string;
      tituloEvento: string;
      temaEvento: string;
      nomePalestrante: string;
      dataEvento: Date;
      cargaHoraria: number;
      emitidoEm: Date;
    }[] = [];
    const feedbacks: { id: string; eventoId: string; participanteId: string; nota: number; comentario: string; criadoEm: Date }[] = [];
    const codigosUsados = new Set<string>();
    const primeiraInscricao = new Map<string, Date>();
    const alunoDoParticipante = new Map(alunos.map((a) => [a.participanteId, a]));
    const rgmDoParticipante = new Map(participantes.map((p) => [p.id, p.rgm]));
    const nomeDoPalestrante = new Map(palestrantes.map((p) => [p.id, p.nome]));
    const apresentacaoPresentes: { participanteId: string; comAvaliacao: boolean }[] = [];
    const agendaDoAluno = new Map<string, [number, number][]>();
    // Verificação
    const alunoLivre = (participanteId: string, inicio: number, fim: number) =>
      (agendaDoAluno.get(participanteId) ?? []).every(([a, b]) => !(inicio < b && fim > a));

    // Auxiliar
    function respostasCom(questionario: EventoGerado["questionario"], acertos: number) {
      const certas = new Set(embaralhar(questionario.map((_, i) => i)).slice(0, acertos));
      return questionario.map((pergunta, i) => {
        const correta = pergunta.alternativas.findIndex((a) => a.correta);
        return certas.has(i) ? correta : sortear([0, 1, 2, 3].filter((x) => x !== correta));
      });
    }

    for (const evento of eventos) {
      if (evento.situacao !== "APROVADO") continue;
      const cenario = cenarioDo.get(evento.id);
      const quantidade = evento.apresentacao
        ? Math.min(35, evento.capacidade - 5)
        : cenario === "LOTADO"
          ? evento.capacidade
          : cenario === "UMA_VAGA"
            ? evento.capacidade - 1
            : cenario === "CONFLITO"
              ? Math.round(evento.capacidade * 0.4)
              : Math.round(evento.capacidade * (evento.passado ? entre(0.5, 0.95) : entre(0.2, 0.7)));
      const fim = new Date(evento.horario.getTime() + evento.cargaHoraria * HORA);
      const { abre, fecha } = janelaDoCheckin({ horario: evento.horario, cargaHoraria: evento.cargaHoraria });
      // Sorteio
      const quemDecide = () => (evento.criadoPorId && chance(0.7) ? evento.criadoPorId : equipeQueAprova());
      const percentualPresentes = entre(0.7, 0.85);
      const percentualRecusados = entre(0.02, 0.06);
      const inicioDoEvento = evento.horario.getTime();
      const escolhidos = embaralhar(participantes)
        .filter((p) => alunoLivre(p.id, inicioDoEvento, fim.getTime()) && (evento.passado || !alunosInativos.has(p.id)))
        .slice(0, quantidade);
      if (escolhidos.length < quantidade) throw new Error("alunos livres insuficientes para um evento");
      for (const p of escolhidos) agendaDoAluno.set(p.id, [...(agendaDoAluno.get(p.id) ?? []), [inicioDoEvento, fim.getTime()]]);
      const cancelamento = cancelamentos.get(evento.id);
      const limiteInscricao = minData(
        new Date(evento.horario.getTime() - HORA),
        new Date(agora.getTime() - 5 * MIN),
        ...(cancelamento ? [new Date(cancelamento.em.getTime() - 30 * MIN)] : []),
      );

      escolhidos.forEach((participante, posicao) => {
        const dataInscricao = entreDatas(new Date(evento.aprovadoEm!.getTime() + 10 * MIN), limiteInscricao);
        const anterior = primeiraInscricao.get(participante.id);
        if (!anterior || dataInscricao < anterior) primeiraInscricao.set(participante.id, dataInscricao);
        const inscricao = {
          id: randomUUID(),
          participanteId: participante.id,
          eventoId: evento.id,
          statusPresenca: "PENDENTE" as (typeof inscricoes)[number]["statusPresenca"],
          checkinSolicitadoEm: null as Date | null,
          dataCheckin: null as Date | null,
          usuarioId: null as string | null,
          dataInscricao,
        };
        inscricoes.push(inscricao);

        if (evento.apresentacao) {
          const abreAs = abre.getTime();
          if (posicao < 15) {
            inscricao.statusPresenca = "SOLICITADO";
            inscricao.checkinSolicitadoEm = new Date(abreAs + inteiro(0, 15 * 60) * 1000);
          }
          if (posicao >= 12 && posicao < 15) {
            inscricao.statusPresenca = "PRESENTE";
            inscricao.usuarioId = idProfessorDemo;
            inscricao.dataCheckin = new Date(abreAs + inteiro(16, 20) * MIN);
            apresentacaoPresentes.push({ participanteId: participante.id, comAvaliacao: posicao < 14 });
            if (posicao < 14) {
              const nota = sortearPeso([[5, 3], [4, 2]]);
              feedbacks.push({
                id: randomUUID(),
                eventoId: evento.id,
                participanteId: participante.id,
                nota,
                comentario: sortear(dados.COMENTARIOS[nota]),
                criadoEm: new Date(abreAs + inteiro(22, 30) * MIN),
              });
            } else {
              tentativas.push({
                id: randomUUID(),
                participanteId: participante.id,
                eventoId: evento.id,
                respostas: respostasCom(evento.questionario, 7),
                acertos: 7,
                totalPerguntas: evento.questionario.length,
                percentual: 70,
                criadoEm: new Date(abreAs + inteiro(31, 40) * MIN),
              });
            }
          }
          return;
        }
        if (!evento.passado) return;

        const sorteio = aleatorio();
        if (sorteio >= percentualPresentes + percentualRecusados) {
          inscricao.statusPresenca = "AUSENTE";
          return;
        }
        const pedido = entreDatas(abre, minData(new Date(evento.horario.getTime() + Math.min(60, evento.cargaHoraria * 30) * MIN), new Date(agora.getTime() - 10 * MIN)));
        const decisao = minData(ateAgora(new Date(pedido.getTime() + inteiro(2, 45) * MIN), pedido), new Date(fecha.getTime() - MIN));
        inscricao.checkinSolicitadoEm = pedido;
        inscricao.dataCheckin = maxData(decisao, new Date(pedido.getTime() + MIN));
        inscricao.usuarioId = quemDecide();
        if (sorteio >= percentualPresentes) {
          inscricao.statusPresenca = "RECUSADO";
          return;
        }
        inscricao.statusPresenca = "PRESENTE";

        // Avaliação
        const avaliarSemCertificado = (depoisDe: Date) => {
          if (!chance(0.3)) return;
          const nota = sortearPeso([[5, 30], [4, 35], [3, 22], [2, 9], [1, 4]]);
          feedbacks.push({
            id: randomUUID(),
            eventoId: evento.id,
            participanteId: participante.id,
            nota,
            comentario: sortear(dados.COMENTARIOS[nota]),
            criadoEm: ateAgora(new Date(maxData(fim, depoisDe).getTime() + inteiro(10, 72 * 60) * MIN), maxData(fim, depoisDe)),
          });
        };

        if (!chance(0.85)) {
          avaliarSemCertificado(inscricao.dataCheckin!);
          return;
        }
        const aprova = chance(0.8);
        const resultados: number[] = aprova
          ? chance(0.75)
            ? [sortearPeso([[6, 2], [7, 3], [8, 4], [9, 3], [10, 2]])]
            : [inteiro(2, 5), sortearPeso([[6, 3], [7, 4], [8, 3], [9, 1]])]
          : chance(0.6)
            ? [inteiro(2, 5), inteiro(2, 5)]
            : [inteiro(2, 5)];
        let momento = inscricao.dataCheckin;
        let aprovadoEm: Date | null = null;
        for (const acertos of resultados.slice(0, MAX_TENTATIVAS_QUESTIONARIO)) {
          momento = ateAgora(new Date(momento.getTime() + inteiro(15, 48 * 60) * MIN), momento);
          const percentual = Math.round((acertos / evento.questionario.length) * 100);
          tentativas.push({
            id: randomUUID(),
            participanteId: participante.id,
            eventoId: evento.id,
            respostas: respostasCom(evento.questionario, acertos),
            acertos,
            totalPerguntas: evento.questionario.length,
            percentual,
            criadoEm: momento,
          });
          if (percentual >= PERCENTUAL_APROVACAO) {
            aprovadoEm = momento;
            break;
          }
        }
        if (!aprovadoEm) {
          avaliarSemCertificado(momento);
          return;
        }

        const aluno = alunoDoParticipante.get(participante.id)!;
        let codigoValidacao: string;
        do codigoValidacao = gerarCodigoValidacao();
        while (codigosUsados.has(codigoValidacao));
        codigosUsados.add(codigoValidacao);
        const emitidoEm = ateAgora(new Date(aprovadoEm.getTime() + inteiro(1, 72 * 60) * MIN), aprovadoEm);
        certificados.push({
          id: randomUUID(),
          inscricaoId: inscricao.id,
          codigoValidacao,
          nomeParticipante: aluno.nome,
          rgm: rgmDoParticipante.get(participante.id)!,
          tituloEvento: evento.titulo,
          temaEvento: evento.tema,
          nomePalestrante: nomeDoPalestrante.get(evento.palestranteId)!,
          dataEvento: evento.horario,
          cargaHoraria: evento.cargaHoraria,
          emitidoEm,
        });

        if (!chance(0.59)) return;
        const nota = sortearPeso([[5, 40], [4, 33], [3, 17], [2, 7], [1, 3]]);
        feedbacks.push({
          id: randomUUID(),
          eventoId: evento.id,
          participanteId: participante.id,
          nota,
          comentario: sortear(dados.COMENTARIOS[nota]),
          criadoEm: ateAgora(new Date(maxData(fim, emitidoEm).getTime() + inteiro(10, 72 * 60) * MIN), maxData(fim, emitidoEm)),
        });
      });
    }

    const comEvento = new Set([...eventos.map((e) => e.criadoPorId), ...propostas.map((p) => p.criadoPorId), ...palestrantesPendentes.map((p) => p.criadoPorId)]);
    const quemDecidiu = new Set(inscricoes.map((i) => i.usuarioId));
    const semHistorico = embaralhar(professores.filter((p) => !comEvento.has(p.id) && !quemDecidiu.has(p.id)));
    if (semHistorico.length < 4) throw new Error("professores sem evento insuficientes para os cenários da tela Equipe");
    const convitesPendentes: { id: string; usuarioId: string; codigoHash: string; tentativas: number; envios: number; ultimoEnvioEm: Date; expiraEm: Date; criadoEm: Date }[] = [];
    for (const professor of semHistorico.slice(0, 2)) {
      const criadoEm = new Date(agora.getTime() - inteiro(2, 20) * HORA);
      professor.consentimentoLgpdEm = null;
      professor.versaoTermosAceitos = null;
      professor.criadoEm = criadoEm;
      convitesPendentes.push({
        id: randomUUID(),
        usuarioId: professor.id,
        codigoHash: createHash("sha256").update(randomBytes(32)).digest("hex"),
        tentativas: 0,
        envios: 1,
        ultimoEnvioEm: criadoEm,
        expiraEm: new Date(criadoEm.getTime() + DIA),
        criadoEm,
      });
    }
    const MOTIVOS_INATIVACAO_PROFESSOR = ["Encerrou o vínculo com a universidade.", "Licença para pós-doutorado neste semestre."];
    semHistorico.slice(2, 4).forEach((professor, i) => {
      professor.ativo = false;
      professor.motivoInativacao = MOTIVOS_INATIVACAO_PROFESSOR[i];
    });
    const professoresConvitePendente = semHistorico.slice(0, 2);
    const professoresInativos = semHistorico.slice(2, 4);
    const secretariaFicticia: Usuario = (() => {
      let nome: string;
      let emailLogin: string;
      do {
        nome = `${sortear(dados.PRIMEIROS_NOMES)} ${sortear(dados.SOBRENOMES)}`;
        emailLogin = normalizarEmail(`${semAcento(nome.split(" ")[0])}.${semAcento(nome.split(" ")[1])}@umc.br`);
      } while (emailsUsados.has(emailLogin));
      emailsUsados.add(emailLogin);
      const criadoEm = dataSP(2026, 7, 2, 9);
      const ativadaEm = dataSP(2026, 7, 2, 9, 52);
      return { id: randomUUID(), nome, emailLogin, senhaHash: SENHA_INUTILIZAVEL, perfil: "SECRETARIA", participanteId: null, consentimentoLgpdEm: ativadaEm, versaoTermosAceitos: VERSAO_TERMOS_ATUAL, ativo: true, ficticio: true, criadoEm };
    })();
    usuarios.push(secretariaFicticia);

    const inicioDoCadastro = new Map<string, Date>();
    for (const aluno of alunos) {
      const primeira = primeiraInscricao.get(aluno.participanteId);
      const ate = primeira ? new Date(primeira.getTime() - 2 * HORA) : new Date(agora.getTime() - DIA);
      const criadoEm = entreDatas(dataSP(2026, 7, 1, 11), maxData(dataSP(2026, 7, 1, 12), ate));
      const aceiteEm = new Date(criadoEm.getTime() - inteiro(60, 9 * 60) * 1000);
      inicioDoCadastro.set(aluno.id, aceiteEm);
      aluno.criadoEm = criadoEm;
      aluno.consentimentoLgpdEm = aceiteEm;
      const participante = participantes.find((p) => p.id === aluno.participanteId)!;
      participante.criadoEm = criadoEm;
    }

    const SEG = 1000;
    const nomeDaConta = new Map<string, string>([...usuarios.map((u): [string, string] => [u.id, u.nome]), ...Object.entries(nomeDaEquipe)]);
    const auditoria: { id: string; usuarioId: string | null; atorNome: string | null; acao: AcaoAuditoria; detalhe: string | null; criadoEm: Date }[] = [];
    // Registro
    const auditar = (usuarioId: string | null, acao: AcaoAuditoria, detalhe: string | null, criadoEm: Date) => {
      auditoria.push({ id: randomUUID(), usuarioId, atorNome: usuarioId ? (nomeDaConta.get(usuarioId) ?? null) : null, acao, detalhe, criadoEm });
    };
    // Formatação
    const termosAceitos = (em: Date) => `termos de uso e política de privacidade (versão ${VERSAO_TERMOS_ATUAL}) aceitos em ${em.toISOString()}`;
    const contaAtivaEm = new Map<string, Date>([
      [idAdmin, inicioDaCarga],
      [idSecretaria, ativacaoSecretaria],
      [idProfessorDemo, ativacaoProfessor],
    ]);
    // Sorteio
    const equipeAtivaEm = (em: Date) => (em.getTime() > ativacaoSecretaria.getTime() + 5 * MIN ? equipeQueAprova() : idAdmin);

    auditar(idAdmin, "SECRETARIA_CRIADA", `conta de secretaria ${idSecretaria}, convite de primeiro acesso enviado`, contaSecretariaEm);
    auditar(idSecretaria, "PRIMEIRO_ACESSO_CONCLUIDO", `conta de secretaria ${idSecretaria} ativada pelo convite`, ativacaoSecretaria);
    auditar(idSecretaria, "CONSENTIMENTO_LGPD_ACEITO", termosAceitos(ativacaoSecretaria), ativacaoSecretaria);
    auditar(idSecretaria, "PROFESSOR_CRIADO", `conta de professor ${idProfessorDemo}, convite de primeiro acesso enviado`, contaProfessorEm);
    auditar(idProfessorDemo, "PRIMEIRO_ACESSO_CONCLUIDO", `conta de professor ${idProfessorDemo} ativada pelo convite`, ativacaoProfessor);
    auditar(idProfessorDemo, "CONSENTIMENTO_LGPD_ACEITO", termosAceitos(ativacaoProfessor), ativacaoProfessor);
    auditar(idAdmin, "SECRETARIA_CRIADA", `conta de secretaria ${secretariaFicticia.id}, convite de primeiro acesso enviado`, secretariaFicticia.criadoEm);
    auditar(secretariaFicticia.id, "PRIMEIRO_ACESSO_CONCLUIDO", `conta de secretaria ${secretariaFicticia.id} ativada pelo convite`, secretariaFicticia.consentimentoLgpdEm!);
    auditar(secretariaFicticia.id, "CONSENTIMENTO_LGPD_ACEITO", termosAceitos(secretariaFicticia.consentimentoLgpdEm!), secretariaFicticia.consentimentoLgpdEm!);
    contaAtivaEm.set(secretariaFicticia.id, secretariaFicticia.consentimentoLgpdEm!);

    salas.forEach((sala, i) => auditar(idAdmin, "SALA_CRIADA", `sala ${sala.id}`, dataSP(2026, 7, 1, 8, 25 + i * 2)));
    palestrantes.forEach((p) => {
      const em = entreDatas(dataSP(2026, 7, 1, 11), dataSP(2026, 7, 3, 17));
      auditar(equipeAtivaEm(em), "PALESTRANTE_CRIADO", `palestrante ${p.id}`, em);
    });

    for (const professor of professores) {
      auditar(equipeAtivaEm(professor.criadoEm), "PROFESSOR_CRIADO", `conta de professor ${professor.id}, convite de primeiro acesso enviado`, professor.criadoEm);
      if (!professor.consentimentoLgpdEm) continue;
      auditar(professor.id, "PRIMEIRO_ACESSO_CONCLUIDO", `conta de professor ${professor.id} ativada pelo convite`, professor.consentimentoLgpdEm);
      auditar(professor.id, "CONSENTIMENTO_LGPD_ACEITO", termosAceitos(professor.consentimentoLgpdEm), professor.consentimentoLgpdEm);
      contaAtivaEm.set(professor.id, professor.consentimentoLgpdEm);
      if (!professor.ativo) {
        const em = entreDatas(new Date(professor.consentimentoLgpdEm.getTime() + 40 * DIA), new Date(agora.getTime() - 3 * DIA));
        auditar(equipeAtivaEm(em), "PROFESSOR_INATIVADO", `conta de professor ${professor.id} (motivo registrado no cadastro; 0 evento(s) em aberto transferido(s))`, em);
      }
    }

    for (const aluno of alunos) {
      const aceiteEm = inicioDoCadastro.get(aluno.id)!;
      const pendenteId = randomUUID();
      auditar(null, "CADASTRO_INICIADO", `cadastro pendente ${pendenteId}: código enviado, validade de 15 minutos`, aceiteEm);
      auditar(null, "EMAIL_ENVIADO", `código de confirmação do cadastro ${pendenteId}`, new Date(aceiteEm.getTime() + 2 * SEG));
      auditar(aluno.id, "CADASTRO_CONCLUIDO", `conta ${aluno.id} criada após a confirmação do e-mail (cadastro pendente ${pendenteId})`, aluno.criadoEm);
      auditar(aluno.id, "CONSENTIMENTO_LGPD_ACEITO", termosAceitos(aceiteEm), aluno.criadoEm);
      contaAtivaEm.set(aluno.id, aluno.criadoEm);
    }

    const propostaDoEvento = new Map(propostas.map((p) => [p.eventoId, p]));
    for (const h of historico) {
      const depois = new Date(h.criadoEm.getTime() + SEG);
      if (h.tipo === "PALESTRANTE") {
        auditar(h.autorId, "PALESTRANTE_CRIADO", `palestrante ${h.itemId}`, h.criadoEm);
        auditar(h.autorId, "PALESTRANTE_ENVIADO_PARA_APROVACAO", `palestrante ${h.itemId}`, depois);
        continue;
      }
      const proposta = propostaDoEvento.get(h.itemId);
      if (h.acao === "ENVIADO") {
        auditar(h.autorId, "EVENTO_CRIADO", `evento ${h.itemId}`, h.criadoEm);
        auditar(h.autorId, "EVENTO_ENVIADO_PARA_APROVACAO", `evento ${h.itemId}`, depois);
      } else if (h.acao === "APROVADO") auditar(h.autorId, "EVENTO_APROVADO", `evento ${h.itemId}`, h.criadoEm);
      else if (h.acao === "RECUSADO") auditar(h.autorId, "EVENTO_RECUSADO", `evento ${h.itemId}`, h.criadoEm);
      else if (h.acao === "PROPOSTA_ENVIADA") auditar(h.autorId, "EVENTO_PROPOSTA_ENVIADA", `evento ${h.itemId}, proposta ${proposta!.id}`, h.criadoEm);
      else if (h.acao === "PROPOSTA_RECUSADA") auditar(h.autorId, "EVENTO_PROPOSTA_RECUSADA", `evento ${h.itemId}, proposta ${proposta!.id}`, h.criadoEm);
    }
    for (const e of eventos) if (!e.criadoPorId) auditar(equipeAtivaEm(e.criadoEm), "EVENTO_CRIADO", `evento ${e.id}`, e.criadoEm);

    // Consulta
    const alunoDe = (participanteId: string) => alunoDoParticipante.get(participanteId)!.id;
    const inscricaoPorId = new Map(inscricoes.map((i) => [i.id, i]));
    for (const i of inscricoes) {
      const aluno = alunoDe(i.participanteId);
      auditar(aluno, "INSCRICAO_CRIADA", `inscrição ${i.id} (evento ${i.eventoId}, participante ${i.participanteId}) feita pelo próprio aluno`, i.dataInscricao);
      if (i.checkinSolicitadoEm) auditar(aluno, "CHECKIN_SOLICITADO", `inscrição ${i.id} (evento ${i.eventoId})`, i.checkinSolicitadoEm);
      if (i.dataCheckin && i.usuarioId && (i.statusPresenca === "PRESENTE" || i.statusPresenca === "RECUSADO")) {
        auditar(i.usuarioId, i.statusPresenca === "PRESENTE" ? "CHECKIN_APROVADO" : "CHECKIN_RECUSADO", `inscrição ${i.id}`, i.dataCheckin);
      }
    }
    for (const e of eventos) {
      if (!e.passado) continue;
      const ausentes = inscricoes.filter((i) => i.eventoId === e.id && i.statusPresenca === "AUSENTE").length;
      const { fecha } = janelaDoCheckin({ horario: e.horario, cargaHoraria: e.cargaHoraria });
      if (ausentes === 0 || fecha >= agora) continue;
      const em = ateAgora(new Date(fecha.getTime() + inteiro(5, 6 * 60) * MIN), fecha);
      auditar(
        e.criadoPorId && chance(0.6) ? e.criadoPorId : equipeQueAprova(),
        "CHECKIN_EXPIRADO",
        `janela do check-in fechada: 0 pedido(s) sem decisão recusado(s) e ${ausentes} inscrição(ões) sem pedido marcada(s) como ausente`,
        em,
      );
    }
    for (const t of tentativas) {
      auditar(
        alunoDe(t.participanteId),
        "QUESTIONARIO_RESPONDIDO",
        `tentativa ${t.id} (evento ${t.eventoId}): ${t.percentual}% de acertos (${t.acertos}/${t.totalPerguntas}), ` +
          `atingiu os ${PERCENTUAL_APROVACAO}% que liberam o certificado: ${t.percentual >= PERCENTUAL_APROVACAO ? "sim" : "não"}`,
        t.criadoEm,
      );
    }
    for (const c of certificados) {
      const i = inscricaoPorId.get(c.inscricaoId)!;
      auditar(
        alunoDe(i.participanteId),
        "CERTIFICADO_EMITIDO",
        `certificado ${c.id} (inscrição ${i.id}, evento ${i.eventoId}, participante ${i.participanteId}): primeira emissão, pelo próprio aluno`,
        c.emitidoEm,
      );
    }
    for (const f of feedbacks) auditar(alunoDe(f.participanteId), "FEEDBACK_CRIADO", `feedback ${f.id} (evento ${f.eventoId}, participante ${f.participanteId})`, f.criadoEm);

    for (const [id, c] of cancelamentos) {
      const inscritos = inscricoes.filter((i) => i.eventoId === id).length;
      auditar(c.porId, "EVENTO_CANCELADO", `evento ${id}: ${inscritos} inscrito(s) a avisar por e-mail`, c.em);
    }

    const ultimaAcao = new Map<string, number>();
    for (const linha of auditoria) {
      if (linha.usuarioId) ultimaAcao.set(linha.usuarioId, Math.max(ultimaAcao.get(linha.usuarioId) ?? 0, linha.criadoEm.getTime()));
    }
    for (const participanteId of alunosInativos) {
      const aluno = alunoDoParticipante.get(participanteId)!;
      const desde = new Date((ultimaAcao.get(aluno.id) ?? aluno.criadoEm.getTime()) + 2 * HORA);
      const em = desde < new Date(agora.getTime() - 2 * HORA) ? entreDatas(desde, new Date(agora.getTime() - 2 * HORA)) : new Date(desde.getTime() - HORA);
      auditar(idSecretaria, "PARTICIPANTE_INATIVADO", `participante ${participanteId} (motivo registrado no cadastro; 0 inscrição(ões) em eventos futuros cancelada(s))`, em);
    }

    const SEM_LOGIN = new Set<AcaoAuditoria>(["CADASTRO_CONCLUIDO", "CONSENTIMENTO_LGPD_ACEITO", "PRIMEIRO_ACESSO_CONCLUIDO"]);
    const primeiraDoDia = new Map<string, { usuarioId: string; em: Date }>();
    for (const linha of auditoria) {
      if (!linha.usuarioId || SEM_LOGIN.has(linha.acao)) continue;
      const q = partesSP(linha.criadoEm);
      const chave = `${linha.usuarioId}|${q.ano}-${q.mes}-${q.dia}`;
      const atual = primeiraDoDia.get(chave);
      if (!atual || linha.criadoEm < atual.em) primeiraDoDia.set(chave, { usuarioId: linha.usuarioId, em: linha.criadoEm });
    }
    for (const { usuarioId, em: primeira } of primeiraDoDia.values()) {
      const ativa = contaAtivaEm.get(usuarioId) ?? inicioDaCarga;
      let em = maxData(new Date(primeira.getTime() - inteiro(1, 12) * MIN - inteiro(0, 59) * SEG), new Date(ativa.getTime() + 20 * SEG));
      if (em >= primeira) em = new Date(primeira.getTime() - SEG);
      auditar(usuarioId, "LOGIN_SUCESSO", null, em);
    }
    auditoria.sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());

    const problemas: string[] = [];
    const ativos = eventos.filter((e) => e.situacao !== "RECUSADO");
    for (const a of ativos) {
      for (const b of ativos) {
        if (a.id >= b.id || a.salaId !== b.salaId) continue;
        const fimA = a.horario.getTime() + a.cargaHoraria * HORA;
        const fimB = b.horario.getTime() + b.cargaHoraria * HORA;
        if (a.horario.getTime() < fimB && fimA > b.horario.getTime()) problemas.push("conflito de sala entre dois eventos");
      }
    }
    for (const evento of eventos) {
      const total = inscricoes.filter((i) => i.eventoId === evento.id).length;
      if (total > evento.capacidade) problemas.push(`evento com ${total} inscritos acima da capacidade ${evento.capacidade}`);
      const hora = partesSP(evento.horario).hora;
      if (hora < 8 || hora > 21) problemas.push("evento fora do horário de 8h a 21h");
    }
    if (new Set(inscricoes.map((i) => `${i.participanteId}:${i.eventoId}`)).size !== inscricoes.length) problemas.push("inscrição repetida");
    const eventoPorId = new Map(eventos.map((e) => [e.id, e]));
    const porAluno = new Map<string, [number, number][]>();
    for (const i of inscricoes) {
      const e = eventoPorId.get(i.eventoId)!;
      porAluno.set(i.participanteId, [...(porAluno.get(i.participanteId) ?? []), [e.horario.getTime(), e.horario.getTime() + e.cargaHoraria * HORA]]);
    }
    for (const intervalos of porAluno.values()) {
      const ordenados = [...intervalos].sort((a, b) => a[0] - b[0]);
      for (let k = 1; k < ordenados.length; k++) if (ordenados[k][0] < ordenados[k - 1][1]) problemas.push("aluno inscrito em dois eventos no mesmo horário");
    }
    if (salas.some((sala) => !REGEX_CODIGO_SALA.test(sala.nome))) problemas.push("sala com código fora do padrão da UMC");
    if (new Set(salas.map((sala) => sala.nome)).size !== salas.length) problemas.push("código de sala repetido");
    // Auxiliar
    const porTipo = (tipo: string) => salas.filter((sala) => sala.tipo === tipo).length;
    if (porTipo("SALA_DE_AULA") !== 8 || porTipo("LABORATORIO") !== 2 || porTipo("AUDITORIO") !== 2) problemas.push("tipos de sala fora do combinado");
    const emailsDasContas = [...usuarios.map((u) => u.emailLogin), ...contas.contasDeDemonstracao().map((c) => c.email)];
    const emailsDosPalestrantes = [...palestrantes, ...palestrantesPendentes].map((p) => p.email);
    if ([...emailsDasContas, ...emailsDosPalestrantes].some((email) => email !== normalizarEmail(email))) {
      problemas.push("e-mail fora do padrão (com maiúscula ou espaço)");
    }
    if (new Set(emailsDasContas.map(normalizarEmail)).size !== emailsDasContas.length) problemas.push("e-mail repetido entre as contas");
    if (new Set(emailsDosPalestrantes.map(normalizarEmail)).size !== emailsDosPalestrantes.length) {
      problemas.push("e-mail repetido entre os palestrantes");
    }
    const reservasDasPropostas = propostas
      .filter((p) => p.situacao === "PENDENTE" && p.novaSalaId !== eventoPorId.get(p.eventoId)!.salaId)
      .map((p) => ({ salaId: p.novaSalaId, inicio: p.novoHorario.getTime(), fim: p.novoHorario.getTime() + p.novaCargaHoraria * HORA }));
    for (const r of reservasDasPropostas) {
      const cruza = ativos.some((e) => e.salaId === r.salaId && e.horario.getTime() < r.fim && e.horario.getTime() + e.cargaHoraria * HORA > r.inicio);
      if (cruza) problemas.push("proposta de alteração pendente reservando sala já ocupada");
    }
    const futurosAprovados = eventos.filter((e) => !e.passado && e.situacao === "APROVADO" && !cancelamentos.has(e.id));
    const comPropostaPendente = new Set(propostas.filter((p) => p.situacao === "PENDENTE").map((p) => p.eventoId));
    const divisao = {
      encerrados: eventos.filter((e) => e.passado).length,
      futuros: futurosAprovados.filter((e) => !comPropostaPendente.has(e.id)).length,
      pendentes: eventos.filter((e) => e.situacao === "PENDENTE").length,
      recusados: eventos.filter((e) => e.situacao === "RECUSADO").length,
      propostas: comPropostaPendente.size,
    };
    if (divisao.encerrados !== 150 || divisao.futuros !== 25 || divisao.pendentes !== 15 || divisao.recusados !== 5 || divisao.propostas !== 5) {
      problemas.push(`divisão dos eventos fora do combinado: ${JSON.stringify(divisao)}`);
    }
    if (eventos.some((e) => e.situacao !== "APROVADO" && e.passado)) problemas.push("evento pendente ou recusado no passado");
    // Consulta
    const inscritosEm = (id: string) => inscricoes.filter((i) => i.eventoId === id).length;
    for (const id of cancelamentos.keys()) if (inscritosEm(id) === 0) problemas.push("evento cancelado sem inscritos");
    for (const [id, cenario] of cenarioDo) {
      const e = eventoPorId.get(id)!;
      if (cenario === "LOTADO" && inscritosEm(id) !== e.capacidade) problemas.push("o evento lotado não ficou cheio");
      if (cancelamentos.has(id)) problemas.push("evento cancelado usado como cenário");
      if (cenario === "UMA_VAGA" && inscritosEm(id) !== e.capacidade - 1) problemas.push("o evento de uma vaga não ficou com uma vaga");
      if (cenario === "CONFLITO" && inscritosEm(id) >= e.capacidade) problemas.push("evento do conflito sem vaga");
    }
    if (inscricoes.some((i) => alunosInativos.has(i.participanteId) && !eventoPorId.get(i.eventoId)!.passado)) problemas.push("aluno inativo inscrito em evento futuro");
    if (eventos.some((e) => e.criadoPorId && professoresInativos.some((p) => p.id === e.criadoPorId))) problemas.push("professor inativo com evento");
    if (new Set(participantes.map((p) => p.rgm)).size !== participantes.length) problemas.push("RGM repetido");
    for (const linha of auditoria) {
      const ativa = linha.usuarioId ? contaAtivaEm.get(linha.usuarioId) : undefined;
      if (linha.usuarioId && !ativa) problemas.push(`auditoria com autor sem conta (${linha.acao})`);
      if (ativa && linha.criadoEm < ativa) problemas.push(`auditoria antes de a conta do autor existir (${linha.acao})`);
      if (linha.detalhe && (linha.detalhe.includes("@") || /\b09\d{9}\b/.test(linha.detalhe))) problemas.push("auditoria com e-mail ou RGM no detalhe");
    }
    const criacaoDoEvento = new Map(auditoria.filter((l) => l.acao === "EVENTO_CRIADO").map((l) => [l.detalhe!, l.criadoEm.getTime()]));
    if (criacaoDoEvento.size !== eventos.length) problemas.push("evento sem o registro de criação na auditoria");
    for (const i of inscricoes) {
      if (i.dataInscricao.getTime() <= (criacaoDoEvento.get(`evento ${i.eventoId}`) ?? Infinity)) problemas.push("inscrição antes da criação do evento");
    }
    for (const [id, c] of cancelamentos) if (inscricoes.some((i) => i.eventoId === id && i.dataInscricao >= c.em)) problemas.push("inscrição depois do cancelamento");
    for (const p of propostas) {
      if (p.criadoEm <= eventoPorId.get(p.eventoId)!.aprovadoEm!) problemas.push("proposta de alteração antes da aprovação do evento");
      if (p.decididoEm && p.decididoEm <= p.criadoEm) problemas.push("proposta decidida antes de ser enviada");
    }
    for (const e of eventos) if (e.aprovadoEm && e.aprovadoEm < e.criadoEm) problemas.push("evento aprovado antes de ser criado");
    const abreApresentacao = new Date(horarioApresentacao.getTime() - 60 * MIN);
    if (auditoria.some((l) => l.criadoEm > agora && (l.criadoEm < new Date(abreApresentacao.getTime() - 15 * MIN) || l.criadoEm > horarioApresentacao))) {
      problemas.push("auditoria no futuro fora da hora do check-in da apresentação");
    }
    if (eventos.some((e) => !e.passado && !e.apresentacao && e.horario <= horarioApresentacao)) problemas.push("evento futuro antes do evento da apresentação");
    const textos = JSON.stringify([salas, palestrantes, usuarios.map((u) => [u.nome, u.emailLogin]), eventos.map((e) => [e.titulo, e.tema, e.questionario, e.motivoRecusa]), feedbacks.map((f) => f.comentario), auditoria.map((l) => l.detalhe)]);
    const normalizado = semAcento(textos).toLowerCase();
    for (const palavra of PALAVRAS_PROIBIDAS) if (normalizado.includes(palavra)) problemas.push(`a palavra "${palavra}" aparece nos dados gerados`);
    if (problemas.length > 0) throw new Error(`a carga gerada não passou nas conferências: ${[...new Set(problemas)].join("; ")}`);

    const contagem = {
      salas: salas.length,
      palestrantes: palestrantes.length,
      "palestrantes aguardando aprovação": palestrantesPendentes.length,
      "contas (3 de demonstração + professores, secretaria e alunos fictícios)": 3 + usuarios.length,
      "professores fictícios (2 com convite pendente, 2 inativos)": professores.length,
      "alunos fictícios (4 inativados)": alunos.length,
      eventos: eventos.length,
      "encerrados / futuros aprovados / aguardando / recusados / com proposta aguardando": `${divisao.encerrados} / ${divisao.futuros} / ${divisao.pendentes} / ${divisao.recusados} / ${divisao.propostas}`,
      "propostas de alteração (aguardando / recusadas)": `${propostas.filter((p) => p.situacao === "PENDENTE").length} / ${propostas.filter((p) => p.situacao === "RECUSADO").length}`,
      "histórico de aprovação": historico.length,
      inscrições: inscricoes.length,
      "presentes / recusados / ausentes": `${inscricoes.filter((i) => i.statusPresenca === "PRESENTE").length} / ${inscricoes.filter((i) => i.statusPresenca === "RECUSADO").length} / ${inscricoes.filter((i) => i.statusPresenca === "AUSENTE").length}`,
      "pedidos de check-in esperando (evento da apresentação)": inscricoes.filter((i) => i.statusPresenca === "SOLICITADO").length,
      "tentativas do questionário": tentativas.length,
      certificados: certificados.length,
      avaliações: feedbacks.length,
      "registros de auditoria (histórico)": auditoria.length,
      "logins na auditoria": auditoria.filter((l) => l.acao === "LOGIN_SUCESSO").length,
    };
    console.log(`${PREFIXO} o que será criado:`);
    for (const [nome, valor] of Object.entries(contagem)) console.log(`  - ${nome}: ${valor}`);
    const apresentacao = eventos.find((e) => e.apresentacao)!;
    const p = partesSP(apresentacao.horario);
    console.log(
      `${PREFIXO} evento da apresentação: ${String(p.dia).padStart(2, "0")}/${String(p.mes).padStart(2, "0")}/${p.ano} às ${String(p.hora).padStart(2, "0")}:${String(p.minuto).padStart(2, "0")}, ` +
        `${inscricoes.filter((i) => i.eventoId === apresentacao.id).length} inscritos, 12 pedidos de check-in, 3 presentes`,
    );

    // ------------------------------------------------------------
    // Roteiro da apresentação
    // ------------------------------------------------------------
    // Datas
    const hora = (d: Date) => { const q = partesSP(d); return `${String(q.dia).padStart(2, "0")}/${String(q.mes).padStart(2, "0")} ${String(q.hora).padStart(2, "0")}:${String(q.minuto).padStart(2, "0")}`; };
    // Formatação
    const linhaEvento = (e: EventoGerado) => `"${e.titulo}" — ${hora(e.horario)}, sala ${rotuloSala(salas.find((x) => x.id === e.salaId)!)}`;
    // Formatação
    const nomeAluno = (participanteId: string) => alunoDoParticipante.get(participanteId)!;
    const roteiro: string[] = [];
    roteiro.push(`evento da apresentação: ${linhaEvento(apresentacao)} — check-in abre 1 h antes`);
    for (const p of apresentacaoPresentes) {
      const a = nomeAluno(p.participanteId);
      roteiro.push(`  presente ${p.comAvaliacao ? "com avaliação e sem questionário (desfazer apaga a avaliação)" : "com questionário respondido (presença travada)"}: ${a.nome}`);
    }
    for (const [id, cenario] of cenarioDo) {
      const e = eventoPorId.get(id)!;
      const rotuloCenario = { LOTADO: "lotado (Sem vagas)", UMA_VAGA: "uma vaga só", CONFLITO: "conflito de horário (os dois)" }[cenario];
      roteiro.push(`${rotuloCenario}: ${linhaEvento(e)} — ${inscritosEm(id)}/${e.capacidade} inscritos`);
    }
    const doProfessorDemo = eventos.filter((e) => e.criadoPorId === idProfessorDemo && !e.passado && !e.apresentacao);
    for (const e of doProfessorDemo) {
      const proposta = propostas.find((p) => p.eventoId === e.id);
      const situacao = e.situacao === "APROVADO" ? (proposta ? `aprovado, proposta ${proposta.situacao === "PENDENTE" ? "aguardando" : "recusada"}` : "aprovado") : e.situacao === "PENDENTE" ? "aguardando aprovação" : "recusado";
      roteiro.push(`professor de demonstração — ${situacao}: ${linhaEvento(e)}`);
    }
    for (const [id, c] of cancelamentos) roteiro.push(`evento cancelado (${c.motivo}): ${linhaEvento(eventoPorId.get(id)!)} — ${inscritosEm(id)} inscritos (ficam no histórico deles)`);
    roteiro.push(`palestrantes aguardando aprovação: ${palestrantesPendentes.map((p) => p.nome).join(", ")}`);
    roteiro.push(`Equipe — convite pendente: ${professoresConvitePendente.map((p) => `${p.nome} (${p.emailLogin})`).join(", ")}`);
    roteiro.push(`Equipe — professores inativos: ${professoresInativos.map((p) => p.nome).join(", ")}`);
    roteiro.push(`Equipe — secretaria fictícia: ${secretariaFicticia.nome} (${secretariaFicticia.emailLogin})`);
    const professorComAbertos = professores.find((p) => p.ativo && eventos.some((e) => e.criadoPorId === p.id && !e.passado && e.situacao === "APROVADO"));
    if (professorComAbertos) roteiro.push(`Equipe — professor ativo com eventos em aberto (inativar e transferir): ${professorComAbertos.nome} (${professorComAbertos.emailLogin})`);
    for (const id of alunosInativos) roteiro.push(`aluno inativado: ${nomeAluno(id).nome} (RGM ${rgmDoParticipante.get(id)})`);
    const alunoParaBloquear = alunos.find((a) => !alunosInativos.has(a.participanteId))!;
    roteiro.push(`aluno para bloquear (errar a senha 5 vezes no login): ${alunoParaBloquear.emailLogin}`);
    const certificadoExemplo = certificados[0];
    if (certificadoExemplo) roteiro.push(`certificado para validar: ${certificadoExemplo.codigoValidacao} (${certificadoExemplo.nomeParticipante}, ${certificadoExemplo.tituloEvento})`);
    console.log(`${PREFIXO} roteiro da apresentação:`);
    for (const linha of roteiro) console.log(`  - ${linha}`);

    const tabelas = {
      certificado: prisma.certificado,
      feedback: prisma.feedback,
      tentativaQuestionario: prisma.tentativaQuestionario,
      inscricao: prisma.inscricao,
      propostaAlteracao: prisma.propostaAlteracao,
      historicoAprovacao: prisma.historicoAprovacao,
      evento: prisma.evento,
      palestrante: prisma.palestrante,
      sala: prisma.sala,
      solicitacaoTitular: prisma.solicitacaoTitular,
      codigoRecuperacaoMfa: prisma.codigoRecuperacaoMfa,
      recuperacaoSenha: prisma.recuperacaoSenha,
      primeiroAcesso: prisma.primeiroAcesso,
      logAuditoria: prisma.logAuditoria,
      usuario: prisma.usuario,
      participante: prisma.participante,
      cadastroPendente: prisma.cadastroPendente,
      limiteAcesso: prisma.limiteAcesso,
    } as const;
    console.log(`${PREFIXO} o que será apagado (registros atuais):`);
    for (const [nome, delegado] of Object.entries(tabelas)) {
      console.log(`  - ${nome}: ${await (delegado as unknown as { count: () => Promise<number> }).count()}`);
    }

    if (!aplicar) {
      console.log(`${PREFIXO} simulação concluída — rode de novo com --aplicar para apagar e carregar`);
      return;
    }
    if (!senhas) return;

    const pasta = resolve(__dirname, "..", "backups");
    const arquivo = resolve(pasta, `backup-${carimbo(agora)}.json`);
    try {
      const copia: Record<string, unknown[]> = {};
      for (const [nome, delegado] of Object.entries(tabelas)) {
        copia[nome] = await (delegado as unknown as { findMany: () => Promise<unknown[]> }).findMany();
      }
      mkdirSync(pasta, { recursive: true });
      writeFileSync(arquivo, JSON.stringify({ geradoEm: agora.toISOString(), banco, tabelas: copia }));
      console.log(`${PREFIXO} cópia de segurança salva em backend/backups/${arquivo.split(/[\\/]/).pop()}`);
    } catch (erro) {
      console.error(`${PREFIXO} a cópia de segurança falhou: ${erro instanceof Error ? erro.message : erro}`);
      console.error(`${PREFIXO} nada foi apagado.`);
      process.exitCode = 1;
      return;
    }

    for (const [nome, delegado] of Object.entries(tabelas)) {
      const { count } = await (delegado as unknown as { deleteMany: () => Promise<{ count: number }> }).deleteMany();
      console.log(`${PREFIXO} apagado: ${nome} (${count})`);
    }

    // ------------------------------------------------------------
    // Grava em lotes
    // ------------------------------------------------------------
    // Agrupamento
    async function emLotes<T>(nome: string, linhas: T[], gravar: (lote: T[]) => Promise<unknown>) {
      for (let i = 0; i < linhas.length; i += TAMANHO_DO_LOTE) {
        await gravar(linhas.slice(i, i + TAMANHO_DO_LOTE));
        console.log(`${PREFIXO} ${nome}: ${Math.min(i + TAMANHO_DO_LOTE, linhas.length)}/${linhas.length}`);
      }
    }
    await contas.garantirContasDeDemonstracao(prisma, senhas, inicioDaCarga, { admin: idAdmin, secretaria: idSecretaria, professor: idProfessorDemo });
    await prisma.usuario.updateMany({ where: { id: idSecretaria }, data: { criadoEm: contaSecretariaEm, consentimentoLgpdEm: ativacaoSecretaria } });
    await prisma.usuario.updateMany({ where: { id: idProfessorDemo }, data: { criadoEm: contaProfessorEm, consentimentoLgpdEm: ativacaoProfessor } });
    console.log(`${PREFIXO} contas de demonstração: 3`);
    await emLotes("salas", salas, (lote) => prisma.sala.createMany({ data: lote }));
    await emLotes("palestrantes", palestrantes, (lote) => prisma.palestrante.createMany({ data: lote }));
    await emLotes("participantes", participantes, (lote) => prisma.participante.createMany({ data: lote }));
    await emLotes("contas fictícias", usuarios, (lote) => prisma.usuario.createMany({ data: lote }));
    await emLotes("convites pendentes", convitesPendentes, (lote) => prisma.primeiroAcesso.createMany({ data: lote }));
    await emLotes("palestrantes aguardando aprovação", palestrantesPendentes, (lote) => prisma.palestrante.createMany({ data: lote }));
    await emLotes("eventos", eventos, (lote) =>
      prisma.evento.createMany({
        data: lote.map((e) => ({
          id: e.id,
          titulo: e.titulo,
          tema: e.tema,
          horario: e.horario,
          cargaHoraria: e.cargaHoraria,
          salaId: e.salaId,
          palestranteId: e.palestranteId,
          questionario: e.questionario,
          criadoEm: e.criadoEm,
          situacao: e.situacao,
          motivoRecusa: e.motivoRecusa,
          criadoPorId: e.criadoPorId,
          canceladoEm: cancelamentos.get(e.id)?.em ?? null,
          motivoCancelamento: cancelamentos.get(e.id)?.motivo ?? null,
          canceladoPorId: cancelamentos.get(e.id)?.porId ?? null,
        })),
      }),
    );
    await emLotes("propostas de alteração", propostas, (lote) => prisma.propostaAlteracao.createMany({ data: lote }));
    await emLotes("histórico de aprovação", historico, (lote) => prisma.historicoAprovacao.createMany({ data: lote }));
    await emLotes("inscrições", inscricoes, (lote) => prisma.inscricao.createMany({ data: lote }));
    await emLotes("tentativas do questionário", tentativas, (lote) => prisma.tentativaQuestionario.createMany({ data: lote }));
    await emLotes("certificados", certificados, (lote) => prisma.certificado.createMany({ data: lote }));
    await emLotes("avaliações", feedbacks, (lote) => prisma.feedback.createMany({ data: lote }));

    await emLotes("auditoria", auditoria, (lote) => prisma.logAuditoria.createMany({ data: lote }));
    console.log(`${PREFIXO} concluída em ${((Date.now() - inicioDaExecucao) / 1000).toFixed(1)} s`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro) => {
  const codigo = erro && typeof erro === "object" && "code" in erro ? ` (${String((erro as { code: unknown }).code)})` : "";
  const resumo = erro instanceof Error ? erro.message.split(/\r?\n/).filter(Boolean).slice(-3).join(" | ") : erro;
  console.error(`${PREFIXO} erro${codigo}:`, resumo);
  process.exitCode = 1;
});
