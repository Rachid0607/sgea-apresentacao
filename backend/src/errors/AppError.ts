export interface ErroDeCampo {
  campo: string;
  mensagem: string;
}

// ------------------------------------------------------------
// Erro da aplicação
// ------------------------------------------------------------
// Classe
export class AppError extends Error {
  status: number;
  code: string;
  errors?: ErroDeCampo[];

  // Criação
  constructor(status: number, code: string, message: string, errors?: ErroDeCampo[]) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }

  // Tratamento de erro
  static naoAutenticado(mensagem = "Token ausente, inválido ou expirado."): AppError {
    return new AppError(401, "NAO_AUTENTICADO", mensagem);
  }

  // Tratamento de erro
  static acessoNegado(mensagem = "Você não tem permissão para acessar este recurso."): AppError {
    return new AppError(403, "ACESSO_NEGADO", mensagem);
  }

  // Tratamento de erro
  static naoEncontrado(code: string, mensagem: string): AppError {
    return new AppError(404, code, mensagem);
  }

  // Validação
  static validacao(mensagem: string, errors?: ErroDeCampo[]): AppError {
    return new AppError(422, "VALIDACAO", mensagem, errors);
  }

  // Tratamento de erro
  static conflito(code: string, mensagem: string): AppError {
    return new AppError(409, code, mensagem);
  }

  // Consulta
  static contaInativa(): AppError {
    return new AppError(403, "CONTA_INATIVA", "Sua conta está inativa. Procure a secretaria.");
  }
}
