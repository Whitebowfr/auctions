import { Request, Response, NextFunction } from 'express';

/**
 * Global error handling middleware: logs the error and returns a JSON 500.
 * Must be registered last, after all routes.
 */
const errorHandler = (error: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({
    success: false,
    message: error.message || 'Erreur interne du serveur'
  });
};

export default errorHandler;
