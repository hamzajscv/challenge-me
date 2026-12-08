import { createDb, migrate } from '../db/index.js';
import { createServices } from '../services/index.js';
import { seedAll } from '../seed/index.js';
const db = await createDb();
await migrate(db);
const services = createServices(db);
const report = await seedAll(db, services.challenges, services.auth, services.engagement);
console.log('Seed report:', JSON.stringify(report, null, 2));
await db.close();
