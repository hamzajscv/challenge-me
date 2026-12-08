import { buildApp } from './app.js';
import { config } from './config.js';
import { createDb, migrate } from './db/index.js';
import { seedAll } from './seed/index.js';

async function main() {
  const db = await createDb();
  await migrate(db);
  const { app, services } = await buildApp(db);
  if (config.seedOnStart) {
    const report = await seedAll(db, services.challenges, services.auth, services.engagement);
    app.log.info({ seed: report }, 'Seed report');
  }
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`CHALLENGE ME API listening on ${config.publicBaseUrl} (db=${db.kind})`);
  const shutdown = async () => {
    await app.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('FATAL STARTUP ERROR', error);
  process.exit(1);
});
