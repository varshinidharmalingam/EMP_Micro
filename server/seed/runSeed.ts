import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { seedDatabase } from './seedData';

async function main() {
  try {
    await connectDatabase();
    await seedDatabase({ forceLog: true });
    console.log('[Seed] Finished successfully.');
  } catch (err) {
    console.error('[Seed] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

main();
