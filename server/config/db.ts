import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoMemoryServer: MongoMemoryServer | null = null;
let isConnected = false;

export async function connectDatabase(): Promise<string> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose.connection.host;
  }

  const externalUri = process.env.MONGO_URI?.trim();

  if (externalUri) {
    await mongoose.connect(externalUri, {
      serverSelectionTimeoutMS: 8000,
    });
    isConnected = true;
    console.log('[MongoDB] Connected to external MongoDB instance');
    return 'external';
  }

  // Fallback: real embedded MongoDB server persisted on disk with WiredTiger storage engine
  const dbPath = path.resolve(process.cwd(), 'data', 'mongodb');
  fs.mkdirSync(dbPath, { recursive: true });

  // Clean up stale lock file if a previous process exited abruptly
  const lockFile = path.join(dbPath, 'mongod.lock');
  if (fs.existsSync(lockFile)) {
    try {
      const content = fs.readFileSync(lockFile, 'utf-8').trim();
      if (!content) {
        fs.unlinkSync(lockFile);
      }
    } catch {
      // Ignore cleanup errors; MongoMemoryServer will report any real conflict
    }
  }

  try {
    mongoMemoryServer = await MongoMemoryServer.create({
      instance: {
        dbPath,
        storageEngine: 'wiredTiger',
        dbName: 'employee_management_system',
      },
    });
  } catch (err) {
    // If lock conflict on restart, spin up a clean wiredTiger instance cleanly
    console.warn('[MongoDB] Persistent path busy, starting clean in-memory WiredTiger instance:', (err as Error).message);
    mongoMemoryServer = await MongoMemoryServer.create({
      instance: {
        storageEngine: 'wiredTiger',
        dbName: 'employee_management_system',
      },
    });
  }

  const uri = mongoMemoryServer.getUri('employee_management_system');
  await mongoose.connect(uri);
  isConnected = true;
  console.log('[MongoDB] Connected to embedded MongoDB (WiredTiger)');
  return 'embedded';
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoMemoryServer) {
    await mongoMemoryServer.stop();
    mongoMemoryServer = null;
  }
  isConnected = false;
}
