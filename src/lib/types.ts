export type NavTab = 'dashboard' | 'control' | 'plugins' | 'activity' | 'testcenter' | 'settings' | 'whatsapp';

export type ConnectionState = 'connected' | 'disconnected' | 'connecting' | 'error' | 'demo_mode';

export type BotProcessState = 'running' | 'stopped' | 'starting' | 'stopping' | 'restarting' | 'error' | 'unknown';

export type WhatsAppLinkState = 'linked' | 'unlinked' | 'pairing_required' | 'reconnecting' | 'not_available' | 'error';

export type LogLevel = 'info' | 'warn' | 'error';

export type ThemeMode = 'system' | 'light' | 'dark';

export type AppLanguage = 'id' | 'en';

export type DataMode = 'demo' | 'remote';

export interface BotStatus {
  name: string;
  version: string | null;
  processState: BotProcessState;
  whatsappState: WhatsAppLinkState;
  phoneNumber: string | null;
  uptimeSeconds: number | null;
  mode: string | null;
  prefix: string | null;
  nodeVersion: string | null;
  lastSyncedAt: string | null;
  isSimulated: boolean;
}

export interface WhatsAppPairingInfo {
  state: WhatsAppLinkState;
  qrPayload: string | null;
  pairingCode: string | null;
  expiresInSeconds: number | null;
  phoneNumber: string | null;
  lastConnectedAt: string | null;
  endpointAvailable: boolean;
  message: string;
}

export interface PluginCategorySummary {
  id: string;
  label: string;
  repoFileCount: number;
}

export interface PluginItem {
  id: string;
  name: string;
  category: string;
  description: string;
  descriptionEn: string;
  usage: string;
  aliases: string[];
  isOwner: boolean;
  isPremium: boolean;
  isGroup: boolean;
  isEnabled: boolean;
  cooldownSeconds: number;
  sourcePath: string;
  isSimulated: boolean;
}

export interface LogEntry {
  id: string;
  level: LogLevel;
  source: string;
  message: string;
  timestamp: string;
}

export interface RuntimeMetrics {
  incomingMessages: number | null;
  outgoingMessages: number | null;
  activePlugins: number | null;
  totalPlugins: number | null;
  cpuPercent: number | null;
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  lastSyncedAt: string | null;
  isSimulated: boolean;
}

export interface ActionResult {
  success: boolean;
  message: string;
  isSimulated: boolean;
}

export interface AndroidFileEntry {
  path: string;
  size: number;
  category: 'gradle' | 'kotlin' | 'xml' | 'docs' | 'test';
}
