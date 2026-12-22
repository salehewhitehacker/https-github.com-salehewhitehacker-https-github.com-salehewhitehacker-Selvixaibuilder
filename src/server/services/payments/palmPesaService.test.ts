import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  classifyPalmPesaStatus,
  computeRevenueSummary,
  evaluatePalmPesaTransition,
  fetchPalmPesaPaymentStatus,
  formatPalmPesaFailureReason,
  initiatePalmPesaPayment,
  normalizePalmPesaPhone,
  validatePalmPesaTransactionId,
  validatePublicHttpsCallbackUrl,
  verifyPalmPesaCallbackSignature,
} from './palmPesaService.ts';
import { renderPaymentReceiptEmailHtml } from '../emailService.ts';

test('normalizePalmPesaPhone normalizes valid Tanzania formats and rejects invalid values', () => {
  assert.equal(normalizePalmPesaPhone('0712345678'), '255712345678');
  assert.equal(normalizePalmPesaPhone('712345678'), '255712345678');
  assert.equal(normalizePalmPesaPhone('+255 712 345 678'), '255712345678');
  assert.equal(normalizePalmPesaPhone('255712345678'), '255712345678');
  assert.equal(normalizePalmPesaPhone('0655123456'), '255655123456');
  assert.equal(normalizePalmPesaPhone('00255788112233'), '255788112233');

  assert.equal(normalizePalmPesaPhone('0512345678'), null);
  assert.equal(normalizePalmPesaPhone('12345'), null);
  assert.equal(normalizePalmPesaPhone(''), null);
  assert.equal(normalizePalmPesaPhone(null), null);
});

test('validatePalmPesaTransactionId enforces length and allowed charset', () => {
  assert.equal(validatePalmPesaTransactionId('SLX-M123_45:67.89'), true);
  assert.equal(validatePalmPesaTransactionId(''), false);
  assert.equal(validatePalmPesaTransactionId('bad id with spaces'), false);
  assert.equal(validatePalmPesaTransactionId('bad/id'), false);
  assert.equal(validatePalmPesaTransactionId('a'.repeat(192)), false);
});

test('validatePublicHttpsCallbackUrl enforces public HTTPS and blocks localhost/private IPs', () => {
  assert.equal(
    validatePublicHttpsCallbackUrl('https://builder.selvixtech.online/api/payments/palmpesa/callback').valid,
    true
  );
  assert.equal(
    validatePublicHttpsCallbackUrl('http://builder.selvixtech.online/api/payments/palmpesa/callback').valid,
    false
  );
  assert.equal(validatePublicHttpsCallbackUrl('https://localhost:3000/cb').valid, false);
  assert.equal(validatePublicHttpsCallbackUrl('https://127.0.0.1/cb').valid, false);
  assert.equal(validatePublicHttpsCallbackUrl('https://10.0.0.5/cb').valid, false);
  assert.equal(validatePublicHttpsCallbackUrl('https://192.168.1.20/cb').valid, false);
  assert.equal(validatePublicHttpsCallbackUrl('https://172.16.0.10/cb').valid, false);
  assert.equal(validatePublicHttpsCallbackUrl('https://[::1]/cb').valid, false);
});

test('verifyPalmPesaCallbackSignature verifies raw-body HMAC-SHA256 and timestamp freshness', () => {
  const secret = 'test_signing_secret_xyz';
  const rawBody = Buffer.from('{"event":"payment.completed","data":{"order_id":"PALMPESAV2A1"}}', 'utf8');
  const now = 1_760_000_000;
  const ts = String(now);
  const sig = `sha256=${crypto.createHmac('sha256', secret).update(`${ts}.${rawBody.toString('utf8')}`).digest('hex')}`;

  assert.equal(
    verifyPalmPesaCallbackSignature({
      rawBody,
      timestampHeader: ts,
      signatureHeader: sig,
      signingSecret: secret,
      nowSeconds: now + 30,
    }).valid,
    true
  );

  // Tampered body
  assert.equal(
    verifyPalmPesaCallbackSignature({
      rawBody: Buffer.from('{"event":"payment.completed","data":{"order_id":"TAMPERED"}}', 'utf8'),
      timestampHeader: ts,
      signatureHeader: sig,
      signingSecret: secret,
      nowSeconds: now + 30,
    }).valid,
    false
  );

  // Stale timestamp
  assert.equal(
    verifyPalmPesaCallbackSignature({
      rawBody,
      timestampHeader: ts,
      signatureHeader: sig,
      signingSecret: secret,
      nowSeconds: now + 600,
    }).valid,
    false
  );

  // Missing sha256= prefix
  assert.equal(
    verifyPalmPesaCallbackSignature({
      rawBody,
      timestampHeader: ts,
      signatureHeader: sig.replace('sha256=', ''),
      signingSecret: secret,
      nowSeconds: now,
    }).valid,
    false
  );

  // Missing signing secret
  assert.equal(
    verifyPalmPesaCallbackSignature({
      rawBody,
      timestampHeader: ts,
      signatureHeader: sig,
      signingSecret: '',
      nowSeconds: now,
    }).valid,
    false
  );
});

test('classifyPalmPesaStatus classifies all documented statuses and unknown states safely', () => {
  assert.deepEqual(classifyPalmPesaStatus('COMPLETED'), {
    txStatus: 'completed',
    providerStatus: 'COMPLETED',
    isFinal: true,
    isPaid: true,
    canAcceptLateCompletion: false,
  });
  assert.equal(classifyPalmPesaStatus('payment.completed').isPaid, true);
  assert.equal(classifyPalmPesaStatus('CANCELLED').txStatus, 'failed');
  assert.equal(classifyPalmPesaStatus('REJECTED').txStatus, 'failed');
  assert.equal(classifyPalmPesaStatus('INITIATION_FAILED').txStatus, 'failed');
  assert.equal(classifyPalmPesaStatus('EXPIRED').canAcceptLateCompletion, true);
  assert.equal(classifyPalmPesaStatus('INITIATING').txStatus, 'pending');
  assert.equal(classifyPalmPesaStatus('PENDING').isPaid, false);
  assert.equal(classifyPalmPesaStatus('AMBIGUOUS').isFinal, false);
  assert.equal(classifyPalmPesaStatus('UNKNOWN_STATE').txStatus, 'pending');
});

test('initiatePalmPesaPayment handles 202 acceptance and error codes with mocked fetch', async () => {
  const payload = {
    transaction_id: 'SLX-TEST-001',
    amount: 2000,
    currency: 'TZS' as const,
    phone: '255712345678',
    name: 'Test Customer',
    email: 'test@example.com',
    callback_url: 'https://builder.selvixtech.online/api/payments/palmpesa/callback',
  };

  // 202 Accepted
  const okRes = await initiatePalmPesaPayment({
    apiToken: 'fake_test_token',
    payload,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          data: {
            order_id: 'PALMPESAV2A999',
            transaction_id: 'SLX-TEST-001',
            status: 'INITIATING',
            amount: 2000,
            currency: 'TZS',
          },
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } }
      ),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data?.order_id, 'PALMPESAV2A999');

  // 422 validation error requires new transaction_id
  const err422 = await initiatePalmPesaPayment({
    apiToken: 'fake_test_token',
    payload,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ message: 'Validation error', errors: { phone: ['Invalid phone format'] } }),
        { status: 422 }
      ),
  });
  assert.equal(err422.ok, false);
  assert.equal(err422.requiresNewTransactionId, true);
  assert.match(err422.error || '', /Invalid phone format/);

  // 401, 403, 409, 429, 500
  for (const status of [401, 403, 409, 429, 500]) {
    const res = await initiatePalmPesaPayment({
      apiToken: 'fake_test_token',
      payload,
      fetchImpl: async () => new Response(JSON.stringify({ message: `HTTP ${status}` }), { status }),
    });
    assert.equal(res.ok, false);
    assert.equal(res.httpStatus, status);
    assert.equal(res.retrySafeSameTransactionId, status === 429 || status === 500);
    if (status === 409) assert.equal(res.requiresNewTransactionId, true);
  }

  // Invalid JSON treated as ambiguous
  const badJson = await initiatePalmPesaPayment({
    apiToken: 'fake_test_token',
    payload,
    fetchImpl: async () => new Response('<html>502</html>', { status: 200 }),
  });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.isAmbiguous, true);
});

test('fetchPalmPesaPaymentStatus reads status cleanly', async () => {
  const res = await fetchPalmPesaPaymentStatus({
    apiToken: 'fake_test_token',
    orderId: 'PALMPESAV2A999',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          data: {
            order_id: 'PALMPESAV2A999',
            transaction_id: 'SLX-TEST-001',
            status: 'COMPLETED',
            amount: 2000,
            currency: 'TZS',
            channel: 'MPESATZ',
          },
        }),
        { status: 200 }
      ),
  });
  assert.equal(res.ok, true);
  assert.equal(res.data?.status, 'COMPLETED');
  assert.equal(res.data?.channel, 'MPESATZ');
});

test('evaluatePalmPesaTransition enforces idempotency, verification checks, and late completion after EXPIRED', () => {
  // Duplicate event_id ignored
  const dup = evaluatePalmPesaTransition({
    savedOrderId: 'ORD1',
    savedTransactionId: 'TX1',
    savedAmount: 2000,
    savedCurrency: 'TZS',
    savedStatus: 'pending',
    processedEventIds: ['evt_1'],
    incomingOrderId: 'ORD1',
    incomingTransactionId: 'TX1',
    incomingAmount: 2000,
    incomingCurrency: 'TZS',
    incomingStatus: 'COMPLETED',
    incomingEventId: 'evt_1',
  });
  assert.deepEqual(dup, { action: 'ignore', reason: 'event_already_processed' });

  // Amount mismatch rejected
  const mismatch = evaluatePalmPesaTransition({
    savedOrderId: 'ORD1',
    savedTransactionId: 'TX1',
    savedAmount: 2000,
    savedCurrency: 'TZS',
    savedStatus: 'pending',
    incomingOrderId: 'ORD1',
    incomingTransactionId: 'TX1',
    incomingAmount: 1000,
    incomingCurrency: 'TZS',
    incomingStatus: 'COMPLETED',
  });
  assert.deepEqual(mismatch, { action: 'ignore', reason: 'amount_mismatch' });

  // Late COMPLETED after EXPIRED must fulfill once
  const late = evaluatePalmPesaTransition({
    savedOrderId: 'ORD1',
    savedTransactionId: 'TX1',
    savedAmount: 2000,
    savedCurrency: 'TZS',
    savedStatus: 'failed',
    savedProviderStatus: 'EXPIRED',
    savedFulfilledAt: null,
    incomingOrderId: 'ORD1',
    incomingTransactionId: 'TX1',
    incomingAmount: 2000,
    incomingCurrency: 'TZS',
    incomingStatus: 'COMPLETED',
    incomingEventId: 'evt_late',
  });
  assert.equal(late.action, 'update');
  if (late.action === 'update') {
    assert.equal(late.nextStatus, 'completed');
    assert.equal(late.shouldFulfill, true);
    assert.deepEqual(late.nextProcessedEventIds, ['evt_late']);
  }

  // Already fulfilled never fulfills twice
  const already = evaluatePalmPesaTransition({
    savedOrderId: 'ORD1',
    savedTransactionId: 'TX1',
    savedAmount: 2000,
    savedCurrency: 'TZS',
    savedStatus: 'completed',
    savedProviderStatus: 'COMPLETED',
    savedFulfilledAt: new Date(),
    incomingOrderId: 'ORD1',
    incomingTransactionId: 'TX1',
    incomingAmount: 2000,
    incomingCurrency: 'TZS',
    incomingStatus: 'COMPLETED',
    incomingEventId: 'evt_2',
  });
  assert.equal(already.action, 'update');
  if (already.action === 'update') {
    assert.equal(already.shouldFulfill, false);
  }
});

test('computeRevenueSummary returns zeros when empty and ignores non-completed rows', () => {
  const empty = computeRevenueSummary([]);
  assert.deepEqual(empty.today, { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 });
  assert.deepEqual(empty.lastWeek, { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 });
  assert.deepEqual(empty.thisMonth, { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 });
  assert.deepEqual(empty.allTime, { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 });

  const now = new Date('2026-12-20T12:00:00Z');
  const summary = computeRevenueSummary(
    [
      { status: 'pending', currency: 'TZS', amount: 50000, createdAt: '2026-12-20T11:00:00Z' },
      { status: 'failed', currency: 'TZS', amount: 25000, createdAt: '2026-12-20T10:00:00Z' },
      { status: 'completed', currency: 'TZS', amount: 2000, createdAt: '2026-12-20T09:00:00Z' },
      { status: 'completed', currency: 'TZS', amount: 5000, createdAt: '2026-12-16T09:00:00Z' },
      { status: 'completed', currency: 'USD', amount: 25, createdAt: '2026-12-02T09:00:00Z' },
      { status: 'completed', currency: 'TZS', amount: 10000, createdAt: '2026-11-10T09:00:00Z' },
    ],
    now
  );

  assert.equal(summary.today.tzs, 2000);
  assert.equal(summary.today.count, 1);
  assert.equal(summary.lastWeek.tzs, 7000);
  assert.equal(summary.lastWeek.count, 2);
  assert.equal(summary.thisMonth.tzs, 7000);
  assert.equal(summary.thisMonth.usd, 25);
  assert.equal(summary.thisMonth.count, 3);
  assert.equal(summary.allTime.tzs, 17000);
  assert.equal(summary.allTime.usd, 25);
  assert.equal(summary.allTime.count, 4);
});

test('formatPalmPesaFailureReason maps all documented PalmPesa v2 failure codes', () => {
  assert.match(formatPalmPesaFailureReason('SELCOM_REJECTED_ORDER') || '', /order/i);
  assert.match(formatPalmPesaFailureReason('SELCOM_REJECTED_PUSH') || '', /USSD/i);
  assert.match(formatPalmPesaFailureReason('PROVIDER_UNAVAILABLE') || '', /temporarily unavailable/i);
  assert.match(formatPalmPesaFailureReason('PROVIDER_ERROR') || '', /error/i);
  assert.equal(formatPalmPesaFailureReason(null), null);
});

test('initiatePalmPesaPayment handles 403 ACCOUNT_FROZEN cleanly', async () => {
  const res = await initiatePalmPesaPayment({
    apiToken: 'fake_test_token',
    payload: {
      transaction_id: 'SLX-FROZEN-001',
      amount: 2000,
      currency: 'TZS',
      phone: '255712345678',
      name: 'Test Customer',
      email: 'test@example.com',
      callback_url: 'https://builder.selvixtech.online/api/payments/palmpesa/callback',
    },
    fetchImpl: async () =>
      new Response(JSON.stringify({ code: 'ACCOUNT_FROZEN', message: 'Account frozen by risk team' }), {
        status: 403,
      }),
  });
  assert.equal(res.ok, false);
  assert.equal(res.httpStatus, 403);
  assert.match(res.error || '', /frozen/i);
});

test('renderPaymentReceiptEmailHtml uses light blue/white Selvix design with logo, full receipt fields, thank-you note, and zero ticks', () => {
  const html = renderPaymentReceiptEmailHtml({
    toEmail: 'customer@gmail.com',
    fullName: 'Asha Juma',
    planTier: 'Pay-As-You-Go',
    creditsAdded: 25,
    amount: 2000,
    currency: 'TZS',
    reference: 'SLX-RECEIPT-001',
    orderId: 'PALMPESAV2A123',
    providerReference: 'SELCOM987654',
    providerChannel: 'TIGOPESATZ',
    phoneNumber: '255712345678',
    paidAt: '2026-12-22T11:35:10.000Z',
    paymentMethodLabel: 'Selcom Pay · Mobile Money',
    studioUrl: 'https://builder.selvixtech.online',
    supportEmail: 'support@selvixtech.online',
    branding: {
      verifiedBadgeEnabled: true,
      companyName: 'Selvix Technology',
      companyAddress: 'Dar es Salaam, Tanzania',
      footerTagline: 'Build faster with AI.',
      socialLinks: {},
    },
  });

  // Bright blue + white palette (not dark)
  assert.match(html, /#EFF6FF/i);
  assert.match(html, /#FFFFFF/i);
  assert.match(html, /#0B57D0/i);
  assert.doesNotMatch(html, /#0C0C0B/i);
  assert.doesNotMatch(html, /#161513/i);

  // Selvix AI logo & full receipt metadata
  assert.match(html, /favicon-96x96\.png/);
  assert.match(html, /Selvix AI Builder/);
  assert.match(html, /TZS 2,000/);
  assert.match(html, /22 December 2026/);
  assert.match(html, /14:35:10 EAT/);
  assert.match(html, /SLX-RECEIPT-001/);
  assert.match(html, /PALMPESAV2A123/);
  assert.match(html, /SELCOM987654/);
  assert.match(html, /Mixx by Yas/);
  assert.match(html, /255712345678/);
  assert.match(html, /Asante kwa kuchagua huduma zetu/i);

  // Strictly zero checkmarks or tick icons anywhere
  assert.doesNotMatch(html, /[✓✔✅]/);
  assert.doesNotMatch(html, /&#10003;|&#x2713;|CheckCircle/i);
});
