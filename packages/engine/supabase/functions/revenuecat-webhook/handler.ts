// The RevenueCat webhook, without anything that ties it to one runtime, so it can be tested.
// RevenueCat sends every subscription event here. This checks the shared secret, works out
// what the event means for the reader's access, and hands it to the database, which decides.

export type ApplyArgs = {
  p_event_id: string;
  p_type: string;
  p_user_id: string | null;
  p_product_id: string | null;
  p_expires_at: string | null;
  p_event_at: string | null;
  p_ends_now: boolean;
  p_transfer_from: string[] | null;
  /** True when the period this event starts is a free trial. For the conversion report. */
  p_is_trial: boolean;
};

export type WebhookDeps = {
  /** REVENUECAT_WEBHOOK_SECRET. With none set, every request is refused. */
  secret: string | undefined;
  /** Calls apply_subscription_event and returns its outcome. */
  apply: (args: ApplyArgs) => Promise<string>;
};

export type WebhookReply = { status: number; body: { outcome?: string; error?: string } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuidIn = (values: unknown[]): string | null => {
  for (const value of values) if (typeof value === 'string' && UUID.test(value)) return value.toLowerCase();
  return null;
};
const time = (ms: unknown): string | null => (typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/** Compares without stopping at the first difference, so timing says nothing about the secret. */
function same(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Events that mean "access runs until the expiry in this event". */
const RUNS_UNTIL_EXPIRY = new Set([
  'INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE', 'SUBSCRIPTION_EXTENDED',
  'REFUND_REVERSED', 'TEMPORARY_ENTITLEMENT_GRANT', 'BILLING_ISSUE', 'CANCELLATION', 'EXPIRATION',
]);

export async function handleWebhook(authorization: string | null, rawBody: string, deps: WebhookDeps): Promise<WebhookReply> {
  if (!deps.secret) return { status: 503, body: { error: 'not configured' } };
  const given = (authorization ?? '').replace(/^Bearer\s+/i, '');
  if (!same(given, deps.secret)) return { status: 401, body: { error: 'unauthorized' } };

  let event: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody) as { event?: unknown };
    if (!parsed || typeof parsed.event !== 'object' || parsed.event === null) throw new Error('no event');
    event = parsed.event as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: 'bad request' } };
  }
  const id = event.id;
  const type = event.type;
  if (typeof id !== 'string' || typeof type !== 'string') return { status: 400, body: { error: 'bad request' } };

  const args: ApplyArgs = {
    p_event_id: id,
    p_type: type,
    p_user_id: null,
    p_product_id: typeof event.product_id === 'string' ? event.product_id : null,
    p_expires_at: null,
    p_event_at: time(event.event_timestamp_ms),
    p_ends_now: false,
    p_transfer_from: null,
    p_is_trial: event.period_type === 'TRIAL',
  };

  if (type === 'TRANSFER') {
    const to = Array.isArray(event.transferred_to) ? event.transferred_to : [];
    const from = Array.isArray(event.transferred_from) ? event.transferred_from : [];
    args.p_user_id = uuidIn(to);
    args.p_transfer_from = from.filter((v): v is string => typeof v === 'string' && UUID.test(v)).map((v) => v.toLowerCase());
    args.p_product_id = null;
  } else if (RUNS_UNTIL_EXPIRY.has(type)) {
    // The reader is the Supabase user id the app gave RevenueCat at sign-in.
    args.p_user_id = uuidIn([event.app_user_id, event.original_app_user_id, ...(Array.isArray(event.aliases) ? event.aliases : [])]);
    const expires = typeof event.expiration_at_ms === 'number' ? event.expiration_at_ms : null;
    const grace = typeof event.grace_period_expiration_at_ms === 'number' ? event.grace_period_expiration_at_ms : null;
    // A billing problem keeps access through the store's grace period.
    args.p_expires_at = time(type === 'BILLING_ISSUE' && grace !== null ? Math.max(grace, expires ?? 0) : expires);
    // Access ends now when the period ran out, or when the store refunded the purchase.
    args.p_ends_now = type === 'EXPIRATION' || (type === 'CANCELLATION' && event.cancel_reason === 'CUSTOMER_SUPPORT');
  } else {
    // Everything else (tests, product changes, pauses, experiments) is recorded and changes nothing.
    args.p_user_id = uuidIn([event.app_user_id]);
    args.p_product_id = null;
  }

  try {
    const outcome = await deps.apply(args);
    return { status: 200, body: { outcome } };
  } catch {
    // RevenueCat sends the event again after a failure.
    return { status: 500, body: { error: 'could not record the event' } };
  }
}
