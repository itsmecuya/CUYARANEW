import { useState } from 'react';
import { Activity, Gauge, Play } from 'lucide-react';
import { ALLOWED_LOAD_TIERS, runStagedLoadTest } from '../../lib/testCenterEngine';
import type { LoadTestTierResult } from '../../lib/testCenterTypes';
import type { AppLanguage, PluginItem } from '../../lib/types';

interface PerformanceMonitorPanelProps {
  language: AppLanguage;
  plugins: PluginItem[];
  tiers: LoadTestTierResult[];
  onAddTier: (result: LoadTestTierResult) => void;
  onRunAllComplete: (results: LoadTestTierResult[]) => void;
}

export function PerformanceMonitorPanel({
  language,
  plugins,
  tiers,
  onAddTier,
  onRunAllComplete,
}: PerformanceMonitorPanelProps) {
  const isId = language === 'id';
  const [runningTier, setRunningTier] = useState<number | null>(null);
  const [isRunningAll, setIsRunningAll] = useState(false);

  const pluginStatesMap: Record<string, boolean> = {};
  for (const p of plugins) {
    pluginStatesMap[p.id] = p.isEnabled;
  }

  const runSingle = async (tier: number) => {
    setRunningTier(tier);
    try {
      const res = await runStagedLoadTest(tier, pluginStatesMap);
      onAddTier(res);
    } finally {
      setRunningTier(null);
    }
  };

  const runAll = async () => {
    setIsRunningAll(true);
    const collected: LoadTestTierResult[] = [];
    try {
      for (const t of ALLOWED_LOAD_TIERS) {
        setRunningTier(t);
        const res = await runStagedLoadTest(t, pluginStatesMap);
        collected.push(res);
        onAddTier(res);
      }
      onRunAllComplete(collected);
    } finally {
      setRunningTier(null);
      setIsRunningAll(false);
    }
  };

  const maxLatency = Math.max(
    10,
    ...tiers.map((t) => Math.max(t.handlerLatency.p99, t.handlerLatency.p95, t.handlerLatency.p50))
  );
  const maxThroughput = Math.max(10, ...tiers.map((t) => t.throughputRps));
  const latest = tiers.length > 0 ? tiers[tiers.length - 1] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#111A2E]">
        <div>
          <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
            MOCK TEST — {isId ? 'Batas aman maks. 50 paralel' : 'Safe cap max 50 concurrent'}
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isId ? 'Monitor Performa Handler & Load Test' : 'Handler Performance Monitor & Load Test'}
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {isId
              ? 'Semua uji beban dijalankan secara lokal di mock runtime dan TIDAK pernah mengirim spam ke WhatsApp sungguhan.'
              : 'All load tests execute locally on the mock runtime and NEVER send traffic to live WhatsApp.'}
          </p>
        </div>
        <button
          type="button"
          onClick={runAll}
          disabled={runningTier !== null || isRunningAll}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075985] disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          <span>{isRunningAll ? (isId ? 'Menguji...' : 'Testing...') : isId ? 'Uji 1→50 Bertahap' : 'Run 1→50 Suite'}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {ALLOWED_LOAD_TIERS.map((tier) => (
          <button
            key={tier}
            type="button"
            disabled={runningTier !== null}
            onClick={() => runSingle(tier)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Gauge className="h-3.5 w-3.5 text-[#0369A1] dark:text-sky-400" />
            <span>{runningTier === tier ? '...' : `${tier} cmd`}</span>
          </button>
        ))}
      </div>

      {latest && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
            <p className="text-xs text-slate-500 dark:text-slate-400">P50 / P95 / P99 (ms)</p>
            <p className="mt-1 whitespace-nowrap font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-50">
              {latest.handlerLatency.p50} / {latest.handlerLatency.p95} / {latest.handlerLatency.p99}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Throughput</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0369A1] dark:text-sky-400">
              {latest.throughputRps} <span className="text-xs font-normal">cmd/s</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Success Rate</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {latest.successRatePercent}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Error Rate / Timeouts</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {latest.errorRatePercent}% <span className="text-xs font-normal">({latest.timeoutCount} to)</span>
            </p>
          </div>
        </div>
      )}

      {tiers.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* SVG Chart 1: P50 / P95 / P99 Latency */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Activity className="h-4 w-4 text-[#0369A1] dark:text-sky-400" />
                <span>{isId ? 'Latensi Handler (ms)' : 'Handler Latency (ms)'}</span>
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" />P50</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#0284C7]" />P95</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-amber-500" />P99</span>
              </div>
            </div>
            <svg viewBox="0 0 420 190" className="mt-4 h-48 w-full" role="img" aria-label="Handler latency percentiles chart">
              {[0, 0.5, 1].map((f) => {
                const y = 20 + f * 130;
                const val = ((1 - f) * maxLatency).toFixed(0);
                return (
                  <g key={f}>
                    <line x1="36" y1={y} x2="410" y2={y} stroke="currentColor" strokeOpacity="0.1" />
                    <text x="30" y={y + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.55">
                      {val}
                    </text>
                  </g>
                );
              })}
              {tiers.map((t, i) => {
                const slot = 370 / Math.max(1, tiers.length);
                const gx = 42 + i * slot + slot / 2 - 20;
                const h50 = Math.max(2, (t.handlerLatency.p50 / maxLatency) * 130);
                const h95 = Math.max(2, (t.handlerLatency.p95 / maxLatency) * 130);
                const h99 = Math.max(2, (t.handlerLatency.p99 / maxLatency) * 130);
                return (
                  <g key={t.concurrency}>
                    <rect x={gx} y={150 - h50} width="11" height={h50} rx="2" fill="#10B981" />
                    <rect x={gx + 14} y={150 - h95} width="11" height={h95} rx="2" fill="#0284C7" />
                    <rect x={gx + 28} y={150 - h99} width="11" height={h99} rx="2" fill="#F59E0B" />
                    <text x={gx + 19} y="170" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">
                      {t.concurrency} cmd
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* SVG Chart 2: Throughput */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isId ? 'Throughput (cmd / detik)' : 'Throughput (cmd / sec)'}
            </h3>
            <svg viewBox="0 0 420 190" className="mt-4 h-48 w-full" role="img" aria-label="Throughput chart">
              {[0, 0.5, 1].map((f) => {
                const y = 20 + f * 130;
                const val = ((1 - f) * maxThroughput).toFixed(0);
                return (
                  <g key={f}>
                    <line x1="36" y1={y} x2="410" y2={y} stroke="currentColor" strokeOpacity="0.1" />
                    <text x="30" y={y + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.55">
                      {val}
                    </text>
                  </g>
                );
              })}
              {tiers.map((t, i) => {
                const slot = 370 / Math.max(1, tiers.length);
                const x = 42 + i * slot + slot / 2 - 14;
                const h = Math.max(2, (t.throughputRps / maxThroughput) * 130);
                return (
                  <g key={t.concurrency}>
                    <rect x={x} y={150 - h} width="28" height={h} rx="4" fill="#0369A1" />
                    <text x={x + 14} y={Math.max(14, 145 - h)} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.8">
                      {t.throughputRps}
                    </text>
                    <text x={x + 14} y="170" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">
                      {t.concurrency} cmd
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Load</th>
                <th className="px-4 py-3 font-medium text-right">P50</th>
                <th className="px-4 py-3 font-medium text-right">P95</th>
                <th className="px-4 py-3 font-medium text-right">P99</th>
                <th className="px-4 py-3 font-medium text-right">Throughput</th>
                <th className="px-4 py-3 font-medium text-right">Success</th>
                <th className="px-4 py-3 font-medium text-right">Error</th>
                <th className="px-4 py-3 font-medium text-right">Timeouts</th>
                <th className="px-4 py-3 font-medium">Label</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tiers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    {isId ? 'Jalankan salah satu level beban di atas untuk melihat metrik.' : 'Run a load tier above to view performance metrics.'}
                  </td>
                </tr>
              ) : (
                tiers.map((row) => (
                  <tr key={row.concurrency}>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {row.concurrency} cmd
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.handlerLatency.p50} ms</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.handlerLatency.p95} ms</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.handlerLatency.p99} ms</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0369A1] dark:text-sky-400">
                      {row.throughputRps} cmd/s
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.successRatePercent}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {row.errorRatePercent}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.timeoutCount}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#0369A1] dark:text-sky-400">
                      {row.sourceLabel}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
