import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { handleWebhook, type ApplyArgs } from '../../engine/supabase/functions/revenuecat-webhook/handler.ts';

const reader = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const secret = 'test-secret';
const at = 1_800_000_000_000;

describe('RevenueCat webhook', () => {
  const send = async (event: Record<string, unknown>, authorization: string | null = `Bearer ${secret}`, configured: string | undefined = secret) => {
    const calls: ApplyArgs[] = [];
    const reply = await handleWebhook(authorization, JSON.stringify({ api_version: '1.0', event }), {
      secret: configured,
      apply: async (args) => { calls.push(args); return 'applied'; },
    });
    return { reply, call: calls[0] };
  };
  const base = { id: 'evt-1', app_user_id: reader, product_id: 'annual', event_timestamp_ms: at, expiration_at_ms: at + 7 * 86400000 };

  test('refuses anything without the shared secret, and everything when none is set', async () => {
    for (const authorization of [null, '', 'Bearer wrong', 'Bearer test-secre', 'Bearer test-secret1']) {
      const { reply, call } = await send({ ...base, type: 'INITIAL_PURCHASE' }, authorization);
      assert.equal(reply.status, 401);
      assert.equal(call, undefined);
    }
    for (const authorization of [null, 'Bearer ', `Bearer ${secret}`]) {
      const { reply, call } = await send({ ...base, type: 'INITIAL_PURCHASE' }, authorization, '');
      assert.equal(reply.status, 503);
      assert.equal(call, undefined);
    }
    assert.equal((await send({ ...base, type: 'INITIAL_PURCHASE' }, `Bearer ${secret}`, '')).reply.status, 503);
  });

  test('refuses a body it cannot read', async () => {
    const deps = { secret, apply: async () => 'applied' };
    assert.equal((await handleWebhook(`Bearer ${secret}`, 'not json', deps)).status, 400);
    assert.equal((await handleWebhook(`Bearer ${secret}`, '{}', deps)).status, 400);
    assert.equal((await handleWebhook(`Bearer ${secret}`, '{"event":{"type":"RENEWAL"}}', deps)).status, 400);
  });

  test('a purchase, a trial and a renewal run until the expiry in the event', async () => {
    for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED']) {
      const { reply, call } = await send({ ...base, type, period_type: 'TRIAL' });
      assert.equal(reply.status, 200);
      assert.deepEqual(call, {
        p_event_id: 'evt-1', p_type: type, p_user_id: reader, p_product_id: 'annual',
        p_expires_at: new Date(at + 7 * 86400000).toISOString(), p_event_at: new Date(at).toISOString(), p_ends_now: false, p_transfer_from: null, p_is_trial: true,
      });
    }
  });

  test('a cancellation keeps access to the end of the period; a refund and an expiry end it now', async () => {
    assert.equal((await send({ ...base, type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE' })).call!.p_ends_now, false);
    assert.equal((await send({ ...base, type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' })).call!.p_ends_now, true);
    assert.equal((await send({ ...base, type: 'EXPIRATION', expiration_reason: 'BILLING_ERROR' })).call!.p_ends_now, true);
  });

  test('a billing problem keeps access through the grace period', async () => {
    const grace = at + 16 * 86400000;
    assert.equal((await send({ ...base, type: 'BILLING_ISSUE', grace_period_expiration_at_ms: grace })).call!.p_expires_at, new Date(grace).toISOString());
    assert.equal((await send({ ...base, type: 'BILLING_ISSUE', grace_period_expiration_at_ms: null })).call!.p_expires_at, new Date(at + 7 * 86400000).toISOString());
  });

  test('finds the reader among the ids RevenueCat knows, and says so when there is none', async () => {
    const anonymous = '$RCAnonymousID:8069238d6049ce87cc529853916d624c';
    assert.equal((await send({ ...base, type: 'RENEWAL', app_user_id: anonymous, original_app_user_id: anonymous, aliases: [anonymous, reader.toUpperCase()] })).call!.p_user_id, reader);
    const none = await send({ ...base, type: 'RENEWAL', app_user_id: anonymous, aliases: [anonymous] });
    assert.equal(none.reply.status, 200);
    assert.equal(none.call!.p_user_id, null);
  });

  test('a transfer names who loses and who gains the purchase', async () => {
    const { call } = await send({ id: 'evt-2', type: 'TRANSFER', event_timestamp_ms: at, transferred_from: [other, '$RCAnonymousID:abc'], transferred_to: [reader] });
    assert.deepEqual([call!.p_user_id, call!.p_transfer_from, call!.p_product_id], [reader, [other], null]);
  });

  test('other events are recorded and change nothing', async () => {
    for (const type of ['TEST', 'PRODUCT_CHANGE', 'SUBSCRIPTION_PAUSED', 'EXPERIMENT_ENROLLMENT', 'SOMETHING_NEW']) {
      const { reply, call } = await send({ ...base, type });
      assert.equal(reply.status, 200);
      assert.equal(call!.p_product_id, null, 'with no product the database changes no access');
    }
  });

  test('a database failure asks RevenueCat to send the event again', async () => {
    const reply = await handleWebhook(`Bearer ${secret}`, JSON.stringify({ event: { ...base, type: 'RENEWAL' } }), { secret, apply: async () => { throw new Error('down'); } });
    assert.equal(reply.status, 500);
  });
  test('a trial purchase is marked as a trial, a paid one is not', async () => {
    const seen: ApplyArgs[] = [];
    const deps = { secret: 's3cret', apply: async (args: ApplyArgs) => (seen.push(args), 'applied') };
    const send = (event: Record<string, unknown>) => handleWebhook('Bearer s3cret', JSON.stringify({ event }), deps);
    const user = '11111111-1111-4111-8111-111111111111';
    await send({ id: 't1', type: 'INITIAL_PURCHASE', app_user_id: user, product_id: 'a', period_type: 'TRIAL', event_timestamp_ms: 1, expiration_at_ms: 2 });
    await send({ id: 't2', type: 'RENEWAL', app_user_id: user, product_id: 'a', period_type: 'NORMAL', event_timestamp_ms: 3, expiration_at_ms: 4 });
    assert.deepEqual(seen.map((a) => a.p_is_trial), [true, false]);
  });
});
