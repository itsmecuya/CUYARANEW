import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  FlaskConical,
  LayoutDashboard,
  Moon,
  Power,
  Puzzle,
  Settings,
  Sun,
} from 'lucide-react';
import { ActivityLogsView } from './components/ActivityLogsView';
import { BotControlView } from './components/BotControlView';
import { DashboardView } from './components/DashboardView';
import { PluginManagerView } from './components/PluginManagerView';
import { SettingsView } from './components/SettingsView';
import { TestCenterView } from './components/TestCenterView';
import { BrandMark } from './components/ui/BrandMark';
import { WhatsAppConnectionView } from './components/WhatsAppConnectionView';
import { getStrings } from './lib/i18n';
import { MockCuyaraRepository, RemoteCuyaraRepository } from './lib/repositories';
import type {
  AppLanguage,
  BotStatus,
  ConnectionState,
  DataMode,
  LogEntry,
  NavTab,
  PluginItem,
  RuntimeMetrics,
  ThemeMode,
  WhatsAppPairingInfo,
} from './lib/types';

const PREFS_STORAGE_KEY = 'cuyara_manager_prefs_v1';

interface SavedPrefs {
  themeMode: ThemeMode;
  language: AppLanguage;
  autoRefresh: boolean;
  notificationsEnabled: boolean;
  serverUrl: string;
  allowDevLoopback: boolean;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        themeMode: 'system',
        language: 'id',
        autoRefresh: true,
        notificationsEnabled: true,
        serverUrl: '',
        allowDevLoopback: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      themeMode: parsed.themeMode === 'light' || parsed.themeMode === 'dark' ? parsed.themeMode : 'system',
      language: parsed.language === 'en' ? 'en' : 'id',
      autoRefresh: parsed.autoRefresh ?? true,
      notificationsEnabled: parsed.notificationsEnabled ?? true,
      serverUrl: typeof parsed.serverUrl === 'string' ? parsed.serverUrl : '',
      allowDevLoopback: Boolean(parsed.allowDevLoopback),
    };
  } catch {
    return {
      themeMode: 'system',
      language: 'id',
      autoRefresh: true,
      notificationsEnabled: true,
      serverUrl: '',
      allowDevLoopback: false,
    };
  }
}

export default function App() {
  const initialPrefs = useMemo(loadPrefs, []);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.themeMode);
  const [language, setLanguage] = useState<AppLanguage>(initialPrefs.language);
  const [autoRefresh, setAutoRefresh] = useState(initialPrefs.autoRefresh);
  const [notificationsEnabled, setNotificationsEnabled] = useState(initialPrefs.notificationsEnabled);

  const [dataMode, setDataMode] = useState<DataMode>('demo');
  const [connectionState, setConnectionState] = useState<ConnectionState>('demo_mode');
  const [serverUrl, setServerUrl] = useState(initialPrefs.serverUrl);
  const [allowDevLoopback, setAllowDevLoopback] = useState(initialPrefs.allowDevLoopback);

  // Security: API token kept strictly in memory ref, never written to localStorage
  const apiTokenRef = useRef<string>('');
  const [hasToken, setHasToken] = useState(false);

  const mockRepo = useMemo(() => new MockCuyaraRepository(), []);
  const remoteRepo = useMemo(
    () =>
      new RemoteCuyaraRepository(
        () => serverUrl,
        () => apiTokenRef.current,
        () => allowDevLoopback
      ),
    [serverUrl, allowDevLoopback]
  );

  const activeRepo = dataMode === 'remote' ? remoteRepo : mockRepo;

  const [botStatus, setBotStatus] = useState<BotStatus>({
    name: 'CUYARA Automation',
    version: '3.5 (Demo)',
    processState: 'unknown',
    whatsappState: 'not_available',
    phoneNumber: null,
    uptimeSeconds: null,
    mode: null,
    prefix: null,
    nodeVersion: null,
    lastSyncedAt: null,
    isSimulated: true,
  });

  const [metrics, setMetrics] = useState<RuntimeMetrics>({
    incomingMessages: null,
    outgoingMessages: null,
    activePlugins: null,
    totalPlugins: null,
    cpuPercent: null,
    ramUsedMb: null,
    ramTotalMb: null,
    lastSyncedAt: null,
    isSimulated: true,
  });

  const [whatsappInfo, setWhatsappInfo] = useState<WhatsAppPairingInfo>({
    state: 'not_available',
    qrPayload: null,
    pairingCode: null,
    expiresInSeconds: null,
    phoneNumber: null,
    lastConnectedAt: null,
    endpointAvailable: false,
    message: '',
  });

  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isActionRunning, setIsActionRunning] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [connectionFeedback, setConnectionFeedback] = useState<string | null>(null);

  const t = getStrings(language);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  // Persist non-secret preferences only
  useEffect(() => {
    try {
      const payload: SavedPrefs = {
        themeMode,
        language,
        autoRefresh,
        notificationsEnabled,
        serverUrl,
        allowDevLoopback,
      };
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [themeMode, language, autoRefresh, notificationsEnabled, serverUrl, allowDevLoopback]);

  // Apply Tailwind v4 .dark class on <html>
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const useDark = themeMode === 'dark' || (themeMode === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', useDark);
    };
    apply();
    if (themeMode === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [themeMode]);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [status, m, p, l, wa] = await Promise.all([
        activeRepo.getBotStatus(),
        activeRepo.getMetrics(),
        activeRepo.getPlugins(),
        activeRepo.getLogs(),
        activeRepo.getWhatsAppStatus(),
      ]);
      setBotStatus(status);
      setMetrics(m);
      setPlugins(p);
      setLogs(l);
      setWhatsappInfo((prev) => ({
        ...wa,
        qrPayload: prev.qrPayload,
        pairingCode: prev.pairingCode,
      }));
      setConnectionState(dataMode === 'demo' ? 'demo_mode' : 'connected');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to fetch data.');
      setConnectionState(dataMode === 'demo' ? 'demo_mode' : 'error');
    } finally {
      setIsLoading(false);
    }
  }, [activeRepo, dataMode]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleAction = async (action: 'start' | 'stop' | 'restart' | 'reconnect') => {
    setIsActionRunning(true);
    setErrorMessage(null);
    setStatusBanner(null);
    try {
      const res =
        action === 'start'
          ? await activeRepo.startBot()
          : action === 'stop'
          ? await activeRepo.stopBot()
          : action === 'restart'
          ? await activeRepo.restartBot()
          : await activeRepo.reconnectWhatsApp();

      if (res.success) {
        setStatusBanner(res.message);
      } else {
        setErrorMessage(res.message);
      }
      await refreshAll();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setIsActionRunning(false);
    }
  };

  const handleRefreshPairing = async () => {
    setIsActionRunning(true);
    setErrorMessage(null);
    try {
      const info = await activeRepo.fetchWhatsAppQr();
      setWhatsappInfo(info);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Pairing endpoint unavailable.');
    } finally {
      setIsActionRunning(false);
    }
  };

  const handleClearEphemeral = useCallback(() => {
    setWhatsappInfo((prev) => ({
      ...prev,
      qrPayload: null,
      pairingCode: null,
      expiresInSeconds: null,
    }));
  }, []);

  const handleTogglePlugin = async (id: string, nextEnabled: boolean) => {
    setErrorMessage(null);
    try {
      const res = await activeRepo.setPluginEnabled(id, nextEnabled);
      setStatusBanner(res.message);
      const [nextPlugins, nextMetrics, nextLogs] = await Promise.all([
        activeRepo.getPlugins(),
        activeRepo.getMetrics(),
        activeRepo.getLogs(),
      ]);
      setPlugins(nextPlugins);
      setMetrics(nextMetrics);
      setLogs(nextLogs);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to toggle plugin.');
    }
  };

  const handleClearLocalLogs = () => {
    setLogs([]);
    setStatusBanner(t.activity.clearLocalConfirm);
  };

  const handleSaveConnection = (url: string, token: string, allowLoopback: boolean) => {
    setServerUrl(url);
    setAllowDevLoopback(allowLoopback);
    if (token.trim()) {
      apiTokenRef.current = token.trim();
      setHasToken(true);
    }
    setConnectionFeedback(
      language === 'id'
        ? 'Pengaturan koneksi disimpan (token hanya di memori sesi).'
        : 'Connection settings saved (token held in session memory only).'
    );
  };

  const handleTestConnection = async (url: string, token: string, allowLoopback: boolean) => {
    setServerUrl(url);
    setAllowDevLoopback(allowLoopback);
    if (token.trim()) {
      apiTokenRef.current = token.trim();
      setHasToken(true);
    }
    setConnectionState('connecting');
    setConnectionFeedback(language === 'id' ? 'Menguji koneksi...' : 'Testing connection...');

    const probeRepo = new RemoteCuyaraRepository(
      () => url,
      () => apiTokenRef.current,
      () => allowLoopback
    );
    const res = await probeRepo.checkHealth();
    if (res.ok) {
      setDataMode('remote');
      setConnectionState('connected');
      setConnectionFeedback(
        language === 'id'
          ? `Terhubung ke ${res.service ?? 'server CUYARA'}.`
          : `Connected to ${res.service ?? 'CUYARA server'}.`
      );
    } else {
      setConnectionState('error');
      setConnectionFeedback(
        res.error ||
          (language === 'id'
            ? 'Gagal terhubung. Pastikan backend adapter /api/v1/health aktif.'
            : 'Connection failed. Verify your backend adapter serves /api/v1/health.')
      );
    }
  };

  const handleSwitchDemo = () => {
    setDataMode('demo');
    setConnectionState('demo_mode');
    setErrorMessage(null);
    setConnectionFeedback(
      language === 'id' ? 'Kembali ke Demo Mode (simulasi lokal).' : 'Switched to Demo Mode (local simulation).'
    );
  };

  const handleClearToken = () => {
    apiTokenRef.current = '';
    setHasToken(false);
    setConnectionFeedback(
      language === 'id' ? 'API token dihapus dari memori sesi.' : 'API token cleared from session memory.'
    );
  };

  const handleProbeRealPairing = useCallback(async (): Promise<{ ok: boolean; statusText: string }> => {
    if (dataMode !== 'remote' || !serverUrl.trim()) {
      return {
        ok: false,
        statusText:
          language === 'id'
            ? 'Server backend remote belum dikonfigurasi (upstream itsmecuya/cuyara belum memiliki API pairing).'
            : 'Remote backend is not configured (upstream itsmecuya/cuyara does not yet expose pairing API).',
      };
    }
    try {
      const info = await remoteRepo.getWhatsAppStatus();
      return {
        ok: true,
        statusText: `HTTP 200 · state=${info.state}`,
      };
    } catch (err) {
      return {
        ok: false,
        statusText: err instanceof Error ? err.message : 'Endpoint unavailable',
      };
    }
  }, [dataMode, language, remoteRepo, serverUrl]);

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'control', label: t.nav.control, icon: Power },
    { id: 'plugins', label: t.nav.plugins, icon: Puzzle },
    { id: 'activity', label: t.nav.activity, icon: Activity },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const desktopNavItems: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'control', label: t.nav.control, icon: Power },
    { id: 'plugins', label: t.nav.plugins, icon: Puzzle },
    { id: 'activity', label: t.nav.activity, icon: Activity },
    { id: 'testcenter', label: t.nav.testcenter, icon: FlaskConical },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const activeNavHighlight = activeTab === 'whatsapp' ? 'dashboard' : activeTab;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-100 dark:border-slate-800">
            <BrandMark size="md" />
            <span className="font-display text-base font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-slate-50">
              CUYARA
            </span>
          </div>

          <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNavHighlight === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-[42px] w-full items-center gap-3 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E0F2FE] text-[#0C4A6E] dark:bg-[#0C4A6E]/60 dark:text-sky-100'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-300">SURYA ALFARIZKY</p>
            <p>@ITSME.CUYA</p>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar (strict single-row, compact mobile height <= 56px) */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-[#0F172A]/95">
            <div className="flex items-center gap-2.5 lg:hidden">
              <BrandMark size="sm" />
              <span className="font-display text-sm font-bold whitespace-nowrap text-slate-900 dark:text-slate-50">
                CUYARA
              </span>
            </div>

            <div className="hidden items-center gap-2 text-sm text-slate-600 lg:flex dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {activeTab === 'whatsapp' ? t.nav.whatsapp : desktopNavItems.find((n) => n.id === activeTab)?.label}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  connectionState === 'connected'
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : connectionState === 'error'
                    ? 'font-medium text-rose-700 dark:text-rose-400'
                    : 'font-medium text-[#0369A1] dark:text-sky-400'
                }
              >
                {t.status[connectionState]}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t.nav.testcenter}
                onClick={() => setActiveTab('testcenter')}
                className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors lg:hidden ${
                  activeTab === 'testcenter'
                    ? 'border-[#0369A1] bg-[#E0F2FE] text-[#0C4A6E] dark:border-sky-500 dark:bg-[#0C4A6E]/50 dark:text-sky-100'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span className="hidden sm:inline">{t.nav.testcenter}</span>
              </button>
              <button
                type="button"
                aria-label="Toggle theme"
                onClick={() =>
                  setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))
                }
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {themeMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:py-8 lg:pb-10">
            {activeTab === 'dashboard' && (
              <DashboardView
                language={language}
                connectionState={connectionState}
                botStatus={botStatus}
                metrics={metrics}
                logs={logs}
                isLoading={isLoading}
                errorMessage={errorMessage}
                onRefresh={refreshAll}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'control' && (
              <BotControlView
                language={language}
                connectionState={connectionState}
                botStatus={botStatus}
                isActionRunning={isActionRunning}
                statusBanner={statusBanner}
                errorMessage={errorMessage}
                onAction={handleAction}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'whatsapp' && (
              <WhatsAppConnectionView
                language={language}
                connectionState={connectionState}
                whatsappInfo={whatsappInfo}
                isActionRunning={isActionRunning}
                onBack={setActiveTab}
                onRefreshPairing={handleRefreshPairing}
                onReconnect={() => handleAction('reconnect')}
                onClearEphemeral={handleClearEphemeral}
              />
            )}

            {activeTab === 'plugins' && (
              <PluginManagerView
                language={language}
                connectionState={connectionState}
                plugins={plugins}
                isLoading={isLoading}
                onRefresh={refreshAll}
                onTogglePlugin={handleTogglePlugin}
              />
            )}

            {activeTab === 'activity' && (
              <ActivityLogsView
                language={language}
                logs={logs}
                isLoading={isLoading}
                onRefresh={refreshAll}
                onClearLocal={handleClearLocalLogs}
              />
            )}

            {activeTab === 'testcenter' && (
              <TestCenterView
                language={language}
                dataMode={dataMode}
                plugins={plugins}
                onProbeRealPairing={handleProbeRealPairing}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                language={language}
                themeMode={themeMode}
                dataMode={dataMode}
                connectionState={connectionState}
                serverUrl={serverUrl}
                hasToken={hasToken}
                allowDevLoopback={allowDevLoopback}
                autoRefresh={autoRefresh}
                notificationsEnabled={notificationsEnabled}
                connectionFeedback={connectionFeedback}
                onSaveConnection={handleSaveConnection}
                onTestConnection={handleTestConnection}
                onClearToken={handleClearToken}
                onSwitchDemo={handleSwitchDemo}
                onThemeChange={setThemeMode}
                onLanguageChange={setLanguage}
                onAutoRefreshChange={setAutoRefresh}
                onNotificationsChange={setNotificationsEnabled}
              />
            )}
          </main>
        </div>
      </div>

      {/* Mobile Fixed 5-Item Bottom Navigation (64px + 56px header = 120px <= 15% of 844px) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-[#0F172A]/95"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNavHighlight === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'text-[#0369A1] dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
