// Neon Functions entry: adapts the Fetch API request/response to the existing
// Fastify application (all routes, validation, auth and the admin console).
// Deployed as a long-running Node.js 24 function next to the PostgreSQL branch.
import { buildApp } from '../dist/app.js';
import { createDb } from '../dist/db/index.js';

let appPromise = null;
function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const db = await createDb();
      const { app } = await buildApp(db, { seed: false, docsUi: false });
      await app.ready();
      return app;
    })();
  }
  return appPromise;
}

export default {
  async fetch(request) {
    const app = await getApp();
    const url = new URL(request.url);
    const headers = {};
    request.headers.forEach((value, key) => { headers[key] = value; });
    const method = request.method.toUpperCase();
    const payload = method === 'GET' || method === 'HEAD'
      ? undefined
      : Buffer.from(await request.arrayBuffer());
    const res = await app.inject({
      method,
      url: url.pathname + url.search,
      headers,
      payload,
    });
    const out = new Headers();
    for (const [key, value] of Object.entries(res.headers)) {
      if (value === undefined) continue;
      out.set(key, Array.isArray(value) ? value.join(', ') : String(value));
    }
    return new Response(res.rawPayload, { status: res.statusCode, headers: out });
  },
};
