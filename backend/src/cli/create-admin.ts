import { createDb, migrate } from '../db/index.js';
import { createAuthService } from '../services/auth.js';

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables. Example: $env:ADMIN_EMAIL="owner@example.com"; $env:ADMIN_PASSWORD="a-long-random-password"; npm run admin:create');
  process.exit(1);
}
const db = await createDb();
await migrate(db);
const user = await createAuthService(db).createAdmin(email, password, process.env.ADMIN_DISPLAY_NAME ?? 'Platform Owner');
console.log(`Administrator ready: ${user.email} (role=${user.role}). Keep the password out of source control.`);
await db.close();
