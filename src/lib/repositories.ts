import { DEMO_PLUGINS, INITIAL_DEMO_LOGS } from './cuyaraCatalog';
import { redactSensitiveLog } from './cuyaraLogic';
import type {
  ActionResult,
  BotProcessState,
  BotStatus,
  LogEntry,
  PluginItem,
  RuntimeMetrics,
  WhatsAppLinkState,
  WhatsAppPairingInfo,
} from './types';

export interface CuyaraRepositoryBundle {
  checkHealth(): Promise<{ ok: boolean; service?: string; version?: string; error?: string }>;
  getBotStatus(): Promise<BotStatus>;
  startBot(): Promise<ActionResult>;
  stopBot(): Promise<ActionResult>;
  restartBot(): Promise<ActionResult>;
  getWhatsAppStatus(): Promise<WhatsAppPairingInfo>;
  fetchWhatsAppQr(): Promise<WhatsAppPairingInfo>;
  reconnectWhatsApp(): Promise<ActionResult>;
  getPlugins(): Promise<PluginItem[]>;
  setPluginEnabled(id: string, enabled: boolean): Promise<ActionResult>;
  getLogs(): Promise<LogEntry[]>;
  getMetrics(): Promise<RuntimeMetrics>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class MockCuyaraRepository implements CuyaraRepositoryBundle {
  private processState: BotProcessState = 'running';
  private whatsappState: WhatsAppLinkState = 'linked';
  private uptimeSeconds = 18420;
  private plugins: PluginItem[] = DEMO_PLUGINS.map((p) => ({ ...p }));
  private logs: LogEntry[] = INITIAL_DEMO_LOGS.map((l) => ({ ...l }));

  private pushLog(level: LogEntry['level'], source: string, message: string) {
    this.logs = [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        level,
        source,
        message: redactSensitiveLog(message),
        timestamp: new Date().toISOString(),
      },
      ...this.logs,
    ].slice(0, 100);
  }

  async checkHealth() {
    await wait(200);
    return { ok: true, service: 'demo-simulator', version: '3.5-demo' };
  }

  async getBotStatus(): Promise<BotStatus> {
    await wait(160);
    return {
      name: 'CUYARA Automation',
      version: '3.5 (Demo)',
      processState: this.processState,
      whatsappState: this.whatsappState,
      phoneNumber: null,
      uptimeSeconds: this.processState === 'running' ? this.uptimeSeconds : 0,
      mode: 'self',
      prefix: '.',
      nodeVersion: '>=22.0.0',
      lastSyncedAt: new Date().toISOString(),
      isSimulated: true,
    };
  }

  async startBot(): Promise<ActionResult> {
    await wait(450);
    this.processState = 'running';
    this.whatsappState = 'linked';
    this.pushLog('info', 'lifecycle', '[DEMO] Simulasi Start Bot selesai (tidak mengubah server nyata).');
    return { success: true, message: 'Start simulated in Demo Mode.', isSimulated: true };
  }

  async stopBot(): Promise<ActionResult> {
    await wait(420);
    this.processState = 'stopped';
    this.whatsappState = 'unlinked';
    this.pushLog('warn', 'lifecycle', '[DEMO] Simulasi Stop Bot selesai (tidak mengubah server nyata).');
    return { success: true, message: 'Stop simulated in Demo Mode.', isSimulated: true };
  }

  async restartBot(): Promise<ActionResult> {
    await wait(550);
    this.processState = 'running';
    this.whatsappState = 'linked';
    this.uptimeSeconds = 1;
    this.pushLog('info', 'lifecycle', '[DEMO] Simulasi Restart Bot selesai (tidak mengubah server nyata).');
    return { success: true, message: 'Restart simulated in Demo Mode.', isSimulated: true };
  }

  async getWhatsAppStatus(): Promise<WhatsAppPairingInfo> {
    await wait(160);
    return {
      state: this.whatsappState,
      qrPayload: null,
      pairingCode: null,
      expiresInSeconds: null,
      phoneNumber: null,
      lastConnectedAt: null,
      endpointAvailable: false,
      message: 'Demo Mode simulation. Upstream itsmecuya/cuyara requires a REST adapter for live QR/pairing delivery.',
    };
  }

  async fetchWhatsAppQr(): Promise<WhatsAppPairingInfo> {
    await wait(260);
    return {
      state: 'pairing_required',
      qrPayload: 'DEMO-MODE-NOT-A-REAL-WHATSAPP-QR',
      pairingCode: 'DEMO-0000',
      expiresInSeconds: 60,
      phoneNumber: null,
      lastConnectedAt: null,
      endpointAvailable: false,
      message: 'Ephemeral Demo Mode preview only. Never saved permanently.',
    };
  }

  async reconnectWhatsApp(): Promise<ActionResult> {
    await wait(400);
    this.whatsappState = 'linked';
    this.pushLog('info', 'whatsapp', '[DEMO] Simulasi Reconnect WhatsApp selesai.');
    return { success: true, message: 'Reconnect simulated in Demo Mode.', isSimulated: true };
  }

  async getPlugins(): Promise<PluginItem[]> {
    await wait(140);
    return this.plugins.map((p) => ({ ...p }));
  }

  async setPluginEnabled(id: string, enabled: boolean): Promise<ActionResult> {
    await wait(140);
    const idx = this.plugins.findIndex((p) => p.id === id);
    if (idx === -1) return { success: false, message: 'Plugin not found.', isSimulated: true };
    this.plugins[idx] = { ...this.plugins[idx], isEnabled: enabled };
    this.pushLog(
      enabled ? 'info' : 'warn',
      'plugins',
      `[DEMO] Plugin '${this.plugins[idx].name}' ${enabled ? 'diaktifkan' : 'dinonaktifkan'} secara lokal.`
    );
    return {
      success: true,
      message: `Local Demo Mode change applied to '${this.plugins[idx].name}'.`,
      isSimulated: true,
    };
  }

  async getLogs(): Promise<LogEntry[]> {
    await wait(100);
    return this.logs.map((l) => ({ ...l }));
  }

  async getMetrics(): Promise<RuntimeMetrics> {
    await wait(140);
    const enabledCount = this.plugins.filter((p) => p.isEnabled).length;
    return {
      incomingMessages: this.processState === 'running' ? 1428 : 0,
      outgoingMessages: this.processState === 'running' ? 1319 : 0,
      activePlugins: enabledCount,
      totalPlugins: this.plugins.length,
      cpuPercent: this.processState === 'running' ? 14.2 : 0.4,
      ramUsedMb: this.processState === 'running' ? 318 : 42,
      ramTotalMb: 1024,
      lastSyncedAt: new Date().toISOString(),
      isSimulated: true,
    };
  }
}

export class RemoteCuyaraRepository implements CuyaraRepositoryBundle {
  constructor(
    private getBaseUrl: () => string,
    private getToken: () => string,
    private getAllowDevLoopback: () => boolean
  ) {}

  private async proxyRequest<T>(
    method: 'GET' | 'POST',
    endpointPath: string
  ): Promise<T> {
    const res = await fetch('/api/proxy/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: this.getBaseUrl(),
        token: this.getToken(),
        allowLoopback: this.getAllowDevLoopback(),
        method,
        path: endpointPath,
      }),
    });
    const data = await res.json().catch(() => ({ error: 'Invalid server response' }));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data as T;
  }

  async checkHealth() {
    try {
      const data = await this.proxyRequest<{ ok: boolean; service?: string; version?: string }>(
        'GET',
        '/api/v1/health'
      );
      return { ok: Boolean(data.ok), service: data.service, version: data.version };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Connection failed' };
    }
  }

  async getBotStatus(): Promise<BotStatus> {
    const data = await this.proxyRequest<BotStatus>('GET', '/api/v1/bot/status');
    return { ...data, isSimulated: false };
  }

  async startBot(): Promise<ActionResult> {
    return this.proxyRequest<ActionResult>('POST', '/api/v1/bot/start');
  }

  async stopBot(): Promise<ActionResult> {
    return this.proxyRequest<ActionResult>('POST', '/api/v1/bot/stop');
  }

  async restartBot(): Promise<ActionResult> {
    return this.proxyRequest<ActionResult>('POST', '/api/v1/bot/restart');
  }

  async getWhatsAppStatus(): Promise<WhatsAppPairingInfo> {
    return this.proxyRequest<WhatsAppPairingInfo>('GET', '/api/v1/whatsapp/status');
  }

  async fetchWhatsAppQr(): Promise<WhatsAppPairingInfo> {
    return this.proxyRequest<WhatsAppPairingInfo>('GET', '/api/v1/whatsapp/qr');
  }

  async reconnectWhatsApp(): Promise<ActionResult> {
    return this.proxyRequest<ActionResult>('POST', '/api/v1/whatsapp/reconnect');
  }

  async getPlugins(): Promise<PluginItem[]> {
    const list = await this.proxyRequest<PluginItem[]>('GET', '/api/v1/plugins');
    return list.map((p) => ({ ...p, isSimulated: false }));
  }

  async setPluginEnabled(id: string, enabled: boolean): Promise<ActionResult> {
    const action = enabled ? 'enable' : 'disable';
    return this.proxyRequest<ActionResult>('POST', `/api/v1/plugins/${encodeURIComponent(id)}/${action}`);
  }

  async getLogs(): Promise<LogEntry[]> {
    const list = await this.proxyRequest<LogEntry[]>('GET', '/api/v1/logs?limit=100');
    return list.map((l) => ({ ...l, message: redactSensitiveLog(l.message) }));
  }

  async getMetrics(): Promise<RuntimeMetrics> {
    const m = await this.proxyRequest<RuntimeMetrics>('GET', '/api/v1/metrics');
    return { ...m, isSimulated: false };
  }
}
