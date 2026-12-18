import { useMemo, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { CUYARA_REPO_CATEGORIES } from '../lib/cuyaraCatalog';
import { filterPlugins } from '../lib/cuyaraLogic';
import { getStrings } from '../lib/i18n';
import type { AppLanguage, ConnectionState, PluginItem } from '../lib/types';

interface PluginManagerViewProps {
  language: AppLanguage;
  connectionState: ConnectionState;
  plugins: PluginItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onTogglePlugin: (id: string, nextEnabled: boolean) => void;
}

export function PluginManagerView({
  language,
  connectionState,
  plugins,
  isLoading,
  onRefresh,
  onTogglePlugin,
}: PluginManagerViewProps) {
  const t = getStrings(language);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [activePlugin, setActivePlugin] = useState<PluginItem | null>(null);

  const visibleCategories = useMemo(() => {
    const present = new Set(plugins.map((p) => p.category));
    return ['all', ...Array.from(present).sort()];
  }, [plugins]);

  const filtered = useMemo(
    () => filterPlugins(plugins, search, selectedCategory, statusFilter),
    [plugins, search, selectedCategory, statusFilter]
  );

  return (
    <div className="animate-panel-enter space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            {t.plugins.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.plugins.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{t.common.refresh}</span>
        </button>
      </div>

      {connectionState === 'demo_mode' && (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-sm text-sky-950 dark:border-sky-900/70 dark:bg-sky-950/35 dark:text-sky-100">
          {t.plugins.demoToggleNote}
        </div>
      )}

      {/* Search & Segmented Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="plugin-search" className="sr-only">
            {t.plugins.searchPlaceholder}
          </label>
          <input
            id="plugin-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.plugins.searchPlaceholder}
            className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
            {(['all', 'enabled', 'disabled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111A2E] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {status === 'all' ? t.common.all : status === 'enabled' ? t.common.enabled : t.common.disabled}
              </button>
            ))}
          </div>

          <label htmlFor="plugin-category-select" className="sr-only">
            Category
          </label>
          <select
            id="plugin-category-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#0284C7] focus:outline-none dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-100"
          >
            {visibleCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? t.plugins.allCategories : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Plugin Table/List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.plugins.emptyTitle}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t.plugins.emptyBody}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((plugin) => (
              <div
                key={plugin.id}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/35"
              >
                <button
                  type="button"
                  onClick={() => setActivePlugin(plugin)}
                  className="group min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-semibold text-slate-900 transition-colors group-hover:text-[#0369A1] dark:text-slate-100 dark:group-hover:text-sky-400">
                      {plugin.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {plugin.category}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span
                      className={`text-xs font-medium ${
                        plugin.isEnabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {plugin.isEnabled ? t.common.enabled : t.common.disabled}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {language === 'id' ? plugin.description : plugin.descriptionEn}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-500">
                    {plugin.usage}
                  </p>
                </button>

                <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={plugin.isEnabled}
                    aria-label={`${plugin.isEnabled ? 'Disable' : 'Enable'} ${plugin.name}`}
                    onClick={() => onTogglePlugin(plugin.id, !plugin.isEnabled)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] ${
                      plugin.isEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        plugin.isEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Verified 34 Repository Categories Index */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.plugins.repoIndexTitle}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {CUYARA_REPO_CATEGORIES.map((cat) => (
            <div key={cat.id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800/70">
              <span className="truncate text-slate-700 dark:text-slate-300">{cat.label}</span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {cat.repoFileCount}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Plugin Detail Slide-Over Modal */}
      {activePlugin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plugin-detail-heading"
          onClick={() => setActivePlugin(null)}
        >
          <div
            className="animate-panel-enter h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111A2E]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.plugins.detailTitle}</p>
                <h2
                  id="plugin-detail-heading"
                  className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-slate-50"
                >
                  {activePlugin.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={() => setActivePlugin(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {language === 'id' ? activePlugin.description : activePlugin.descriptionEn}
            </p>

            <dl className="mt-6 divide-y divide-slate-100 text-sm dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 dark:text-slate-400">Category</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">{activePlugin.category}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 dark:text-slate-400">{t.plugins.sourcePath}</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">{activePlugin.sourcePath}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 dark:text-slate-400">Usage</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">{activePlugin.usage}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 dark:text-slate-400">{t.plugins.cooldown}</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{activePlugin.cooldownSeconds}s</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 dark:text-slate-400">{t.plugins.aliases}</dt>
                <dd className="text-right font-mono text-xs text-slate-900 dark:text-slate-100">
                  {activePlugin.aliases.length > 0 ? activePlugin.aliases.join(', ') : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500 dark:text-slate-400">{t.plugins.flags}</dt>
                <dd className="text-right text-slate-900 dark:text-slate-100">
                  {[
                    activePlugin.isOwner && 'Owner',
                    activePlugin.isPremium && 'Premium',
                    activePlugin.isGroup && 'Group',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Public'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
