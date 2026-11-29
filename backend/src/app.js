
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import routes from './routes/index.js';
import { localeMiddleware } from './errors/localization/localeMiddleware.js';
import { errorHandler } from './errors/core/errorHandler.js';
import { notFoundHandler } from './errors/middleware/notFound.js';
import { generalLimiter } from './middlewares/rateLimiter.js';
import openApiDocument from './docs/openapi.js';

const app = express();
const defaultSecurityHeaders = helmet();
const documentationSecurityHeaders = helmet({ contentSecurityPolicy: false });

app.use((req, res, next) => {
  const isDocumentationRequest = req.path === '/api-docs' || req.path.startsWith('/api-docs/');
  (isDocumentationRequest ? documentationSecurityHeaders : defaultSecurityHeaders)(req, res, next);
});

// Sécurité et configuration
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Fichiers statiques des photos
app.use('/uploads', express.static('uploads'));

// Localisation
app.use(localeMiddleware);

// Limitation globale des requêtes
app.use(generalLimiter);

// Vérification du serveur
app.get('/health', (_request, response) => {
  response.json({ status: 'ok' });
});

// Routes API
app.use('/api', routes);

app.get('/api-docs.json', (_request, response) => {
  response.json(openApiDocument);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
  customSiteTitle: 'Lost & Found API'
}));

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
