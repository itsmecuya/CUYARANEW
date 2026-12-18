export type HttpMethod = 'GET' | 'POST';

const EXACT_METHOD_ALLOWLIST = new Map<string, HttpMethod>([
  ['/api/v1/health', 'GET'],
  ['/api/v1/bot/status', 'GET'],
  ['/api/v1/bot/start', 'POST'],
  ['/api/v1/bot/stop', 'POST'],
  ['/api/v1/bot/restart', 'POST'],
  ['/api/v1/whatsapp/status', 'GET'],
  ['/api/v1/whatsapp/qr', 'GET'],
  ['/api/v1/whatsapp/reconnect', 'POST'],
  ['/api/v1/plugins', 'GET'],
  ['/api/v1/logs', 'GET'],
  ['/api/v1/metrics', 'GET'],
]);

const PLUGIN_MUTATION_REGEX = /^\/api\/v1\/plugins\/[A-Za-z0-9._-]+\/(enable|disable)$/;

export function isAllowedProxyMethodAndPath(method: HttpMethod, rawPath: string): boolean {
  if (!rawPath.startsWith('/api/v1/') || rawPath.includes('..') || rawPath.includes('\\')) {
    return false;
  }
  const [pathname] = rawPath.split('?');
  const exact = EXACT_METHOD_ALLOWLIST.get(pathname);
  if (exact) return exact === method;
  if (method === 'POST' && PLUGIN_MUTATION_REGEX.test(pathname)) return true;
  return false;
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateOrReservedHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return true;
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host.includes('metadata.google')) return true;
  // Block single-integer / hex IP literals (e.g., 2130706433, 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true;
  return isPrivateOrReservedIpv4(host);
}

export interface ProxyTargetResult {
  ok: boolean;
  url?: string;
  error?: string;
}

export function validateProxyTarget(
  baseUrl: string,
  method: HttpMethod,
  endpointPath: string,
  allowLoopback = false
): ProxyTargetResult {
  if (!isAllowedProxyMethodAndPath(method, endpointPath)) {
    return { ok: false, error: 'Disallowed backend API method or path.' };
  }

  const trimmedBase = baseUrl.trim().replace(/\/+$/, '');
  let parsedBase: URL;
  try {
    parsedBase = new URL(trimmedBase);
  } catch {
    return { ok: false, error: 'Invalid server URL.' };
  }

  if (parsedBase.username || parsedBase.password) {
    return { ok: false, error: 'Embedded URL credentials are not allowed.' };
  }
  if (parsedBase.hash) {
    return { ok: false, error: 'URL fragments are not allowed.' };
  }

  const host = parsedBase.hostname.toLowerCase();
  const isLiteralLoopback = host === 'localhost' || host === '127.0.0.1';

  if (parsedBase.protocol === 'https:') {
    if (isPrivateOrReservedHostname(host) && !(allowLoopback && isLiteralLoopback)) {
      return { ok: false, error: 'Private, loopback, or metadata hosts are blocked.' };
    }
  } else if (parsedBase.protocol === 'http:') {
    if (!allowLoopback || !isLiteralLoopback) {
      return { ok: false, error: 'HTTPS is required for remote server connections.' };
    }
  } else {
    return { ok: false, error: 'Only HTTPS URLs are permitted.' };
  }

  return { ok: true, url: `${parsedBase.protocol}//${parsedBase.host}${parsedBase.pathname}`.replace(/\/+$/, '') + endpointPath };
}
