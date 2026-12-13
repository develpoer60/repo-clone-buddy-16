// Runs the bot's backend functions on a normal server (VPS) instead of a hosted functions platform.
// Each function file registers its handler with Deno.serve; this runner collects those handlers
// and serves them all from one local port behind Nginx/HTTPS.
type Handler = (request: Request) => Response | Promise<Response>;

const names = (Deno.env.get('BOT_FUNCTIONS') || 'public-telegram-webhook,oxapay-callback,telegram-webhook')
  .split(',').map(name => name.trim()).filter(name => /^[a-z0-9-]+$/.test(name));
const port = Number(Deno.env.get('BOT_PORT') || 8787);
const host = Deno.env.get('BOT_HOST') || '127.0.0.1';
const baseUrl = (Deno.env.get('PUBLIC_BASE_URL') || '').replace(/\/+$/, '');

// Payment invoices must call back to this server, not to the database host.
if (baseUrl && !Deno.env.get('OXAPAY_CALLBACK_URL')) Deno.env.set('OXAPAY_CALLBACK_URL', `${baseUrl}/functions/v1/oxapay-callback`);

// Hosted platforms keep background work alive with EdgeRuntime.waitUntil; a long-running server just lets it finish.
(globalThis as Record<string, unknown>).EdgeRuntime ??= {
  waitUntil(task: Promise<unknown>) { Promise.resolve(task).catch(() => console.error('background task failed')); },
};

const realServe = Deno.serve.bind(Deno);
const handlers = new Map<string, Handler>();
for (const name of names) {
  let captured: Handler | undefined;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (first: any, second: any) => {
    captured = typeof first === 'function' ? first : typeof second === 'function' ? second : first?.handler;
    return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {}, addr: { transport: 'tcp', hostname: host, port } };
  };
  try {
    await import(new URL(`../supabase/functions/${name}/index.ts`, import.meta.url).href);
    if (!captured) throw new Error('no handler registered');
    handlers.set(name, captured);
  } catch (error) {
    console.error(`could not load ${name}: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
}
// deno-lint-ignore no-explicit-any
(Deno as any).serve = realServe;
if (!handlers.size) { console.error('No bot functions loaded; stopping.'); Deno.exit(1); }

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PUBLIC_TELEGRAM_BOT_TOKEN', 'PUBLIC_TELEGRAM_WEBHOOK_SECRET', 'OXAPAY_MERCHANT_API_KEY', 'PUBLIC_BASE_URL'];
const missing = required.filter(name => !Deno.env.get(name));
if (missing.length) console.error(`Settings still empty: ${missing.join(', ')}`);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

realServe({ port, hostname: host, onListen: () => console.log(`bot server ready on ${host}:${port} · ${[...handlers.keys()].join(', ')}`) }, async request => {
  const started = Date.now();
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path === '/health') return json({ ok: true, functions: [...handlers.keys()], missing_settings: missing });
  const name = path.replace(/^\/functions\/v1\//, '').replace(/^\//, '');
  const handler = handlers.get(name);
  if (!handler) return json({ error: 'Not found' }, 404);
  let response: Response;
  try { response = await handler(request); }
  catch { response = json({ error: 'Temporary server error; retry' }, 503); }
  // Never log bodies or headers: they carry keys, receipts and personal chat data.
  console.log(`${request.method} ${name} ${response.status} ${Date.now() - started}ms`);
  return response;
});
