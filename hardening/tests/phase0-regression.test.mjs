import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import {
  BoundedHandlerRunner,
  convertOggToWavSafe,
  detectDangerousShortcut,
  GracefulShutdownCoordinator,
  isSafeLsEntry,
  MAX_VN_AUDIO_BYTES,
  MessageIdempotencyCache,
  resolveSafeLsTarget,
  validateTempAudioPaths,
} from "../src/lib/security/runtime-guards.js";

const BASELINE_DIR = process.env.CUYARA_BASELINE_DIR || "/tmp/p01";
const PATCH_FILE = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "../patches/01-phase0-upstream-hardening.patch"
);
const RUNTIME_GUARDS_FILE = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "../src/lib/security/runtime-guards.js"
);

function createPatchedWorkspace() {
  const required = [
    "index.js",
    "src/connection.js",
    "src/handler.js",
    "src/lib/data/database.js",
    "plugins/owner/ls.js",
  ];
  for (const rel of required) {
    if (!fs.existsSync(path.join(BASELINE_DIR, rel))) return null;
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p01-int-"));
  for (const rel of required) {
    const dest = path.join(workDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(BASELINE_DIR, rel), dest);
  }

  const guardsDest = path.join(workDir, "src/lib/security/runtime-guards.js");
  fs.mkdirSync(path.dirname(guardsDest), { recursive: true });
  fs.copyFileSync(RUNTIME_GUARDS_FILE, guardsDest);

  execFileSync("git", ["init", "-q"], { cwd: workDir });
  execFileSync("git", ["apply", "--check", PATCH_FILE], { cwd: workDir });
  execFileSync("git", ["apply", PATCH_FILE], { cwd: workDir });
  return workDir;
}

test("detectDangerousShortcut blocks unambiguous RCE/eval/shell patterns silently without auto-reply spam", () => {
  const dangerous = [
    [">> return process.env", ">>"],
    ["!! global.config", "!!"],
    ["$ whoami; rm -rf /", "$"],
    ["$whoami", "$"],
    ["$ cat /etc/passwd", "$"],
    ["$(id)", "$"],
    ["=> 1 + 1", "=>"],
    ["> console.log('hi')", ">"],
    ["> process.env", ">"],
    ["> await db.save()", ">"],
    ["> return 42", ">"],
    ["ls -la /etc", "ls"],
    ["ls /etc", "ls"],
    ["LS ..", "ls"],
    ["ls ../storage", "ls"],
  ];
  for (const [input, expectedShortcut] of dangerous) {
    const res = detectDangerousShortcut(input);
    assert.equal(res.blocked, true, `Expected blocked for: ${input}`);
    assert.equal(res.shortcut, expectedShortcut, `Unexpected shortcut for: ${input}`);
    assert.ok(res.reason);
    assert.equal(res.shouldNotify, false, `Must not spam auto-reply for: ${input}`);
  }
});

test("detectDangerousShortcut allows normal quotes, casual ls, currency, and prefixed plugin commands", () => {
  const safeInputs = [
    "> halo semua",
    "> 100",
    "> Setuju banget dengan ide ini",
    "> iya betul",
    "ls",
    "ls halo",
    "ls apa kabar",
    "lsposed module info",
    "$50",
    "$100",
    "$9.99",
    "$1,200.50",
    ".ping",
    ".menu",
    ".sticker",
    ".calc 2+2",
    ".ls",
    ".ls plugins/user",
    "halo semua",
    "",
  ];
  for (const input of safeInputs) {
    const res = detectDangerousShortcut(input);
    assert.equal(res.blocked, false, `Unexpected false-positive block for: ${input}`);
    assert.equal(res.shouldNotify, false);
  }
});

test("validateTempAudioPaths blocks traversal, absolute paths, shell metacharacters, and null bytes", () => {
  const tmpDir = path.join(os.tmpdir(), "cuyara-vn-test-dir");
  assert.doesNotThrow(() => validateTempAudioPaths(tmpDir, "vncmd_abc.ogg", "vncmd_abc.wav"));

  const badNames = [
    "../etc/passwd.ogg",
    "/tmp/evil.ogg",
    "foo;rm -rf.ogg",
    "foo$(id).wav",
    "foo`whoami`.ogg",
    "foo\0.ogg",
    "script.sh",
    "sub/file.ogg",
  ];
  for (const bad of badNames) {
    assert.throws(() => validateTempAudioPaths(tmpDir, bad, "vncmd_ok.wav"));
  }
});

test("convertOggToWavSafe enforces execFile shell:false, size cap, temp cleanup, and AbortSignal cancellation", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-vn-safe-"));
  let capturedCmd = null;
  let capturedArgs = null;
  let capturedOpts = null;

  try {
    const fakeBuffer = Buffer.alloc(2048, 1);
    const controller = new AbortController();
    const wavOut = await convertOggToWavSafe({
      tmpDir,
      buffer: fakeBuffer,
      signal: controller.signal,
      execFileImpl: (cmd, args, opts, cb) => {
        capturedCmd = cmd;
        capturedArgs = args;
        capturedOpts = opts;
        fs.writeFileSync(args[args.length - 1], Buffer.from("RIFF_FAKE_WAV"));
        cb(null);
      },
    });

    assert.equal(capturedCmd, "ffmpeg");
    assert.equal(capturedOpts.shell, false);
    assert.equal(capturedOpts.signal, controller.signal);
    assert.ok(capturedOpts.timeout > 0);
    assert.ok(Array.isArray(capturedArgs));
    assert.equal(wavOut.toString(), "RIFF_FAKE_WAV");
    assert.deepEqual(fs.readdirSync(tmpDir), []);

    // Pre-aborted signal fails before writing or spawning ffmpeg
    const aborted = new AbortController();
    aborted.abort();
    let spawned = false;
    await assert.rejects(
      () =>
        convertOggToWavSafe({
          tmpDir,
          buffer: fakeBuffer,
          signal: aborted.signal,
          execFileImpl: (_cmd, _args, _opts, cb) => {
            spawned = true;
            cb(null);
          },
        }),
      (err) => err.name === "AbortError"
    );
    assert.equal(spawned, false);
    assert.deepEqual(fs.readdirSync(tmpDir), []);

    // Oversized file rejected before spawning ffmpeg
    await assert.rejects(() =>
      convertOggToWavSafe({
        tmpDir,
        buffer: Buffer.alloc(MAX_VN_AUDIO_BYTES + 1, 1),
        execFileImpl: (_cmd, _args, _opts, cb) => {
          spawned = true;
          cb(null);
        },
      })
    );
    assert.equal(spawned, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("MessageIdempotencyCache deduplicates retries, handles TTL/maxSize, allows missing IDs, and disposes cleanly", () => {
  let now = 1_000;
  const cache = new MessageIdempotencyCache({
    ttlMs: 5_000,
    maxSize: 2,
    cleanupIntervalMs: 60_000,
    nowFn: () => now,
  });

  assert.ok(cache.timer !== null);
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", "MSG-1"), false);
  now += 1_500;
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", "MSG-1"), true);
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", "MSG-2"), false);
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", ""), false);
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", null), false);
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", "MSG-3"), false);
  assert.equal(cache.size, 2);

  now += 6_000;
  assert.equal(cache.isDuplicateAndMark("bot1", "chat1", "u1", "MSG-3"), false);
  cache.dispose();
  assert.equal(cache.timer, null);
  assert.equal(cache.size, 0);
});

test("resolveSafeLsTarget & isSafeLsEntry confine .ls against traversal, symlinks, and sensitive paths", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-ls-base-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-ls-out-"));

  try {
    fs.mkdirSync(path.join(root, "plugins/user"), { recursive: true });
    fs.writeFileSync(path.join(root, "plugins/user/ping.js"), "export default {};");
    fs.mkdirSync(path.join(root, "storage/session"), { recursive: true });
    fs.writeFileSync(path.join(root, "storage/session/creds.json"), "{}");
    fs.writeFileSync(path.join(root, "storage/session/keys-123.json"), "{}");
    fs.writeFileSync(path.join(root, ".env"), "SECRET=1");
    fs.writeFileSync(path.join(root, "config.js"), "export default {};");
    fs.mkdirSync(path.join(root, ".git"), { recursive: true });
    fs.mkdirSync(path.join(root, "database"), { recursive: true });
    fs.writeFileSync(path.join(outside, "secret.txt"), "top-secret");

    fs.symlinkSync(path.join(outside, "secret.txt"), path.join(root, "escape-link.txt"));
    fs.symlinkSync(
      path.join(root, "storage/session/creds.json"),
      path.join(root, "creds-link.json")
    );

    assert.equal(resolveSafeLsTarget(root, ".").ok, true);
    assert.equal(resolveSafeLsTarget(root, "plugins/user").ok, true);
    assert.equal(resolveSafeLsTarget(root, "plugins/user/ping.js").ok, true);

    const blockedCases = [
      ["..", "path_escape"],
      ["../" + path.basename(outside), "path_escape"],
      ["/etc", "absolute_path"],
      ["/etc/passwd", "absolute_path"],
      ["C:\\Windows", "absolute_path"],
      ["plugins\0/user", "null_byte"],
      ["escape-link.txt", "symlink_escape"],
      ["creds-link.json", "sensitive_path"],
      [".env", "sensitive_path"],
      [".env.production", "sensitive_path"],
      ["config.js", "sensitive_path"],
      ["storage", "sensitive_path"],
      ["storage/session", "sensitive_path"],
      ["storage/session/creds.json", "sensitive_path"],
      ["storage/session/keys-123.json", "sensitive_path"],
      [".git", "sensitive_path"],
      ["database", "sensitive_path"],
    ];

    for (const [target, expectedReason] of blockedCases) {
      const res = resolveSafeLsTarget(root, target);
      assert.equal(res.ok, false, `Expected blocked for target: ${target}`);
      assert.equal(res.reason, expectedReason, `Unexpected reason for target: ${target}`);
    }

    const realRoot = fs.realpathSync(root);
    assert.equal(isSafeLsEntry(realRoot, realRoot, "plugins"), true);
    assert.equal(isSafeLsEntry(realRoot, realRoot, ".env"), false);
    assert.equal(isSafeLsEntry(realRoot, realRoot, "config.js"), false);
    assert.equal(isSafeLsEntry(realRoot, realRoot, "storage"), false);
    assert.equal(isSafeLsEntry(realRoot, realRoot, "escape-link.txt"), false);
    assert.equal(isSafeLsEntry(realRoot, realRoot, "creds-link.json"), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("BoundedHandlerRunner rejects after shutdown and honestly reports unfinished non-cooperative handlers", async () => {
  const runner = new BoundedHandlerRunner({
    maxConcurrency: 1,
    maxQueueSize: 2,
    timeoutMs: 5_000,
  });

  let releaseStuck;
  const stuckPromise = runner.submit(
    () =>
      new Promise((resolve) => {
        releaseStuck = () => resolve("eventually-done");
      })
  );
  const queuedPromise = runner.submit(() => Promise.resolve("should-drop"));

  // Drain with short timeout: queued dropped, stuck handler reported unfinished honestly
  const drainReport = await runner.drain(40);
  assert.equal(drainReport.drained, false);
  assert.equal(drainReport.remainingActive, 1);
  assert.equal(drainReport.droppedQueued, 1);

  const queuedResult = await queuedPromise;
  assert.equal(queuedResult.ok, false);
  assert.equal(queuedResult.reason, "shutting_down");

  const lateResult = await runner.submit(() => Promise.resolve("late"));
  assert.equal(lateResult.ok, false);
  assert.equal(lateResult.reason, "shutting_down");

  // Resolve stuck task so process exits cleanly
  releaseStuck();
  const stuckResult = await stuckPromise;
  assert.equal(stuckResult.ok, true);
  assert.equal(runner.stats().activeCount, 0);
});

test("GracefulShutdownCoordinator executes ordered single-flight cleanup", async () => {
  const order = [];
  let dbClosed = 0;
  let authFlushed = 0;

  const coordinator = new GracefulShutdownCoordinator([
    { name: "stop_intake_and_drain", fn: () => order.push("stop_intake_and_drain") },
    { name: "stop_watchdog", fn: () => order.push("stop_watchdog") },
    { name: "dispose_dedup_caches", fn: () => order.push("dispose_dedup_caches") },
    { name: "close_whatsapp_socket", fn: async () => order.push("close_whatsapp_socket") },
    {
      name: "flush_auth_store",
      fn: async () => {
        authFlushed++;
        order.push("flush_auth_store");
      },
    },
    {
      name: "close_database",
      fn: async () => {
        dbClosed++;
        order.push("close_database");
      },
    },
  ]);

  const [res1, res2] = await Promise.all([
    coordinator.run("SIGINT"),
    coordinator.run("SIGTERM"),
  ]);

  assert.equal(res1, res2);
  assert.equal(dbClosed, 1);
  assert.equal(authFlushed, 1);
  assert.deepEqual(order, [
    "stop_intake_and_drain",
    "stop_watchdog",
    "dispose_dedup_caches",
    "close_whatsapp_socket",
    "flush_auth_store",
    "close_database",
  ]);
});

test("INTEGRATION: patched plugins/owner/ls.js enforces owner check, symlink confinement, and hides secrets", async (t) => {
  const workDir = createPatchedWorkspace();
  if (!workDir) {
    t.skip(`Baseline files not found in ${BASELINE_DIR}`);
    return;
  }

  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-ls-sandbox-"));
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-ls-outside-"));
  const prevCwd = process.cwd();

  try {
    fs.mkdirSync(path.join(sandboxDir, "plugins/user"), { recursive: true });
    fs.writeFileSync(path.join(sandboxDir, "plugins/user/menu.js"), "// menu");
    fs.writeFileSync(path.join(sandboxDir, ".env"), "API_KEY=secret");
    fs.mkdirSync(path.join(sandboxDir, "storage/session"), { recursive: true });
    fs.writeFileSync(path.join(sandboxDir, "storage/session/creds.json"), "{}");
    fs.writeFileSync(path.join(outsideDir, "host.txt"), "host");
    fs.symlinkSync(path.join(outsideDir, "host.txt"), path.join(sandboxDir, "link-out.txt"));

    const lsMod = await import(pathToFileURL(path.join(workDir, "plugins/owner/ls.js")).href);
    process.chdir(sandboxDir);

    // Non-owner blocked inside handler(m)
    let nonOwnerReply = "";
    await lsMod.handler({
      isOwner: false,
      text: "plugins/user",
      reply: (msg) => {
        nonOwnerReply = msg;
      },
    });
    assert.match(nonOwnerReply, /khusus Owner/i);

    // Owner sees safe folder and NOT sensitive files or escaping symlinks
    let ownerReply = "";
    await lsMod.handler({
      isOwner: true,
      text: ".",
      reply: (msg) => {
        ownerReply = msg;
      },
    });
    assert.match(ownerReply, /plugins\//);
    assert.doesNotMatch(ownerReply, /\.env/);
    assert.doesNotMatch(ownerReply, /storage/);
    assert.doesNotMatch(ownerReply, /link-out\.txt/);

    // Traversal and symlink escape blocked via real buildLsOutput
    assert.match(lsMod.buildLsOutput("../" + path.basename(outsideDir)), /ditolak|di luar/i);
    assert.match(lsMod.buildLsOutput("link-out.txt"), /symlink/i);
    assert.match(lsMod.buildLsOutput("storage/session/creds.json"), /sensitif/i);
    assert.match(lsMod.buildLsOutput("plugins/user"), /menu\.js/);
  } finally {
    process.chdir(prevCwd);
    fs.rmSync(sandboxDir, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test("INTEGRATION: patched src/lib/data/database.js stops flushTimer, awaits in-flight writes, and avoids double flush", async (t) => {
  const workDir = createPatchedWorkspace();
  if (!workDir) {
    t.skip(`Baseline files not found in ${BASELINE_DIR}`);
    return;
  }

  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-db-int-"));

  try {
    // Provide lightweight local shims for config.js and logger.js imported by database.js
    fs.writeFileSync(path.join(workDir, "config.js"), "export default {};\n");
    fs.mkdirSync(path.join(workDir, "src/lib/core"), { recursive: true });
    fs.writeFileSync(
      path.join(workDir, "src/lib/core/logger.js"),
      "export const logger = { info() {}, warn() {}, error() {}, success() {} };\n"
    );

    const dbMod = await import(
      pathToFileURL(path.join(workDir, "src/lib/data/database.js")).href + `?t=${Date.now()}`
    );
    const db = new dbMod.Database(dbDir);

    let writeCalls = 0;
    const usersPath = path.join(dbDir, "users.json");
    db.stores.users = {
      adapter: { filename: usersPath },
      data: { u1: { name: "Cuya" } },
      write() {
        writeCalls++;
        fs.writeFileSync(usersPath, JSON.stringify(this.data, null, 2), "utf8");
      },
      read() {},
    };

    const exitCountBefore = process.listenerCount("exit");
    const beforeExitCountBefore = process.listenerCount("beforeExit");

    db.startFlushTimer();
    assert.ok(db.flushTimer !== null);
    db.registerShutdownHooks();
    assert.equal(process.listenerCount("exit"), exitCountBefore + 1);
    assert.equal(process.listenerCount("beforeExit"), beforeExitCountBefore + 1);

    // Trigger an in-flight async write and call stop() concurrently
    db.markDirty("users");
    const inFlight = db._asyncWrite("users");
    await db.stop();
    await inFlight;

    assert.equal(db.closed, true);
    assert.equal(db.flushTimer, null);
    assert.equal(process.listenerCount("exit"), exitCountBefore);
    assert.equal(process.listenerCount("beforeExit"), beforeExitCountBefore);
    assert.equal(writeCalls, 1, "Expected exactly one final synchronous flush during stop()");

    // Calling stop() or save() again must NOT double-flush
    await db.stop();
    await db.save();
    db.startFlushTimer();
    db.flushDirty();
    assert.equal(db.flushTimer, null);
    assert.equal(writeCalls, 1);

    // Verify persisted file content matches
    const saved = JSON.parse(fs.readFileSync(usersPath, "utf8"));
    assert.deepEqual(saved, { u1: { name: "Cuya" } });
  } finally {
    fs.rmSync(dbDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test("INTEGRATION: patched index.js, connection.js, and handler.js wire AbortSignal, single-source dedup, and shutdown cleanly", (t) => {
  const workDir = createPatchedWorkspace();
  if (!workDir) {
    t.skip(`Baseline files not found in ${BASELINE_DIR}`);
    return;
  }

  try {
    const indexSrc = fs.readFileSync(path.join(workDir, "index.js"), "utf8");
    const connSrc = fs.readFileSync(path.join(workDir, "src/connection.js"), "utf8");
    const handlerSrc = fs.readFileSync(path.join(workDir, "src/handler.js"), "utf8");

    // No RCE or dead leftover symbols in patched handler.js
    assert.doesNotMatch(handlerSrc, /AsyncFunction|child_process|\bexec\(|debounceMessage|cleanupCmdVnFiles/);
    assert.match(handlerSrc, /if \(signal\?\.aborted\) return;/);
    assert.match(handlerSrc, /convertOggToWavSafe\(\{[\s\S]*?signal,/);
    assert.match(handlerSrc, /axios\.post\([\s\S]*?signal,/);
    assert.match(handlerSrc, /if \(!options\.deduplicated && messageIdempotency\.isDuplicateAndMark/);
    assert.match(handlerSrc, /if \(dangerousShortcut\.shouldNotify\)/);
    assert.match(handlerSrc, /disposeMessageIdempotency/);

    // Consolidated dedup and reconnect suppression in patched connection.js
    assert.doesNotMatch(connSrc, /processedMessages/);
    assert.match(connSrc, /connectionMessageIdempotency = new MessageIdempotencyCache\(\)/);
    assert.match(connSrc, /options\.onMessage\(msg, currentSock, \{ deduplicated: true \}\)/);
    assert.match(connSrc, /options\.onMessage\(syntheticMsg, currentSock, \{ deduplicated: true \}\)/);
    assert.match(connSrc, /if \(isShuttingDown\) return null;/);
    assert.match(connSrc, /if \(isShuttingDown\) return;/);
    assert.match(connSrc, /disposeConnectionCaches/);
    assert.match(connSrc, /async function shutdownConnection\(\{ flushAuth = true \} = \{\}\)/);

    // Graceful shutdown wiring in patched index.js
    assert.match(indexSrc, /disposeConnectionCaches\(\); disposeMessageIdempotency\(\);/);
    assert.match(indexSrc, /shutdownConnection\(\{ flushAuth: false \}\)/);
    assert.match(indexSrc, /await store\.flush\(\)/);
    assert.match(indexSrc, /await db\.stop\(\)/);
    assert.match(indexSrc, /remainingActive/);
    assert.match(indexSrc, /NOT forcibly cancelled/);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
