import { useState } from 'react';
import { CheckCircle2, Play, Send, ShieldCheck, XCircle } from 'lucide-react';
import { MockCommandRuntime, runStandardTestSuite } from '../../lib/testCenterEngine';
import type {
  CommandExecutionResult,
  MediaKind,
  TestCaseRunResult,
  TestSourceLabel,
  UserRole,
} from '../../lib/testCenterTypes';
import type { AppLanguage, PluginItem } from '../../lib/types';

interface CommandConsolePanelProps {
  language: AppLanguage;
  plugins: PluginItem[];
  mode: 'console' | 'runner' | 'response';
  lastResult: CommandExecutionResult | null;
  onResult: (result: CommandExecutionResult) => void;
  onSuiteComplete: (results: TestCaseRunResult[]) => void;
  suiteResults: TestCaseRunResult[];
  onRecordError: (source: string, outcome: string, message: string, label: TestSourceLabel) => void;
}

const localDemoRuntime = new MockCommandRuntime();

export function CommandConsolePanel({
  language,
  plugins,
  mode,
  lastResult,
  onResult,
  onSuiteComplete,
  suiteResults,
  onRecordError,
}: CommandConsolePanelProps) {
  const isId = language === 'id';
  const [commandInput, setCommandInput] = useState('.ping');
  const [role, setRole] = useState<UserRole>('user');
  const [target, setTarget] = useState<'server_mock' | 'local_demo'>('server_mock');
  const [botOnline, setBotOnline] = useState(true);
  const [waConnected, setWaConnected] = useState(true);
  const [simulateTimeout, setSimulateTimeout] = useState(false);
  const [simulateError, setSimulateError] = useState(false);
  const [simulateMedia, setSimulateMedia] = useState<MediaKind>('none');
  const [messageId, setMessageId] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const pluginStatesMap: Record<string, boolean> = {};
  for (const p of plugins) {
    pluginStatesMap[p.id] = p.isEnabled;
  }

  const executeCommand = async () => {
    setIsRunning(true);
    setRunError(null);
    const payload = {
      rawInput: commandInput,
      role,
      senderId: `preview-${role}`,
      messageId: messageId.trim() || undefined,
      prefix: '.',
      botOnline,
      waConnected,
      pluginStates: pluginStatesMap,
      simulateTimeout,
      simulateHandlerError: simulateError,
      simulateMedia,
    };

    try {
      let result: CommandExecutionResult;
      if (target === 'server_mock') {
        const res = await fetch('/api/test-center/mock-command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok && !data.outcome) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        result = data as CommandExecutionResult;
      } else {
        result = await localDemoRuntime.execute(payload, 'DEMO SIMULATION');
      }

      onResult(result);
      if (!result.ok && result.errorMessage) {
        onRecordError('command-console', result.outcome, result.errorMessage, result.sourceLabel);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution failed.';
      setRunError(msg);
      onRecordError('command-console', 'request_error', msg, 'MOCK TEST');
    } finally {
      setIsRunning(false);
    }
  };

  const runSuite = async () => {
    setIsRunning(true);
    setRunError(null);
    try {
      const results = await runStandardTestSuite(pluginStatesMap, 'MOCK TEST');
      onSuiteComplete(results);
      if (results.length > 0) {
        onResult(results[0].execution);
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Suite failed.');
    } finally {
      setIsRunning(false);
    }
  };

  if (mode === 'runner') {
    const passedCount = suiteResults.filter((r) => r.passed).length;
    const failedCount = suiteResults.length - passedCount;

    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#111A2E]">
          <div>
            <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">MOCK TEST</p>
            <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {isId ? 'Handler Test Runner Otomatis' : 'Automated Handler Test Runner'}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {isId
                ? 'Menjalankan 16 skenario: valid, tidak dikenal, prefix salah, argumen kosong/invalid, otorisasi, dangerous command, plugin media, timeout, handler error, offline, disconnect, duplikat, dan paralel.'
                : 'Runs 16 scenarios: valid, unknown, wrong prefix, empty/invalid args, authorization, dangerous command block, media plugin, timeout, handler error, offline, disconnected, duplicate, and concurrent.'}
            </p>
          </div>
          <button
            type="button"
            onClick={runSuite}
            disabled={isRunning}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075985] disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            <span>{isRunning ? (isId ? 'Menguji...' : 'Running...') : isId ? 'Jalankan Semua Test' : 'Run All Tests'}</span>
          </button>
        </div>

        {suiteResults.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {suiteResults.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pass</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {passedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Fail</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400">
                {failedCount}
              </p>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">{isId ? 'Skenario' : 'Scenario'}</th>
                  <th className="px-4 py-3 font-medium">{isId ? 'Ekspektasi' : 'Expected'}</th>
                  <th className="px-4 py-3 font-medium">{isId ? 'Aktual' : 'Actual'}</th>
                  <th className="px-4 py-3 font-medium text-right">Handler</th>
                  <th className="px-4 py-3 font-medium text-right">E2E</th>
                  <th className="px-4 py-3 font-medium">Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {suiteResults.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                      {isId ? 'Klik "Jalankan Semua Test" untuk memulai.' : 'Click "Run All Tests" to start.'}
                    </td>
                  </tr>
                ) : (
                  suiteResults.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => onResult(row.execution)}
                      className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        {row.passed ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" /> PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                            <XCircle className="h-3.5 w-3.5" /> FAIL
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {isId ? row.titleId : row.titleEn}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                        {row.expectedOutcome}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-900 dark:text-slate-100">
                        {row.actualOutcome}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.latencyMs.toFixed(2)} ms
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.endToEndMs.toFixed(2)} ms
                      </td>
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

  if (mode === 'response') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex items-center gap-2 text-[#0369A1] dark:text-sky-400">
          <ShieldCheck className="h-5 w-5" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isId ? 'Response Inspector & Validasi Pengiriman' : 'Response Inspector & Delivery Validation'}
          </h2>
        </div>

        {!lastResult ? (
          <p className="mt-6 rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {isId
              ? 'Jalankan perintah di Command Console atau Handler Test Runner untuk memeriksa respons.'
              : 'Run a command in Command Console or Handler Test Runner to inspect its response.'}
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-[#0369A1] dark:text-sky-400">
                  {lastResult.sourceLabel}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  outcome: {lastResult.outcome}
                </span>
              </div>
              <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
                {lastResult.responseText}
              </pre>
              {lastResult.mediaPayload && (
                <div className="rounded-lg border border-sky-200 bg-sky-50/60 px-4 py-3 text-xs text-sky-950 dark:border-sky-900/60 dark:bg-sky-950/25 dark:text-sky-100">
                  <span className="font-semibold">Media ({lastResult.mediaPayload.kind}):</span>{' '}
                  {lastResult.mediaPayload.mimeType} — {isId ? 'metadata simulasi saja, tidak ada upload media nyata' : 'simulated metadata only, no live media upload'}.
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isId ? '1. Respons Dibuat' : '1. Generated'}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {lastResult.validation.responseGenerated ? (isId ? 'Ya' : 'Yes') : (isId ? 'Tidak' : 'No')}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isId ? '2. Dikirim ke Backend WA' : '2. Sent to WA Backend'}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {lastResult.validation.sentToBackend ? (isId ? 'Ya' : 'Yes') : (isId ? 'Belum (Simulasi)' : 'No (Simulated)')}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isId ? '3. Konfirmasi WhatsApp' : '3. WA Delivery Ack'}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {lastResult.validation.whatsappDeliveryConfirmed ? (isId ? 'Terkonfirmasi' : 'Confirmed') : (isId ? 'Belum Terkonfirmasi' : 'Unconfirmed')}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2 lg:col-span-5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isId ? 'Checklist Validasi' : 'Validation Checklist'}
              </p>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {lastResult.validation.checks.map((chk) => (
                  <div key={chk.name} className="flex items-start gap-2.5 px-3.5 py-2.5 text-xs">
                    {chk.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{chk.name}</p>
                      <p className="text-slate-500 dark:text-slate-400">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                handler: {lastResult.timings.handlerLatencyMs.toFixed(2)} ms · e2e: {lastResult.timings.endToEndLatencyMs.toFixed(2)} ms
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Command Console
          </h2>
          <span className="font-mono text-xs font-medium text-[#0369A1] dark:text-sky-400">
            {target === 'server_mock' ? 'MOCK TEST' : 'DEMO SIMULATION'}
          </span>
        </div>

        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {isId
            ? 'Upstream belum memiliki POST /api/v1/commands/execute. Konsol ini menjalankan mock runtime lokal atau HTTP Express lokal tanpa mengirim pesan ke WhatsApp.'
            : 'Upstream does not yet implement POST /api/v1/commands/execute. This console executes against the local mock runtime or Express mock route without contacting WhatsApp.'}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isId ? 'Target Eksekusi' : 'Execution Target'}</span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value as 'server_mock' | 'local_demo')}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="server_mock">Express /api/test-center/mock-command (MOCK TEST)</option>
              <option value="local_demo">Browser Local Runtime (DEMO SIMULATION)</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{isId ? 'Peran Pengirim' : 'Caller Role'}</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="user">user</option>
              <option value="admin">admin</option>
              <option value="owner">owner</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Media</span>
            <select
              value={simulateMedia}
              onChange={(e) => setSimulateMedia(e.target.value as MediaKind)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="none">None</option>
              <option value="image">Image (metadata)</option>
              <option value="sticker">Sticker (metadata)</option>
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && executeCommand()}
            placeholder=".ping"
            className="min-h-[42px] flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={executeCommand}
            disabled={isRunning}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#0369A1] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075985] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{isId ? 'Kirim' : 'Send'}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {['.ping', '.menu', '.gemini halo', '.calc 2+3', '!ping', '.tidakada', '.kick 628123456789', '.mode self', '.eval 1+1'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setCommandInput(sample)}
              className="rounded border border-slate-200 px-2 py-1 font-mono text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={botOnline} onChange={(e) => setBotOnline(e.target.checked)} />
            <span>Bot Online</span>
          </label>
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={waConnected} onChange={(e) => setWaConnected(e.target.checked)} />
            <span>WA Linked</span>
          </label>
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={simulateTimeout} onChange={(e) => setSimulateTimeout(e.target.checked)} />
            <span>Timeout</span>
          </label>
          <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={simulateError} onChange={(e) => setSimulateError(e.target.checked)} />
            <span>Handler Error</span>
          </label>
        </div>

        <label className="mt-3 block text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>{isId ? 'Message ID opsional (uji duplikat)' : 'Optional messageId (duplicate test)'}</span>
          <input
            type="text"
            value={messageId}
            onChange={(e) => setMessageId(e.target.value)}
            placeholder="dup-test-001"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>

        {runError && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-200">
            {runError}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-5">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          {isId ? 'Output Terakhir' : 'Latest Output'}
        </h3>
        {!lastResult ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            {isId ? 'Belum ada perintah dieksekusi.' : 'No commands executed yet.'}
          </p>
        ) : (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={
                  lastResult.ok
                    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                    : 'font-semibold text-amber-700 dark:text-amber-400'
                }
              >
                {lastResult.outcome}
              </span>
              <span className="font-mono text-[11px] text-[#0369A1] dark:text-sky-400">
                {lastResult.sourceLabel}
              </span>
            </div>
            <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              {lastResult.responseText}
            </pre>
            <div className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              <p>handler: {lastResult.timings.handlerLatencyMs.toFixed(2)} ms</p>
              <p>end-to-end: {lastResult.timings.endToEndLatencyMs.toFixed(2)} ms</p>
              <p>
                delivery: generated={String(lastResult.validation.responseGenerated)} · backend={String(lastResult.validation.sentToBackend)} · wa_ack={String(lastResult.validation.whatsappDeliveryConfirmed)}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
