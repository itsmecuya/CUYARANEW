import { ArrowUpRight, RefreshCw, Smartphone, Power } from 'lucide-react';
import { CUYARA_REPO_META } from '../lib/cuyaraCatalog';
import { formatUptime } from '../lib/cuyaraLogic';
import { getStrings } from '../lib/i18n';
import type {
  AppLanguage,
  BotStatus,
  ConnectionState,
  LogEntry,
  NavTab,
  RuntimeMetrics,
} from '../lib/types';

interface DashboardViewProps {
  language: AppLanguage;
  connectionState: ConnectionState;
  botStatus: BotStatus;
  metrics: RuntimeMetrics;
  logs: LogEntry[];
  isLoading: boolean;
  errorMessage: string | null;
  onRefresh: () => void;
  onNavigate: (tab: NavTab) => void;
}

function formatSyncTime(iso: string | null, lang: AppLanguage): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(lang === 'id' ? 'id-ID' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function connectionTone(state: ConnectionState): string {
  switch (state) {
    case 'connected':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'error':
      return 'text-rose-700 dark:text-rose-400';
    case 'connecting':
      return 'text-amber-700 dark:text-amber-400';
    case 'demo_mode':
      return 'text-[#0369A1] dark:text-sky-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function DashboardView({
  language,
  connectionState,
  botStatus,
  metrics,
  logs,
  isLoading,
  errorMessage,
  onRefresh,
  onNavigate,
}: DashboardViewProps) {
  const t = getStrings(language);
  const ramPercent =
    metrics.ramUsedMb !== null && metrics.ramTotalMb && metrics.ramTotalMb > 0
      ? Math.min(100, Math.round((metrics.ramUsedMb / metrics.ramTotalMb) * 100))
      : null;

  return (
    <div className="animate-panel-enter space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            {t.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {botStatus.name}
            <span aria-hidden="true"> · </span>
            <span className={`font-medium ${connectionTone(connectionState)}`}>
              {t.status[connectionState]}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">
              {t.common.lastSynced} {formatSyncTime(metrics.lastSyncedAt ?? botStatus.lastSyncedAt, language)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{t.common.refresh}</span>
        </button>
      </div>

      {connectionState === 'demo_mode' && (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-sm text-sky-950 dark:border-sky-900/70 dark:bg-sky-950/35 dark:text-sky-100">
          <span className="font-semibold">{t.common.demoNoticeTitle}.</span>{' '}
          <span className="text-sky-900/90 dark:text-sky-200/90">{t.common.demoNoticeBody}</span>
        </div>
      )}

      {errorMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-100">
          <span className="font-semibold">{t.common.remoteErrorTitle}:</span> {errorMessage}
        </div>
      )}

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.botStatus}
          </p>
          <p className="mt-2 font-display text-2xl font-bold capitalize text-slate-900 dark:text-slate-50">
            {isLoading ? '—' : botStatus.processState}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.dashboard.uptime}: {formatUptime(botStatus.uptimeSeconds, language)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.waStatus}
          </p>
          <p className="mt-2 font-display text-2xl font-bold capitalize text-slate-900 dark:text-slate-50">
            {isLoading ? '—' : botStatus.whatsappState.replace('_', ' ')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.dashboard.botNumber}: {botStatus.phoneNumber ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.incoming}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {isLoading ? '—' : metrics.incomingMessages !== null ? metrics.incomingMessages.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.dashboard.outgoing}: {metrics.outgoingMessages !== null ? metrics.outgoingMessages.toLocaleString() : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.activePlugins}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {isLoading ? '—' : metrics.activePlugins !== null ? `${metrics.activePlugins} / ${metrics.totalPlugins ?? '—'}` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {CUYARA_REPO_META.totalRepoPluginFiles.toLocaleString()} {language === 'id' ? 'file repo' : 'repo files'} · {CUYARA_REPO_META.totalRepoCategories} {language === 'id' ? 'kategori' : 'categories'}
          </p>
        </div>
      </section>

      {/* Main Split: Resources & Quick Actions + Repo Audit */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.dashboard.cpuUsage} &amp; {t.dashboard.ramUsage}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.isSimulated ? 'Demo Mode' : 'Live'}
              </span>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{t.dashboard.cpuUsage}</span>
                  <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {metrics.cpuPercent !== null ? `${metrics.cpuPercent.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-[#0284C7] transition-all duration-300"
                    style={{ width: `${metrics.cpuPercent !== null ? Math.min(100, metrics.cpuPercent) : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{t.dashboard.ramUsage}</span>
                  <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {metrics.ramUsedMb !== null && metrics.ramTotalMb !== null
                      ? `${Math.round(metrics.ramUsedMb)} / ${Math.round(metrics.ramTotalMb)} MB`
                      : '—'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${ramPercent ?? 0}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onNavigate('control')}
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075985]"
              >
                <Power className="h-4 w-4" />
                <span>{t.dashboard.openControl}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('whatsapp')}
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Smartphone className="h-4 w-4" />
                <span>{t.dashboard.openWhatsapp}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('testcenter')}
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>{t.nav.testcenter}</span>
              </button>
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.dashboard.recentActivity}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#0369A1] hover:underline dark:text-sky-400"
              >
                <span>{t.dashboard.viewAllLogs}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.activity.emptyTitle}
                </p>
              ) : (
                logs.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="px-5 py-3.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className={
                          entry.level === 'error'
                            ? 'font-semibold text-rose-700 dark:text-rose-400'
                            : entry.level === 'warn'
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : 'font-semibold text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {entry.level.toUpperCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.source}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatSyncTime(entry.timestamp, language)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                      {entry.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Verified Repository Architecture Summary */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.dashboard.repoAudit}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            github.com/itsmecuya/cuyara · {CUYARA_REPO_META.creatorName} ({CUYARA_REPO_META.creatorHandle})
          </p>

          <dl className="mt-5 divide-y divide-slate-100 text-sm dark:divide-slate-800">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Entry Point</dt>
              <dd className="font-mono text-slate-900 dark:text-slate-100">{CUYARA_REPO_META.entryPoint}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Node.js</dt>
              <dd className="font-mono text-slate-900 dark:text-slate-100">{CUYARA_REPO_META.nodeRequirement}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">WhatsApp Library</dt>
              <dd className="text-right font-mono text-xs text-slate-900 dark:text-slate-100">
                @rexxhayanasi/elaina-baileys
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Bot Version</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                v{CUYARA_REPO_META.botConfigVersion}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Plugins Found</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {CUYARA_REPO_META.totalRepoPluginFiles} files · {CUYARA_REPO_META.totalRepoCategories} dirs
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Database</dt>
              <dd className="text-right text-slate-900 dark:text-slate-100">JSON store (5s flush)</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Management API</dt>
              <dd className="font-medium text-amber-700 dark:text-amber-400">
                {t.common.notAvailable}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="mt-5 w-full min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t.settings.androidTitle}
          </button>
        </aside>
      </section>
    </div>
  );
}
