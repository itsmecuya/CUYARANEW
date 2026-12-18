import { useEffect } from 'react';
import { ArrowLeft, RefreshCw, ShieldCheck, Wifi } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { AppLanguage, ConnectionState, NavTab, WhatsAppPairingInfo } from '../lib/types';

interface WhatsAppConnectionViewProps {
  language: AppLanguage;
  connectionState: ConnectionState;
  whatsappInfo: WhatsAppPairingInfo;
  isActionRunning: boolean;
  onBack: (tab: NavTab) => void;
  onRefreshPairing: () => void;
  onReconnect: () => void;
  onClearEphemeral: () => void;
}

/** Deterministic SVG grid pattern strictly representing a non-scannable Demo placeholder */
function DemoQrMatrix() {
  const cells: boolean[] = [];
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      const isCorner = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
      cells.push(isCorner || ((r * 7 + c * 13) % 5 === 0));
    }
  }
  return (
    <svg
      viewBox="0 0 110 110"
      className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700"
      role="img"
      aria-label="Non-scannable demo QR preview"
    >
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={(idx % 11) * 10 + 1}
            y={Math.floor(idx / 11) * 10 + 1}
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

export function WhatsAppConnectionView({
  language,
  connectionState,
  whatsappInfo,
  isActionRunning,
  onBack,
  onRefreshPairing,
  onReconnect,
  onClearEphemeral,
}: WhatsAppConnectionViewProps) {
  const t = getStrings(language);

  useEffect(() => {
    return () => {
      onClearEphemeral();
    };
  }, [onClearEphemeral]);

  return (
    <div className="animate-panel-enter space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={() => onBack('dashboard')}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#0369A1] hover:underline dark:text-sky-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.common.back}</span>
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            {t.whatsapp.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.whatsapp.subtitle}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.whatsapp.pairingStatus}
              </p>
              <p className="mt-1 font-display text-xl font-semibold capitalize text-slate-900 dark:text-slate-100">
                {whatsappInfo.state.replace('_', ' ')}
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.whatsapp.ephemeralBadge}
            </span>
          </div>

          {!whatsappInfo.endpointAvailable && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
              <p className="font-semibold">{t.whatsapp.missingBackendTitle}</p>
              <p className="mt-1 text-amber-900/90 dark:text-amber-200/90">
                {t.whatsapp.missingBackendBody}
              </p>
            </div>
          )}

          {(whatsappInfo.qrPayload || whatsappInfo.pairingCode) && (
            <div className="mt-6 flex flex-col items-center gap-5 border-t border-slate-100 pt-6 sm:flex-row sm:items-start dark:border-slate-800">
              <DemoQrMatrix />
              <div className="space-y-3 text-center sm:text-left">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.whatsapp.qrLabel}
                </p>
                {whatsappInfo.pairingCode && (
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.whatsapp.pairingCodeLabel}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-slate-900 dark:text-slate-50">
                      {whatsappInfo.pairingCode}
                    </p>
                  </div>
                )}
                {connectionState === 'demo_mode' && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Placeholder non-scannable preview only. Never persisted to disk.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button
              type="button"
              disabled={isActionRunning}
              onClick={onRefreshPairing}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075985] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isActionRunning ? 'animate-spin' : ''}`} />
              <span>{t.whatsapp.refreshQr}</span>
            </button>
            <button
              type="button"
              disabled={isActionRunning}
              onClick={onReconnect}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Wifi className="h-4 w-4" />
              <span>{t.whatsapp.reconnect}</span>
            </button>
          </div>
        </div>

        <aside className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-5">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.whatsapp.securityTitle}
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t.whatsapp.securityBody}
          </p>
        </aside>
      </div>
    </div>
  );
}
