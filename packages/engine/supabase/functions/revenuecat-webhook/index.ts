// Supabase edge function: receives RevenueCat's subscription events.
// Deploy with JWT checking off (RevenueCat cannot send a Supabase token); the shared
// secret in REVENUECAT_WEBHOOK_SECRET is what lets a request in.
import { handleWebhook, type ApplyArgs } from './handler.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

const url = Deno.env.get('SUPABASE_URL');
// Supabase gives every function the project's own server key under this built-in name.
const key = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

async function apply(args: ApplyArgs): Promise<string> {
  if (!url || !key) throw new Error('database not configured');
  const response = await fetch(`${url}/rest/v1/rpc/apply_subscription_event`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`database said ${response.status}`);
  return (await response.json()) as string;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('POST only', { status: 405 });
  const reply = await handleWebhook(request.headers.get('authorization'), await request.text(), {
    secret: Deno.env.get('REVENUECAT_WEBHOOK_SECRET'),
    apply,
  });
  return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
});
