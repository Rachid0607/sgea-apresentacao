import type { Request, Response } from "express";
import { authService } from "./auth.service";

// ------------------------------------------------------------
// Controle: autenticação
// ------------------------------------------------------------
// Registro
async function registrar(req: Request, res: Response) {
  const resultado = await authService.iniciarCadastro(req.body, req.ip ?? "desconhecido");
  res.status(202).json(resultado);
}

// Confirmação
async function confirmarCadastro(req: Request, res: Response) {
  const usuario = await authService.confirmarCadastro(req.body);
  res.status(201).json(usuario);
}

// Reenvio
async function reenviarCodigoCadastro(req: Request, res: Response) {
  const resultado = await authService.reenviarCodigoCadastro(req.body, req.ip ?? "desconhecido");
  res.status(200).json(resultado);
}

// Autenticação
async function login(req: Request, res: Response) {
  const resultado = await authService.login(req.body, req.ip ?? "desconhecido");
  res.status(200).json(resultado);
}

// Solicitação
async function solicitarRecuperacao(req: Request, res: Response) {
  const resultado = await authService.solicitarRecuperacaoSenha(req.body, req.ip ?? "desconhecido");
  res.status(200).json(resultado);
}

// Confirmação
async function confirmarRecuperacao(req: Request, res: Response) {
  await authService.confirmarRecuperacaoSenha(req.body);
  res.status(200).json({});
}

// Confirmação
async function aceitarTermos(req: Request, res: Response) {
  await authService.aceitarTermos(req.usuario!.sub);
  res.status(204).send();
}

export const authController = {
  registrar,
  confirmarCadastro,
  reenviarCodigoCadastro,
  login, solicitarRecuperacao, confirmarRecuperacao, aceitarTermos };
