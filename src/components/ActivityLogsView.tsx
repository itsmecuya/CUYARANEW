import { useMemo, useState } from 'react';
import { RefreshCw, Search, Trash2 } from 'lucide-react';
import { filterLogs } from '../lib/cuyaraLogic';
import { getStrings } from '../lib/i18n';
import type { AppLanguage, LogEntry, LogLevel } from '../lib/types';
import { ConfirmDialog } from './ui/ConfirmDialog';

interface ActivityLogsViewProps {
  language: AppLanguage;
  logs: LogEntry[];
  isLoading: boolean;
  onRefresh: () => void;
  onClearLocal: () => void;
}

export function ActivityLogsView({
  language,
  logs,
  isLoading,
  onRefresh,
  onClearLocal,
}: ActivityLogsViewProps) {
  const t = getStrings(language);
  const [levelFilter, setLevelFilter] = useState<LogLevel | 'all'>('all');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const visibleLogs = useMemo(
    () => filterLogs(logs, levelFilter, search, 100),
    [logs, levelFilter, search]
  );

  return (
    <div className="animate-panel-enter space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            {t.activity.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.activity.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{t.common.refresh}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={logs.length === 0}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Trash2 className="h-4 w-4" />
            <span>{t.activity.clearLocal}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="log-search" className="sr-only">
            {t.activity.searchPlaceholder}
          </label>
          <input
            id="log-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.activity.searchPlaceholder}
            className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100"
          />
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {(['all', 'info', 'warn', 'error'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-xs font-medium uppercase transition-colors ${
                levelFilter === lvl
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111A2E] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {lvl === 'all' ? t.common.all : lvl}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t.activity.redactionNote}
        <span aria-hidden="true"> · </span>
        {t.activity.showingCap}
      </p>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
        {visibleLogs.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.activity.emptyTitle}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t.activity.emptyBody}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleLogs.map((entry) => {
              const dt = new Date(entry.timestamp);
              const formattedTime = Number.isNaN(dt.getTime())
                ? entry.timestamp
                : dt.toLocaleString(language === 'id' ? 'id-ID' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    day: '2-digit',
                    month: 'short',
                  });

              return (
                <div key={entry.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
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
                    <span className="font-mono">{entry.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formattedTime}</span>
                  </div>
                  <p className="mt-1 font-mono text-[13px] leading-relaxed text-slate-800 dark:text-slate-200">
                    {entry.message}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title={t.activity.clearLocal}
        description={t.activity.clearLocalConfirm}
        confirmLabel={t.common.clear}
        cancelLabel={t.common.cancel}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          onClearLocal();
        }}
      />
    </div>
  );
}
