import { createDb, migrate } from '../db/index.js';
const db = await createDb();
await migrate(db);
const check = await db.query<any>('SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema NOT IN (\'pg_catalog\',\'information_schema\')');
console.log(`Migrations applied. Database=${db.kind}, tables=${check.rows[0].c}`);
await db.close();
