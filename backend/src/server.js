import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFilePath = path.resolve(backendRoot, '.env');
const { error: envError } = dotenv.config({ path: envFilePath });

if (envError) {
  throw new Error(`Unable to load backend environment file (${envError.code || 'read error'})`);
}

const [{ default: logger }, { connectDB }, { default: app }] = await Promise.all([
  import('./errors/logging/logger.js'),
  import('../config/db.js'),
  import('./app.js')
]);

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const host = process.env.HOST ?? 'localhost';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

let databaseConnected = false;
try {
  await connectDB();
  databaseConnected = true;
} catch (error) {
  logger.error({ code: error.code }, 'MongoDB connection failed; verify local MONGO_URI configuration');
  process.exitCode = 1;
}

if (databaseConnected) {
  app.listen(port, host, () => {
    logger.info(`LOST & FOUND backend listening on http://${host}:${port}`);
  });
}
