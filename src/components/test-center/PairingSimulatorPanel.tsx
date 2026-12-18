import { useEffect, useState } from 'react';
import { CheckCircle2, Play, RefreshCw, ShieldAlert, Wifi, WifiOff, XCircle } from 'lucide-react';
import {
  canTransitionPairingStage,
  PAIRING_STAGES,
  shouldClearEphemeralPairingData,
} from '../../lib/testCenterEngine';
import type {
  PairingSimState,
  PairingStage,
  PairingStepRecord,
  TestSourceLabel,
} from '../../lib/testCenterTypes';
import type { AppLanguage, DataMode } from '../../lib/types';

interface PairingSimulatorPanelProps {
  language: AppLanguage;
  dataMode: DataMode;
  onProbeRealPairing: () => Promise<{ ok: boolean; statusText: string }>;
  onRecordStep: (record: PairingStepRecord) => void;
  onRecordHistory: (summary: string, label: TestSourceLabel, passed: number, failed: number) => void;
  onRecordError: (source: string, outcome: string, message: string, label: TestSourceLabel) => void;
}

function DemoNonScannableQr() {
  const cells: boolean[] = [];
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      const corner = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
      cells.push(corner || (r * 5 + c * 11) % 4 === 0);
    }
  }
  return (
    <svg
      viewBox="0 0 110 110"
      className="h-36 w-36 shrink-0 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700"
      role="img"
      aria-label="Non-scannable demo QR preview"
    >
      {cells.map((filled, i) =>
        filled ? (
          <rect
            key={i}
            x={(i % 11) * 10 + 1}
            y={Math.floor(i / 11) * 10 + 1}
            width="8"
            height="8"
            rx="1.5"
            fill="#0C4A6E"
          />
        ) : null
      )}
    </svg>
  );
}

const ORDERED_FULL_WALK: PairingStage[] = [
  'unlinked',
  'requesting_qr',
  'qr_displayed',
  'awaiting_scan',
  'pairing_code',
  'paired',
  'disconnected',
  'reconnecting',
  'session_invalid',
  'requesting_qr',
  'qr_displayed',
  'qr_expired',
  'requesting_qr',
  'pairing_failed',
];

export function PairingSimulatorPanel({
  language,
  dataMode,
  onProbeRealPairing,
  onRecordStep,
  onRecordHistory,
  onRecordError,
}: PairingSimulatorPanelProps) {
  const isId = language === 'id';
  const [sim, setSim] = useState<PairingSimState>({
    stage: 'unlinked',
    ephemeralQrPlaceholder: null,
    ephemeralPairingCode: null,
    expiresInSeconds: null,
    lastError: null,
    sourceLabel: 'DEMO SIMULATION',
  });
  const [steps, setSteps] = useState<PairingStepRecord[]>([]);
  const [isRunningWalk, setIsRunningWalk] = useState(false);
  const [realProbeMsg, setRealProbeMsg] = useState<string | null>(null);
  const [isProbing, setIsProbing] = useState(false);

  // Ephemeral cleanup on unmount — QR and pairing code never persist
  useEffect(() => {
    return () => {
      setSim((prev) => ({
        ...prev,
        ephemeralQrPlaceholder: null,
        ephemeralPairingCode: null,
        expiresInSeconds: null,
      }));
    };
  }, []);

  const applyStage = (nextStage: PairingStage, fromStage?: PairingStage) => {
    const current = fromStage ?? sim.stage;
    const valid = canTransitionPairingStage(current, nextStage);
    const meta = PAIRING_STAGES.find((s) => s.stage === nextStage) ?? PAIRING_STAGES[0];
    const shouldClear = shouldClearEphemeralPairingData(nextStage);

    const errorDetail =
      nextStage === 'pairing_failed'
        ? isId
          ? 'Simulasi gagal pairing dari socket.'
          : 'Simulated pairing rejection from socket.'
        : nextStage === 'qr_expired'
        ? isId
          ? 'QR simulasi kedaluwarsa (60 detik terlampaui). Payload dihapus.'
          : 'Simulated QR expired (60s elapsed). Payload wiped.'
        : nextStage === 'session_invalid'
        ? isId
          ? 'Sesi tidak valid (simulasi 401/logged out). Wajib pairing ulang.'
          : 'Session invalidated (simulated logged out). Re-pairing required.'
        : null;

    setSim({
      stage: nextStage,
      ephemeralQrPlaceholder:
        nextStage === 'qr_displayed' || nextStage === 'awaiting_scan'
          ? 'DEMO-EPHEMERAL-NOT-REAL-QR'
          : null,
      ephemeralPairingCode: nextStage === 'pairing_code' ? 'DEMO-0000' : null,
      expiresInSeconds: shouldClear ? null : nextStage === 'qr_displayed' ? 60 : 45,
      lastError: errorDetail,
      sourceLabel: 'DEMO SIMULATION',
    });

    const record: PairingStepRecord = {
      id: `pair-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      stage: nextStage,
      labelId: meta.labelId,
      labelEn: meta.labelEn,
      detail: valid
        ? errorDetail ?? (shouldClear ? (isId ? 'Payload sementara dibersihkan' : 'Ephemeral payload cleared') : isId ? 'Payload hanya di memori' : 'Ephemeral in memory only')
        : isId
        ? `Transisi tidak standar dari ${current}`
        : `Non-standard transition from ${current}`,
      timestamp: new Date().toISOString(),
      sourceLabel: 'DEMO SIMULATION',
      passed: valid,
      ephemeralCleared: shouldClear,
    };

    setSteps((prev) => [record, ...prev].slice(0, 30));
    onRecordStep(record);
    if (errorDetail) {
      onRecordError('pairing-simulator', nextStage, errorDetail, 'DEMO SIMULATION');
    }
    return record;
  };

  const runFullLifecycleTest = async () => {
    setIsRunningWalk(true);
    let current: PairingStage = 'unlinked';
    let passed = 0;
    let failed = 0;
    for (const next of ORDERED_FULL_WALK) {
      const rec = applyStage(next, current);
      if (rec.passed) passed++;
      else failed++;
      current = next;
      await new Promise((r) => setTimeout(r, 90));
    }
    // End cleanly on unlinked so no ephemeral payload stays around
    applyStage('unlinked', current);
    setIsRunningWalk(false);
    onRecordHistory(
      isId
        ? `Uji 11 tahapan pairing selesai (${passed} lulus, ${failed} gagal)`
        : `11-stage pairing walk completed (${passed} passed, ${failed} failed)`,
      'DEMO SIMULATION',
      passed,
      failed
    );
  };

  const handleProbeReal = async () => {
    setIsProbing(true);
    setRealProbeMsg(null);
    const res = await onProbeRealPairing();
    const label: TestSourceLabel = res.ok ? 'REAL BACKEND TEST' : 'MOCK TEST';
    setRealProbeMsg(res.statusText);
    onRecordHistory(
      isId ? `Probe endpoint pairing backend: ${res.statusText}` : `Backend pairing probe: ${res.statusText}`,
      label,
      res.ok ? 1 : 0,
      res.ok ? 0 : 1
    );
    if (!res.ok) {
      onRecordError('whatsapp-endpoint', 'endpoint_unavailable', res.statusText, 'REAL BACKEND TEST');
    }
    setIsProbing(false);
  };

  const currentMeta = PAIRING_STAGES.find((s) => s.stage === sim.stage) ?? PAIRING_STAGES[0];
  const isConnected = sim.stage === 'paired';
  const isErr = Boolean(currentMeta.isError);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Interactive State Machine */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                DEMO SIMULATION
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {isId ? 'Simulator Pairing & Koneksi WhatsApp' : 'WhatsApp Pairing & Connection Simulator'}
              </h2>
            </div>
            <button
              type="button"
              onClick={runFullLifecycleTest}
              disabled={isRunningWalk}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0369A1] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#075985] disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isRunningWalk ? (isId ? 'Menjalankan...' : 'Running...') : isId ? 'Jalankan 11 Tahap' : 'Run All 11 Stages'}</span>
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center gap-2.5">
              {isConnected ? (
                <Wifi className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              ) : isErr ? (
                <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              ) : (
                <WifiOff className="h-5 w-5 text-slate-500 dark:text-slate-400" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isId ? currentMeta.labelId : currentMeta.labelEn}
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  state: {sim.stage} · ephemeral:{' '}
                  {sim.ephemeralQrPlaceholder || sim.ephemeralPairingCode ? 'in-memory only' : 'wiped'}
                </p>
              </div>
            </div>
            {sim.expiresInSeconds !== null && (
              <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-amber-400">
                TTL {sim.expiresInSeconds}s
              </span>
            )}
          </div>

          {sim.lastError && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-100">
              {sim.lastError}
            </div>
          )}

          {(sim.ephemeralQrPlaceholder || sim.ephemeralPairingCode) && (
            <div className="mt-4 flex flex-col items-center gap-4 rounded-lg border border-sky-200 bg-sky-50/60 p-4 sm:flex-row sm:items-start dark:border-sky-900/60 dark:bg-sky-950/25">
              <DemoNonScannableQr />
              <div className="space-y-2 text-center sm:text-left">
                <p className="text-xs font-semibold text-[#0C4A6E] dark:text-sky-200">
                  {isId ? 'Pratinjau DEMO (Tidak Dapat Dipindai)' : 'DEMO Preview (Non-Scannable)'}
                </p>
                {sim.ephemeralPairingCode && (
                  <p className="font-mono text-2xl font-bold tracking-widest text-slate-900 dark:text-slate-50">
                    {sim.ephemeralPairingCode}
                  </p>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isId
                    ? 'QR & pairing code tidak pernah disimpan permanen atau dicatat ke log.'
                    : 'QR & pairing codes are never saved permanently or written to logs.'}
                </p>
              </div>
            </div>
          )}

          <div className="mt-5">
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              {isId ? 'Pilih tahap secara manual:' : 'Trigger stage manually:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {PAIRING_STAGES.map((item) => {
                const active = sim.stage === item.stage;
                return (
                  <button
                    key={item.stage}
                    type="button"
                    disabled={isRunningWalk}
                    onClick={() => applyStage(item.stage)}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#0369A1] bg-[#E0F2FE] text-[#0C4A6E] dark:border-sky-500 dark:bg-[#0C4A6E]/50 dark:text-sky-100'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isId ? item.labelId : item.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Real Backend Probe + Transition Log */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              REAL BACKEND TEST
            </p>
            <h3 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {isId ? 'Cek Endpoint Pairing Resmi' : 'Probe Official Pairing Endpoint'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {dataMode === 'remote'
                ? isId
                  ? 'Mode Remote aktif. Mengirim GET /api/v1/whatsapp/status ke server yang dikonfigurasi.'
                  : 'Remote Mode active. Sends GET /api/v1/whatsapp/status to the configured server.'
                : isId
                ? 'Saat ini di Demo Mode. Endpoint backend upstream itsmecuya/cuyara belum menyediakan REST pairing.'
                : 'Currently in Demo Mode. Upstream itsmecuya/cuyara does not yet expose REST pairing endpoints.'}
            </p>
            <button
              type="button"
              onClick={handleProbeReal}
              disabled={isProbing}
              className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isProbing ? 'animate-spin' : ''}`} />
              <span>{isId ? 'Uji GET /api/v1/whatsapp/status' : 'Probe GET /api/v1/whatsapp/status'}</span>
            </button>
            {realProbeMsg && (
              <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                {realProbeMsg}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isId ? 'Riwayat Transisi Sesi' : 'Session Transition Log'}
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">{steps.length}</span>
            </div>
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {steps.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isId ? 'Belum ada simulasi dijalankan.' : 'No pairing transitions executed yet.'}
                </p>
              ) : (
                steps.map((st) => (
                  <div key={st.id} className="flex items-start gap-2.5 px-4 py-2.5 text-xs">
                    {st.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {isId ? st.labelId : st.labelEn}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{st.detail}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
