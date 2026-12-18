import type { BotProcessState, LogEntry, LogLevel, PluginItem } from './types';

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  reasonId?: string;
  reasonEn?: string;
}

export function validateServerUrl(rawUrl: string, allowCleartextDev = false): UrlValidationResult {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return {
      valid: false,
      reasonId: 'URL server tidak boleh kosong.',
      reasonEn: 'Server URL cannot be empty.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      reasonId: 'Format URL tidak valid. Contoh: https://bot.domain-anda.com',
      reasonEn: 'Invalid URL format. Example: https://bot.yourdomain.com',
    };
  }

  const scheme = parsed.protocol.replace(':', '').toLowerCase();
  const host = parsed.hostname.toLowerCase();

  if (!host) {
    return {
      valid: false,
      reasonId: 'URL harus menyertakan nama host yang valid.',
      reasonEn: 'URL must include a valid hostname.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      reasonId: 'Kredensial di dalam URL tidak diizinkan.',
      reasonEn: 'Embedded credentials in URL are not allowed.',
    };
  }

  if (parsed.hash) {
    return {
      valid: false,
      reasonId: 'URL tidak boleh mengandung fragment (#).',
      reasonEn: 'URL must not contain fragments (#).',
    };
  }

  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '10.0.2.2';

  if (scheme === 'https') {
    return { valid: true, normalizedUrl: `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '') };
  }

  if (scheme === 'http') {
    if (allowCleartextDev && isLoopback) {
      return { valid: true, normalizedUrl: `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '') };
    }
    return {
      valid: false,
      reasonId: 'HTTPS wajib digunakan di produksi. HTTP hanya diizinkan untuk loopback lokal pada mode development.',
      reasonEn: 'HTTPS is required in production. HTTP is allowed only for local loopback testing in development mode.',
    };
  }

  return {
    valid: false,
    reasonId: 'Hanya protokol HTTPS yang diizinkan.',
    reasonEn: 'Only HTTPS URLs are permitted.',
  };
}

const SECRET_PATTERN =
  /(bearer\s+|token["']?\s*[:=]\s*["']?|api[_-]?key["']?\s*[:=]\s*["']?|password["']?\s*[:=]\s*["']?)([A-Za-z0-9._\-+/=]{4,})/gi;
const PAIRING_CODE_PATTERN = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/g;
const PHONE_PATTERN = /\b(\+?62|08)\d{6,12}\b/g;

export function redactSensitiveLog(message: string): string {
  return message
    .replace(SECRET_PATTERN, (_match, prefix: string) => `${prefix}[REDACTED]`)
    .replace(PAIRING_CODE_PATTERN, '[REDACTED-CODE]')
    .replace(PHONE_PATTERN, (match) =>
      match.length >= 6 ? `${match.slice(0, 4)}****${match.slice(-2)}` : '****'
    );
}

export function calculateBackoffMs(attempt: number, baseMs = 1500, maxMs = 30000): number {
  const safe = Math.min(Math.max(0, Math.floor(attempt)), 10);
  return Math.min(maxMs, baseMs * Math.pow(2, safe));
}

export function formatUptime(seconds: number | null, lang: 'id' | 'en' = 'id'): string {
  if (seconds === null || Number.isNaN(seconds) || seconds < 0) return '—';
  if (seconds === 0) return lang === 'id' ? '0 dtk' : '0s';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${lang === 'id' ? 'h' : 'd'}`);
  if (hours > 0) parts.push(`${hours}${lang === 'id' ? 'j' : 'h'}`);
  if (mins > 0) parts.push(`${mins}m`);
  if (parts.length === 0) parts.push(`${secs}${lang === 'id' ? ' dtk' : 's'}`);
  return parts.join(' ');
}

export function filterPlugins(
  plugins: PluginItem[],
  query: string,
  category: string,
  statusFilter: 'all' | 'enabled' | 'disabled' = 'all'
): PluginItem[] {
  const q = query.trim().toLowerCase();
  return plugins.filter((p) => {
    if (category !== 'all' && p.category !== category) return false;
    if (statusFilter === 'enabled' && !p.isEnabled) return false;
    if (statusFilter === 'disabled' && p.isEnabled) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.descriptionEn.toLowerCase().includes(q) ||
      p.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });
}

export function filterLogs(
  logs: LogEntry[],
  level: LogLevel | 'all',
  query: string,
  limit = 100
): LogEntry[] {
  const q = query.trim().toLowerCase();
  return logs
    .filter((entry) => {
      if (level !== 'all' && entry.level !== level) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q) ||
        entry.level.toLowerCase().includes(q)
      );
    })
    .slice(0, Math.max(1, limit));
}

export type BotLifecycleAction = 'start' | 'stop' | 'restart';

export function canPerformLifecycleAction(
  currentState: BotProcessState,
  action: BotLifecycleAction
): { allowed: boolean; reasonId?: string; reasonEn?: string } {
  if (currentState === 'starting' || currentState === 'stopping' || currentState === 'restarting') {
    return {
      allowed: false,
      reasonId: 'Tindakan lain sedang berlangsung.',
      reasonEn: 'Another lifecycle action is already in progress.',
    };
  }
  if (action === 'start' && currentState === 'running') {
    return {
      allowed: false,
      reasonId: 'Bot sudah berjalan.',
      reasonEn: 'Bot is already running.',
    };
  }
  if (action === 'stop' && currentState === 'stopped') {
    return {
      allowed: false,
      reasonId: 'Bot sudah dalam kondisi berhenti.',
      reasonEn: 'Bot is already stopped.',
    };
  }
  return { allowed: true };
}

export function computeNextTransitionState(action: BotLifecycleAction): BotProcessState {
  switch (action) {
    case 'start':
      return 'starting';
    case 'stop':
      return 'stopping';
    case 'restart':
      return 'restarting';
  }
}

export function isRealConnectionActive(
  mode: 'demo' | 'remote',
  healthOk: boolean
): boolean {
  return mode === 'remote' && healthOk;
}
