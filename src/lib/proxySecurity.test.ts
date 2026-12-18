import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedProxyMethodAndPath, validateProxyTarget } from './proxySecurity';

test('proxy allowlist enforces exact HTTP methods per endpoint', () => {
  assert.equal(isAllowedProxyMethodAndPath('GET', '/api/v1/health'), true);
  assert.equal(isAllowedProxyMethodAndPath('POST', '/api/v1/health'), false);
  assert.equal(isAllowedProxyMethodAndPath('POST', '/api/v1/bot/stop'), true);
  assert.equal(isAllowedProxyMethodAndPath('GET', '/api/v1/bot/stop'), false);
  assert.equal(isAllowedProxyMethodAndPath('POST', '/api/v1/plugins/ai-gemini/enable'), true);
  assert.equal(isAllowedProxyMethodAndPath('GET', '/api/v1/plugins/ai-gemini/enable'), false);
  assert.equal(isAllowedProxyMethodAndPath('GET', '/api/v1/../../etc/passwd'), false);
  assert.equal(isAllowedProxyMethodAndPath('GET', '/admin/secret'), false);
});

test('validateProxyTarget blocks SSRF metadata, private IPs, userinfo, and cleartext HTTP', () => {
  assert.equal(validateProxyTarget('https://169.254.169.254', 'GET', '/api/v1/health', false).ok, false);
  assert.equal(validateProxyTarget('https://10.0.0.5', 'GET', '/api/v1/health', false).ok, false);
  assert.equal(validateProxyTarget('https://192.168.1.1', 'GET', '/api/v1/health', false).ok, false);
  assert.equal(validateProxyTarget('https://127.0.0.1', 'GET', '/api/v1/health', false).ok, false);
  assert.equal(validateProxyTarget('https://user:pass@bot.example.com', 'GET', '/api/v1/health', false).ok, false);
  assert.equal(validateProxyTarget('http://bot.example.com', 'GET', '/api/v1/health', true).ok, false);
  assert.equal(validateProxyTarget('http://127.0.0.1:3001', 'GET', '/api/v1/health', true).ok, true);
  assert.equal(validateProxyTarget('https://bot.example.com', 'GET', '/api/v1/health', false).ok, true);
});
