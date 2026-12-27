import express from 'express';
import cors from 'cors';
import path from 'path';
import { pathToFileURL } from 'url';
import clientRoutes from './routes/clientRoutes.ts';
import enchereRoutes from './routes/enchereRoutes.ts';
import lotRoutes from './routes/lotRoutes.ts';
import participationRoutes from './routes/participationRoutes.ts';
import errorHandler from './middleware/errorHandler.ts';

const app = express();
const URL = process.env.REACT_APP_URL || "http://localhost:8080";
const PORT = Number(process.env.PORT) || 8080;

// Middleware
// CORS is only needed for the dev frontend (localhost:3000). The production build is
// served by this same server (same origin), and any other origin must not be able to
// read or write the unauthenticated API.
app.use(cors({ origin: ['http://localhost:3000', 'http://127.0.0.1:3000'] }));
app.use(express.json());
// No express.urlencoded: a JSON-only API must not accept cross-site form posts (simple requests bypass CORS)

// Note: image/file upload features are disabled in the lightweight JSON backend

// API Routes
app.use('/api/clients', clientRoutes);
app.use('/api/encheres', enchereRoutes);
app.use('/api/lots', lotRoutes);
app.use('/api', participationRoutes); // Contains nested routes

// Unknown API endpoints return JSON instead of falling through to the SPA shell
app.use('/api', function(_: any, res) {
  res.status(404).json({ message: 'Ressource introuvable' });
});

// Serve static frontend files
app.use(express.static(path.join(import.meta.dirname, 'public')));

// Catch-all route for SPA
app.get('*', function(_: any, res) {
  res.sendFile(path.resolve(import.meta.dirname, './public/index.html'));
});

// Error handling middleware (must be registered last)
app.use(errorHandler);

// Initialize and start server
const startServer = async () => {
  try {
    // Laptop-only tool: bind to loopback so no other device on the network can reach the API
    app.listen(PORT, '127.0.0.1', () => {
      console.log(`Le logiciel est lancé sur l'URL suivante : ${URL}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Only start listening when this file is executed directly (not when imported by tests)
const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMainModule) {
  startServer();
}

export default app;
