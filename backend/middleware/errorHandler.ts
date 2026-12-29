import { Request, Response, NextFunction } from 'express';

/**
 * Global error handling middleware: logs the error and returns a JSON 500.
 * Must be registered last, after all routes.
 */
const errorHandler = (error: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  // express.json() parse failures are bad input, not a server error
  const parseError = error?.type === 'entity.parse.failed';
  res.status(parseError ? 400 : 500).json({
    message: parseError ? 'Corps JSON invalide' : (error.message || 'Erreur interne du serveur')
  });
};

export default errorHandler;
