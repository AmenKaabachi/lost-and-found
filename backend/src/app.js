import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import routes from './routes/index.js';
import { localeMiddleware } from './errors/localization/localeMiddleware.js';
import { errorHandler } from './errors/core/errorHandler.js';
import { notFoundHandler } from './errors/middleware/notFound.js';
import { generalLimiter } from './middlewares/rateLimiter.js';
import swaggerUi from 'swagger-ui-express';
import openApiDocument from './docs/openapi.js';

const app = express();
const defaultSecurityHeaders = helmet();
const documentationSecurityHeaders = helmet({ contentSecurityPolicy: false });

app.use((req, res, next) => {
  const isDocumentationRequest = req.path === '/api-docs' || req.path.startsWith('/api-docs/');
  (isDocumentationRequest ? documentationSecurityHeaders : defaultSecurityHeaders)(req, res, next);
});
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(localeMiddleware);
app.use('/uploads', express.static(path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../uploads'
)));
app.use(generalLimiter);
app.use('/api', routes);

app.get('/api-docs.json', (_request, response) => {
  response.json(openApiDocument);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
  customSiteTitle: 'Lost & Found API'
}));

app.get('/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
