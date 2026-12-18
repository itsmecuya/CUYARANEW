export type TestSourceLabel = 'REAL BACKEND TEST' | 'MOCK TEST' | 'DEMO SIMULATION';

export type UserRole = 'owner' | 'admin' | 'user';

export type PairingStage =
  | 'unlinked'
  | 'requesting_qr'
  | 'qr_displayed'
  | 'awaiting_scan'
  | 'pairing_code'
  | 'paired'
  | 'pairing_failed'
  | 'qr_expired'
  | 'disconnected'
  | 'reconnecting'
  | 'session_invalid';

export interface PairingStepRecord {
  id: string;
  stage: PairingStage;
  labelId: string;
  labelEn: string;
  detail: string;
  timestamp: string;
  sourceLabel: TestSourceLabel;
  passed: boolean;
  /** Always null in persisted history; never stored permanently */
  ephemeralCleared: boolean;
}

export interface PairingSimState {
  stage: PairingStage;
  /** Held strictly in volatile UI state and wiped on exit/disconnect/expiry/invalid */
  ephemeralQrPlaceholder: string | null;
  ephemeralPairingCode: string | null;
  expiresInSeconds: number | null;
  lastError: string | null;
  sourceLabel: TestSourceLabel;
}

export type CommandOutcome =
  | 'ok'
  | 'unknown_command'
  | 'bad_prefix'
  | 'empty_args'
  | 'invalid_args'
  | 'unauthorized'
  | 'dangerous_blocked'
  | 'rate_limited'
  | 'duplicate_ignored'
  | 'plugin_disabled'
  | 'bot_offline'
  | 'disconnected'
  | 'timeout'
  | 'handler_error';

export type MediaKind = 'none' | 'image' | 'sticker' | 'document';

export interface CommandExecutionRequest {
  rawInput: string;
  role: UserRole;
  senderId: string;
  messageId?: string;
  prefix?: string;
  botOnline?: boolean;
  waConnected?: boolean;
  pluginStates?: Record<string, boolean>;
  simulateTimeout?: boolean;
  simulateHandlerError?: boolean;
  simulateMedia?: MediaKind;
  rateLimitBypassForLoadTest?: boolean;
}

export interface TimingBreakdown {
  messageReceivedAt: number;
  handlerStartedAt: number;
  handlerCompletedAt: number;
  responseSentAt: number;
  handlerLatencyMs: number;
  endToEndLatencyMs: number;
}

export interface ResponseValidationCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ResponseValidationReport {
  isValid: boolean;
  hasText: boolean;
  whatsappFormatBalanced: boolean;
  mediaStatus: 'none' | 'simulated_metadata_only' | 'invalid';
  checks: ResponseValidationCheck[];
  /** Explicit 3-stage delivery separation — never conflate simulation with WA ack */
  responseGenerated: boolean;
  responseGeneratedAt: string | null;
  sentToBackend: boolean;
  sentToBackendAt: string | null;
  whatsappDeliveryConfirmed: boolean;
  whatsappDeliveryConfirmedAt: string | null;
}

export interface CommandExecutionResult {
  id: string;
  messageId: string;
  inputRedacted: string;
  parsedCommand: string | null;
  parsedArgs: string[];
  role: UserRole;
  outcome: CommandOutcome;
  ok: boolean;
  responseText: string;
  mediaPayload: { kind: MediaKind; mimeType: string; caption: string; simulated: boolean } | null;
  errorMessage: string | null;
  sourceLabel: TestSourceLabel;
  timings: TimingBreakdown;
  validation: ResponseValidationReport;
  timestamp: string;
}

export interface TestCaseDefinition {
  id: string;
  titleId: string;
  titleEn: string;
  category: 'command' | 'auth' | 'plugin' | 'resilience' | 'response';
  request: CommandExecutionRequest;
  expectedOutcome: CommandOutcome;
  expectResponseValid: boolean;
}

export interface TestCaseRunResult {
  id: string;
  titleId: string;
  titleEn: string;
  category: TestCaseDefinition['category'];
  expectedOutcome: CommandOutcome;
  actualOutcome: CommandOutcome;
  passed: boolean;
  sourceLabel: TestSourceLabel;
  latencyMs: number;
  endToEndMs: number;
  errorMessage: string | null;
  execution: CommandExecutionResult;
}

export interface PercentileStats {
  count: number;
  min: number;
  max: number;
  avg: number;
  p50: number;
  p95: number;
  p99: number;
}

export interface LoadTestTierResult {
  concurrency: 1 | 5 | 10 | 25 | 50;
  totalCommands: number;
  succeeded: number;
  failed: number;
  timeoutCount: number;
  durationMs: number;
  throughputRps: number;
  successRatePercent: number;
  errorRatePercent: number;
  handlerLatency: PercentileStats;
  endToEndLatency: PercentileStats;
  sourceLabel: 'MOCK TEST';
  executedAt: string;
}

export type EndpointStatus =
  | 'contract_only'
  | 'proposed_missing'
  | 'preview_mock_only';

export interface BackendContractAuditItem {
  capability: string;
  capabilityId: string;
  method: string;
  path: string;
  upstreamStatus: 'not_implemented';
  contractStatus: EndpointStatus;
  notesId: string;
  notesEn: string;
}

export interface TestHistoryEntry {
  id: string;
  kind: 'pairing' | 'command' | 'suite' | 'load';
  summary: string;
  sourceLabel: TestSourceLabel;
  passed: number;
  failed: number;
  p95Ms: number | null;
  timestamp: string;
}

export interface ErrorInspectorEntry {
  id: string;
  source: string;
  outcome: string;
  message: string;
  sourceLabel: TestSourceLabel;
  timestamp: string;
}
