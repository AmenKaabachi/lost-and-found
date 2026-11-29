import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../../src/app.js';
import openApiDocument from '../../src/docs/openapi.js';
import authRoutes from '../../src/routes/authRoutes.js';
import userRoutes from '../../src/routes/userRoutes.js';
import declarationRoutes from '../../src/routes/declarationRoutes.js';
import declarationMatchRoutes from '../../src/routes/declarationMatchRoutes.js';
import matchRoutes from '../../src/routes/matchRoutes.js';
import matchingAdminRoutes from '../../src/routes/matchingAdminRoutes.js';
import matchingConflictRoutes from '../../src/routes/matchingConflictRoutes.js';
import resolutionRoutes from '../../src/routes/resolutionRoutes.js';
import searchRoutes from '../../src/routes/search/searchRoutes.js';
import adminRoutes from '../../src/routes/adminRoutes.js';
import reportRoutes from '../../src/routes/reportRoutes.js';
import notificationRoutes from '../../src/routes/notificationRoutes.js';
import {
  boundedNumberQuery,
  objectIdParamsSchema,
  positiveIntegerQuery
} from '../../src/errors/validation/requestSchemas.js';

const routeModules = [
  ['/api/auth', authRoutes],
  ['/api/users', userRoutes],
  ['/api/declarations', declarationRoutes],
  ['/api/declarations', declarationMatchRoutes],
  ['/api/matches', matchRoutes],
  ['/api/admin/matches', matchingAdminRoutes],
  ['/api/matching/conflicts', matchingConflictRoutes],
  ['/api/resolutions', resolutionRoutes],
  ['/api/search', searchRoutes],
  ['/api/admin', adminRoutes],
  ['/api/declarations', reportRoutes],
  ['/api/notifications', notificationRoutes]
];

const normalizeRoutePath = (prefix, routePath) => {
  const fullPath = `${prefix}${routePath === '/' ? '' : routePath}`
    .replace(/:([A-Za-z0-9_]+)/g, '{$1}');
  return fullPath.replace(/\/+$/, '') || '/';
};

const registeredOperations = routeModules.flatMap(([prefix, router]) =>
  router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods)
      .filter((method) => layer.route.methods[method])
      .map((method) => `${method.toUpperCase()} ${normalizeRoutePath(prefix, layer.route.path)}`))
);

const documentedOperations = Object.entries(openApiDocument.paths)
  .flatMap(([path, pathItem]) => Object.keys(pathItem)
    .filter((method) => ['get', 'post', 'put', 'patch', 'delete'].includes(method))
    .map((method) => `${method.toUpperCase()} ${path}`))
  .filter((operation) => !operation.endsWith(' /health'));

const validateReferences = (value) => {
  if (!value || typeof value !== 'object') return;

  if (typeof value.$ref === 'string') {
    const referencedValue = value.$ref.slice(2).split('/').reduce((current, key) => current?.[key], openApiDocument);
    assert.notEqual(referencedValue, undefined, `Unresolved OpenAPI reference: ${value.$ref}`);
  }

  Object.values(value).forEach(validateReferences);
};

const runValidation = (middleware, request) => {
  let error;
  middleware(request, {}, (nextError) => { error = nextError; });
  return error;
};

const listen = (serverApp) => new Promise((resolve) => {
  const server = serverApp.listen(0, '127.0.0.1', () => resolve(server));
});

test('OpenAPI paths and methods match all registered API routers', () => {
  validateReferences(openApiDocument);
  assert.deepEqual([...documentedOperations].sort(), [...registeredOperations].sort());
  assert.equal(openApiDocument.paths['/api/declarations'].post.requestBody.content['application/json'].schema.$ref,
    '#/components/schemas/CreateDeclarationRequest');
  assert.equal(openApiDocument.paths['/api/declarations'].post.requestBody.content['application/x-www-form-urlencoded'].schema.$ref,
    '#/components/schemas/CreateDeclarationRequest');
  assert.deepEqual(
    openApiDocument.components.schemas.CreateDeclarationRequest.required,
    ['type', 'titre', 'description', 'categorie', 'dateEvenement']
  );
  assert.deepEqual(openApiDocument.components.schemas.CreateDeclarationRequest.properties.type.enum, ['PERDU', 'TROUVE']);
  assert.equal(openApiDocument.components.schemas.CreateDeclarationRequest.properties.dateEvenement.type, 'string');
  assert.equal('anyOf' in openApiDocument.components.schemas.UserProfile, true);
  assert.deepEqual(openApiDocument.paths['/api/auth/login'].post.security, []);
  assert.deepEqual(openApiDocument.paths['/api/search/suggestions'].get.security, [{ BearerAuth: [] }]);
  assert.deepEqual(
    openApiDocument.components.schemas.MatchingResponseRequest.required,
    ['reponse']
  );
  assert.deepEqual(
    openApiDocument.components.schemas.MatchingResponseRequest.properties.reponse.enum,
    ['ACCEPTEE', 'REFUSEE', 'INCERTAINE']
  );
  assert.equal(
    openApiDocument.components.schemas.MatchingSettingsWeights.required.length,
    6
  );
  assert.equal(openApiDocument.components.schemas.MatchMessageRequest.properties.contenu.minLength, 1);
  assert.equal(openApiDocument.components.schemas.MatchMessageRequest.properties.contenu.maxLength, 5000);
  assert.equal(openApiDocument.components.schemas.MatchStatusRequest.properties.statut.enum.includes('VALIDEE'), false);
  assert.match(openApiDocument.components.schemas.MatchingSettingsRequest.description, /sum to 100/);
  assert.equal(openApiDocument.components.schemas.ConflictInformationRequest.properties.question.maxLength, 1000);
  assert.equal(openApiDocument.components.schemas.ConflictInformationResponseRequest.properties.reponse.maxLength, 2000);
  assert.equal(
    openApiDocument.components.schemas.CreateSavedSearchRequest.properties.alerteEmail.type,
    'boolean'
  );
});

test('Shared Zod request schemas reject malformed identifiers and query values', () => {
  assert.equal(objectIdParamsSchema('id').safeParse({ id: '6b1000000000000000000002' }).success, true);
  assert.equal(objectIdParamsSchema('id').safeParse({ id: 'not-an-object-id' }).success, false);

  const pageSize = positiveIntegerQuery(20, 100);
  assert.equal(pageSize.safeParse(undefined).data, 20);
  assert.equal(pageSize.safeParse('100').success, true);
  assert.equal(pageSize.safeParse('101').success, false);
  assert.equal(pageSize.safeParse('1.5').success, false);

  const score = boundedNumberQuery(0, 100);
  assert.equal(score.safeParse('75.5').data, 75.5);
  assert.equal(score.safeParse('101').success, false);
  assert.equal(score.safeParse('NaN').success, false);
});

test('Matching and declaration routes execute Zod validation for path and query inputs', () => {
  const matchByIdRoute = matchRoutes.stack.find(
    (layer) => layer.route?.path === '/:id' && layer.route.methods.get
  ).route;
  const matchesRoute = matchRoutes.stack.find(
    (layer) => layer.route?.path === '/' && layer.route.methods.get
  ).route;
  const declarationByIdRoute = declarationRoutes.stack.find(
    (layer) => layer.route?.path === '/:id' && layer.route.methods.get
  ).route;

  assert.ok(runValidation(matchByIdRoute.stack[0].handle, {
    params: { id: 'invalid' },
    locale: 'fr'
  }));
  assert.ok(runValidation(matchesRoute.stack[0].handle, {
    query: { page: '0' },
    locale: 'fr'
  }));
  assert.ok(runValidation(declarationByIdRoute.stack[0].handle, {
    params: { id: 'invalid' },
    locale: 'fr'
  }));

  const validQuery = { query: {}, locale: 'fr' };
  assert.equal(runValidation(matchesRoute.stack[0].handle, validQuery), undefined);
  assert.equal(validQuery.query.page, 1);
  assert.equal(validQuery.query.limit, 20);
});

test('The main Express app serves health, Swagger, and registered API routes', async (t) => {
  const server = await listen(app);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const specificationResponse = await fetch(`${baseUrl}/api-docs.json`);
  assert.equal(specificationResponse.status, 200);
  const specification = await specificationResponse.json();
  assert.equal(specification.openapi, '3.0.3');
  assert.equal(specification.paths['/api/search/notifications/{id}/read'].patch.security[0].BearerAuth.length, 0);

  const documentationResponse = await fetch(`${baseUrl}/api-docs`);
  assert.equal(documentationResponse.status, 200);
  assert.match(await documentationResponse.text(), /swagger-ui/);
  const documentationStylesheet = await fetch(`${baseUrl}/api-docs/swagger-ui.css`);
  assert.equal(documentationStylesheet.status, 200);
  assert.match(documentationStylesheet.headers.get('content-type'), /text\/css/);

  const protectedEndpoint = await fetch(`${baseUrl}/api/search/suggestions?q=wallet`);
  assert.equal(protectedEndpoint.status, 401);
  assert.equal((await protectedEndpoint.json()).error.code, 'UNAUTHORIZED');

  const publicValidation = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}'
  });
  assert.equal(publicValidation.status, 400);
  assert.equal((await publicValidation.json()).error.code, 'VALIDATION_ERROR');
});
