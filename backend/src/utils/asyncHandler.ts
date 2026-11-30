import type { NextFunction, Request, Response } from "express";

type RotaAsync = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

// ------------------------------------------------------------
// Rotas assíncronas
// ------------------------------------------------------------
// Middleware
export function asyncHandler(fn: RotaAsync) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}
