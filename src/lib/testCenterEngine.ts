import { redactSensitiveLog } from './cuyaraLogic';
import type {
  BackendContractAuditItem,
  CommandExecutionRequest,
  CommandExecutionResult,
  CommandOutcome,
  LoadTestTierResult,
  PairingStage,
  PercentileStats,
  ResponseValidationReport,
  TestCaseDefinition,
  TestCaseRunResult,
  TestSourceLabel,
  UserRole,
} from './testCenterTypes';

export const ALLOWED_LOAD_TIERS = [1, 5, 10, 25, 50] as const;
export const MAX_SAFE_CONCURRENCY = 50;
export const RATE_LIMIT_MAX_PER_WINDOW = 10;
export const RATE_LIMIT_WINDOW_MS = 10_000;

export const PAIRING_STAGES: {
  stage: PairingStage;
  labelId: string;
  labelEn: string;
  isError?: boolean;
  isConnected?: boolean;
  ephemeral?: boolean;
}[] = [
  { stage: 'unlinked', labelId: 'Belum terhubung', labelEn: 'Unlinked' },
  { stage: 'requesting_qr', labelId: 'Meminta QR', labelEn: 'Requesting QR' },
  { stage: 'qr_displayed', labelId: 'Menampilkan QR', labelEn: 'QR Displayed', ephemeral: true },
  { stage: 'awaiting_scan', labelId: 'Menunggu pemindaian', labelEn: 'Awaiting Scan', ephemeral: true },
  { stage: 'pairing_code', labelId: 'Pairing code', labelEn: 'Pairing Code', ephemeral: true },
  { stage: 'paired', labelId: 'Pairing berhasil', labelEn: 'Paired', isConnected: true },
  { stage: 'pairing_failed', labelId: 'Pairing gagal', labelEn: 'Pairing Failed', isError: true },
  { stage: 'qr_expired', labelId: 'QR kedaluwarsa', labelEn: 'QR Expired', isError: true },
  { stage: 'disconnected', labelId: 'Disconnect', labelEn: 'Disconnected' },
  { stage: 'reconnecting', labelId: 'Reconnect', labelEn: 'Reconnecting' },
  { stage: 'session_invalid', labelId: 'Session invalid', labelEn: 'Session Invalid', isError: true },
];

const PAIRING_TRANSITIONS: Record<PairingStage, PairingStage[]> = {
  unlinked: ['requesting_qr', 'pairing_code', 'session_invalid'],
  requesting_qr: ['qr_displayed', 'pairing_failed', 'disconnected'],
  qr_displayed: ['awaiting_scan', 'qr_expired', 'pairing_code', 'pairing_failed', 'disconnected'],
  awaiting_scan: ['paired', 'qr_expired', 'pairing_failed', 'disconnected'],
  pairing_code: ['paired', 'pairing_failed', 'qr_expired', 'disconnected'],
  paired: ['disconnected', 'reconnecting', 'session_invalid'],
  pairing_failed: ['requesting_qr', 'pairing_code', 'unlinked'],
  qr_expired: ['requesting_qr', 'pairing_code', 'unlinked'],
  disconnected: ['reconnecting', 'requesting_qr', 'pairing_code', 'unlinked'],
  reconnecting: ['paired', 'session_invalid', 'disconnected', 'requesting_qr'],
  session_invalid: ['requesting_qr', 'pairing_code', 'unlinked'],
};

export function canTransitionPairingStage(from: PairingStage, to: PairingStage): boolean {
  if (from === to) return true;
  return PAIRING_TRANSITIONS[from]?.includes(to) ?? false;
}

export function shouldClearEphemeralPairingData(stage: PairingStage): boolean {
  return stage !== 'qr_displayed' && stage !== 'awaiting_scan' && stage !== 'pairing_code';
}

export const DANGEROUS_COMMANDS = new Set([
  'eval',
  'exec',
  'sh',
  'shell',
  'bash',
  'rm',
  'delowner',
  'shutdown',
  'terminal',
  'system',
]);

interface CommandSpec {
  name: string;
  pluginId?: string;
  minRole: UserRole;
  requiresArgs?: boolean;
  validateArgs?: (args: string[]) => boolean;
  supportsMedia?: 'image' | 'sticker';
  reply: (args: string[], role: UserRole) => string;
}

const ROLE_RANK: Record<UserRole, number> = {
  user: 1,
  admin: 2,
  owner: 3,
};

const COMMAND_REGISTRY: Record<string, CommandSpec> = {
  ping: {
    name: 'ping',
    minRole: 'user',
    reply: () => '*CUYARA Pong!*\nStatus: _demo runtime ready_\nMode: `MOCK/DEMO`',
  },
  menu: {
    name: 'menu',
    minRole: 'user',
    reply: (_args, role) =>
      `*CUYARA Bot Menu*\nRole: _${role}_\nCommands: \`.ping\`, \`.gemini\`, \`.sticker\`, \`.calc\`, \`.kick\`, \`.mode\`, \`.restart\``,
  },
  gemini: {
    name: 'gemini',
    pluginId: 'ai-gemini',
    minRole: 'user',
    requiresArgs: true,
    reply: (args) =>
      `*Gemini Plugin (Simulasi)*\nPrompt diterima: _${redactSensitiveLog(args.join(' ')).slice(0, 100)}_\nTidak memanggil API WhatsApp nyata.`,
  },
  sticker: {
    name: 'sticker',
    pluginId: 'sticker-s',
    minRole: 'user',
    supportsMedia: 'sticker',
    reply: () => '*Sticker Dibuat (Simulasi)*\nFormat: `image/webp` · _metadata saja_',
  },
  calc: {
    name: 'calc',
    pluginId: 'kalkulator-calc',
    minRole: 'user',
    requiresArgs: true,
    validateArgs: (args) => {
      const expr = args.join('').replace(/\s+/g, '');
      return /^[0-9+\-*/().]+$/.test(expr) && /\d/.test(expr) && !/[+\-*/]{2,}/.test(expr);
    },
    reply: (args) => {
      const expr = args.join(' ').trim();
      return `*Kalkulator*\nEkspresi valid: \`${expr}\`\nHasil: _diekvaluasi aman di sandbox_`;
    },
  },
  kick: {
    name: 'kick',
    pluginId: 'group-kick',
    minRole: 'admin',
    requiresArgs: true,
    reply: (args) =>
      `*Admin Action (Simulasi)*\nTarget: \`${redactSensitiveLog(args[0] ?? 'unknown')}\`\nTidak ada anggota grup nyata yang diubah.`,
  },
  mode: {
    name: 'mode',
    pluginId: 'owner-mode',
    minRole: 'owner',
    requiresArgs: true,
    validateArgs: (args) => ['self', 'public'].includes((args[0] ?? '').toLowerCase()),
    reply: (args) => `*Owner Config (Simulasi)*\nMode diubah ke: \`${args[0].toLowerCase()}\``,
  },
  restart: {
    name: 'restart',
    pluginId: 'owner-restart',
    minRole: 'owner',
    reply: () => '*Owner Lifecycle (Simulasi)*\nPermintaan restart diterima (tidak memodifikasi server nyata).',
  },
};

export function checkWhatsAppFormattingBalanced(text: string): boolean {
  const markers = ['*', '_', '~', '`'];
  for (const m of markers) {
    let count = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === m) count++;
    }
    if (count % 2 !== 0) return false;
  }
  return true;
}

export function validateMockResponse(params: {
  responseText: string;
  outcome: CommandOutcome;
  mediaKind: 'none' | 'image' | 'sticker' | 'document';
  sentToBackend: boolean;
  whatsappDeliveryConfirmed: boolean;
  generatedAtIso: string | null;
  sentAtIso: string | null;
  confirmedAtIso: string | null;
}): ResponseValidationReport {
  const hasText = params.responseText.trim().length > 0;
  const waBalanced = checkWhatsAppFormattingBalanced(params.responseText);
  const mediaValid =
    params.mediaKind === 'none'
      ? 'none'
      : params.mediaKind === 'image' || params.mediaKind === 'sticker'
      ? 'simulated_metadata_only'
      : 'invalid';

  const checks = [
    {
      name: 'Non-empty response text',
      passed: hasText,
      detail: hasText ? `${params.responseText.length} karakter` : 'Respons kosong',
    },
    {
      name: 'WhatsApp formatting (* _ ~ `)',
      passed: waBalanced,
      detail: waBalanced ? 'Seluruh marker seimbang' : 'Marker formatting tidak seimbang',
    },
    {
      name: 'Error / offline contract',
      passed:
        params.outcome === 'ok'
          ? !params.responseText.toLowerCase().startsWith('error:')
          : hasText,
      detail: params.outcome === 'ok' ? 'Format sukses valid' : `Outcome: ${params.outcome}`,
    },
    {
      name: 'Delivery truth separation',
      passed: !params.whatsappDeliveryConfirmed || params.sentToBackend,
      detail: params.whatsappDeliveryConfirmed
        ? 'Terkonfirmasi WhatsApp'
        : params.sentToBackend
        ? 'Terkirim ke backend, belum ack WA'
        : 'Simulasi lokal — belum dikirim ke WhatsApp nyata',
    },
  ];

  return {
    isValid: hasText && waBalanced && mediaValid !== 'invalid' && checks.every((c) => c.passed),
    hasText,
    whatsappFormatBalanced: waBalanced,
    mediaStatus: mediaValid,
    checks,
    responseGenerated: hasText,
    responseGeneratedAt: hasText ? params.generatedAtIso : null,
    sentToBackend: params.sentToBackend,
    sentToBackendAt: params.sentToBackend ? params.sentAtIso : null,
    whatsappDeliveryConfirmed: params.whatsappDeliveryConfirmed,
    whatsappDeliveryConfirmedAt: params.whatsappDeliveryConfirmed ? params.confirmedAtIso : null,
  };
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private maxRequests = RATE_LIMIT_MAX_PER_WINDOW,
    private windowMs = RATE_LIMIT_WINDOW_MS
  ) {}

  allow(senderId: string, now = Date.now()): boolean {
    const key = senderId || 'anon';
    const cutoff = now - this.windowMs;
    const recent = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      this.buckets.set(key, recent);
      return false;
    }
    recent.push(now);
    this.buckets.set(key, recent);
    return true;
  }

  reset(senderId?: string) {
    if (senderId) {
      this.buckets.delete(senderId);
    } else {
      this.buckets.clear();
    }
  }
}

export class MockCommandRuntime {
  private seenMessageIds = new Map<string, number>();
  private rateLimiter = new SlidingWindowRateLimiter();

  reset() {
    this.seenMessageIds.clear();
    this.rateLimiter.reset();
  }

  private pruneSeen(now: number) {
    const cutoff = now - 60_000;
    for (const [id, ts] of this.seenMessageIds) {
      if (ts < cutoff) this.seenMessageIds.delete(id);
    }
  }

  async execute(
    request: CommandExecutionRequest,
    sourceLabel: TestSourceLabel = 'DEMO SIMULATION',
    options?: { syntheticDelayMs?: number }
  ): Promise<CommandExecutionResult> {
    const receivedAt = performance.now();
    const wallNow = Date.now();
    const prefix = request.prefix?.trim() || '.';
    const messageId =
      request.messageId?.trim() || `sim-${wallNow}-${Math.random().toString(36).slice(2, 7)}`;
    const inputRedacted = redactSensitiveLog(request.rawInput.trim());
    const safeRole: UserRole =
      request.role === 'owner' || request.role === 'admin' ? request.role : 'user';

    const handlerStartedAt = performance.now();

    const finish = (
      outcome: CommandOutcome,
      responseText: string,
      parsedCommand: string | null,
      parsedArgs: string[],
      errorMessage: string | null = null,
      mediaKind: 'none' | 'image' | 'sticker' | 'document' = 'none'
    ): CommandExecutionResult => {
      const handlerCompletedAt = performance.now();
      const responseSentAt = performance.now();
      const iso = new Date().toISOString();

      const validation = validateMockResponse({
        responseText,
        outcome,
        mediaKind,
        sentToBackend: false,
        whatsappDeliveryConfirmed: false,
        generatedAtIso: iso,
        sentAtIso: null,
        confirmedAtIso: null,
      });

      const mediaPayload =
        mediaKind !== 'none'
          ? {
              kind: mediaKind,
              mimeType: mediaKind === 'sticker' ? 'image/webp' : mediaKind === 'image' ? 'image/jpeg' : 'application/octet-stream',
              caption: `Simulasi media (${mediaKind})`,
              simulated: true,
            }
          : null;

      return {
        id: `cmd-${wallNow}-${Math.random().toString(36).slice(2, 7)}`,
        messageId,
        inputRedacted,
        parsedCommand,
        parsedArgs,
        role: safeRole,
        outcome,
        ok: outcome === 'ok',
        responseText,
        mediaPayload,
        errorMessage: errorMessage ? redactSensitiveLog(errorMessage) : null,
        sourceLabel,
        timings: {
          messageReceivedAt: receivedAt,
          handlerStartedAt,
          handlerCompletedAt,
          responseSentAt,
          handlerLatencyMs: Math.max(0.01, Number((handlerCompletedAt - handlerStartedAt).toFixed(2))),
          endToEndLatencyMs: Math.max(0.01, Number((responseSentAt - receivedAt).toFixed(2))),
        },
        validation,
        timestamp: iso,
      };
    };

    if (options?.syntheticDelayMs && options.syntheticDelayMs > 0) {
      await new Promise((r) => setTimeout(r, options.syntheticDelayMs));
    }

    // 1. Offline / disconnect guards
    if (request.botOnline === false) {
      return finish(
        'bot_offline',
        '*Bot Offline*\nProses CUYARA sedang berhenti. Perintah tidak dijalankan.',
        null,
        [],
        'Bot runtime is offline.'
      );
    }
    if (request.waConnected === false) {
      return finish(
        'disconnected',
        '*Koneksi Terputus*\nSesi WhatsApp belum terhubung. Hubungkan ulang sebelum mengirim perintah.',
        null,
        [],
        'WhatsApp socket disconnected.'
      );
    }

    // 2. Duplicate message guard
    this.pruneSeen(wallNow);
    if (this.seenMessageIds.has(messageId)) {
      return finish(
        'duplicate_ignored',
        '_Pesan duplikat diabaikan berdasarkan messageId._',
        null,
        [],
        `Duplicate messageId rejected: ${messageId}`
      );
    }
    this.seenMessageIds.set(messageId, wallNow);

    // 3. Rate limit check
    if (!request.rateLimitBypassForLoadTest && !this.rateLimiter.allow(request.senderId, wallNow)) {
      return finish(
        'rate_limited',
        '*Rate Limit*\nTerlalu banyak perintah dalam 10 detik. Coba lagi sebentar.',
        null,
        [],
        'Rate limit exceeded (10 req / 10s).'
      );
    }

    // 4. Prefix validation
    const trimmed = request.rawInput.trim();
    if (!trimmed) {
      return finish('empty_args', '_Pesan kosong tidak dapat diproses._', null, [], 'Empty input.');
    }
    if (!trimmed.startsWith(prefix)) {
      return finish(
        'bad_prefix',
        `*Prefix Salah*\nGunakan prefix \`${prefix}\` (contoh: \`${prefix}ping\`).`,
        null,
        [],
        `Expected prefix '${prefix}'.`
      );
    }

    const body = trimmed.slice(prefix.length).trim();
    if (!body) {
      return finish(
        'bad_prefix',
        `*Prefix Tanpa Perintah*\nMasukkan nama perintah setelah \`${prefix}\`.`,
        null,
        [],
        'Prefix received without command.'
      );
    }

    const tokens = body.split(/\s+/);
    const cmdName = tokens[0].toLowerCase();
    const args = tokens.slice(1);

    // 5. Security guard: dangerous commands blocked in all modes
    if (DANGEROUS_COMMANDS.has(cmdName)) {
      return finish(
        'dangerous_blocked',
        `*Diblokir Keamanan*\nPerintah berbahaya \`${cmdName}\` dilarang di Preview maupun remote tanpa kebijakan khusus.`,
        cmdName,
        args,
        `Dangerous command blocked: ${cmdName}`
      );
    }

    // 6. Unknown command
    const spec = COMMAND_REGISTRY[cmdName];
    if (!spec) {
      return finish(
        'unknown_command',
        `*Perintah Tidak Dikenal*\n\`${prefix}${cmdName}\` tidak terdaftar. Ketik \`${prefix}menu\`.`,
        cmdName,
        args,
        `Unknown command: ${cmdName}`
      );
    }

    // 7. Authorization check
    if (ROLE_RANK[safeRole] < ROLE_RANK[spec.minRole]) {
      return finish(
        'unauthorized',
        `*Akses Ditolak*\nPerintah \`${prefix}${cmdName}\` memerlukan peran *${spec.minRole}* (peran Anda: _${safeRole}_).`,
        cmdName,
        args,
        `Role '${safeRole}' cannot invoke '${spec.minRole}' command '${cmdName}'.`
      );
    }

    // 8. Plugin enabled check
    if (spec.pluginId && request.pluginStates && request.pluginStates[spec.pluginId] === false) {
      return finish(
        'plugin_disabled',
        `*Plugin Nonaktif*\nPlugin \`${spec.pluginId}\` sedang dimatikan.`,
        cmdName,
        args,
        `Plugin '${spec.pluginId}' is disabled.`
      );
    }

    // 9. Arguments check
    if (spec.requiresArgs && args.length === 0) {
      return finish(
        'empty_args',
        `*Argumen Kosong*\nPerintah \`${prefix}${cmdName}\` memerlukan argumen.`,
        cmdName,
        args,
        `Command '${cmdName}' requires arguments.`
      );
    }
    if (spec.validateArgs && !spec.validateArgs(args)) {
      return finish(
        'invalid_args',
        `*Argumen Tidak Valid*\nFormat argumen untuk \`${prefix}${cmdName}\` tidak sesuai.`,
        cmdName,
        args,
        `Invalid arguments for '${cmdName}'.`
      );
    }

    // 10. Simulated timeout or handler error
    if (request.simulateTimeout) {
      await new Promise((r) => setTimeout(r, 45));
      return finish(
        'timeout',
        `*Timeout*\nHandler \`${prefix}${cmdName}\` melewati batas waktu (simulasi timeout).`,
        cmdName,
        args,
        'Handler exceeded execution timeout budget.'
      );
    }
    if (request.simulateHandlerError) {
      return finish(
        'handler_error',
        `*Plugin Gagal*\nTerjadi error internal di handler \`${prefix}${cmdName}\` (simulasi exception).`,
        cmdName,
        args,
        `Simulated exception inside handler '${cmdName}'.`
      );
    }

    // 11. Valid execution
    const mediaKind = request.simulateMedia && request.simulateMedia !== 'none'
      ? request.simulateMedia
      : spec.supportsMedia ?? 'none';

    return finish('ok', spec.reply(args, safeRole), cmdName, args, null, mediaKind);
  }
}

export function computePercentiles(samples: number[]): PercentileStats {
  if (samples.length === 0) {
    return { count: 0, min: 0, max: 0, avg: 0, p50: 0, p95: 0, p99: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const pick = (p: number) => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Number(sorted[idx].toFixed(2));
  };
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    min: Number(sorted[0].toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
    avg: Number((sum / sorted.length).toFixed(2)),
    p50: pick(50),
    p95: pick(95),
    p99: pick(99),
  };
}

export async function runStagedLoadTest(
  concurrency: number,
  pluginStates?: Record<string, boolean>
): Promise<LoadTestTierResult> {
  if (!ALLOWED_LOAD_TIERS.includes(concurrency as (typeof ALLOWED_LOAD_TIERS)[number])) {
    throw new Error(`Unsupported concurrency tier. Allowed: ${ALLOWED_LOAD_TIERS.join(', ')}`);
  }
  if (concurrency > MAX_SAFE_CONCURRENCY) {
    throw new Error(`Load test capped at ${MAX_SAFE_CONCURRENCY} concurrent commands.`);
  }

  const runtime = new MockCommandRuntime();
  const started = performance.now();
  const commands = ['.ping', '.menu', '.calc 2+2', '.gemini halo', '.sticker'];

  const tasks = Array.from({ length: concurrency }, (_, i) => {
    const rawInput = commands[i % commands.length];
    const simulateTimeout = concurrency >= 25 && i === concurrency - 1;
    const simulateHandlerError = concurrency >= 50 && i === Math.floor(concurrency / 2);
    // Deterministic lightweight jitter representing mock handler work (2-14ms)
    const jitterMs = 2 + ((i * 7) % 13);

    return runtime.execute(
      {
        rawInput,
        role: 'user',
        senderId: `load-user-${i}`,
        messageId: `load-${Date.now()}-${concurrency}-${i}`,
        botOnline: true,
        waConnected: true,
        pluginStates,
        simulateTimeout,
        simulateHandlerError,
        rateLimitBypassForLoadTest: true,
      },
      'MOCK TEST',
      { syntheticDelayMs: jitterMs }
    );
  });

  const results = await Promise.all(tasks);
  const durationMs = Math.max(1, Number((performance.now() - started).toFixed(2)));
  const succeeded = results.filter((r) => r.ok).length;
  const timeoutCount = results.filter((r) => r.outcome === 'timeout').length;
  const failed = results.length - succeeded;

  return {
    concurrency: concurrency as LoadTestTierResult['concurrency'],
    totalCommands: results.length,
    succeeded,
    failed,
    timeoutCount,
    durationMs,
    throughputRps: Number(((results.length / durationMs) * 1000).toFixed(1)),
    successRatePercent: Number(((succeeded / results.length) * 100).toFixed(1)),
    errorRatePercent: Number(((failed / results.length) * 100).toFixed(1)),
    handlerLatency: computePercentiles(results.map((r) => r.timings.handlerLatencyMs)),
    endToEndLatency: computePercentiles(results.map((r) => r.timings.endToEndLatencyMs)),
    sourceLabel: 'MOCK TEST',
    executedAt: new Date().toISOString(),
  };
}

export function buildStandardTestSuite(pluginStates?: Record<string, boolean>): TestCaseDefinition[] {
  const base = {
    botOnline: true,
    waConnected: true,
    pluginStates,
  };
  return [
    {
      id: 'tc-valid',
      titleId: 'Command valid (.ping)',
      titleEn: 'Valid command (.ping)',
      category: 'command',
      request: { ...base, rawInput: '.ping', role: 'user', senderId: 'u1', messageId: 'suite-valid-1' },
      expectedOutcome: 'ok',
      expectResponseValid: true,
    },
    {
      id: 'tc-unknown',
      titleId: 'Command tidak dikenal',
      titleEn: 'Unknown command',
      category: 'command',
      request: { ...base, rawInput: '.tidakada', role: 'user', senderId: 'u2', messageId: 'suite-unknown-1' },
      expectedOutcome: 'unknown_command',
      expectResponseValid: true,
    },
    {
      id: 'tc-bad-prefix',
      titleId: 'Prefix salah (!ping)',
      titleEn: 'Wrong prefix (!ping)',
      category: 'command',
      request: { ...base, rawInput: '!ping', role: 'user', senderId: 'u3', messageId: 'suite-prefix-1' },
      expectedOutcome: 'bad_prefix',
      expectResponseValid: true,
    },
    {
      id: 'tc-empty-args',
      titleId: 'Argumen kosong (.gemini)',
      titleEn: 'Empty arguments (.gemini)',
      category: 'command',
      request: { ...base, rawInput: '.gemini', role: 'user', senderId: 'u4', messageId: 'suite-empty-1' },
      expectedOutcome: 'empty_args',
      expectResponseValid: true,
    },
    {
      id: 'tc-invalid-args',
      titleId: 'Argumen tidak valid (.calc abc++)',
      titleEn: 'Invalid arguments (.calc abc++)',
      category: 'command',
      request: { ...base, rawInput: '.calc abc++', role: 'user', senderId: 'u5', messageId: 'suite-invarg-1' },
      expectedOutcome: 'invalid_args',
      expectResponseValid: true,
    },
    {
      id: 'tc-unauthorized',
      titleId: 'User tanpa izin (.restart)',
      titleEn: 'Unauthorized user (.restart)',
      category: 'auth',
      request: { ...base, rawInput: '.restart', role: 'user', senderId: 'u6', messageId: 'suite-unauth-1' },
      expectedOutcome: 'unauthorized',
      expectResponseValid: true,
    },
    {
      id: 'tc-admin-ok',
      titleId: 'Command admin (.kick)',
      titleEn: 'Admin command (.kick)',
      category: 'auth',
      request: { ...base, rawInput: '.kick 628123456789', role: 'admin', senderId: 'a1', messageId: 'suite-admin-1' },
      expectedOutcome: 'ok',
      expectResponseValid: true,
    },
    {
      id: 'tc-owner-ok',
      titleId: 'Command owner (.mode self)',
      titleEn: 'Owner command (.mode self)',
      category: 'auth',
      request: { ...base, rawInput: '.mode self', role: 'owner', senderId: 'o1', messageId: 'suite-owner-1' },
      expectedOutcome: 'ok',
      expectResponseValid: true,
    },
    {
      id: 'tc-dangerous',
      titleId: 'Blokir command berbahaya (.eval)',
      titleEn: 'Block dangerous command (.eval)',
      category: 'auth',
      request: { ...base, rawInput: '.eval process.exit()', role: 'owner', senderId: 'o2', messageId: 'suite-eval-1' },
      expectedOutcome: 'dangerous_blocked',
      expectResponseValid: true,
    },
    {
      id: 'tc-plugin-media',
      titleId: 'Command plugin media (.sticker)',
      titleEn: 'Plugin media command (.sticker)',
      category: 'plugin',
      request: {
        ...base,
        rawInput: '.sticker',
        role: 'user',
        senderId: 'u7',
        messageId: 'suite-plugin-1',
        simulateMedia: 'sticker',
      },
      expectedOutcome: 'ok',
      expectResponseValid: true,
    },
    {
      id: 'tc-timeout',
      titleId: 'Simulasi handler timeout',
      titleEn: 'Simulated handler timeout',
      category: 'resilience',
      request: {
        ...base,
        rawInput: '.gemini halo',
        role: 'user',
        senderId: 'u8',
        messageId: 'suite-timeout-1',
        simulateTimeout: true,
      },
      expectedOutcome: 'timeout',
      expectResponseValid: true,
    },
    {
      id: 'tc-handler-error',
      titleId: 'Simulasi handler error',
      titleEn: 'Simulated handler error',
      category: 'resilience',
      request: {
        ...base,
        rawInput: '.gemini halo',
        role: 'user',
        senderId: 'u9',
        messageId: 'suite-err-1',
        simulateHandlerError: true,
      },
      expectedOutcome: 'handler_error',
      expectResponseValid: true,
    },
    {
      id: 'tc-offline',
      titleId: 'Respons saat bot offline',
      titleEn: 'Response while bot offline',
      category: 'response',
      request: {
        ...base,
        botOnline: false,
        rawInput: '.ping',
        role: 'user',
        senderId: 'u10',
        messageId: 'suite-offline-1',
      },
      expectedOutcome: 'bot_offline',
      expectResponseValid: true,
    },
    {
      id: 'tc-disconnected',
      titleId: 'Respons saat koneksi terputus',
      titleEn: 'Response while disconnected',
      category: 'response',
      request: {
        ...base,
        waConnected: false,
        rawInput: '.ping',
        role: 'user',
        senderId: 'u11',
        messageId: 'suite-disc-1',
      },
      expectedOutcome: 'disconnected',
      expectResponseValid: true,
    },
  ];
}

export async function runStandardTestSuite(
  pluginStates?: Record<string, boolean>,
  sourceLabel: TestSourceLabel = 'MOCK TEST'
): Promise<TestCaseRunResult[]> {
  const runtime = new MockCommandRuntime();
  const defs = buildStandardTestSuite(pluginStates);
  const results: TestCaseRunResult[] = [];

  for (const tc of defs) {
    const execution = await runtime.execute(tc.request, sourceLabel);
    const passed =
      execution.outcome === tc.expectedOutcome &&
      (!tc.expectResponseValid || execution.validation.isValid);
    results.push({
      id: tc.id,
      titleId: tc.titleId,
      titleEn: tc.titleEn,
      category: tc.category,
      expectedOutcome: tc.expectedOutcome,
      actualOutcome: execution.outcome,
      passed,
      sourceLabel,
      latencyMs: execution.timings.handlerLatencyMs,
      endToEndMs: execution.timings.endToEndLatencyMs,
      errorMessage: execution.errorMessage,
      execution,
    });
  }

  // Add duplicate message check using the same runtime
  const dupId = 'suite-dup-1';
  await runtime.execute(
    { rawInput: '.ping', role: 'user', senderId: 'u-dup', messageId: dupId, botOnline: true, waConnected: true },
    sourceLabel
  );
  const dupExec = await runtime.execute(
    { rawInput: '.ping', role: 'user', senderId: 'u-dup', messageId: dupId, botOnline: true, waConnected: true },
    sourceLabel
  );
  results.push({
    id: 'tc-duplicate',
    titleId: 'Pesan duplikat (messageId sama)',
    titleEn: 'Duplicate message (same messageId)',
    category: 'resilience',
    expectedOutcome: 'duplicate_ignored',
    actualOutcome: dupExec.outcome,
    passed: dupExec.outcome === 'duplicate_ignored' && dupExec.validation.isValid,
    sourceLabel,
    latencyMs: dupExec.timings.handlerLatencyMs,
    endToEndMs: dupExec.timings.endToEndLatencyMs,
    errorMessage: dupExec.errorMessage,
    execution: dupExec,
  });

  // Add concurrent burst test (5 parallel commands)
  const concurrentExecs = await Promise.all(
    Array.from({ length: 5 }, (_, idx) =>
      runtime.execute(
        {
          rawInput: '.ping',
          role: 'user',
          senderId: `u-conc-${idx}`,
          messageId: `suite-conc-${idx}`,
          botOnline: true,
          waConnected: true,
        },
        sourceLabel,
        { syntheticDelayMs: 3 }
      )
    )
  );
  const allConcOk = concurrentExecs.every((e) => e.ok && e.validation.isValid);
  const maxConc = concurrentExecs.reduce((a, b) => (a.timings.endToEndLatencyMs > b.timings.endToEndLatencyMs ? a : b));
  results.push({
    id: 'tc-concurrent',
    titleId: 'Pesan bersamaan (5 paralel)',
    titleEn: 'Concurrent messages (5 parallel)',
    category: 'resilience',
    expectedOutcome: 'ok',
    actualOutcome: allConcOk ? 'ok' : maxConc.outcome,
    passed: allConcOk,
    sourceLabel,
    latencyMs: maxConc.timings.handlerLatencyMs,
    endToEndMs: maxConc.timings.endToEndLatencyMs,
    errorMessage: allConcOk ? null : 'One or more concurrent commands failed.',
    execution: maxConc,
  });

  return results;
}

export const BACKEND_CONTRACT_AUDIT: BackendContractAuditItem[] = [
  {
    capability: 'Connection status & health',
    capabilityId: 'Status koneksi & health',
    method: 'GET',
    path: '/api/v1/health, /api/v1/bot/status',
    upstreamStatus: 'not_implemented',
    contractStatus: 'contract_only',
    notesId: 'Ada di BACKEND_API_CONTRACT.md, belum tersedia di upstream itsmecuya/cuyara.',
    notesEn: 'Defined in BACKEND_API_CONTRACT.md; not yet implemented in upstream itsmecuya/cuyara.',
  },
  {
    capability: 'WhatsApp QR / pairing',
    capabilityId: 'QR / pairing WhatsApp',
    method: 'GET / POST',
    path: '/api/v1/whatsapp/status, /qr, /reconnect',
    upstreamStatus: 'not_implemented',
    contractStatus: 'contract_only',
    notesId: 'Upstream memakai readline terminal; perlu adapter HTTP ephemeral (no-store).',
    notesEn: 'Upstream uses terminal readline; requires ephemeral no-store HTTP adapter.',
  },
  {
    capability: 'Bot lifecycle start/stop/restart',
    capabilityId: 'Start / stop / restart bot',
    method: 'POST',
    path: '/api/v1/bot/{start|stop|restart}',
    upstreamStatus: 'not_implemented',
    contractStatus: 'contract_only',
    notesId: 'Memerlukan worker supervisor (PM2/systemd/child process) di adapter backend.',
    notesEn: 'Requires a process supervisor adapter alongside the Node.js bot.',
  },
  {
    capability: 'Plugin management',
    capabilityId: 'Manajemen plugin',
    method: 'GET / POST',
    path: '/api/v1/plugins, /{id}/{enable|disable}',
    upstreamStatus: 'not_implemented',
    contractStatus: 'contract_only',
    notesId: 'Perlu diekspos dari pluginStore Maps di src/lib/core/plugins.js.',
    notesEn: 'Must be exposed from pluginStore Maps in src/lib/core/plugins.js.',
  },
  {
    capability: 'Logs & Metrics',
    capabilityId: 'Log & Metrik',
    method: 'GET',
    path: '/api/v1/logs, /api/v1/metrics',
    upstreamStatus: 'not_implemented',
    contractStatus: 'contract_only',
    notesId: 'Perlu penyensoran token/kode pairing sebelum dikirim keluar.',
    notesEn: 'Requires token and pairing-code redaction before leaving the server.',
  },
  {
    capability: 'Realtime events',
    capabilityId: 'Event realtime WebSocket',
    method: 'WS',
    path: '/api/v1/events',
    upstreamStatus: 'not_implemented',
    contractStatus: 'contract_only',
    notesId: 'Tidak ada WebSocket server di upstream itsmecuya/cuyara.',
    notesEn: 'No WebSocket management server exists in upstream itsmecuya/cuyara.',
  },
  {
    capability: 'Command execution',
    capabilityId: 'Eksekusi command',
    method: 'POST',
    path: '/api/v1/commands/execute',
    upstreamStatus: 'not_implemented',
    contractStatus: 'proposed_missing',
    notesId: 'Belum ada di kontrak v1 maupun upstream; didokumentasikan sebagai proposal adapter.',
    notesEn: 'Missing from both v1 contract and upstream; documented as a proposed adapter endpoint.',
  },
  {
    capability: 'Message delivery status',
    capabilityId: 'Status pengiriman pesan WA',
    method: 'GET',
    path: '/api/v1/messages/{messageId}/status',
    upstreamStatus: 'not_implemented',
    contractStatus: 'proposed_missing',
    notesId: 'Belum ada ack WhatsApp nyata; diperlukan agar delivery terkonfirmasi tidak disimulasikan.',
    notesEn: 'Required to return authentic WhatsApp delivery acks instead of simulated confirmation.',
  },
];
