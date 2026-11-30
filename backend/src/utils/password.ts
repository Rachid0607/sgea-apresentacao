import bcrypt from "bcryptjs";

export const CUSTO_HASH = 12;

export const SENHA_INUTILIZAVEL = "!";

// ------------------------------------------------------------
// Senha
// ------------------------------------------------------------
// Geração
export function gerarHashSenha(senha: string): Promise<string> {
  return bcrypt.hash(senha, CUSTO_HASH);
}

// Validação
export function conferirSenha(senhaTextoPuro: string, hashSalvo: string): Promise<boolean> {
  return bcrypt.compare(senhaTextoPuro, hashSalvo);
}

// Criptografia
export function custoDoHash(hashSalvo: string): number {
  return bcrypt.getRounds(hashSalvo);
}

// Verificação
export function precisaRefazerHash(hashSalvo: string): boolean {
  return custoDoHash(hashSalvo) < CUSTO_HASH;
}
