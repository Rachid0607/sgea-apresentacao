export const SESSION_KEY = "sgea:session";

export const SESSAO_EXPIRADA_EVENT = "sgea:sessao-expirada";

const ROTAS_PUBLICAS_AUTH = new Set([
  "/auth/login",
  "/auth/registro",
  "/auth/recuperacao-senha",
  "/auth/recuperacao-senha/confirmar",
]);

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080/api";

export interface ApiErrorField {
  campo: string;
  mensagem: string;
}

// ------------------------------------------------------------
// Cliente da API
// ------------------------------------------------------------
// Classe
export class ApiError extends Error {
  status: number;
  code?: string;
  errors?: ApiErrorField[];

  // Criação
  constructor(status: number, message: string, code?: string, errors?: ApiErrorField[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

interface ApiErrorBody {
  message?: string;
  code?: string;
  erros?: ApiErrorField[];
}

// Consulta
function getToken(): string | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const sessao = JSON.parse(raw) as { token?: string };
    return sessao.token ?? null;
  } catch {
    return null;
  }
}

const TIMEOUT_MS = 30_000;

// Requisição
async function request<T>(path: string, method: string, body?: unknown, tokenEtapa?: string): Promise<T> {
  const token = tokenEtapa ?? getToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === "AbortError") {
      throw new ApiError(0, "O servidor demorou demais para responder. Tente novamente.", "TIMEOUT");
    }
    throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.", "REDE");
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : undefined;

  if (!response.ok) {
    if (response.status === 401 && !ROTAS_PUBLICAS_AUTH.has(path) && !tokenEtapa) {
      localStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new Event(SESSAO_EXPIRADA_EVENT));
    }

    const errorBody = payload as ApiErrorBody | undefined;
    throw new ApiError(
      response.status,
      errorBody?.message ?? response.statusText,
      errorBody?.code,
      errorBody?.erros,
    );
  }

  return payload as T;
}

export const api = {
  // Consulta
  get: <T>(path: string) => request<T>(path, "GET"),
  // Requisição
  post: <T>(path: string, body?: unknown, tokenEtapa?: string) => request<T>(path, "POST", body, tokenEtapa),
  // Requisição
  put: <T>(path: string, body?: unknown) => request<T>(path, "PUT", body),
  // Requisição
  del: <T>(path: string, body?: unknown) => request<T>(path, "DELETE", body),
};
