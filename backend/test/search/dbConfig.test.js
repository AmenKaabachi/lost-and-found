
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../../config/db.js';

const restoreEnvironmentValue = (name, value) => {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
};

test('database connection uses the configured MONGO_URI and main database', async (t) => {
  const originalUri = process.env.MONGO_URI;
  const originalConnect = mongoose.connect;
  const calls = [];
  const configuredUri = 'configured-atlas-connection-string';

  process.env.MONGO_URI = configuredUri;

  mongoose.connect = async (...args) => {
    calls.push(args);
    return mongoose;
  };

  t.after(() => {
    restoreEnvironmentValue('MONGO_URI', originalUri);
    mongoose.connect = originalConnect;
  });

  await connectDB();

  assert.deepEqual(calls, [
    [configuredUri, { dbName: 'main' }]
  ]);
});

test('database connection fails explicitly when MONGO_URI is missing', async (t) => {
  const originalUri = process.env.MONGO_URI;
  const originalConnect = mongoose.connect;
  let connectCalled = false;

  delete process.env.MONGO_URI;

  mongoose.connect = async () => {
    connectCalled = true;
  };

  t.after(() => {
    restoreEnvironmentValue('MONGO_URI', originalUri);
    mongoose.connect = originalConnect;
  });

  await assert.rejects(
    connectDB(),
    { message: 'MONGO_URI is required' }
  );

  assert.equal(connectCalled, false);
});
