import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKEND_CONTRACT_AUDIT,
  canTransitionPairingStage,
  checkWhatsAppFormattingBalanced,
  computePercentiles,
  MockCommandRuntime,
  PAIRING_STAGES,
  runStagedLoadTest,
  runStandardTestSuite,
  shouldClearEphemeralPairingData,
  SlidingWindowRateLimiter,
} from './testCenterEngine';

test('PAIRING_STAGES covers all 11 required stages', () => {
  assert.equal(PAIRING_STAGES.length, 11);
  const stageSet = new Set(PAIRING_STAGES.map((s) => s.stage));
  for (const required of [
    'unlinked',
    'requesting_qr',
    'qr_displayed',
    'awaiting_scan',
    'pairing_code',
    'paired',
    'pairing_failed',
    'qr_expired',
    'disconnected',
    'reconnecting',
    'session_invalid',
  ]) {
    assert.ok(stageSet.has(required as never), `Missing stage: ${required}`);
  }
});

test('shouldClearEphemeralPairingData wipes QR/pairing code outside active display stages', () => {
  assert.equal(shouldClearEphemeralPairingData('qr_displayed'), false);
  assert.equal(shouldClearEphemeralPairingData('awaiting_scan'), false);
  assert.equal(shouldClearEphemeralPairingData('pairing_code'), false);
  assert.equal(shouldClearEphemeralPairingData('paired'), true);
  assert.equal(shouldClearEphemeralPairingData('qr_expired'), true);
  assert.equal(shouldClearEphemeralPairingData('disconnected'), true);
  assert.equal(shouldClearEphemeralPairingData('session_invalid'), true);
});

test('canTransitionPairingStage allows valid transitions and rejects invalid jumps', () => {
  assert.equal(canTransitionPairingStage('unlinked', 'requesting_qr'), true);
  assert.equal(canTransitionPairingStage('qr_displayed', 'awaiting_scan'), true);
  assert.equal(canTransitionPairingStage('unlinked', 'paired'), false);
  assert.equal(canTransitionPairingStage('paired', 'session_invalid'), true);
});

test('checkWhatsAppFormattingBalanced catches unbalanced markdown markers', () => {
  assert.equal(checkWhatsAppFormattingBalanced('*bold* _italic_ `code`'), true);
  assert.equal(checkWhatsAppFormattingBalanced('*unclosed bold'), false);
  assert.equal(checkWhatsAppFormattingBalanced('`unclosed code'), false);
});

test('MockCommandRuntime enforces role authorization, dangerous command block, and redaction', async () => {
  const runtime = new MockCommandRuntime();

  const evalBlocked = await runtime.execute({
    rawInput: '.eval process.exit()',
    role: 'owner',
    senderId: 'owner-1',
    messageId: 'm-eval',
  });
  assert.equal(evalBlocked.outcome, 'dangerous_blocked');
  assert.equal(evalBlocked.ok, false);

  const userKick = await runtime.execute({
    rawInput: '.kick 628123456789',
    role: 'user',
    senderId: 'user-1',
    messageId: 'm-kick-user',
  });
  assert.equal(userKick.outcome, 'unauthorized');

  const adminKick = await runtime.execute({
    rawInput: '.kick 628123456789',
    role: 'admin',
    senderId: 'admin-1',
    messageId: 'm-kick-admin',
  });
  assert.equal(adminKick.outcome, 'ok');
  assert.equal(adminKick.inputRedacted.includes('628123456789'), false);
  assert.equal(adminKick.validation.sentToBackend, false);
  assert.equal(adminKick.validation.whatsappDeliveryConfirmed, false);
});

test('MockCommandRuntime rejects disabled plugin, duplicates, offline, and disconnected states', async () => {
  const runtime = new MockCommandRuntime();

  const disabled = await runtime.execute({
    rawInput: '.gemini halo',
    role: 'user',
    senderId: 'u-plug',
    messageId: 'm-plug',
    pluginStates: { 'ai-gemini': false },
  });
  assert.equal(disabled.outcome, 'plugin_disabled');

  const first = await runtime.execute({ rawInput: '.ping', role: 'user', senderId: 'u-d', messageId: 'dup-1' });
  const second = await runtime.execute({ rawInput: '.ping', role: 'user', senderId: 'u-d', messageId: 'dup-1' });
  assert.equal(first.outcome, 'ok');
  assert.equal(second.outcome, 'duplicate_ignored');

  const offline = await runtime.execute({ rawInput: '.ping', role: 'user', senderId: 'u-o', botOnline: false });
  assert.equal(offline.outcome, 'bot_offline');

  const disc = await runtime.execute({ rawInput: '.ping', role: 'user', senderId: 'u-w', waConnected: false });
  assert.equal(disc.outcome, 'disconnected');
});

test('SlidingWindowRateLimiter enforces max requests per window', () => {
  const limiter = new SlidingWindowRateLimiter(3, 1000);
  assert.equal(limiter.allow('s1', 100), true);
  assert.equal(limiter.allow('s1', 200), true);
  assert.equal(limiter.allow('s1', 300), true);
  assert.equal(limiter.allow('s1', 400), false);
  assert.equal(limiter.allow('s1', 1200), true);
});

test('computePercentiles calculates accurate P50/P95/P99', () => {
  const samples = Array.from({ length: 100 }, (_, i) => i + 1);
  const stats = computePercentiles(samples);
  assert.equal(stats.count, 100);
  assert.equal(stats.min, 1);
  assert.equal(stats.max, 100);
  assert.equal(stats.p50, 50);
  assert.equal(stats.p95, 95);
  assert.equal(stats.p99, 99);
});

test('runStandardTestSuite passes all 16 automated scenarios labeled MOCK TEST', async () => {
  const results = await runStandardTestSuite({ 'ai-gemini': true, 'sticker-s': true }, 'MOCK TEST');
  assert.equal(results.length, 16);
  const failed = results.filter((r) => !r.passed);
  assert.equal(failed.length, 0, `Unexpected failures: ${failed.map((f) => f.id).join(', ')}`);
  assert.ok(results.every((r) => r.sourceLabel === 'MOCK TEST'));
  assert.ok(results.every((r) => r.execution.validation.whatsappDeliveryConfirmed === false));
});

test('runStagedLoadTest rejects concurrency over safe cap and returns metrics', async () => {
  await assert.rejects(() => runStagedLoadTest(100));
  const tier10 = await runStagedLoadTest(10);
  assert.equal(tier10.totalCommands, 10);
  assert.equal(tier10.sourceLabel, 'MOCK TEST');
  assert.ok(tier10.throughputRps > 0);
  assert.ok(tier10.handlerLatency.p95 >= tier10.handlerLatency.p50);
});

test('BACKEND_CONTRACT_AUDIT honestly marks upstream endpoints as not implemented', () => {
  assert.ok(BACKEND_CONTRACT_AUDIT.length >= 8);
  assert.ok(BACKEND_CONTRACT_AUDIT.every((i) => i.upstreamStatus === 'not_implemented'));
});
