import { NextFunction, Request, Response, RequestHandler } from 'express';

/**
 * Wraps async route handlers to catch errors and pass them to the error middleware.
 * Controllers may use narrower Request/Response generics than the router's
 * defaults, so the wrapper accepts them loosely and re-exposes a RequestHandler.
 */
export const asyncHandler = (
  fn: (req: Request<any, any, any, any>, res: Response<any, any>, next: NextFunction) => unknown
): RequestHandler => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
