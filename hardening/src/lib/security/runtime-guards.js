/**
 * CUYARA — Phase 0.1 Critical Runtime Security & Reliability Hardening
 * Original Bot Creator: SURYA ALFARIZKY — @ITSME.CUYA (https://github.com/itsmecuya/cuyara)
 *
 * Pure, zero-dependency ESM module designed to drop cleanly into
 * src/lib/security/runtime-guards.js inside itsmecuya/cuyara.
 */

import { execFile } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const MAX_VN_AUDIO_BYTES = 500 * 1024;
export const DEFAULT_FFMPEG_TIMEOUT_MS = 15_000;
export const DEFAULT_HANDLER_TIMEOUT_MS = 60_000;
export const DEFAULT_MAX_CONCURRENCY = 8;
export const DEFAULT_MAX_QUEUE_SIZE = 64;
export const DEFAULT_IDEMPOTENCY_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_IDEMPOTENCY_MAX_SIZE = 5_000;

export const DANGEROUS_SHORTCUTS = Object.freeze([">>", "!!", "$", "=>", ">", "ls"]);

const SHELL_SHORTCUT_PATTERN = /^\$(?:\s+[A-Za-z0-9_./~"'`($-]|[A-Za-z_./~`($-])/;

const JS_GT_STATEMENT_PATTERN =
  /^>\s*(?:await\b|return\b|const\b|let\b|var\b|async\b|function\b|class\b|import(?:\s|\()|require\s*\(|export\b|throw\b|try\s*\{|for\s*\(|while\s*\(|new\s+[A-Z]|process\b|globalThis\b|global\b|Buffer\b|console\.|fs\.|path\.|os\.|child_process\b|eval\s*\(|Function\s*\(|sock\.|db\.|config\.|getDatabase\b|m\.(?:reply|chat|sender|key|message|body)\b|\(\s*\{|\[)/i;

const SHELL_LS_PATTERN = /^ls\s+(?:-[a-zA-Z]+|\/|\.\.|~|\.[\\/])/i;

/**
 * Detect unambiguous prefix-less eval / shell / filesystem shortcuts found in src/handler.js.
 *
 * Security invariants:
 * - Arbitrary eval and shell execution blocks are deleted from src/handler.js altogether,
 *   so NO message can ever evaluate JavaScript or execute OS commands regardless of owner role.
 * - Normal conversational quotes starting with ">" (e.g. "> halo semua", "> 100"),
 *   casual "ls" / "ls halo", currency strings (e.g. "$50"), and prefixed plugin commands
 *   (".ls", ".ping", ".menu", ".calc") are NOT falsely blocked.
 * - `shouldNotify` is always `false` so suspicious chat messages do not trigger auto-reply spam.
 *
 * @param {string} rawBody
 * @returns {{ blocked: boolean, shortcut: string | null, reason: string | null, shouldNotify: boolean }}
 */
export function detectDangerousShortcut(rawBody) {
  const allow = { blocked: false, shortcut: null, reason: null, shouldNotify: false };
  if (typeof rawBody !== "string") return allow;

  const trimmed = rawBody.trim();
  if (!trimmed) return allow;

  if (trimmed.startsWith(">>")) {
    return {
      blocked: true,
      shortcut: ">>",
      reason: "Arbitrary JavaScript execution via WhatsApp is disabled.",
      shouldNotify: false,
    };
  }
  if (trimmed.startsWith("!!")) {
    return {
      blocked: true,
      shortcut: "!!",
      reason: "Arbitrary JavaScript inspection/eval via WhatsApp is disabled.",
      shouldNotify: false,
    };
  }
  if (trimmed.startsWith("=>")) {
    return {
      blocked: true,
      shortcut: "=>",
      reason: "Arbitrary JavaScript expression eval via WhatsApp is disabled.",
      shouldNotify: false,
    };
  }
  if (SHELL_SHORTCUT_PATTERN.test(trimmed)) {
    return {
      blocked: true,
      shortcut: "$",
      reason: "OS shell execution via WhatsApp is disabled.",
      shouldNotify: false,
    };
  }
  if (JS_GT_STATEMENT_PATTERN.test(trimmed)) {
    return {
      blocked: true,
      shortcut: ">",
      reason: "Arbitrary JavaScript statement eval via WhatsApp is disabled.",
      shouldNotify: false,
    };
  }
  if (SHELL_LS_PATTERN.test(trimmed)) {
    return {
      blocked: true,
      shortcut: "ls",
      reason: "Prefix-less shell directory listing shortcut is disabled.",
      shouldNotify: false,
    };
  }

  return allow;
}

const SENSITIVE_DIR_SEGMENTS = new Set([
  ".git",
  "storage",
  "session",
  "sessions",
  "database",
  "node_modules",
]);

const SENSITIVE_FILE_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /^creds\.json$/i,
  /^keys-.*\.json$/i,
  /^config\.js$/i,
  /\.pem$/i,
  /\.key$/i,
  /^id_rsa(?:\.pub)?$/i,
];

/**
 * Returns true if any segment in a relative path refers to sensitive runtime state,
 * credentials, session data, or configuration secrets.
 */
export function isSensitiveLsPath(relativePath) {
  if (!relativePath || relativePath === ".") return false;
  const segments = relativePath
    .split(/[\\/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const lower = seg.toLowerCase();
    if (SENSITIVE_DIR_SEGMENTS.has(lower)) return true;
    for (const pattern of SENSITIVE_FILE_PATTERNS) {
      if (pattern.test(seg)) return true;
    }
  }
  return false;
}

function isWithinBaseDir(realBase, candidate) {
  return candidate === realBase || candidate.startsWith(realBase + path.sep);
}

/**
 * Strictly validate and resolve a user-supplied target path for `.ls` inside `baseDir`.
 * Blocks null bytes, absolute paths, `..` traversal, symlink escapes (via realpathSync),
 * and sensitive runtime/session/config paths.
 *
 * @param {string} baseDir
 * @param {string} rawTarget
 * @param {{ fsImpl?: typeof fs }} [options]
 * @returns {{ ok: boolean, reason?: string, message?: string, baseDir?: string, targetPath?: string, relativePath?: string }}
 */
export function resolveSafeLsTarget(baseDir, rawTarget = "", options = {}) {
  const fsImpl = options.fsImpl || fs;
  if (typeof baseDir !== "string" || !baseDir.trim()) {
    return { ok: false, reason: "invalid_base", message: "Base directory tidak valid." };
  }

  const raw = String(rawTarget || "").trim();
  if (raw.includes("\0")) {
    return { ok: false, reason: "null_byte", message: "Path mengandung karakter terlarang." };
  }

  const relInput = raw || ".";
  if (path.isAbsolute(relInput) || /^[a-zA-Z]:[\\/]/.test(relInput) || relInput.startsWith("\\\\")) {
    return { ok: false, reason: "absolute_path", message: "Path absolut tidak diizinkan." };
  }

  const realBase = fsImpl.realpathSync(path.resolve(baseDir));
  const resolvedCandidate = path.resolve(realBase, relInput);
  if (!isWithinBaseDir(realBase, resolvedCandidate)) {
    return { ok: false, reason: "path_escape", message: "Akses di luar direktori bot ditolak." };
  }

  const preliminaryRel = path.relative(realBase, resolvedCandidate) || ".";
  if (isSensitiveLsPath(preliminaryRel)) {
    return { ok: false, reason: "sensitive_path", message: "Akses ke path sensitif diblokir." };
  }

  if (!fsImpl.existsSync(resolvedCandidate)) {
    return { ok: false, reason: "not_found", message: `Path tidak ditemukan: \`${relInput}\`` };
  }

  const realTarget = fsImpl.realpathSync(resolvedCandidate);
  if (!isWithinBaseDir(realBase, realTarget)) {
    return { ok: false, reason: "symlink_escape", message: "Symlink mengarah ke luar direktori bot." };
  }

  const relativePath = path.relative(realBase, realTarget) || ".";
  if (isSensitiveLsPath(relativePath)) {
    return { ok: false, reason: "sensitive_path", message: "Akses ke path sensitif diblokir." };
  }

  return {
    ok: true,
    baseDir: realBase,
    targetPath: realTarget,
    relativePath,
  };
}

/**
 * Helper to check whether a directory entry inside `baseDir` is safe to display in `.ls`.
 */
export function isSafeLsEntry(realBase, parentDir, entryName, fsImpl = fs) {
  if (!entryName || entryName.includes("\0")) return false;
  const candidate = path.join(parentDir, entryName);
  const relCandidate = path.relative(realBase, candidate);
  if (isSensitiveLsPath(relCandidate)) return false;

  try {
    const realEntry = fsImpl.realpathSync(candidate);
    if (!isWithinBaseDir(realBase, realEntry)) return false;
    const realRel = path.relative(realBase, realEntry);
    if (isSensitiveLsPath(realRel)) return false;
    return true;
  } catch {
    return false;
  }
}

const SAFE_TMP_FILENAME = /^[A-Za-z0-9._-]+\.(ogg|wav)$/;

/**
 * Validate and resolve temporary audio file paths strictly inside tmpDir.
 */
export function validateTempAudioPaths(tmpDir, inputName, outputName) {
  if (typeof tmpDir !== "string" || !tmpDir.trim()) {
    throw new Error("Invalid temporary directory.");
  }
  const baseDir = path.resolve(tmpDir);

  for (const name of [inputName, outputName]) {
    if (
      typeof name !== "string" ||
      !SAFE_TMP_FILENAME.test(name) ||
      name.includes("..") ||
      name.includes("/") ||
      name.includes("\\") ||
      name.includes("\0")
    ) {
      throw new Error("Rejected unsafe temporary audio filename.");
    }
  }

  const inputPath = path.resolve(baseDir, inputName);
  const outputPath = path.resolve(baseDir, outputName);

  if (
    !inputPath.startsWith(baseDir + path.sep) ||
    !outputPath.startsWith(baseDir + path.sep)
  ) {
    throw new Error("Temporary audio path escaped allowed directory.");
  }

  return { baseDir, inputPath, outputPath };
}

/**
 * Generate collision-free temporary filenames for concurrent voice notes.
 */
export function createSafeVnFilenames() {
  const token = crypto.randomUUID();
  return {
    inputName: `vncmd_${token}.ogg`,
    outputName: `vncmd_${token}.wav`,
  };
}

/**
 * Safe wrapper around FFmpeg using execFile (never invokes a shell).
 * Honors cooperative AbortSignal before writing temp files and during execution.
 */
export async function convertOggToWavSafe({
  tmpDir,
  buffer,
  maxBytes = MAX_VN_AUDIO_BYTES,
  timeoutMs = DEFAULT_FFMPEG_TIMEOUT_MS,
  signal,
  execFileImpl = execFile,
  fsImpl = fs,
}) {
  if (signal?.aborted) {
    const err = new Error("Audio conversion aborted before start.");
    err.name = "AbortError";
    throw err;
  }
  if (!Buffer.isBuffer(buffer)) {
    throw new Error("Audio buffer is invalid.");
  }
  if (buffer.length <= 1000) {
    throw new Error("Audio buffer is too small.");
  }
  if (buffer.length > maxBytes) {
    throw new Error(`Audio buffer exceeds max allowed size (${maxBytes} bytes).`);
  }

  const { inputName, outputName } = createSafeVnFilenames();
  const { baseDir, inputPath, outputPath } = validateTempAudioPaths(
    tmpDir,
    inputName,
    outputName
  );

  if (!fsImpl.existsSync(baseDir)) {
    fsImpl.mkdirSync(baseDir, { recursive: true });
  }

  const cleanup = () => {
    for (const filePath of [inputPath, outputPath]) {
      try {
        if (fsImpl.existsSync(filePath)) fsImpl.unlinkSync(filePath);
      } catch {
        // Ignore cleanup failures for already-removed temp files
      }
    }
  };

  try {
    fsImpl.writeFileSync(inputPath, buffer);
    await new Promise((resolve, reject) => {
      const execOptions = {
        shell: false,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
      };
      if (signal) execOptions.signal = signal;

      execFileImpl(
        "ffmpeg",
        ["-y", "-i", inputPath, "-ar", "16000", "-ac", "1", "-f", "wav", outputPath],
        execOptions,
        (err) => (err ? reject(err) : resolve())
      );
    });
    if (signal?.aborted) {
      const err = new Error("Audio conversion aborted after ffmpeg.");
      err.name = "AbortError";
      throw err;
    }
    return fsImpl.readFileSync(outputPath);
  } finally {
    cleanup();
  }
}

/**
 * TTL + bounded-size message idempotency cache keyed by bot:chat:sender:messageId.
 * Messages without an ID are allowed through (never falsely deduplicated).
 * Used as the consolidated deduplication mechanism in connection.js and standalone handler.js.
 */
export class MessageIdempotencyCache {
  constructor({
    ttlMs = DEFAULT_IDEMPOTENCY_TTL_MS,
    maxSize = DEFAULT_IDEMPOTENCY_MAX_SIZE,
    cleanupIntervalMs = 60_000,
    nowFn = () => Date.now(),
  } = {}) {
    this.ttlMs = ttlMs;
    this.maxSize = maxSize;
    this.nowFn = nowFn;
    this.entries = new Map();
    this.timer = null;

    if (cleanupIntervalMs > 0) {
      this.timer = setInterval(() => this.prune(), cleanupIntervalMs);
      if (this.timer.unref) this.timer.unref();
    }
  }

  /**
   * Returns true if duplicate (already seen within TTL), false if new or missing ID.
   */
  isDuplicateAndMark(botId, chatId, senderId, messageId) {
    if (!messageId || typeof messageId !== "string" || !messageId.trim()) {
      return false;
    }

    const now = this.nowFn();
    const key = `${botId || "unknown"}:${chatId || "unknown"}:${senderId || "unknown"}:${messageId.trim()}`;
    const existing = this.entries.get(key);

    if (existing !== undefined && now - existing < this.ttlMs) {
      return true;
    }

    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxSize) {
      this.prune(now);
      while (this.entries.size >= this.maxSize) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) break;
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, now);
    return false;
  }

  prune(now = this.nowFn()) {
    const cutoff = now - this.ttlMs;
    for (const [k, ts] of this.entries) {
      if (ts <= cutoff) this.entries.delete(k);
    }
  }

  get size() {
    return this.entries.size;
  }

  clear() {
    this.entries.clear();
  }

  dispose() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.entries.clear();
  }
}

/**
 * Bounded concurrency runner with queue limit, clean timeout timer teardown,
 * cooperative AbortSignal propagation, and honest graceful shutdown draining.
 *
 * Limitation: JavaScript Promises cannot forcibly preempt non-cooperative synchronous
 * loops or plugins that ignore `AbortSignal`. When `drain()` exceeds `maxWaitMs`,
 * it reports `{ drained: false, remainingActive, droppedQueued }` honestly instead
 * of claiming unfinished work was cancelled.
 */
export class BoundedHandlerRunner {
  constructor({
    maxConcurrency = DEFAULT_MAX_CONCURRENCY,
    maxQueueSize = DEFAULT_MAX_QUEUE_SIZE,
    timeoutMs = DEFAULT_HANDLER_TIMEOUT_MS,
  } = {}) {
    this.maxConcurrency = maxConcurrency;
    this.maxQueueSize = maxQueueSize;
    this.timeoutMs = timeoutMs;
    this.activeCount = 0;
    this.accepting = true;
    this.queue = [];
    this.drainWaiters = [];
  }

  submit(taskFn) {
    if (!this.accepting) {
      return Promise.resolve({ ok: false, reason: "shutting_down", abortedSignalSent: false });
    }
    if (this.activeCount < this.maxConcurrency) {
      return this._run(taskFn);
    }
    if (this.queue.length >= this.maxQueueSize) {
      return Promise.resolve({ ok: false, reason: "queue_full", abortedSignalSent: false });
    }
    return new Promise((resolve) => {
      this.queue.push({ taskFn, resolve });
    });
  }

  async _run(taskFn) {
    this.activeCount++;
    const controller = new AbortController();
    let timer = null;
    let timedOut = false;

    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort(new Error("Handler timeout"));
          reject(new Error("Handler timeout"));
        }, this.timeoutMs);
        if (timer.unref) timer.unref();
      });

      const value = await Promise.race([
        Promise.resolve().then(() => taskFn(controller.signal)),
        timeoutPromise,
      ]);

      return { ok: true, value, abortedSignalSent: false };
    } catch (error) {
      return {
        ok: false,
        reason: timedOut ? "timeout" : "error",
        error,
        abortedSignalSent: timedOut,
      };
    } finally {
      if (timer) clearTimeout(timer);
      this.activeCount--;
      this._pump();
    }
  }

  _pump() {
    while (this.accepting && this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      this._run(next.taskFn).then(next.resolve);
    }
    if (this.activeCount === 0 && this.queue.length === 0 && this.drainWaiters.length > 0) {
      const waiters = this.drainWaiters.splice(0);
      for (const resolve of waiters) resolve(true);
    }
  }

  beginShutdown() {
    this.accepting = false;
    const dropped = this.queue.splice(0);
    for (const item of dropped) {
      item.resolve({ ok: false, reason: "shutting_down", abortedSignalSent: false });
    }
    return dropped.length;
  }

  /**
   * Stop accepting new tasks, drop queued tasks, and wait up to `maxWaitMs` for
   * active tasks to finish. Always reports remaining unfinished active work honestly.
   *
   * @param {number} [maxWaitMs=5000]
   * @returns {Promise<{ drained: boolean, remainingActive: number, droppedQueued: number }>}
   */
  async drain(maxWaitMs = 5_000) {
    const droppedQueued = this.beginShutdown();
    if (this.activeCount === 0) {
      return { drained: true, remainingActive: 0, droppedQueued };
    }

    let timer = null;
    const drainedPromise = new Promise((resolve) => {
      this.drainWaiters.push(resolve);
    });
    const timeoutPromise = new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), maxWaitMs);
    });

    try {
      const drained = await Promise.race([drainedPromise, timeoutPromise]);
      return {
        drained: Boolean(drained) && this.activeCount === 0,
        remainingActive: this.activeCount,
        droppedQueued,
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  stats() {
    return {
      activeCount: this.activeCount,
      queuedCount: this.queue.length,
      accepting: this.accepting,
    };
  }
}

/**
 * Single-flight graceful shutdown coordinator preventing duplicate cleanup races.
 */
export class GracefulShutdownCoordinator {
  constructor(steps = []) {
    this.steps = steps;
    this.shutdownPromise = null;
    this.completedSteps = [];
    this.errors = [];
  }

  run(signal = "SHUTDOWN") {
    if (this.shutdownPromise) return this.shutdownPromise;

    this.shutdownPromise = (async () => {
      for (const step of this.steps) {
        try {
          await step.fn(signal);
          this.completedSteps.push(step.name);
        } catch (error) {
          this.errors.push({
            step: step.name,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return {
        signal,
        completedSteps: [...this.completedSteps],
        errors: [...this.errors],
      };
    })();

    return this.shutdownPromise;
  }

  get isShuttingDown() {
    return this.shutdownPromise !== null;
  }
}

// ---------------------------------------------------------------------------
// Phase 0.3 — Critical Security Remediation Helpers
// ---------------------------------------------------------------------------

const BACKUP_EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  "tmp",
  "temp",
  ".cache",
  ".npm",
  ".yarn",
  "dist",
  "coverage",
  "__pycache__",
  "build",
  "storage",
  "session",
  "sessions",
  "database",
  "backup",
  "backups",
]);

const BACKUP_EXCLUDED_FILES = new Set([
  "creds.json",
  "config.js",
  "package-lock.json",
  "yarn.lock",
  ".npmrc",
  ".gitignore",
  "boot_final.log",
  "bot_log.txt",
  "error.txt",
  "changelog.txt",
  "update.txt",
  "changelog.md",
]);

const BACKUP_EXCLUDED_FILE_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /^keys-.*\.json$/i,
  /\.pem$/i,
  /\.key$/i,
  /^id_rsa(?:\.pub)?$/i,
  /\.sqlite(?:\d*|-wal|-shm)?$/i,
  /\.db(?:-wal|-shm)?$/i,
];

/**
 * Normalize a path relative to `basePath` and return true if it should be excluded
 * from source-code backup archives (credentials, sessions, env files, keys, config,
 * database, storage, nested sensitive dirs, and escaping/sensitive symlinks).
 */
export function isBackupPathExcluded(fullPath, basePath, options = {}) {
  const fsImpl = options.fsImpl || fs;
  const excludeExtensions = options.excludeExtensions || null;

  if (!fullPath || !basePath) return true;
  const resolvedBase = path.resolve(basePath);
  const resolvedFull = path.resolve(fullPath);

  if (resolvedFull !== resolvedBase && !resolvedFull.startsWith(resolvedBase + path.sep)) {
    return true;
  }

  const relRaw = path.relative(resolvedBase, resolvedFull);
  if (!relRaw || relRaw === ".") return false;
  if (relRaw.startsWith("..") || path.isAbsolute(relRaw)) return true;

  const segments = relRaw.replace(/\\/g, "/").split("/").filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const lower = seg.toLowerCase();
    if (BACKUP_EXCLUDED_DIRS.has(lower)) return true;
    if (BACKUP_EXCLUDED_FILES.has(lower)) return true;
    for (const pat of BACKUP_EXCLUDED_FILE_PATTERNS) {
      if (pat.test(seg)) return true;
    }
  }

  const fileName = segments[segments.length - 1];
  const ext = path.extname(fileName).toLowerCase();
  if (excludeExtensions && excludeExtensions.has(ext)) return true;

  // Reject symlinks escaping basePath or pointing to excluded sensitive targets.
  try {
    const lstat = fsImpl.lstatSync(resolvedFull);
    if (lstat.isSymbolicLink()) {
      return true;
    }
    if (fsImpl.existsSync(resolvedBase)) {
      const realBase = fsImpl.realpathSync(resolvedBase);
      const realFull = fsImpl.realpathSync(resolvedFull);
      if (realFull !== realBase && !realFull.startsWith(realBase + path.sep)) {
        return true;
      }
      const realRel = path.relative(realBase, realFull);
      if (realRel && realRel !== ".") {
        const realSegments = realRel.replace(/\\/g, "/").split("/").filter(Boolean);
        for (const seg of realSegments) {
          const lower = seg.toLowerCase();
          if (BACKUP_EXCLUDED_DIRS.has(lower) || BACKUP_EXCLUDED_FILES.has(lower)) return true;
          for (const pat of BACKUP_EXCLUDED_FILE_PATTERNS) {
            if (pat.test(seg)) return true;
          }
        }
      }
    }
  } catch {
    return true;
  }

  return false;
}

const SAFE_PLUGIN_SEGMENT = /^[a-z0-9][a-z0-9_-]{0,48}$/;

/**
 * Strictly confine runtime plugin write/replace paths inside `pluginsDir`.
 * Blocks traversal, hidden names, invalid characters, null bytes, and symlink escapes.
 */
export function resolveSafePluginWritePath(pluginsDir, rawFolder, rawFileName, options = {}) {
  const fsImpl = options.fsImpl || fs;
  if (typeof pluginsDir !== "string" || !pluginsDir.trim()) {
    return { ok: false, reason: "invalid_base", message: "Direktori plugins tidak valid." };
  }

  const folderRaw = String(rawFolder || "").trim();
  const fileRaw = String(rawFileName || "").trim();
  if (folderRaw.includes("\0") || fileRaw.includes("\0")) {
    return { ok: false, reason: "null_byte", message: "Nama file atau folder mengandung karakter terlarang." };
  }
  if (
    folderRaw.includes("..") ||
    folderRaw.includes("/") ||
    folderRaw.includes("\\") ||
    fileRaw.includes("..") ||
    fileRaw.includes("/") ||
    fileRaw.includes("\\")
  ) {
    return { ok: false, reason: "path_traversal", message: "Path traversal ditolak." };
  }

  const folderName = folderRaw.toLowerCase();
  const fileName = fileRaw.toLowerCase().replace(/\.js$/, "");
  if (!SAFE_PLUGIN_SEGMENT.test(folderName) || !SAFE_PLUGIN_SEGMENT.test(fileName)) {
    return {
      ok: false,
      reason: "invalid_name",
      message: "Nama folder/file plugin hanya boleh berisi huruf kecil, angka, '-', atau '_'.",
    };
  }

  const realBase = fsImpl.realpathSync(path.resolve(pluginsDir));
  const folderPath = path.resolve(realBase, folderName);
  const filePath = path.resolve(folderPath, `${fileName}.js`);

  if (!folderPath.startsWith(realBase + path.sep) || !filePath.startsWith(realBase + path.sep)) {
    return { ok: false, reason: "path_escape", message: "Target penulisan keluar dari direktori plugins." };
  }

  if (fsImpl.existsSync(folderPath)) {
    const lstatFolder = fsImpl.lstatSync(folderPath);
    if (lstatFolder.isSymbolicLink()) {
      return { ok: false, reason: "symlink_escape", message: "Folder plugin berbentuk symlink ditolak." };
    }
    const realFolder = fsImpl.realpathSync(folderPath);
    if (!realFolder.startsWith(realBase + path.sep)) {
      return { ok: false, reason: "symlink_escape", message: "Folder plugin mengarah ke luar direktori plugins." };
    }
  }

  if (fsImpl.existsSync(filePath)) {
    const lstatFile = fsImpl.lstatSync(filePath);
    if (lstatFile.isSymbolicLink()) {
      return { ok: false, reason: "symlink_escape", message: "File plugin berbentuk symlink ditolak." };
    }
    const realFile = fsImpl.realpathSync(filePath);
    if (!realFile.startsWith(realBase + path.sep)) {
      return { ok: false, reason: "symlink_escape", message: "File plugin mengarah ke luar direktori plugins." };
    }
  }

  return { ok: true, baseDir: realBase, folderName, fileName, folderPath, filePath };
}

const UNTRUSTED_PLUGIN_PATTERNS = [
  { id: "eval", regex: /\beval\s*\(/i },
  { id: "new_function", regex: /\bnew\s+Function\b/ },
  { id: "async_function_ctor", regex: /\bAsyncFunction\b/ },
  { id: "child_process", regex: /\bchild_process\b/ },
  { id: "process_env", regex: /\bprocess\.env\b/ },
  { id: "session_creds", regex: /(?:creds\.json|keys-.*\.json|storage\/session)/i },
  { id: "config_js_write", regex: /config\.js/i },
  { id: "fs_destructive", regex: /\bfs(?:\.promises)?\.(?:writeFile|unlink|rm|rmdir|rename)\w*\s*\(/ },
];

/**
 * Scan candidate plugin source code for high-risk patterns before allowing staging.
 * NOTE: Static scanning is defense-in-depth, NOT a sandbox.
 */
export function scanUntrustedPluginCode(code) {
  if (typeof code !== "string" || !code.trim()) {
    return { safe: false, findings: ["empty_code"] };
  }
  const findings = [];
  for (const rule of UNTRUSTED_PLUGIN_PATTERNS) {
    if (rule.regex.test(code)) findings.push(rule.id);
  }
  return { safe: findings.length === 0, findings };
}

export const PERMANENTLY_DISABLED_PLUGINS = Object.freeze(
  new Set(["eval", "exec", "mlbbstalk"])
);

/**
 * Returns a deny-by-default handler that refuses execution regardless of sender role.
 */
export function createDisabledSecurityHandler(featureName, reason) {
  const safeReason =
    reason || `Fitur "${featureName}" dinonaktifkan secara permanen demi keamanan runtime.`;
  return async function disabledHandler(m) {
    return m?.reply?.(`🚫 ${safeReason}`);
  };
}

