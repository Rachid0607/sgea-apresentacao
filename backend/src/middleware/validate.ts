import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodType } from "zod";
import { AppError } from "../errors/AppError";

// ------------------------------------------------------------
// Validação das requisições
// ------------------------------------------------------------
// Conversão
function paraErrosDeCampo(erro: ZodError) {
  return erro.issues.map((issue) => ({
    campo: issue.path.join(".") || "(corpo)",
    mensagem: issue.message,
  }));
}

// Validação
export function validarCorpo<T>(schema: ZodType<T, any, any>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const resultado = schema.safeParse(req.body);
    if (!resultado.success) {
      throw AppError.validacao("Dados inválidos.", paraErrosDeCampo(resultado.error));
    }
    req.body = resultado.data;
    next();
  };
}
