const schemaRef = (name) => ({ $ref: `#/components/schemas/${name}` });

const successSchema = (data, additionalProperties = {}) => ({
  type: 'object',
  required: ['success', 'data', 'message'],
  properties: {
    success: { type: 'boolean', enum: [true] },
    data,
    message: { type: 'string' },
    ...additionalProperties
  }
});

const successResponse = (description, data, additionalProperties) => ({
  description,
  content: {
    'application/json': {
      schema: successSchema(data, additionalProperties)
    }
  }
});

const errors = (...codes) => Object.fromEntries(codes.map((code) => [
  String(code),
  { $ref: `#/components/responses/${{
    400: 'ValidationError',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'NotFound',
    409: 'Conflict',
    429: 'TooManyRequests',
    500: 'InternalError'
  }[code]}` }
]));

const operation = ({
  summary,
  description,
  tag,
  secured = true,
  parameters = [],
  requestBody,
  responses
}) => ({
  summary,
  description,
  tags: [tag],
  security: secured ? [{ BearerAuth: [] }] : [],
  ...(parameters.length ? { parameters } : {}),
  ...(requestBody ? { requestBody } : {}),
  responses
});

const jsonBody = (schema, description = 'Request payload') => ({
  required: true,
  description,
  content: {
    'application/json': { schema }
  }
});

const pathId = (description = 'MongoDB ObjectId') => ({
  name: 'id',
  in: 'path',
  required: true,
  description,
  schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' }
});

const query = (name, description, schema, required = false) => ({
  name,
  in: 'query',
  required,
  description,
  schema
});

const simpleSuccess = successResponse('Successful response', {
  type: 'object',
  nullable: true,
  additionalProperties: true
});

const successWithErrors = (response, codes = [400, 401, 403, 404, 409, 429, 500]) => ({
  ...errors(...codes),
  ...response
});

const typeDeclaration = { type: 'string', enum: ['PERDU', 'TROUVE'] };
const declarationStatus = {
  type: 'string',
  enum: ['ACTIVE', 'EN_ATTENTE', 'REFUSEE', 'MASQUEE', 'ANNULEE', 'RESTITUEE']
};
const idString = { type: 'string', pattern: '^[0-9a-fA-F]{24}$' };
const nullableString = { type: 'string', nullable: true };
const arrayOf = (schema) => ({ type: 'array', items: schema });

const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Lost & Found API',
    version: '1.0.0',
    description: 'Authentication, account, declaration, search, map, saved-search, and notification API.'
  },
  servers: [{
    url: `http://localhost:${process.env.PORT || '3000'}`,
    description: 'Local backend (PORT defaults to 3000)'
  }],
  tags: [
    { name: 'Health' },
    { name: 'Authentication' },
    { name: 'Users' },
    { name: 'Declarations' },
    { name: 'Search and exploration' }
  ],
  paths: {
    '/health': {
      get: operation({
        summary: 'Check backend health',
        description: 'Returns a health status after the backend has connected to MongoDB and started.',
        tag: 'Health',
        secured: false,
        responses: {
          200: {
            description: 'Backend is healthy.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['status'],
                  properties: { status: { type: 'string', enum: ['ok'] } }
                }
              }
            }
          }
        }
      })
    },
    '/api/auth/register': {
      post: operation({
        summary: 'Register a member',
        tag: 'Authentication',
        secured: false,
        requestBody: jsonBody(schemaRef('RegisterRequest')),
        responses: successWithErrors({
          201: successResponse('Account created; verification email may be sent', {
            type: 'object',
            properties: { email: { type: 'string', format: 'email' } }
          })
        }, [400, 409, 429, 500])
      })
    },
    '/api/auth/verify-email': {
      post: operation({
        summary: 'Verify an email address',
        tag: 'Authentication',
        secured: false,
        requestBody: jsonBody(schemaRef('VerifyEmailRequest')),
        responses: successWithErrors({ 200: simpleSuccess }, [400, 404, 429, 500])
      })
    },
    '/api/auth/resend-verification-code': {
      post: operation({
        summary: 'Resend an email verification code',
        tag: 'Authentication',
        secured: false,
        requestBody: jsonBody(schemaRef('EmailRequest')),
        responses: successWithErrors({ 200: simpleSuccess }, [400, 429, 500])
      })
    },
    '/api/auth/login': {
      post: operation({
        summary: 'Log in',
        tag: 'Authentication',
        secured: false,
        requestBody: jsonBody(schemaRef('LoginRequest')),
        responses: successWithErrors({
          200: successResponse('Access and refresh tokens issued', schemaRef('LoginResult'))
        }, [400, 401, 403, 429, 500])
      })
    },
    '/api/auth/forgot-password': {
      post: operation({
        summary: 'Request a password reset email',
        tag: 'Authentication',
        secured: false,
        requestBody: jsonBody(schemaRef('EmailRequest')),
        responses: successWithErrors({ 200: simpleSuccess }, [400, 429, 500])
      })
    },
    '/api/auth/reset-password': {
      post: operation({
        summary: 'Reset a password',
        tag: 'Authentication',
        secured: false,
        requestBody: jsonBody(schemaRef('ResetPasswordRequest')),
        responses: successWithErrors({ 200: simpleSuccess }, [400, 429, 500])
      })
    },
    '/api/auth/me': {
      get: operation({
        summary: 'Get the authenticated account',
        tag: 'Authentication',
        responses: successWithErrors({ 200: successResponse('Account details', schemaRef('User')) }, [401, 403, 429, 500])
      })
    },
    '/api/auth/change-password': {
      put: operation({
        summary: 'Change the authenticated account password',
        tag: 'Authentication',
        requestBody: jsonBody(schemaRef('ChangePasswordRequest')),
        responses: successWithErrors({ 200: simpleSuccess }, [400, 401, 403, 429, 500])
      })
    },
    '/api/auth/logout': {
      post: operation({
        summary: 'Log out the authenticated account',
        tag: 'Authentication',
        description: 'The client discards its access and refresh tokens; the backend does not maintain a token blacklist.',
        responses: successWithErrors({ 200: simpleSuccess }, [401, 403, 429, 500])
      })
    },
    '/api/users/me': {
      get: operation({
        summary: 'Get the authenticated user profile',
        tag: 'Users',
        responses: successWithErrors({ 200: successResponse('User profile', schemaRef('User')) }, [401, 403, 429, 500])
      }),
      put: operation({
        summary: 'Update the authenticated user profile',
        tag: 'Users',
        description: 'At least one field must be provided.',
        requestBody: jsonBody(schemaRef('UpdateProfileRequest')),
        responses: successWithErrors({ 200: successResponse('Updated profile', schemaRef('User')) }, [400, 401, 403, 429, 500])
      }),
      delete: operation({
        summary: 'Deactivate the authenticated account',
        tag: 'Users',
        requestBody: jsonBody(schemaRef('DeleteAccountRequest')),
        responses: successWithErrors({ 200: simpleSuccess }, [400, 401, 403, 429, 500])
      })
    },
    '/api/users/me/declarations': {
      get: operation({
        summary: 'List the authenticated user declarations',
        tag: 'Users',
        parameters: [
          query('type', 'Filter by declaration type.', typeDeclaration),
          query('statut', 'Filter by declaration status.', declarationStatus),
          query('page', 'Page number (defaults to 1).', { type: 'integer', default: 1 }),
          query('limit', 'Page size (defaults to 20).', { type: 'integer', default: 20 })
        ],
        responses: successWithErrors({
          200: successResponse('User declarations and pagination totals', schemaRef('DeclarationPage'))
        }, [401, 403, 429, 500])
      })
    },
    '/api/users': {
      get: operation({
        summary: 'List users (admin)',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Users',
        parameters: [
          query('page', 'Page number (defaults to 1).', { type: 'integer', default: 1 }),
          query('limit', 'Page size (defaults to 20).', { type: 'integer', default: 20 }),
          query('search', 'Search user name, surname, or email.', { type: 'string' }),
          query('role', 'Filter by user role.', { type: 'string', enum: ['MEMBRE', 'ADMIN', 'SUPER_ADMIN'] }),
          query('statut', 'Filter by user status.', { type: 'string', enum: ['EN_ATTENTE_VERIFICATION', 'ACTIF', 'SUSPENDU'] })
        ],
        responses: successWithErrors({ 200: successResponse('Users and pagination totals', schemaRef('UserPage')) })
      })
    },
    '/api/users/admins': {
      post: operation({
        summary: 'Create an administrator (super admin)',
        description: 'Requires SUPER_ADMIN.',
        tag: 'Users',
        requestBody: jsonBody(schemaRef('CreateAdminRequest')),
        responses: successWithErrors({
          201: successResponse('Administrator created', schemaRef('User'))
        }, [400, 401, 403, 409, 429, 500])
      })
    },
    '/api/users/{id}': {
      get: operation({
        summary: 'Get a user by ID',
        tag: 'Users',
        parameters: [pathId()],
        responses: successWithErrors({
          200: successResponse('Public profile for members; full profile for administrators', schemaRef('UserProfile'))
        }, [401, 403, 404, 429, 500])
      }),
      put: operation({
        summary: 'Update a user (admin)',
        description: 'Requires ADMIN or SUPER_ADMIN. At least one field must be provided.',
        tag: 'Users',
        parameters: [pathId()],
        requestBody: jsonBody(schemaRef('AdminUpdateUserRequest')),
        responses: successWithErrors({ 200: successResponse('Updated user', schemaRef('User')) })
      }),
      delete: operation({
        summary: 'Suspend a user (admin)',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Users',
        parameters: [pathId()],
        responses: successWithErrors({ 200: simpleSuccess })
      })
    },
    '/api/users/{id}/declarations': {
      get: operation({
        summary: 'List a user declarations (admin)',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Users',
        parameters: [pathId()],
        responses: successWithErrors({ 200: successResponse('Declarations', arrayOf(schemaRef('Declaration'))) })
      })
    },
    '/api/users/{id}/status': {
      patch: operation({
        summary: 'Update user status (admin)',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Users',
        parameters: [pathId()],
        requestBody: jsonBody(schemaRef('UserStatusRequest')),
        responses: successWithErrors({ 200: successResponse('Updated user', schemaRef('User')) })
      })
    },
    '/api/users/{id}/role': {
      patch: operation({
        summary: 'Update user role (super admin)',
        description: 'Requires SUPER_ADMIN.',
        tag: 'Users',
        parameters: [pathId()],
        requestBody: jsonBody(schemaRef('UserRoleRequest')),
        responses: successWithErrors({ 200: successResponse('Updated user', schemaRef('User')) })
      })
    },
    '/api/declarations/moderation': {
      get: operation({
        summary: 'List declarations awaiting moderation',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Declarations',
        parameters: [
          query('page', 'Page number (defaults to 1).', { type: 'integer', default: 1 }),
          query('limit', 'Page size (defaults to 20).', { type: 'integer', default: 20 }),
          query('type', 'Filter by declaration type.', typeDeclaration),
          query('source', 'Filter by moderation source.', { type: 'string', enum: ['TEXTE', 'IMAGE'] }),
          query('dateDebut', 'Creation date lower bound.', { type: 'string', format: 'date-time' }),
          query('dateFin', 'Creation date upper bound.', { type: 'string', format: 'date-time' }),
          query('sort', 'Creation date order.', { type: 'string', enum: ['asc', 'desc'] })
        ],
        responses: successWithErrors({
          200: successResponse('Moderation queue', schemaRef('DeclarationPage'))
        }, [401, 403, 429, 500])
      })
    },
    '/api/declarations': {
      post: operation({
        summary: 'Create a declaration',
        description: 'Multipart form upload. Up to three JPG, PNG, or WebP photos are accepted, each up to 5 MiB. The authenticated user is the declarant.',
        tag: 'Declarations',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': { schema: schemaRef('CreateDeclarationRequest') }
          }
        },
        responses: successWithErrors({
          201: successResponse('Declaration created', schemaRef('Declaration'))
        }, [400, 401, 403, 429, 500])
      })
    },
    '/api/declarations/{id}/validate': {
      patch: operation({
        summary: 'Approve a pending declaration',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Declarations',
        parameters: [pathId()],
        responses: successWithErrors({ 200: successResponse('Approved declaration', schemaRef('Declaration')) })
      })
    },
    '/api/declarations/{id}/reject': {
      patch: operation({
        summary: 'Reject a pending declaration',
        description: 'Requires ADMIN or SUPER_ADMIN.',
        tag: 'Declarations',
        parameters: [pathId()],
        requestBody: jsonBody(schemaRef('RejectDeclarationRequest')),
        responses: successWithErrors({ 200: successResponse('Rejected declaration', schemaRef('Declaration')) })
      })
    },
    '/api/declarations/{id}/status': {
      patch: operation({
        summary: 'Change declaration status',
        description: 'Requires declaration owner or administrator. A reason is required when status is MASQUEE.',
        tag: 'Declarations',
        parameters: [pathId()],
        requestBody: jsonBody(schemaRef('DeclarationStatusRequest')),
        responses: successWithErrors({ 200: successResponse('Updated declaration', schemaRef('Declaration')) })
      })
    },
    '/api/declarations/{id}/history': {
      get: operation({
        summary: 'Get declaration audit history',
        description: 'Requires declaration owner or administrator.',
        tag: 'Declarations',
        parameters: [pathId()],
        responses: successWithErrors({ 200: successResponse('Audit history', arrayOf(schemaRef('AuditEntry'))) })
      })
    },
    '/api/declarations/{id}': {
      get: operation({
        summary: 'Get a declaration',
        description: 'Requires authentication. Non-owners see active declarations; private fields are omitted according to contact visibility.',
        tag: 'Declarations',
        parameters: [pathId()],
        responses: successWithErrors({ 200: successResponse('Declaration details', schemaRef('Declaration')) })
      }),
      put: operation({
        summary: 'Update a declaration',
        description: 'Requires declaration owner or administrator. Multipart form upload; up to three JPG, PNG, or WebP photos are accepted, each up to 5 MiB.',
        tag: 'Declarations',
        parameters: [pathId()],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': { schema: schemaRef('UpdateDeclarationRequest') }
          }
        },
        responses: successWithErrors({ 200: successResponse('Updated declaration', schemaRef('Declaration')) })
      }),
      delete: operation({
        summary: 'Soft-delete a declaration',
        description: 'Requires declaration owner or administrator.',
        tag: 'Declarations',
        parameters: [pathId()],
        responses: successWithErrors({ 200: simpleSuccess })
      })
    },
    '/api/search/declarations': {
      get: operation({
        summary: 'Search declarations',
        tag: 'Search and exploration',
        parameters: [
          query('q', 'Keyword search, 1–100 characters.', { type: 'string', minLength: 1, maxLength: 100 }),
          query('type', 'Declaration type.', typeDeclaration),
          query('categorie', 'Category MongoDB ObjectId.', idString),
          query('couleur', 'Object color, 1–100 characters.', { type: 'string', minLength: 1, maxLength: 100 }),
          query('marque', 'Object brand, 1–100 characters.', { type: 'string', minLength: 1, maxLength: 100 }),
          query('lieu', 'Place name or zone, 1–100 characters.', { type: 'string', minLength: 1, maxLength: 100 }),
          query('zoneCampus', 'Campus zone, 1–100 characters.', { type: 'string', minLength: 1, maxLength: 100 }),
          query('dateDebut', 'Event date lower bound; ISO date or offset date-time.', { oneOf: [{ type: 'string', format: 'date' }, { type: 'string', format: 'date-time' }] }),
          query('dateFin', 'Event date upper bound; ISO date or offset date-time.', { oneOf: [{ type: 'string', format: 'date' }, { type: 'string', format: 'date-time' }] }),
          query('sort', 'Sort order (defaults to date). Distance requires lat and lng.', { type: 'string', enum: ['date', 'pertinence', 'distance'], default: 'date' }),
          query('lat', 'Latitude from -90 to 90; required for distance/radius.', { type: 'number', minimum: -90, maximum: 90 }),
          query('lng', 'Longitude from -180 to 180; required for distance/radius.', { type: 'number', minimum: -180, maximum: 180 }),
          query('radius', 'Search radius in metres, greater than 0 and at most 2000; requires lat and lng.', { type: 'number', exclusiveMinimum: true, minimum: 0, maximum: 2000 }),
          query('page', 'One-based page number (defaults to 1).', { type: 'integer', minimum: 1, default: 1 }),
          query('limit', 'Results per page, 1–50 (defaults to 10).', { type: 'integer', minimum: 1, maximum: 50, default: 10 })
        ],
        responses: successWithErrors({
          200: successResponse('Matching public declarations', arrayOf(schemaRef('Declaration')), { pagination: schemaRef('Pagination') })
        })
      })
    },
    '/api/search/map': {
      get: operation({
        summary: 'Search declarations within map bounds',
        tag: 'Search and exploration',
        parameters: [
          query('minLat', 'Minimum latitude, -90 to 90.', { type: 'number', minimum: -90, maximum: 90 }, true),
          query('maxLat', 'Maximum latitude, -90 to 90; must exceed minLat.', { type: 'number', minimum: -90, maximum: 90 }, true),
          query('minLng', 'Minimum longitude, -180 to 180.', { type: 'number', minimum: -180, maximum: 180 }, true),
          query('maxLng', 'Maximum longitude, -180 to 180; must exceed minLng.', { type: 'number', minimum: -180, maximum: 180 }, true),
          query('type', 'Declaration type.', typeDeclaration),
          query('categorie', 'Category MongoDB ObjectId.', idString),
          query('limit', 'Maximum results, 1–100 (defaults to 100).', { type: 'integer', minimum: 1, maximum: 100, default: 100 })
        ],
        responses: successWithErrors({
          200: successResponse('Matching public map declarations', arrayOf(schemaRef('MapDeclaration')))
        })
      })
    },
    '/api/search/suggestions': {
      get: operation({
        summary: 'Get search suggestions',
        tag: 'Search and exploration',
        parameters: [
          query('q', 'Required prefix/query, 2–100 characters.', { type: 'string', minLength: 2, maxLength: 100 }, true),
          query('limit', 'Maximum suggestions, 1–10 (defaults to 10).', { type: 'integer', minimum: 1, maximum: 10, default: 10 })
        ],
        responses: successWithErrors({ 200: successResponse('Category and declaration-title suggestions', arrayOf(schemaRef('Suggestion'))) })
      })
    },
    '/api/search/recent': {
      get: operation({
        summary: 'Get recent declarations',
        tag: 'Search and exploration',
        parameters: [
          query('type', 'Optional declaration type.', typeDeclaration),
          query('limit', 'Maximum results, 1–20 (defaults to 10).', { type: 'integer', minimum: 1, maximum: 20, default: 10 })
        ],
        responses: successWithErrors({ 200: successResponse('Recent public declarations', arrayOf(schemaRef('Declaration'))) })
      })
    },
    '/api/search/filters': {
      get: operation({
        summary: 'Get available search filters',
        tag: 'Search and exploration',
        parameters: [query('type', 'Optional declaration type.', typeDeclaration)],
        responses: successWithErrors({ 200: successResponse('Available categories, colors, zones, and places', schemaRef('SearchFilters')) })
      })
    },
    '/api/search/saved': {
      post: operation({
        summary: 'Create a saved search',
        tag: 'Search and exploration',
        requestBody: jsonBody(schemaRef('CreateSavedSearchRequest')),
        responses: successWithErrors({ 201: successResponse('Created saved search', schemaRef('SavedSearch')) }, [400, 401, 403, 429, 500])
      }),
      get: operation({
        summary: 'List the authenticated user saved searches',
        tag: 'Search and exploration',
        responses: successWithErrors({ 200: successResponse('Saved searches', arrayOf(schemaRef('SavedSearch'))) }, [401, 403, 429, 500])
      })
    },
    '/api/search/saved/{id}': {
      delete: operation({
        summary: 'Delete an owned saved search',
        tag: 'Search and exploration',
        parameters: [pathId()],
        responses: successWithErrors({ 200: successResponse('Deleted saved search', schemaRef('DeletedId')) }, [400, 401, 403, 404, 429, 500])
      })
    },
    '/api/search/notifications': {
      get: operation({
        summary: 'List saved-search notifications',
        tag: 'Search and exploration',
        parameters: [
          query('lue', 'Filter by read status.', { type: 'boolean' }),
          query('limit', 'Maximum results, 1–50 (defaults to 20).', { type: 'integer', minimum: 1, maximum: 50, default: 20 })
        ],
        responses: successWithErrors({
          200: successResponse('Notifications', arrayOf(schemaRef('Notification')), {
            unreadCount: { type: 'integer', minimum: 0 }
          })
        }, [400, 401, 403, 429, 500])
      })
    },
    '/api/search/notifications/read-all': {
      patch: operation({
        summary: 'Mark all saved-search notifications as read',
        tag: 'Search and exploration',
        responses: successWithErrors({
          200: successResponse('Number of notifications changed', {
            type: 'object',
            required: ['modifiedCount'],
            properties: { modifiedCount: { type: 'integer', minimum: 0 } }
          })
        }, [401, 403, 429, 500])
      })
    },
    '/api/search/notifications/{id}/read': {
      patch: operation({
        summary: 'Mark an owned saved-search notification as read',
        tag: 'Search and exploration',
        parameters: [pathId('Notification MongoDB ObjectId')],
        responses: successWithErrors({
          200: successResponse('Updated notification read state', {
            type: 'object',
            required: ['_id', 'lue'],
            properties: { _id: idString, lue: { type: 'boolean', enum: [true] } }
          })
        }, [400, 401, 403, 404, 429, 500])
      })
    }
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter the access token returned by POST /api/auth/login.'
      }
    },
    responses: {
      ValidationError: {
        description: 'Request validation failed.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      },
      Unauthorized: {
        description: 'Authentication is missing or invalid.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      },
      Forbidden: {
        description: 'The account or role is not permitted to perform this operation.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      },
      NotFound: {
        description: 'The requested resource or route was not found.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      },
      Conflict: {
        description: 'The request conflicts with an existing resource or state.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      },
      TooManyRequests: {
        description: 'Rate limit exceeded.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      },
      InternalError: {
        description: 'Unexpected server error.',
        content: { 'application/json': { schema: schemaRef('ErrorEnvelope') } }
      }
    },
    schemas: {
      ErrorEnvelope: {
        type: 'object',
        required: ['success', 'error'],
        properties: {
          success: { type: 'boolean', enum: [false] },
          error: {
            type: 'object',
            required: ['code', 'message', 'details'],
            properties: {
              code: {
                type: 'string',
                enum: ['VALIDATION_ERROR', 'RESOURCE_NOT_FOUND', 'UNAUTHORIZED', 'FORBIDDEN', 'CONFLICT', 'INTERNAL_ERROR', 'TOO_MANY_REQUESTS', 'STATUS_TRANSITION_FORBIDDEN']
              },
              message: { type: 'string' },
              details: { type: 'object', nullable: true, additionalProperties: true }
            }
          }
        }
      },
      RegisterRequest: {
        type: 'object',
        required: ['nom', 'prenom', 'email', 'password'],
        properties: {
          nom: { type: 'string', minLength: 2 },
          prenom: { type: 'string', minLength: 2 },
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8, writeOnly: true },
          telephone: { type: 'string' }
        }
      },
      EmailRequest: {
        type: 'object',
        required: ['email'],
        properties: { email: { type: 'string', format: 'email' } }
      },
      VerifyEmailRequest: {
        type: 'object',
        required: ['email', 'code'],
        properties: {
          email: { type: 'string', format: 'email' },
          code: { type: 'string', minLength: 6, maxLength: 6 }
        }
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', writeOnly: true }
        }
      },
      ResetPasswordRequest: {
        type: 'object',
        required: ['token', 'newPassword'],
        properties: {
          token: { type: 'string', writeOnly: true },
          newPassword: { type: 'string', minLength: 8, writeOnly: true }
        }
      },
      ChangePasswordRequest: {
        type: 'object',
        required: ['oldPassword', 'newPassword'],
        properties: {
          oldPassword: { type: 'string', writeOnly: true },
          newPassword: { type: 'string', minLength: 8, writeOnly: true }
        }
      },
      LoginResult: {
        type: 'object',
        properties: {
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
          user: schemaRef('User')
        }
      },
      User: {
        type: 'object',
        properties: {
          _id: idString,
          nom: { type: 'string' },
          prenom: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: ['MEMBRE', 'ADMIN', 'SUPER_ADMIN'] },
          typeMembre: { type: 'string', enum: ['ETUDIANT', 'PERSONNEL', 'VISITEUR'] },
          telephone: nullableString,
          avatar: nullableString,
          notificationsEmail: { type: 'boolean' },
          statut: { type: 'string', enum: ['EN_ATTENTE_VERIFICATION', 'ACTIF', 'SUSPENDU'] },
          emailVerifie: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' }
        }
      },
      UserProfile: {
        anyOf: [
          schemaRef('User'),
          { type: 'object', properties: { nom: { type: 'string' }, prenom: { type: 'string' }, avatar: nullableString } }
        ]
      },
      UpdateProfileRequest: {
        type: 'object',
        minProperties: 1,
        properties: {
          nom: { type: 'string', minLength: 2 },
          prenom: { type: 'string', minLength: 2 },
          telephone: { type: 'string' },
          avatar: { type: 'string' },
          notificationsEmail: { type: 'boolean' }
        }
      },
      DeleteAccountRequest: {
        type: 'object',
        required: ['password'],
        properties: { password: { type: 'string', writeOnly: true } }
      },
      CreateAdminRequest: {
        type: 'object',
        required: ['nom', 'prenom', 'email', 'password'],
        properties: {
          nom: { type: 'string', minLength: 2 },
          prenom: { type: 'string', minLength: 2 },
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8, writeOnly: true }
        }
      },
      AdminUpdateUserRequest: {
        type: 'object',
        minProperties: 1,
        properties: {
          nom: { type: 'string', minLength: 2 },
          prenom: { type: 'string', minLength: 2 },
          telephone: { type: 'string' }
        }
      },
      UserStatusRequest: {
        type: 'object',
        required: ['statut'],
        properties: {
          statut: { type: 'string', enum: ['ACTIF', 'SUSPENDU'] },
          motif: { type: 'string' }
        }
      },
      UserRoleRequest: {
        type: 'object',
        required: ['role'],
        properties: { role: { type: 'string', enum: ['MEMBRE', 'ADMIN', 'SUPER_ADMIN'] } }
      },
      Declaration: {
        type: 'object',
        properties: {
          _id: idString,
          type: typeDeclaration,
          titre: { type: 'string' },
          description: { type: 'string' },
          categorieId: { oneOf: [idString, schemaRef('Category')] },
          dateEvenement: { type: 'string', format: 'date-time' },
          lieu: { type: 'object', additionalProperties: true },
          detailsObjet: { type: 'object', additionalProperties: true },
          photos: arrayOf({ type: 'string' }),
          statut: declarationStatus,
          statutGarde: { type: 'string' },
          contactVisible: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' }
        }
      },
      MapDeclaration: {
        type: 'object',
        properties: {
          _id: idString,
          type: typeDeclaration,
          titre: { type: 'string' },
          categorie: schemaRef('Category'),
          lieu: {
            type: 'object',
            properties: {
              nomLieu: nullableString,
              zone: nullableString,
              latitude: { type: 'number' },
              longitude: { type: 'number' }
            }
          },
          dateEvenement: { type: 'string', format: 'date-time' },
          photos: arrayOf({ type: 'string' })
        }
      },
      Category: {
        type: 'object',
        properties: { _id: idString, nom: { type: 'string' } }
      },
      DeclarationPage: {
        type: 'object',
        properties: {
          declarations: arrayOf(schemaRef('Declaration')),
          total: { type: 'integer' },
          page: { type: 'integer' },
          pages: { type: 'integer' }
        }
      },
      UserPage: {
        type: 'object',
        properties: {
          users: arrayOf(schemaRef('User')),
          total: { type: 'integer' },
          page: { type: 'integer' },
          pages: { type: 'integer' }
        }
      },
      AuditEntry: {
        type: 'object',
        properties: {
          _id: idString,
          acteurId: { oneOf: [idString, schemaRef('UserProfile')] },
          action: { type: 'string' },
          typeEntite: { type: 'string' },
          entiteId: idString,
          details: { type: 'object', additionalProperties: true },
          createdAt: { type: 'string', format: 'date-time' }
        }
      },
      RejectDeclarationRequest: {
        type: 'object',
        required: ['motif'],
        properties: { motif: { type: 'string', minLength: 3 } }
      },
      DeclarationStatusRequest: {
        type: 'object',
        required: ['statut'],
        properties: {
          statut: { type: 'string', enum: ['ACTIVE', 'ANNULEE', 'RESTITUEE', 'MASQUEE'] },
          motif: { type: 'string', description: 'Required when statut is MASQUEE.' }
        }
      },
      CreateDeclarationRequest: {
        type: 'object',
        required: ['type', 'titre', 'description', 'categorie', 'dateEvenement'],
        properties: {
          type: typeDeclaration,
          titre: { type: 'string', minLength: 3 },
          description: { type: 'string', minLength: 10 },
          categorie: { type: 'string', minLength: 1 },
          dateEvenement: { type: 'string', description: 'Event date as a date string parsable by JavaScript Date; ISO 8601 is recommended.', example: '2026-11-28T12:00:00.000Z' },
          zoneCampus: { type: 'string' },
          lieuNom: { type: 'string' },
          latitude: { type: 'string', description: 'Numeric latitude serialized as a form field.' },
          longitude: { type: 'string', description: 'Numeric longitude serialized as a form field.' },
          couleur: { type: 'string' },
          marque: { type: 'string' },
          contactVisible: { type: 'string', enum: ['true', 'false'] },
          photos: {
            type: 'array',
            maxItems: 3,
            items: { type: 'string', format: 'binary', description: 'JPG, PNG, or WebP; maximum 5 MiB each.' }
          }
        }
      },
      UpdateDeclarationRequest: {
        type: 'object',
        properties: {
          titre: { type: 'string', minLength: 3 },
          description: { type: 'string', minLength: 10 },
          categorie: { type: 'string' },
          dateEvenement: { type: 'string', description: 'Event date as a date string parsable by JavaScript Date; ISO 8601 is recommended.' },
          zoneCampus: { type: 'string' },
          lieuNom: { type: 'string' },
          latitude: { type: 'string' },
          longitude: { type: 'string' },
          couleur: { type: 'string' },
          marque: { type: 'string' },
          contactVisible: { type: 'string', enum: ['true', 'false'] },
          photos: {
            type: 'array',
            maxItems: 3,
            items: { type: 'string', format: 'binary', description: 'JPG, PNG, or WebP; maximum 5 MiB each.' }
          }
        }
      },
      Pagination: {
        type: 'object',
        properties: {
          currentPage: { type: 'integer' },
          limit: { type: 'integer' },
          totalResults: { type: 'integer' },
          totalPages: { type: 'integer' },
          hasNextPage: { type: 'boolean' },
          hasPreviousPage: { type: 'boolean' }
        }
      },
      Suggestion: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['categorie', 'titre'] },
          valeur: { type: 'string' }
        }
      },
      SearchFilters: {
        type: 'object',
        properties: {
          categories: arrayOf({ allOf: [schemaRef('Category'), { type: 'object', properties: { total: { type: 'integer' } } }] }),
          couleurs: arrayOf({ type: 'object', properties: { valeur: { type: 'string' }, total: { type: 'integer' } } }),
          zones: arrayOf({ type: 'object', properties: { valeur: { type: 'string' }, total: { type: 'integer' } } }),
          lieux: arrayOf({ type: 'object', properties: { valeur: { type: 'string' }, total: { type: 'integer' } } })
        }
      },
      SavedSearchFilters: {
        type: 'object',
        properties: {
          q: { type: 'string', minLength: 1, maxLength: 100 },
          type: typeDeclaration,
          categorie: idString,
          couleur: { type: 'string', minLength: 1, maxLength: 100 },
          marque: { type: 'string', minLength: 1, maxLength: 100 },
          lieu: { type: 'string', minLength: 1, maxLength: 100 },
          zoneCampus: { type: 'string', minLength: 1, maxLength: 100 },
          dateDebut: { oneOf: [{ type: 'string', format: 'date' }, { type: 'string', format: 'date-time' }] },
          dateFin: { oneOf: [{ type: 'string', format: 'date' }, { type: 'string', format: 'date-time' }] },
          sort: { type: 'string', enum: ['date', 'pertinence', 'distance'] },
          lat: { type: 'number', minimum: -90, maximum: 90 },
          lng: { type: 'number', minimum: -180, maximum: 180 },
          radius: { type: 'number', minimum: 0, exclusiveMinimum: true, maximum: 2000 }
        }
      },
      CreateSavedSearchRequest: {
        type: 'object',
        required: ['nom', 'filtres'],
        properties: {
          nom: { type: 'string', minLength: 3, maxLength: 50 },
          filtres: schemaRef('SavedSearchFilters'),
          alerteEmail: { type: 'boolean', default: false, description: 'When true, create in-app alerts and attempt email delivery if the user email preference permits it.' }
        }
      },
      SavedSearch: {
        type: 'object',
        properties: {
          _id: idString,
          nom: { type: 'string' },
          filtres: schemaRef('SavedSearchFilters'),
          alerteEmail: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' }
        }
      },
      DeletedId: {
        type: 'object',
        properties: { _id: idString }
      },
      Notification: {
        type: 'object',
        properties: {
          _id: idString,
          type: { type: 'string', enum: ['SAVED_SEARCH_MATCH'] },
          titre: { type: 'string' },
          contenu: { type: 'string' },
          referenceId: idString,
          referenceType: { type: 'string', enum: ['Declaration'] },
          lue: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' }
        }
      }
    }
  }
};

export default openApiDocument;
