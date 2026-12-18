import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { redactSensitiveLog } from '../lib/cuyaraLogic';
import { BACKEND_CONTRACT_AUDIT } from '../lib/testCenterEngine';
import type {
  BackendContractAuditItem,
  CommandExecutionResult,
  ErrorInspectorEntry,
  LoadTestTierResult,
  TestCaseRunResult,
  TestHistoryEntry,
  TestSourceLabel,
} from '../lib/testCenterTypes';
import type { AppLanguage, DataMode, PluginItem } from '../lib/types';
import { CommandConsolePanel } from './test-center/CommandConsolePanel';
import { PairingSimulatorPanel } from './test-center/PairingSimulatorPanel';
import { PerformanceMonitorPanel } from './test-center/PerformanceMonitorPanel';

type SubTab =
  | 'pairing'
  | 'console'
  | 'runner'
  | 'response'
  | 'performance'
  | 'errors'
  | 'history'
  | 'audit';

interface TestCenterViewProps {
  language: AppLanguage;
  dataMode: DataMode;
  plugins: PluginItem[];
  onProbeRealPairing: () => Promise<{ ok: boolean; statusText: string }>;
}

const HISTORY_KEY = 'cuyara_test_history_v1';

function loadSafeHistory(): TestHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function TestCenterView({
  language,
  dataMode,
  plugins,
  onProbeRealPairing,
}: TestCenterViewProps) {
  const isId = language === 'id';
  const [subTab, setSubTab] = useState<SubTab>('pairing');
  const [lastResult, setLastResult] = useState<CommandExecutionResult | null>(null);
  const [suiteResults, setSuiteResults] = useState<TestCaseRunResult[]>([]);
  const [loadTiers, setLoadTiers] = useState<LoadTestTierResult[]>([]);
  const [errors, setErrors] = useState<ErrorInspectorEntry[]>([]);
  const [history, setHistory] = useState<TestHistoryEntry[]>(loadSafeHistory);
  const [auditItems, setAuditItems] = useState<BackendContractAuditItem[]>(BACKEND_CONTRACT_AUDIT);

  // Sync verified contract audit from Express server route
  useEffect(() => {
    fetch('/api/test-center/contract-audit')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items && Array.isArray(data.items)) {
          setAuditItems(data.items);
        }
      })
      .catch(() => {
        // Keep bundled fallback audit matrix
      });
  }, []);

  // Store only sanitized non-secret summary history (never QR, tokens, or pairing codes)
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 40)));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  const appendHistory = (
    kind: TestHistoryEntry['kind'],
    summary: string,
    sourceLabel: TestSourceLabel,
    passed: number,
    failed: number,
    p95Ms: number | null = null
  ) => {
    const entry: TestHistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      summary: redactSensitiveLog(summary),
      sourceLabel,
      passed,
      failed,
      p95Ms,
      timestamp: new Date().toISOString(),
    };
    setHistory((prev) => [entry, ...prev].slice(0, 40));
  };

  const appendError = (
    source: string,
    outcome: string,
    message: string,
    sourceLabel: TestSourceLabel
  ) => {
    const entry: ErrorInspectorEntry = {
      id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source,
      outcome,
      message: redactSensitiveLog(message),
      sourceLabel,
      timestamp: new Date().toISOString(),
    };
    setErrors((prev) => [entry, ...prev].slice(0, 50));
  };

  const handleCommandResult = (result: CommandExecutionResult) => {
    setLastResult(result);
    appendHistory(
      'command',
      `${result.inputRedacted} → ${result.outcome}`,
      result.sourceLabel,
      result.ok ? 1 : 0,
      result.ok ? 0 : 1,
      result.timings.handlerLatencyMs
    );
  };

  const handleSuiteComplete = (results: TestCaseRunResult[]) => {
    setSuiteResults(results);
    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    const maxLat = Math.max(0, ...results.map((r) => r.latencyMs));
    appendHistory(
      'suite',
      isId
        ? `Handler Test Suite: ${passed}/${results.length} lulus`
        : `Handler Test Suite: ${passed}/${results.length} passed`,
      'MOCK TEST',
      passed,
      failed,
      Number(maxLat.toFixed(2))
    );
  };

  const handleAddLoadTier = (res: LoadTestTierResult) => {
    setLoadTiers((prev) => {
      const next = [...prev.filter((t) => t.concurrency !== res.concurrency), res];
      next.sort((a, b) => a.concurrency - b.concurrency);
      return next;
    });
  };

  const handleRunAllLoadComplete = (results: LoadTestTierResult[]) => {
    const totalPass = results.reduce((a, r) => a + r.succeeded, 0);
    const totalFail = results.reduce((a, r) => a + r.failed, 0);
    const highestP95 = Math.max(0, ...results.map((r) => r.handlerLatency.p95));
    appendHistory(
      'load',
      isId
        ? `Load test 1→50 selesai (${totalPass} sukses, ${totalFail} gagal/timeout)`
        : `Load test 1→50 complete (${totalPass} ok, ${totalFail} failed/timeout)`,
      'MOCK TEST',
      totalPass,
      totalFail,
      highestP95
    );
  };

  const tabs: { id: SubTab; label: string }[] = [
    { id: 'pairing', label: isId ? 'Pairing & Koneksi' : 'Pairing & Link' },
    { id: 'console', label: 'Command Console' },
    { id: 'runner', label: 'Test Runner' },
    { id: 'response', label: 'Response Inspector' },
    { id: 'performance', label: 'Performance' },
    { id: 'errors', label: `${isId ? 'Errors' : 'Errors'} (${errors.length})` },
    { id: 'history', label: `${isId ? 'Riwayat' : 'History'} (${history.length})` },
    { id: 'audit', label: 'Backend Audit' },
  ];

  return (
    <div className="animate-panel-enter space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            {isId ? 'Preview Test Center' : 'Preview Test Center'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isId
              ? 'Pusat pengujian end-to-end Pairing, Command Handler, Validasi Respons, dan Performa.'
              : 'End-to-end verification hub for Pairing, Command Handlers, Response Validation, and Performance.'}
          </p>
        </div>
        <span className="font-mono text-xs font-medium text-[#0369A1] dark:text-sky-400">
          {dataMode === 'remote' ? 'REMOTE CONFIGURED (API UNVERIFIED)' : 'MOCK TEST / DEMO SIMULATION'}
        </span>
      </div>

      {/* Clear architecture & honesty banner */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
        <span className="font-semibold">
          {isId ? 'Status Integrasi:' : 'Integration Status:'}
        </span>{' '}
        {isId
          ? 'Upstream itsmecuya/cuyara belum menyediakan REST/WebSocket manajemen. Tidak ada pesan dikirim ke WhatsApp nyata dari halaman ini. Arsitektur tetap: Android Manager → Secure REST/WebSocket API → CUYARA Bot Runtime → WhatsApp.'
          : 'Upstream itsmecuya/cuyara does not yet expose management REST/WebSocket endpoints. No real WhatsApp messages are sent from this page. Architecture remains: Android Manager → Secure REST/WebSocket API → CUYARA Bot Runtime → WhatsApp.'}
      </div>

      {/* Underline Sub-tab bar */}
      <div className="overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <div className="flex min-w-max gap-5" role="tablist" aria-label="Test Center Sections">
          {tabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#0369A1] text-[#0369A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'pairing' && (
        <PairingSimulatorPanel
          language={language}
          dataMode={dataMode}
          onProbeRealPairing={onProbeRealPairing}
          onRecordStep={() => undefined}
          onRecordHistory={(summary, label, passed, failed) =>
            appendHistory('pairing', summary, label, passed, failed)
          }
          onRecordError={appendError}
        />
      )}

      {(subTab === 'console' || subTab === 'runner' || subTab === 'response') && (
        <CommandConsolePanel
          language={language}
          plugins={plugins}
          mode={subTab}
          lastResult={lastResult}
          suiteResults={suiteResults}
          onResult={handleCommandResult}
          onSuiteComplete={handleSuiteComplete}
          onRecordError={appendError}
        />
      )}

      {subTab === 'performance' && (
        <PerformanceMonitorPanel
          language={language}
          plugins={plugins}
          tiers={loadTiers}
          onAddTier={handleAddLoadTier}
          onRunAllComplete={handleRunAllLoadComplete}
        />
      )}

      {subTab === 'errors' && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Error Inspector
            </h2>
            <button
              type="button"
              onClick={() => setErrors([])}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isId ? 'Bersihkan' : 'Clear'}</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {errors.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {isId ? 'Belum ada error tercatat.' : 'No errors recorded yet.'}
              </p>
            ) : (
              errors.map((err) => (
                <div key={err.id} className="px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                      {err.outcome}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400">{err.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#0369A1] dark:text-sky-400">{err.sourceLabel}</span>
                  </div>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">{err.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Test History
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isId
                  ? 'Hanya ringkasan tanpa token, QR, atau pairing code.'
                  : 'Sanitized summaries only — never stores tokens, QR, or pairing codes.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isId ? 'Hapus Riwayat' : 'Clear History'}</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Summary</th>
                  <th className="px-4 py-3 font-medium text-right">Pass / Fail</th>
                  <th className="px-4 py-3 font-medium text-right">P95 / Lat</th>
                  <th className="px-4 py-3 font-medium">Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                      {isId ? 'Belum ada riwayat pengujian.' : 'No test runs recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  history.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-3 font-mono uppercase text-slate-600 dark:text-slate-400">
                        {h.kind}
                      </td>
                      <td className="px-4 py-3 text-slate-900 dark:text-slate-100">{h.summary}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400">{h.passed}</span> /{' '}
                        <span className="text-rose-700 dark:text-rose-400">{h.failed}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {h.p95Ms !== null ? `${h.p95Ms} ms` : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#0369A1] dark:text-sky-400">
                        {h.sourceLabel}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {isId ? 'Audit Kontrak Backend CUYARA' : 'CUYARA Backend Contract Audit'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              github.com/itsmecuya/cuyara · {isId ? 'Dokumentasi lengkap di android/docs/BACKEND_API_CONTRACT.md' : 'Full spec in android/docs/BACKEND_API_CONTRACT.md'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">{isId ? 'Kapabilitas' : 'Capability'}</th>
                  <th className="px-4 py-3 font-medium">Method / Path</th>
                  <th className="px-4 py-3 font-medium">Upstream</th>
                  <th className="px-4 py-3 font-medium">{isId ? 'Catatan' : 'Notes'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditItems.map((item) => (
                  <tr key={item.path}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {isId ? item.capabilityId : item.capability}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      <span className="font-semibold">{item.method}</span> {item.path}
                    </td>
                    <td className="px-4 py-3 font-medium text-amber-700 dark:text-amber-400">
                      {item.contractStatus === 'proposed_missing'
                        ? isId ? 'Belum ada (Proposal)' : 'Missing (Proposed)'
                        : isId ? 'Belum diimplementasi' : 'Not implemented'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {isId ? item.notesId : item.notesEn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
