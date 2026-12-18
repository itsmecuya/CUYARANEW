import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBackoffMs,
  canPerformLifecycleAction,
  filterLogs,
  filterPlugins,
  formatUptime,
  isRealConnectionActive,
  redactSensitiveLog,
  validateServerUrl,
} from './cuyaraLogic';
import { DEMO_PLUGINS, INITIAL_DEMO_LOGS } from './cuyaraCatalog';
import { MockCuyaraRepository } from './repositories';

test('validateServerUrl rejects cleartext HTTP in production mode', () => {
  const res = validateServerUrl('http://bot.example.com', false);
  assert.equal(res.valid, false);
});

test('validateServerUrl accepts valid HTTPS and trims trailing slash', () => {
  const res = validateServerUrl('https://bot.example.com/', false);
  assert.equal(res.valid, true);
  assert.equal(res.normalizedUrl, 'https://bot.example.com');
});

test('validateServerUrl permits loopback HTTP only when dev loopback is enabled', () => {
  assert.equal(validateServerUrl('http://localhost:3001', true).valid, true);
  assert.equal(validateServerUrl('http://127.0.0.1:3001', true).valid, true);
  assert.equal(validateServerUrl('http://localhost:3001', false).valid, false);
  assert.equal(validateServerUrl('http://public.example.com', true).valid, false);
});

test('redactSensitiveLog masks bearer tokens, pairing codes, and phone numbers', () => {
  const raw = 'Authorization Bearer secret_token_12345 code=ABCD-9876 target=628123456789';
  const safe = redactSensitiveLog(raw);
  assert.equal(safe.includes('secret_token_12345'), false);
  assert.equal(safe.includes('ABCD-9876'), false);
  assert.equal(safe.includes('628123456789'), false);
  assert.equal(safe.includes('[REDACTED]'), true);
  assert.equal(safe.includes('[REDACTED-CODE]'), true);
});

test('calculateBackoffMs applies exponential growth and caps at maxMs', () => {
  assert.equal(calculateBackoffMs(0), 1500);
  assert.equal(calculateBackoffMs(1), 3000);
  assert.equal(calculateBackoffMs(2), 6000);
  assert.equal(calculateBackoffMs(8), 30000);
});

test('formatUptime formats seconds cleanly and handles null', () => {
  assert.equal(formatUptime(null, 'id'), '—');
  assert.equal(formatUptime(0, 'en'), '0s');
  assert.equal(formatUptime(3665, 'en'), '1h 1m');
  assert.equal(formatUptime(18420, 'id'), '5j 7m');
});

test('filterPlugins searches name, alias, and filters by category and status', () => {
  const byQuery = filterPlugins(DEMO_PLUGINS, 'elysia', 'all');
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 'ai-gemini');

  const byCat = filterPlugins(DEMO_PLUGINS, '', 'owner', 'disabled');
  assert.ok(byCat.every((p) => p.category === 'owner' && !p.isEnabled));
});

test('filterLogs respects level and query filters', () => {
  const errors = filterLogs(INITIAL_DEMO_LOGS, 'error', '');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].source, 'api-adapter');
});

test('canPerformLifecycleAction guards invalid state transitions', () => {
  assert.equal(canPerformLifecycleAction('running', 'start').allowed, false);
  assert.equal(canPerformLifecycleAction('stopped', 'stop').allowed, false);
  assert.equal(canPerformLifecycleAction('restarting', 'stop').allowed, false);
  assert.equal(canPerformLifecycleAction('running', 'restart').allowed, true);
});

test('isRealConnectionActive never reports real connection in Demo Mode', () => {
  assert.equal(isRealConnectionActive('demo', true), false);
  assert.equal(isRealConnectionActive('remote', false), false);
  assert.equal(isRealConnectionActive('remote', true), true);
});

test('MockCuyaraRepository separates simulation state and updates plugin toggle', async () => {
  const repo = new MockCuyaraRepository();
  const status = await repo.getBotStatus();
  assert.equal(status.isSimulated, true);

  const stopRes = await repo.stopBot();
  assert.equal(stopRes.isSimulated, true);
  assert.equal((await repo.getBotStatus()).processState, 'stopped');

  const toggleRes = await repo.setPluginEnabled('ai-gemini', false);
  assert.equal(toggleRes.isSimulated, true);
  const plugins = await repo.getPlugins();
  assert.equal(plugins.find((p) => p.id === 'ai-gemini')?.isEnabled, false);
});
