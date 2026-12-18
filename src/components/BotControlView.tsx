import { useState } from 'react';
import { Play, RotateCw, Smartphone, Square, Wifi } from 'lucide-react';
import { canPerformLifecycleAction, formatUptime } from '../lib/cuyaraLogic';
import { getStrings } from '../lib/i18n';
import type { AppLanguage, BotStatus, ConnectionState, NavTab } from '../lib/types';
import { ConfirmDialog } from './ui/ConfirmDialog';

interface BotControlViewProps {
  language: AppLanguage;
  connectionState: ConnectionState;
  botStatus: BotStatus;
  isActionRunning: boolean;
  statusBanner: string | null;
  errorMessage: string | null;
  onAction: (action: 'start' | 'stop' | 'restart' | 'reconnect') => void;
  onNavigate: (tab: NavTab) => void;
}

export function BotControlView({
  language,
  connectionState,
  botStatus,
  isActionRunning,
  statusBanner,
  errorMessage,
  onAction,
  onNavigate,
}: BotControlViewProps) {
  const t = getStrings(language);
  const [confirmTarget, setConfirmTarget] = useState<'stop' | 'restart' | null>(null);

  const canStart = canPerformLifecycleAction(botStatus.processState, 'start').allowed && !isActionRunning;
  const canStop = canPerformLifecycleAction(botStatus.processState, 'stop').allowed && !isActionRunning;
  const canRestart = canPerformLifecycleAction(botStatus.processState, 'restart').allowed && !isActionRunning;

  return (
    <div className="animate-panel-enter space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
          {t.control.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.control.subtitle}
        </p>
      </div>

      {connectionState === 'demo_mode' && (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-sm text-sky-950 dark:border-sky-900/70 dark:bg-sky-950/35 dark:text-sky-100">
          {t.control.demoActionDisclaimer}
        </div>
      )}

      {statusBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-200">
          {statusBanner}
        </div>
      )}

      {errorMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-100">
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.dashboard.quickActions}
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canStart}
              onClick={() => onAction('start')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0369A1] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play className="h-4 w-4" />
              <span>{t.control.start}</span>
            </button>

            <button
              type="button"
              disabled={!canStop}
              onClick={() => setConfirmTarget('stop')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-rose-900/70 dark:bg-[#111A2E] dark:text-rose-300 dark:hover:bg-rose-950/30"
            >
              <Square className="h-4 w-4" />
              <span>{t.control.stop}</span>
            </button>

            <button
              type="button"
              disabled={!canRestart}
              onClick={() => setConfirmTarget('restart')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCw className={`h-4 w-4 ${isActionRunning ? 'animate-spin' : ''}`} />
              <span>{t.control.restart}</span>
            </button>

            <button
              type="button"
              disabled={isActionRunning}
              onClick={() => onAction('reconnect')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Wifi className="h-4 w-4" />
              <span>{t.control.reconnect}</span>
            </button>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('whatsapp')}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Smartphone className="h-4 w-4" />
              <span>{t.control.openPairing}</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.control.runtimeInfo}
          </h2>
          <dl className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">{t.control.processState}</dt>
              <dd className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                {botStatus.processState}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">{t.dashboard.waStatus}</dt>
              <dd className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                {botStatus.whatsappState.replace('_', ' ')}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">{t.dashboard.uptime}</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatUptime(botStatus.uptimeSeconds, language)}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Version</dt>
              <dd className="font-mono text-slate-900 dark:text-slate-100">
                {botStatus.version ?? '—'}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Mode / Prefix</dt>
              <dd className="font-mono text-slate-900 dark:text-slate-100">
                {botStatus.mode ?? '—'} · {botStatus.prefix ?? '—'}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Node.js</dt>
              <dd className="font-mono text-slate-900 dark:text-slate-100">
                {botStatus.nodeVersion ?? '—'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <ConfirmDialog
        open={confirmTarget === 'stop'}
        title={t.control.confirmStopTitle}
        description={t.control.confirmStopBody}
        confirmLabel={t.control.stop}
        cancelLabel={t.common.cancel}
        destructive
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          setConfirmTarget(null);
          onAction('stop');
        }}
      />

      <ConfirmDialog
        open={confirmTarget === 'restart'}
        title={t.control.confirmRestartTitle}
        description={t.control.confirmRestartBody}
        confirmLabel={t.control.restart}
        cancelLabel={t.common.cancel}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          setConfirmTarget(null);
          onAction('restart');
        }}
      />
    </div>
  );
}
