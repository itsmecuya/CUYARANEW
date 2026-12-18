import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, Shield } from 'lucide-react';
import { CUYARA_REPO_META } from '../lib/cuyaraCatalog';
import { validateServerUrl } from '../lib/cuyaraLogic';
import { getStrings } from '../lib/i18n';
import type {
  AndroidFileEntry,
  AppLanguage,
  ConnectionState,
  DataMode,
  ThemeMode,
} from '../lib/types';

interface SettingsViewProps {
  language: AppLanguage;
  themeMode: ThemeMode;
  dataMode: DataMode;
  connectionState: ConnectionState;
  serverUrl: string;
  hasToken: boolean;
  allowDevLoopback: boolean;
  autoRefresh: boolean;
  notificationsEnabled: boolean;
  connectionFeedback: string | null;
  onSaveConnection: (url: string, token: string, allowLoopback: boolean) => void;
  onTestConnection: (url: string, token: string, allowLoopback: boolean) => void;
  onClearToken: () => void;
  onSwitchDemo: () => void;
  onThemeChange: (mode: ThemeMode) => void;
  onLanguageChange: (lang: AppLanguage) => void;
  onAutoRefreshChange: (enabled: boolean) => void;
  onNotificationsChange: (enabled: boolean) => void;
}

export function SettingsView({
  language,
  themeMode,
  dataMode,
  connectionState,
  serverUrl,
  hasToken,
  allowDevLoopback,
  autoRefresh,
  notificationsEnabled,
  connectionFeedback,
  onSaveConnection,
  onTestConnection,
  onClearToken,
  onSwitchDemo,
  onThemeChange,
  onLanguageChange,
  onAutoRefreshChange,
  onNotificationsChange,
}: SettingsViewProps) {
  const t = getStrings(language);
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [tokenInput, setTokenInput] = useState('');
  const [loopbackInput, setLoopbackInput] = useState(allowDevLoopback);
  const [urlError, setUrlError] = useState<string | null>(null);

  // Android Source Explorer state
  const [androidFiles, setAndroidFiles] = useState<AndroidFileEntry[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setUrlInput(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    let cancelled = false;
    setLoadingFiles(true);
    fetch('/api/android/tree')
      .then((res) => (res.ok ? res.json() : { files: [] }))
      .then((data) => {
        if (!cancelled && Array.isArray(data.files)) {
          setAndroidFiles(data.files);
          if (data.files.length > 0) {
            setSelectedFile(data.files[0].path);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setAndroidFiles([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingFiles(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedFile) return;
    let cancelled = false;
    fetch(`/api/android/file?path=${encodeURIComponent(selectedFile)}`)
      .then((res) => (res.ok ? res.json() : { content: '' }))
      .then((data) => {
        if (!cancelled) setFileContent(data.content || '');
      })
      .catch(() => {
        if (!cancelled) setFileContent('');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFile]);

  const handleSave = () => {
    const check = validateServerUrl(urlInput, loopbackInput);
    if (!check.valid) {
      setUrlError(language === 'id' ? check.reasonId ?? 'URL tidak valid' : check.reasonEn ?? 'Invalid URL');
      return;
    }
    setUrlError(null);
    onSaveConnection(check.normalizedUrl!, tokenInput, loopbackInput);
    setTokenInput('');
  };

  const handleTest = () => {
    const check = validateServerUrl(urlInput, loopbackInput);
    if (!check.valid) {
      setUrlError(language === 'id' ? check.reasonId ?? 'URL tidak valid' : check.reasonEn ?? 'Invalid URL');
      return;
    }
    setUrlError(null);
    onTestConnection(check.normalizedUrl!, tokenInput, loopbackInput);
  };

  const handleCopyCode = async () => {
    if (!fileContent) return;
    await navigator.clipboard.writeText(fileContent).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFile = () => {
    if (!selectedFile || !fileContent) return;
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile.split('/').pop() || 'file.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-panel-enter space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.settings.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Server Connection */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E] lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.connectionTitle}
            </h2>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {dataMode === 'demo' ? 'Demo Mode' : t.status[connectionState]}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="settings-server-url"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.settings.serverUrl}
              </label>
              <input
                id="settings-server-url"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlError(null);
                }}
                placeholder="https://bot.domain-anda.com"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="settings-api-token"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.settings.apiToken} {hasToken ? '· (Stored)' : ''}
              </label>
              <input
                id="settings-api-token"
                type="password"
                autoComplete="off"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={hasToken ? '••••••••••••••••' : 'Bearer token'}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-100"
              />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {t.settings.apiTokenHint}
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={loopbackInput}
                onChange={(e) => setLoopbackInput(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0369A1]"
              />
              <span>{t.settings.devLoopback}</span>
            </label>

            {urlError && (
              <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                {urlError}
              </p>
            )}

            {connectionFeedback && (
              <p className="text-sm font-medium text-[#0369A1] dark:text-sky-400">
                {connectionFeedback}
              </p>
            )}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[42px] rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075985]"
              >
                {t.common.save}
              </button>
              <button
                type="button"
                onClick={handleTest}
                className="min-h-[42px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {t.settings.testConnection}
              </button>
              <button
                type="button"
                onClick={onSwitchDemo}
                className="min-h-[42px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {t.settings.useDemoMode}
              </button>
              {hasToken && (
                <button
                  type="button"
                  onClick={onClearToken}
                  className="min-h-[42px] rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-300 dark:hover:bg-rose-950/30"
                >
                  {t.settings.clearToken}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Preferences & Attribution */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E]">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.preferencesTitle}
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.settings.theme}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
                  {(['system', 'light', 'dark'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onThemeChange(mode)}
                      className={`min-h-[34px] rounded-md px-2 text-xs font-medium transition-colors ${
                        themeMode === mode
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111A2E] dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {mode === 'system'
                        ? t.settings.themeSystem
                        : mode === 'light'
                        ? t.settings.themeLight
                        : t.settings.themeDark}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.settings.language}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => onLanguageChange('id')}
                    className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                      language === 'id'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111A2E] dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    Bahasa Indonesia
                  </button>
                  <button
                    type="button"
                    onClick={() => onLanguageChange('en')}
                    className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                      language === 'en'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111A2E] dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  {t.settings.autoRefresh}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoRefresh}
                  aria-label={t.settings.autoRefresh}
                  onClick={() => onAutoRefreshChange(!autoRefresh)}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                    autoRefresh ? 'bg-[#0369A1]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      autoRefresh ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  {t.settings.notifications}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsEnabled}
                  aria-label={t.settings.notifications}
                  onClick={() => onNotificationsChange(!notificationsEnabled)}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                    notificationsEnabled ? 'bg-[#0369A1]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      notificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-base font-semibold">{t.settings.aboutTitle}</h2>
            </div>
            <div className="mt-3 space-y-1 text-sm text-slate-600 dark:text-slate-400">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                CUYARA Bot Manager · v1.0.0
              </p>
              <p>Application ID: <span className="font-mono text-xs">com.cuyara.botmanager</span></p>
              <p>
                Created and developed by <strong className="text-slate-900 dark:text-slate-100">{CUYARA_REPO_META.creatorName}</strong>
              </p>
              <p>
                GitHub: <span className="font-mono text-xs">{CUYARA_REPO_META.githubUser}</span> · {CUYARA_REPO_META.creatorHandle}
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Native Android Kotlin Source & Backend API Contract Inspector */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              <FileCode2 className="h-4 w-4 text-[#0369A1] dark:text-sky-400" />
              <span>{t.settings.androidTitle}</span>
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t.settings.androidSubtitle}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {androidFiles.length} files in /android
          </span>
        </div>

        <p className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-slate-900/70 dark:text-slate-400">
          {t.settings.envNotice}
        </p>

        {/* Backend API Contract Table */}
        <div className="mt-5 overflow-x-auto border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="grid grid-cols-1 gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2">
            {CUYARA_REPO_META.apiEndpoints.map((ep) => (
              <div
                key={`${ep.method}-${ep.path}`}
                className="flex items-center justify-between gap-3 border-b border-slate-100 py-1.5 dark:border-slate-800/70"
              >
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  <span className="font-semibold text-[#0369A1] dark:text-sky-400">{ep.method}</span>{' '}
                  {ep.path}
                </span>
                <span className="truncate text-right text-slate-500 dark:text-slate-400">
                  {ep.note}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* File Picker + Viewer */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-12 dark:border-slate-800">
          <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-[#0B1120] lg:col-span-4">
            {loadingFiles ? (
              <p className="p-3 text-xs text-slate-500">Loading /android...</p>
            ) : androidFiles.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">No files found.</p>
            ) : (
              androidFiles.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedFile(file.path)}
                  className={`block w-full truncate rounded-md px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                    selectedFile === file.path
                      ? 'bg-[#0369A1] text-white'
                      : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {file.path}
                </button>
              ))
            )}
          </div>

          <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-950 lg:col-span-8 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
              <span className="truncate font-mono text-xs text-slate-300">
                {selectedFile ?? 'Select a file'}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-200 hover:bg-slate-800"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadFile}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="max-h-72 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-100">
              {fileContent}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
