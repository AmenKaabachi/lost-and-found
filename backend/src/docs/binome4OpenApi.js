// ─── Documentation Swagger du binôme 4 (Administration, Modération, Statistiques) ───
// Même principe que openapi.js : la vraie validation est faite par zod dans
// adminRoutes.js, reportRoutes.js et notificationRoutes.js. Ici, on DÉCRIT ces règles
// pour Swagger. Si une règle zod change, il faut aussi la changer ici.
//
// Les sections (tags) suivent les dossiers Postman du binôme 4.
// Ce fichier est importé par openapi.js (3 lignes ajoutées là-bas, rien d'autre modifié).

const schemaRef = (name) => ({ $ref: `#/components/schemas/${name}` });

const successResponse = (description, data) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['success', 'data', 'message'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data,
          message: { type: 'string' }
        }
      }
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

const withErrors = (response, codes) => ({ ...errors(...codes), ...response });

const operation = ({ summary, description, tag, parameters = [], requestBody, responses }) => ({
  summary,
  ...(description ? { description } : {}),
  tags: [tag],
  security: [{ BearerAuth: [] }],
  ...(parameters.length ? { parameters } : {}),
  ...(requestBody ? { requestBody } : {}),
  responses
});

const jsonBody = (schema, required = true) => ({
  required,
  content: { 'application/json': { schema } }
});

const pathId = (description = 'Identifiant MongoDB') => ({
  name: 'id',
  in: 'path',
  required: true,
  description,
  schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' }
});

const query = (name, description, schema, required = false) => ({
  name, in: 'query', required, description, schema
});

const idString = { type: 'string', pattern: '^[0-9a-fA-F]{24}$' };
const dateTime = { type: 'string', format: 'date-time' };
const freeObject = { type: 'object', additionalProperties: true };
const arrayOf = (schema) => ({ type: 'array', items: schema });

const page = query('page', 'Numéro de page (1 par défaut).', { type: 'integer', minimum: 1, default: 1 });
const limit = query('limit', 'Résultats par page, 1 à 100 (20 par défaut).', { type: 'integer', minimum: 1, maximum: 100, default: 20 });
const startDate = query('startDate', 'Début de période (date ISO). Doit être avant endDate.', { type: 'string', format: 'date' });
const endDate = query('endDate', 'Fin de période (date ISO).', { type: 'string', format: 'date' });

const statutSignalement = { type: 'string', enum: ['EN_ATTENTE', 'EN_EXAMEN', 'TRAITE', 'REJETE'] };
const motifSignalement = { type: 'string', enum: ['FAUSSE_DECLARATION', 'DOUBLON', 'CONTENU_INAPPROPRIE', 'SPAM', 'ARNAQUE', 'AUTRE'] };

const pagination = (itemsKey, itemSchema) => ({
  type: 'object',
  properties: {
    [itemsKey]: arrayOf(itemSchema),
    total: { type: 'integer', minimum: 0 },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1 },
    pages: { type: 'integer', minimum: 0 }
  }
});

const ADMIN = 'Réservé aux ADMIN et SUPER_ADMIN.';
const SUPER_ADMIN = 'Réservé au SUPER_ADMIN.';

// Paramètres de détection des alertes de sécurité (tous optionnels)
const reglagesSecurite = [
  query('heures', 'Période analysée en heures, 1 à 168 (24 par défaut).', { type: 'integer', minimum: 1, maximum: 168 }),
  query('fenetreMinutes', 'Fenêtre d\'une rafale en minutes, 1 à 120 (10 par défaut).', { type: 'integer', minimum: 1, maximum: 120 }),
  query('seuilRafale', 'Signalements dans la fenêtre pour une rafale, 2 à 50 (3 par défaut).', { type: 'integer', minimum: 2, maximum: 50 }),
  query('seuilComptes', 'Comptes créés en série, 2 à 100 (5 par défaut).', { type: 'integer', minimum: 2, maximum: 100 }),
  query('seuilSignaleur', 'Signalements d\'un même utilisateur, 2 à 100 (8 par défaut).', { type: 'integer', minimum: 2, maximum: 100 }),
  query('seuilRejets', 'Signalements rejetés d\'un même utilisateur, 1 à 100 (3 par défaut).', { type: 'integer', minimum: 1, maximum: 100 })
];

// ─── Sections (même ordre que les dossiers Postman) ──────
const T = {
  systeme: 'Binôme 4 · 1. Système',
  signalements: 'Binôme 4 · 2. Signalements',
  moderation: 'Binôme 4 · 3. Modération des déclarations',
  stats: 'Binôme 4 · 4. Statistiques et exports',
  journal: 'Binôme 4 · 5. Journal d\'audit',
  notifAdmin: 'Binôme 4 · 6. Notifications admin',
  securite: 'Binôme 4 · 7. Sécurité : alertes automatiques',
  mesNotifs: 'Binôme 4 · 8. Mes notifications (utilisateur)',
  assistant: 'Binôme 4 · 9. Assistant statistiques (IA)',
  direct: 'Binôme 4 · 10. Tableau de bord en temps réel'
};

export const binome4Tags = [
  { name: T.systeme, description: 'État du serveur et de la base de données.' },
  { name: T.signalements, description: 'Signaler une déclaration, puis traiter ou rejeter les signalements. Masquage automatique : à partir de 5 signalements ouverts (AUTO_HIDE_THRESHOLD), la déclaration est masquée et le déclarant prévenu ; elle est réactivée quand le dernier signalement est rejeté.' },
  { name: T.moderation, description: 'Déclarations signalées, doublons probables et actions groupées.' },
  { name: T.stats, description: 'Tableau de bord chiffré et export CSV / PDF.' },
  { name: T.journal, description: 'Journal de toutes les actions d\'administration.' },
  { name: T.notifAdmin, description: 'Envoi, historique et archivage des notifications envoyées par l\'administration.' },
  { name: T.securite, description: 'Détection automatique des comportements suspects (rafales de signalements, comptes en série, signaleurs abusifs). Analyse aussi toutes les 15 minutes en arrière-plan.' },
  { name: T.mesNotifs, description: 'Notifications de l\'utilisateur connecté (tous rôles).' },
  { name: T.assistant, description: 'Questions en langage naturel (fr / en / ar). L\'IA traduit seulement la question en un plan vérifié (liste blanche) ; notre code interroge la base en lecture seule.' },
  { name: T.direct, description: 'Server-Sent Events : les événements arrivent en direct.' }
];

export const binome4Paths = {
  // ─── 1. Système ────────────────────────────────────────
  '/api/admin/system/health': {
    get: operation({
      summary: 'État du système',
      description: `${SUPER_ADMIN} Renvoie 503 si la base de données ne répond pas.`,
      tag: T.systeme,
      responses: withErrors({
        200: successResponse('Système OK', schemaRef('B4SystemHealth')),
        503: successResponse('Système dégradé (base de données indisponible)', schemaRef('B4SystemHealth'))
      }, [401, 403, 429, 500])
    })
  },

  // ─── 2. Signalements ───────────────────────────────────
  '/api/declarations/{id}/report': {
    post: operation({
      summary: 'Signaler une déclaration',
      description: 'Tout utilisateur connecté. Maximum 10 signalements par heure (sinon 429). Impossible de signaler sa propre déclaration ou de la signaler deux fois (409).',
      tag: T.signalements,
      parameters: [pathId('Identifiant de la déclaration')],
      requestBody: jsonBody(schemaRef('B4CreateReportRequest')),
      responses: withErrors({
        201: successResponse('Signalement créé', {
          allOf: [schemaRef('B4Report'), {
            type: 'object',
            properties: { declarationMasquee: { type: 'boolean', description: 'true si ce signalement a déclenché le masquage automatique' } }
          }]
        })
      }, [400, 401, 403, 404, 409, 429, 500])
    })
  },
  '/api/admin/reports': {
    get: operation({
      summary: 'Lister les signalements',
      description: ADMIN,
      tag: T.signalements,
      parameters: [
        query('status', 'Filtrer par statut.', statutSignalement),
        query('type', 'Filtrer par motif.', motifSignalement),
        query('declarationId', 'Filtrer par déclaration.', idString),
        page,
        limit
      ],
      responses: withErrors({
        200: successResponse('Signalements et pagination', pagination('reports', schemaRef('B4Report')))
      }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/reports/{id}': {
    get: operation({
      summary: 'Détail d\'un signalement',
      description: ADMIN,
      tag: T.signalements,
      parameters: [pathId('Identifiant du signalement')],
      responses: withErrors({
        200: successResponse('Signalement et nombre total de signalements de la déclaration', {
          type: 'object',
          properties: {
            report: schemaRef('B4Report'),
            totalSignalementsDeclaration: { type: 'integer', minimum: 0 }
          }
        })
      }, [400, 401, 403, 404, 429, 500])
    }),
    patch: operation({
      summary: 'Traiter un signalement',
      description: `${ADMIN} Pour rejeter, utiliser /dismiss.`,
      tag: T.signalements,
      parameters: [pathId('Identifiant du signalement')],
      requestBody: jsonBody(schemaRef('B4UpdateReportRequest')),
      responses: withErrors({
        200: successResponse('Signalement mis à jour', schemaRef('B4Report'))
      }, [400, 401, 403, 404, 409, 429, 500])
    })
  },
  '/api/admin/reports/{id}/dismiss': {
    post: operation({
      summary: 'Rejeter un signalement',
      description: `${ADMIN} Si c'était le dernier signalement ouvert d'une déclaration masquée automatiquement, elle est réactivée.`,
      tag: T.signalements,
      parameters: [pathId('Identifiant du signalement')],
      requestBody: jsonBody(schemaRef('B4DismissReportRequest')),
      responses: withErrors({
        200: successResponse('Signalement rejeté', {
          allOf: [schemaRef('B4Report'), {
            type: 'object',
            properties: { declarationReactivee: { type: 'boolean' } }
          }]
        })
      }, [400, 401, 403, 404, 409, 429, 500])
    })
  },

  // ─── 3. Modération des déclarations ────────────────────
  '/api/admin/declarations/flagged': {
    get: operation({
      summary: 'Déclarations les plus signalées',
      description: ADMIN,
      tag: T.moderation,
      parameters: [
        query('minReports', 'Nombre minimum de signalements (1 par défaut).', { type: 'integer', minimum: 1, default: 1 }),
        page,
        limit
      ],
      responses: withErrors({
        200: successResponse('Déclarations signalées et pagination', pagination('declarations', freeObject))
      }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/declarations/duplicates': {
    get: operation({
      summary: 'Doublons probables',
      description: `${ADMIN} Déclarations du même auteur, même type et même catégorie, regroupées.`,
      tag: T.moderation,
      parameters: [
        query('type', 'Filtrer par type.', { type: 'string', enum: ['PERDU', 'TROUVE'] }),
        page,
        limit
      ],
      responses: withErrors({
        200: successResponse('Groupes de doublons et pagination', pagination('groupes', freeObject))
      }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/declarations/bulk-action': {
    post: operation({
      summary: 'Masquer ou supprimer plusieurs déclarations',
      description: `${ADMIN} Les ids en double sont ignorés. La suppression est logique (isDeleted).`,
      tag: T.moderation,
      requestBody: jsonBody(schemaRef('B4BulkActionRequest')),
      responses: withErrors({
        200: successResponse('Résultat de l\'action groupée', {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['delete', 'hide'] },
            modifies: { type: 'integer', minimum: 0 },
            introuvables: arrayOf(idString),
            ignorees: arrayOf(freeObject)
          }
        })
      }, [400, 401, 403, 429, 500])
    })
  },

  // ─── 4. Statistiques et exports ────────────────────────
  '/api/admin/stats/overview': {
    get: operation({
      summary: 'Vue d\'ensemble',
      description: ADMIN,
      tag: T.stats,
      parameters: [startDate, endDate],
      responses: withErrors({ 200: successResponse('Compteurs globaux', freeObject) }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/stats/categories': {
    get: operation({
      summary: 'Statistiques par catégorie',
      description: ADMIN,
      tag: T.stats,
      parameters: [startDate, endDate],
      responses: withErrors({
        200: successResponse('Répartition par catégorie', { type: 'object', properties: { categories: arrayOf(freeObject) } })
      }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/stats/evolution': {
    get: operation({
      summary: 'Évolution dans le temps',
      description: ADMIN,
      tag: T.stats,
      parameters: [
        startDate,
        endDate,
        query('interval', 'Regroupement (daily par défaut).', { type: 'string', enum: ['daily', 'monthly'], default: 'daily' })
      ],
      responses: withErrors({ 200: successResponse('Série temporelle', freeObject) }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/export/stats': {
    get: operation({
      summary: 'Exporter les statistiques (CSV ou PDF)',
      description: `${ADMIN} Renvoie un fichier à télécharger. Les cellules CSV sont protégées contre l'injection de formules.`,
      tag: T.stats,
      parameters: [
        startDate,
        endDate,
        query('format', 'Format du fichier (csv par défaut).', { type: 'string', enum: ['csv', 'pdf'], default: 'csv' }),
        query('interval', 'Regroupement (monthly par défaut).', { type: 'string', enum: ['daily', 'monthly'], default: 'monthly' })
      ],
      responses: withErrors({
        200: {
          description: 'Fichier exporté',
          content: {
            'text/csv': { schema: { type: 'string' } },
            'application/pdf': { schema: { type: 'string', format: 'binary' } }
          }
        }
      }, [400, 401, 403, 429, 500])
    })
  },

  // ─── 5. Journal d'audit ────────────────────────────────
  '/api/admin/logs': {
    get: operation({
      summary: 'Consulter le journal d\'audit',
      description: SUPER_ADMIN,
      tag: T.journal,
      parameters: [
        query('adminId', 'Filtrer par administrateur.', idString),
        query('action', 'Filtrer par action (ex. AUTO_HIDE, SECURITY_ALERT, AI_STATS_INJECTION_ATTEMPT).', { type: 'string' }),
        query('typeEntite', 'Filtrer par type d\'entité (ex. Declaration, Signalement).', { type: 'string' }),
        startDate,
        endDate,
        page,
        limit
      ],
      responses: withErrors({
        200: successResponse('Lignes du journal et pagination', pagination('logs', schemaRef('B4AuditLog')))
      }, [400, 401, 403, 429, 500])
    }),
    delete: operation({
      summary: 'Purger les anciennes lignes du journal',
      description: `${SUPER_ADMIN} Minimum 30 jours. La purge est elle-même tracée.`,
      tag: T.journal,
      parameters: [query('olderThanDays', 'Supprimer les lignes plus vieilles que ce nombre de jours (30 à 3650).', { type: 'integer', minimum: 30, maximum: 3650 }, true)],
      responses: withErrors({
        200: successResponse('Nombre de lignes supprimées', {
          type: 'object',
          properties: { deletedCount: { type: 'integer', minimum: 0 }, dateLimite: dateTime }
        })
      }, [400, 401, 403, 429, 500])
    })
  },

  // ─── 6. Notifications admin ────────────────────────────
  '/api/admin/notifications': {
    get: operation({
      summary: 'Historique des notifications envoyées',
      description: ADMIN,
      tag: T.notifAdmin,
      parameters: [
        query('targetAudience', 'Filtrer par public.', { type: 'string', enum: ['users', 'admins', 'all', 'user', 'system'] }),
        query('type', 'Filtrer par type.', { type: 'string' }),
        query('archived', 'true pour les notifications archivées.', { type: 'string', enum: ['true', 'false'] }),
        page,
        limit
      ],
      responses: withErrors({
        200: successResponse('Notifications et pagination', pagination('notifications', freeObject))
      }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/notifications/send': {
    post: operation({
      summary: 'Envoyer une notification',
      description: `${SUPER_ADMIN} recipientId est obligatoire si targetAudience vaut user.`,
      tag: T.notifAdmin,
      requestBody: jsonBody(schemaRef('B4SendNotificationRequest')),
      responses: withErrors({
        201: successResponse('Notifications envoyées', {
          type: 'object',
          properties: {
            envoiId: idString,
            envoyees: { type: 'integer', minimum: 0 },
            audience: { type: 'string' },
            type: { type: 'string' }
          }
        })
      }, [400, 401, 403, 404, 429, 500])
    })
  },
  '/api/admin/notifications/{id}/archive': {
    patch: operation({
      summary: 'Archiver une notification (et tout son envoi groupé)',
      description: SUPER_ADMIN,
      tag: T.notifAdmin,
      parameters: [pathId('Identifiant de la notification')],
      responses: withErrors({
        200: successResponse('Notifications archivées', {
          type: 'object',
          properties: {
            notificationId: idString,
            envoiId: { ...idString, nullable: true },
            archivees: { type: 'integer', minimum: 0 }
          }
        })
      }, [400, 401, 403, 404, 409, 429, 500])
    })
  },

  // ─── 7. Sécurité : alertes automatiques ────────────────
  '/api/admin/security/alerts': {
    get: operation({
      summary: 'Voir les alertes de sécurité',
      description: `${ADMIN} Analyse sans envoyer de notification. Les emails sont masqués.`,
      tag: T.securite,
      parameters: reglagesSecurite,
      responses: withErrors({ 200: successResponse('Alertes détectées', schemaRef('B4SecurityResult')) }, [400, 401, 403, 429, 500])
    })
  },
  '/api/admin/security/scan': {
    post: operation({
      summary: 'Lancer une analyse et notifier les admins',
      description: `${ADMIN} Les nouvelles alertes sont envoyées aux admins (pas de doublon sur 24 h) et tracées (SECURITY_ALERT).`,
      tag: T.securite,
      requestBody: jsonBody(schemaRef('B4SecuritySettings'), false),
      responses: withErrors({
        200: successResponse('Alertes détectées et nombre de notifications envoyées', {
          allOf: [schemaRef('B4SecurityResult'), { type: 'object', properties: { notifiees: { type: 'integer', minimum: 0 } } }]
        })
      }, [400, 401, 403, 429, 500])
    })
  },

  // ─── 8. Mes notifications (utilisateur) ────────────────
  '/api/notifications/me': {
    get: operation({
      summary: 'Mes notifications',
      description: 'Tout utilisateur connecté, uniquement ses propres notifications.',
      tag: T.mesNotifs,
      parameters: [
        query('lue', 'Filtrer par état de lecture.', { type: 'string', enum: ['true', 'false'] }),
        page,
        limit
      ],
      responses: withErrors({
        200: successResponse('Notifications, nombre de non lues et pagination', {
          allOf: [pagination('notifications', freeObject), { type: 'object', properties: { nonLues: { type: 'integer', minimum: 0 } } }]
        })
      }, [400, 401, 429, 500])
    })
  },
  '/api/notifications/me/read-all': {
    patch: operation({
      summary: 'Tout marquer comme lu',
      tag: T.mesNotifs,
      responses: withErrors({
        200: successResponse('Nombre de notifications marquées', { type: 'object', properties: { marquees: { type: 'integer', minimum: 0 } } })
      }, [401, 429, 500])
    })
  },
  '/api/notifications/{id}/read': {
    patch: operation({
      summary: 'Marquer une notification comme lue',
      description: 'Seulement une notification dont on est le destinataire (sinon 404).',
      tag: T.mesNotifs,
      parameters: [pathId('Identifiant de la notification')],
      responses: withErrors({ 200: successResponse('Notification mise à jour', freeObject) }, [400, 401, 404, 429, 500])
    })
  },

  // ─── 9. Assistant statistiques (IA) ────────────────────
  '/api/admin/stats/ask': {
    post: operation({
      summary: 'Poser une question sur les statistiques',
      description: `${ADMIN} Maximum 20 questions par 10 minutes et par admin (sinon 429). Une tentative d'injection de prompt est classée HORS_SUJET, rien n'est exécuté, et elle est tracée (AI_STATS_INJECTION_ATTEMPT). Sans IA disponible, un analyseur par mots-clés prend le relais (source MOTS_CLES).`,
      tag: T.assistant,
      requestBody: jsonBody(schemaRef('B4AskRequest')),
      responses: withErrors({ 200: successResponse('Réponse et explication de la compréhension', schemaRef('B4AskResult')) }, [400, 401, 403, 429, 500])
    })
  },

  // ─── 10. Tableau de bord en temps réel ─────────────────
  '/api/admin/live': {
    get: operation({
      summary: 'Tableau de bord en direct (SSE)',
      description: `${ADMIN} La connexion reste ouverte (Swagger ne peut pas l'afficher, tester dans Postman). Événements : CONNECTE, ETAT (toutes les 60 s), NOUVEAU_SIGNALEMENT, MASQUAGE_AUTO, SIGNALEMENT_TRAITE, SIGNALEMENT_REJETE, SIGNALEMENT_MIS_A_JOUR, MODERATION_GROUPEE, ALERTE_SECURITE, FIN (après 60 min). 20 connexions maximum (sinon 429). Aucune donnée personnelle.`,
      tag: T.direct,
      responses: withErrors({
        200: {
          description: 'Flux d\'événements',
          content: {
            'text/event-stream': {
              schema: { type: 'string', example: 'event: ETAT\ndata: {"signalementsOuverts":3,"declarationsEnAttente":1,"declarationsMasquees":0,"adminsConnectesEnDirect":1}\n\n' }
            }
          }
        }
      }, [401, 403, 429, 500])
    })
  }
};

export const binome4Schemas = {
  B4SystemHealth: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['OK', 'DEGRADED'] },
      timestamp: dateTime,
      database: freeObject,
      counts: freeObject,
      server: freeObject
    }
  },
  B4Report: {
    type: 'object',
    properties: {
      _id: idString,
      declarationId: { oneOf: [idString, freeObject] },
      auteurId: { oneOf: [idString, freeObject] },
      motif: motifSignalement,
      description: { type: 'string', nullable: true },
      statut: statutSignalement,
      traiteParId: { nullable: true, oneOf: [idString, freeObject] },
      notesResolution: { type: 'string', nullable: true },
      createdAt: dateTime,
      updatedAt: dateTime
    }
  },
  B4CreateReportRequest: {
    type: 'object',
    required: ['reason'],
    additionalProperties: false,
    properties: {
      reason: motifSignalement,
      description: { type: 'string', maxLength: 1000 }
    }
  },
  B4UpdateReportRequest: {
    type: 'object',
    required: ['status'],
    properties: {
      status: { type: 'string', enum: ['EN_EXAMEN', 'TRAITE'] },
      resolutionNotes: { type: 'string', maxLength: 2000 }
    }
  },
  B4DismissReportRequest: {
    type: 'object',
    required: ['justification'],
    properties: { justification: { type: 'string', minLength: 3, maxLength: 2000 } }
  },
  B4BulkActionRequest: {
    type: 'object',
    required: ['action', 'ids'],
    properties: {
      action: { type: 'string', enum: ['delete', 'hide'] },
      ids: { type: 'array', minItems: 1, maxItems: 100, items: idString },
      motif: { type: 'string', minLength: 3, maxLength: 500 }
    }
  },
  B4AuditLog: {
    type: 'object',
    properties: {
      _id: idString,
      acteurId: { nullable: true, oneOf: [idString, freeObject], description: 'null pour une action automatique du système' },
      action: { type: 'string' },
      typeEntite: { type: 'string' },
      entiteId: { ...idString, nullable: true },
      details: freeObject,
      createdAt: dateTime
    }
  },
  B4SendNotificationRequest: {
    type: 'object',
    required: ['targetAudience', 'title', 'message'],
    properties: {
      targetAudience: { type: 'string', enum: ['users', 'admins', 'all', 'user'] },
      recipientId: { ...idString, description: 'Obligatoire si targetAudience = user' },
      title: { type: 'string', minLength: 3, maxLength: 150 },
      message: { type: 'string', minLength: 3, maxLength: 2000 },
      type: { type: 'string', minLength: 2, maxLength: 50, default: 'ANNONCE' }
    }
  },
  B4SecuritySettings: {
    type: 'object',
    properties: {
      heures: { type: 'integer', minimum: 1, maximum: 168 },
      fenetreMinutes: { type: 'integer', minimum: 1, maximum: 120 },
      seuilRafale: { type: 'integer', minimum: 2, maximum: 50 },
      seuilComptes: { type: 'integer', minimum: 2, maximum: 100 },
      seuilSignaleur: { type: 'integer', minimum: 2, maximum: 100 },
      seuilRejets: { type: 'integer', minimum: 1, maximum: 100 }
    }
  },
  B4SecurityResult: {
    type: 'object',
    properties: {
      resume: { type: 'object', additionalProperties: true, properties: { total: { type: 'integer', minimum: 0 } } },
      alertes: arrayOf({
        type: 'object',
        additionalProperties: true,
        properties: {
          code: { type: 'string', enum: ['RAFALE_SIGNALEMENTS', 'COMPTES_EN_SERIE', 'SIGNALEUR_EXCESSIF', 'SIGNALEUR_PEU_FIABLE', 'MASQUAGE_AUTO'] },
          gravite: { type: 'string', enum: ['HAUTE', 'MOYENNE', 'BASSE'] }
        }
      })
    }
  },
  B4AskRequest: {
    type: 'object',
    required: ['question'],
    properties: {
      question: { type: 'string', minLength: 3, maxLength: 300, example: 'Combien de téléphones perdus à la bibliothèque ce mois-ci ?' }
    }
  },
  B4AskResult: {
    type: 'object',
    additionalProperties: true,
    properties: {
      reponse: { type: 'string', description: 'Phrase écrite par notre code (pas par l\'IA)' },
      source: { type: 'string', enum: ['IA', 'MOTS_CLES'] },
      comprehension: freeObject,
      tentativeInjectionDetectee: { type: 'boolean' },
      resultat: { nullable: true, ...freeObject }
    }
  }
};
