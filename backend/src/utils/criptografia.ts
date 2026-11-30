import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";
import { env } from "../config/env";

const ALGORITMO = "aes-256-gcm";
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;

// ------------------------------------------------------------
// Criptografia
// ------------------------------------------------------------
// Conversão
function chave(): Buffer {
  return env.chaveCriptografia;
}

// Criptografia
export function criptografar(texto: string): string {
  const iv = randomBytes(TAMANHO_IV);
  const cipher = createCipheriv(ALGORITMO, chave(), iv);
  const cifrado = Buffer.concat([cipher.update(texto, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, cifrado]).toString("base64");
}

// Criptografia
export function descriptografar(textoCifrado: string): string {
  const dados = Buffer.from(textoCifrado, "base64");
  const iv = dados.subarray(0, TAMANHO_IV);
  const tag = dados.subarray(TAMANHO_IV, TAMANHO_IV + TAMANHO_TAG);
  const cifrado = dados.subarray(TAMANHO_IV + TAMANHO_TAG);
  const decipher = createDecipheriv(ALGORITMO, chave(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(cifrado), decipher.final()]).toString("utf8");
}

// Filtragem
export function indiceBusca(texto: string): string {
  return createHmac("sha256", chave()).update(texto.trim().toLowerCase()).digest("hex");
}
