# API overview

The backend API is mounted under `/api`. Its authenticated and public
endpoints, request validation, response schemas, and Bearer JWT requirements
are described by the OpenAPI document served at `/api-docs.json`.

When the backend is running with its configured MongoDB connection, open
Swagger UI at `http://localhost:3000/api-docs` (or use the configured `PORT`).
The OpenAPI document is maintained in `backend/src/docs/openapi.js` alongside
the route implementation.
