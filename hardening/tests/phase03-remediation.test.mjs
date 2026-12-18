import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import {
  isBackupPathExcluded,
  PERMANENTLY_DISABLED_PLUGINS,
  resolveSafePluginWritePath,
  scanUntrustedPluginCode,
} from "../src/lib/security/runtime-guards.js";

const REPO_DIR = process.env.CUYARA_P03_DIR || "/tmp/cuyara-p03";

function hasPatchedRepo() {
  return (
    fs.existsSync(path.join(REPO_DIR, "plugins/owner/eval.js")) &&
    fs.existsSync(path.join(REPO_DIR, "src/lib/system/auth-store.js"))
  );
}

function makeShimWorkspace() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-test-"));
  fs.mkdirSync(path.join(work, "src/lib/security"), { recursive: true });
  fs.mkdirSync(path.join(work, "src/lib/core"), { recursive: true });
  fs.mkdirSync(path.join(work, "src/lib/system"), { recursive: true });
  fs.mkdirSync(path.join(work, "plugins/owner"), { recursive: true });
  fs.mkdirSync(path.join(work, "plugins/stalker"), { recursive: true });
  fs.mkdirSync(path.join(work, "node_modules/@rexxhayanasi/elaina-baileys"), { recursive: true });
  fs.mkdirSync(path.join(work, "node_modules/archiver"), { recursive: true });
  fs.mkdirSync(path.join(work, "node_modules/moment-timezone"), { recursive: true });

  fs.writeFileSync(path.join(work, "package.json"), JSON.stringify({ type: "module" }));
  fs.writeFileSync(
    path.join(work, "config.js"),
    "export default { bot: { name: 'CUYARA' }, isOwner: () => true };\n"
  );
  fs.writeFileSync(
    path.join(work, "src/lib/core/error.js"),
    "export default (p, c) => `ERR:${p}${c}`;\n"
  );
  fs.writeFileSync(
    path.join(work, "src/lib/core/logger.js"),
    "export const logger = { info(){}, warn(){}, error(){}, success(){} }; export const chalk = new Proxy({}, { get: () => (s) => s }); export const theme = {};\n"
  );
  fs.writeFileSync(
    path.join(work, "src/lib/core/access-control.js"),
    "export function resolveAccessLevel() { return 'owner'; }\n"
  );
  fs.writeFileSync(
    path.join(work, "src/lib/system/elysia-engine.js"),
    "export const ElysiaEngine = {};\n"
  );
  fs.writeFileSync(
    path.join(work, "node_modules/@rexxhayanasi/elaina-baileys/package.json"),
    JSON.stringify({ name: "@rexxhayanasi/elaina-baileys", type: "module", main: "index.js" })
  );
  fs.writeFileSync(
    path.join(work, "node_modules/@rexxhayanasi/elaina-baileys/index.js"),
    "export const BufferJSON = { replacer: (_k, v) => v, reviver: (_k, v) => v };\nexport const initAuthCreds = () => ({ noiseKey: 'fake' });\nexport const proto = { Message: { AppStateSyncKeyData: { fromObject: (x) => x } } };\n"
  );
  fs.writeFileSync(
    path.join(work, "node_modules/archiver/package.json"),
    JSON.stringify({ name: "archiver", type: "module", main: "index.js" })
  );
  fs.writeFileSync(
    path.join(work, "node_modules/archiver/index.js"),
    "export default () => ({ on(){}, pipe(){}, file(){}, finalize(){} });\n"
  );
  fs.writeFileSync(
    path.join(work, "node_modules/moment-timezone/package.json"),
    JSON.stringify({ name: "moment-timezone", type: "module", main: "index.js" })
  );
  fs.writeFileSync(
    path.join(work, "node_modules/moment-timezone/index.js"),
    "export default () => ({ tz: () => ({ format: () => '2026-12-18' }) });\n"
  );

  const copies = [
    "src/lib/security/runtime-guards.js",
    "src/lib/system/auth-store.js",
    "src/lib/core/plugins.js",
    "plugins/owner/eval.js",
    "plugins/owner/exec.js",
    "plugins/owner/addplugin.js",
    "plugins/owner/ganticode.js",
    "plugins/owner/backupsc.js",
    "plugins/stalker/mlbbstalk.js",
  ];
  for (const rel of copies) {
    fs.copyFileSync(path.join(REPO_DIR, rel), path.join(work, rel));
  }
  return work;
}

test("Helper: resolveSafePluginWritePath & scanUntrustedPluginCode block traversal, symlinks, and risky code", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-plg-"));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-out-"));
  try {
    fs.mkdirSync(path.join(base, "user"), { recursive: true });
    fs.symlinkSync(out, path.join(base, "linkdir"));
    fs.writeFileSync(path.join(out, "evil.js"), "");
    fs.symlinkSync(path.join(out, "evil.js"), path.join(base, "user", "linkfile.js"));

    assert.equal(resolveSafePluginWritePath(base, "user", "hello").ok, true);
    assert.equal(resolveSafePluginWritePath(base, "../etc", "evil").ok, false);
    assert.equal(resolveSafePluginWritePath(base, "user", "../evil").ok, false);
    assert.equal(resolveSafePluginWritePath(base, "user", "a\0b").ok, false);
    assert.equal(resolveSafePluginWritePath(base, ".hidden", "x").ok, false);
    assert.equal(resolveSafePluginWritePath(base, "linkdir", "x").ok, false);
    assert.equal(resolveSafePluginWritePath(base, "user", "linkfile").ok, false);

    assert.equal(scanUntrustedPluginCode("export const config = { name: 'ok' }; export async function handler(m){ m.reply('hi'); }").safe, true);
    assert.equal(scanUntrustedPluginCode("eval('1+1')").safe, false);
    assert.equal(scanUntrustedPluginCode("new Function('return 1')").safe, false);
    assert.equal(scanUntrustedPluginCode("import('child_process')").safe, false);
    assert.equal(scanUntrustedPluginCode("fs.readFileSync('creds.json')").safe, false);
    assert.equal(scanUntrustedPluginCode("console.log(process.env)").safe, false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test("Helper: isBackupPathExcluded excludes credentials, sessions, config, database, storage, nested env, and symlinks", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-bk-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-bkout-"));
  try {
    const safeFiles = ["index.js", "src/handler.js", "plugins/user/ping.js", "assets/logo.png"];
    const secretFiles = [
      ".env",
      ".env.local",
      ".env.production",
      "nested/sub/.env.secret",
      "config.js",
      "storage/session/creds.json",
      "session/keys-pre-key.json",
      "sessions/foo.json",
      "database/users.json",
      "certs/server.pem",
      "certs/private.key",
      ".git/HEAD",
      "backups/old.zip",
    ];
    for (const rel of [...safeFiles, ...secretFiles]) {
      const full = path.join(root, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, "fixture");
    }
    fs.writeFileSync(path.join(outside, "secret.txt"), "outside");
    fs.symlinkSync(path.join(outside, "secret.txt"), path.join(root, "escape-link.txt"));

    for (const rel of safeFiles) {
      assert.equal(isBackupPathExcluded(path.join(root, rel), root), false, `Safe file excluded: ${rel}`);
    }
    for (const rel of [...secretFiles, "escape-link.txt"]) {
      assert.equal(isBackupPathExcluded(path.join(root, rel), root), true, `Secret NOT excluded: ${rel}`);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("PRIORITAS A & D: eval.js, exec.js, and mlbbstalk.js are permanently disabled with frozen config and no RCE code", async (t) => {
  if (!hasPatchedRepo()) {
    t.skip(`Patched repo not found in ${REPO_DIR}`);
    return;
  }
  const work = makeShimWorkspace();
  try {
    for (const rel of ["plugins/owner/eval.js", "plugins/owner/exec.js", "plugins/stalker/mlbbstalk.js"]) {
      const src = fs.readFileSync(path.join(work, rel), "utf8");
      const codeOnly = src.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      assert.doesNotMatch(codeOnly, /\beval\s*\(|new\s+Function|AsyncFunction|child_process|noPrefix|customTrigger|MLBB_SRC_B64/);

      const mod = await import(pathToFileURL(path.join(work, rel)).href);
      assert.equal(mod.config.isEnabled, false);
      assert.equal(Object.isFrozen(mod.config), true);
      assert.ok(PERMANENTLY_DISABLED_PLUGINS.has(mod.config.name));

      // Attempt to mutate config fails in strict ESM
      assert.throws(() => {
        mod.config.isEnabled = true;
      });

      // Even as owner, handler refuses execution safely
      let reply = "";
      await mod.handler({ isOwner: true, text: "1+1", reply: (msg) => { reply = msg; } });
      assert.match(reply, /dinonaktifkan/i);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test("PRIORITAS B: addplugin.js, ganticode.js, and plugins.js enforce deny-by-default, scan, confinement, and no auto hot-reload", async (t) => {
  if (!hasPatchedRepo()) {
    t.skip(`Patched repo not found in ${REPO_DIR}`);
    return;
  }
  const work = makeShimWorkspace();
  const prevCwd = process.cwd();
  const prevWriteEnv = process.env.CUYARA_ALLOW_RUNTIME_PLUGIN_WRITE;
  const prevReloadEnv = process.env.CUYARA_ALLOW_HOT_RELOAD;

  try {
    process.chdir(work);
    delete process.env.CUYARA_ALLOW_RUNTIME_PLUGIN_WRITE;
    delete process.env.CUYARA_ALLOW_HOT_RELOAD;

    const addMod = await import(pathToFileURL(path.join(work, "plugins/owner/addplugin.js")).href);
    const gantiMod = await import(pathToFileURL(path.join(work, "plugins/owner/ganticode.js")).href);
    const pluginsMod = await import(pathToFileURL(path.join(work, "src/lib/core/plugins.js")).href);

    assert.equal(addMod.config.isEnabled, false);
    assert.equal(gantiMod.config.isEnabled, false);

    // Non-owner blocked
    let r = "";
    await addMod.handler({ isOwner: false, reply: (x) => { r = x; } }, {});
    assert.match(r, /Owner/i);

    // Owner blocked by default without env opt-in
    r = "";
    await addMod.handler({ isOwner: true, quoted: { text: "export const config={name:'x'}; export async function handler(){}" }, args: ["x", "user"], reply: (x) => { r = x; } }, {});
    assert.match(r, /dinonaktifkan/i);
    assert.equal(fs.existsSync(path.join(work, "plugins/user/x.js")), false);

    r = "";
    await gantiMod.handler({ isOwner: true, quoted: { text: "export const config={name:'x'}; export async function handler(){}" }, args: ["x", "user"], reply: (x) => { r = x; } }, {});
    assert.match(r, /dinonaktifkan/i);

    // Even with opt-in write flag, risky code is rejected
    process.env.CUYARA_ALLOW_RUNTIME_PLUGIN_WRITE = "1";
    r = "";
    await addMod.handler({
      isOwner: true,
      prefix: ".",
      react: async () => {},
      quoted: { text: "export const config = { name: 'bad', category: 'user' }; export async function handler(){ eval('1'); }" },
      args: ["bad", "user"],
      reply: (x) => { r = x; },
    }, {});
    assert.match(r, /DITOLAK KEAMANAN/i);
    assert.equal(fs.existsSync(path.join(work, "plugins/user/bad.js")), false);

    // Safe plugin written ONLY when opted in, and NOT marked hot-reloaded
    r = "";
    await addMod.handler({
      isOwner: true,
      prefix: ".",
      react: async () => {},
      quoted: { text: "export const config = { name: 'safeone', category: 'user' }; export async function handler(m){ m.reply('ok'); }" },
      args: ["safeone", "user"],
      reply: (x) => { r = x; },
    }, {});
    assert.match(r, /BELUM AKTIF/i);
    assert.match(r, /Dinonaktifkan/i);
    assert.equal(fs.existsSync(path.join(work, "plugins/user/safeone.js")), true);

    // hotReloadPlugin denied by default, refuses escaping path, and refuses disabled security plugin
    const hrDefault = await pluginsMod.hotReloadPlugin(path.join(work, "plugins/user/safeone.js"));
    assert.equal(hrDefault.success, false);
    assert.match(hrDefault.error, /disabled by security policy/i);

    process.env.CUYARA_ALLOW_HOT_RELOAD = "1";
    const hrEscape = await pluginsMod.hotReloadPlugin(path.join(work, "config.js"));
    assert.equal(hrEscape.success, false);
    assert.match(hrEscape.error, /escapes/i);

    const hrDisabled = await pluginsMod.hotReloadPlugin(path.join(work, "plugins/owner/eval.js"));
    assert.equal(hrDisabled.success, false);
    assert.match(hrDisabled.error, /Security-disabled/i);

    // enablePlugin refuses permanently disabled plugin even if registered
    pluginsMod.pluginStore.commands.set("eval", { config: { name: "eval", isEnabled: false } });
    assert.equal(pluginsMod.enablePlugin("eval"), false);
  } finally {
    process.chdir(prevCwd);
    if (prevWriteEnv === undefined) delete process.env.CUYARA_ALLOW_RUNTIME_PLUGIN_WRITE;
    else process.env.CUYARA_ALLOW_RUNTIME_PLUGIN_WRITE = prevWriteEnv;
    if (prevReloadEnv === undefined) delete process.env.CUYARA_ALLOW_HOT_RELOAD;
    else process.env.CUYARA_ALLOW_HOT_RELOAD = prevReloadEnv;
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test("PRIORITAS C: patched plugins/owner/backupsc.js collectBackupFiles excludes all sensitive fixtures and keeps safe files", async (t) => {
  if (!hasPatchedRepo()) {
    t.skip(`Patched repo not found in ${REPO_DIR}`);
    return;
  }
  const work = makeShimWorkspace();
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-bkfix-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-bkext-"));
  try {
    const safe = ["index.js", "src/handler.js", "plugins/user/ping.js", "assets/banner.png"];
    const sensitive = [
      ".env",
      ".env.production",
      "nested/.env.local",
      "config.js",
      "storage/session/creds.json",
      "storage/session/keys-pre-key.json",
      "session/creds.json",
      "database/auth.json",
      "database/secret.db",
      "certs/key.pem",
      "certs/private.key",
      ".git/config",
      "backups/script/prev.zip",
    ];
    for (const rel of [...safe, ...sensitive]) {
      const full = path.join(fixture, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, "dummy-test-data");
    }
    fs.writeFileSync(path.join(outside, "host-secret.txt"), "secret");
    fs.symlinkSync(path.join(outside, "host-secret.txt"), path.join(fixture, "bad-link.txt"));

    const bkMod = await import(pathToFileURL(path.join(work, "plugins/owner/backupsc.js")).href);
    const entries = bkMod.collectBackupFiles(fixture).map((e) => e.relativePath).sort();

    assert.deepEqual(entries, [...safe].sort());
    for (const s of [...sensitive, "bad-link.txt"]) {
      assert.equal(entries.includes(s), false, `Sensitive file leaked into backup: ${s}`);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
    fs.rmSync(fixture, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("PRIORITAS E: patched auth-store.js registers no SIGINT/SIGTERM listeners, drains in order, prevents post-close writes, and reports flush errors", async (t) => {
  if (!hasPatchedRepo()) {
    t.skip(`Patched repo not found in ${REPO_DIR}`);
    return;
  }
  const work = makeShimWorkspace();
  const sessDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-sess-"));

  try {
    const authMod = await import(pathToFileURL(path.join(work, "src/lib/system/auth-store.js")).href + `?t=${Date.now()}`);
    const sigintBefore = process.listenerCount("SIGINT");
    const sigtermBefore = process.listenerCount("SIGTERM");

    const store = authMod.useCompactAuthState(sessDir);
    assert.equal(process.listenerCount("SIGINT"), sigintBefore, "auth-store must NOT register SIGINT listener");
    assert.equal(process.listenerCount("SIGTERM"), sigtermBefore, "auth-store must NOT register SIGTERM listener");

    // Save creds & stop cleanly
    await store.saveCreds();
    await store.state.keys.set({ "pre-key": { "1": { dummy: true } } });
    await store.stop();
    assert.equal(store.isClosed(), true);

    const credsStat1 = fs.statSync(path.join(sessDir, "creds.json")).mtimeMs;
    const keysPath = path.join(sessDir, "keys-pre-key.json");
    assert.equal(fs.existsSync(keysPath), true);

    // Calling stop(), flush(), saveCreds(), keys.set() after stop() must NOT rewrite files
    await new Promise((r) => setTimeout(r, 20));
    await store.saveCreds();
    await store.state.keys.set({ "pre-key": { "2": { dummy: true } } });
    await store.flush();
    await store.stop();
    const credsStat2 = fs.statSync(path.join(sessDir, "creds.json")).mtimeMs;
    assert.equal(credsStat2, credsStat1, "No write allowed after stop()");
    const keysData = JSON.parse(fs.readFileSync(keysPath, "utf8"));
    assert.equal("2" in keysData, false, "Post-close key write must be ignored");

    // Verify flush error propagation honestly via real failing path (replace creds.json with a directory)
    const errDir = fs.mkdtempSync(path.join(os.tmpdir(), "cuyara-p03-errsess-"));
    try {
      const errStore = authMod.useCompactAuthState(errDir);
      fs.mkdirSync(path.join(errDir, "creds.json"));
      await errStore.saveCreds();
      await assert.rejects(() => errStore.stop(), /EISDIR|EPERM|rename/i);
    } finally {
      fs.rmSync(errDir, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
    fs.rmSync(sessDir, { recursive: true, force: true });
  }
});

test("PRIORITAS E (OS Signal Race): SIGINT & SIGTERM drain active handlers BEFORE auth-store flushes", async (t) => {
  if (!hasPatchedRepo()) {
    t.skip(`Patched repo not found in ${REPO_DIR}`);
    return;
  }
  const work = makeShimWorkspace();
  try {
    for (const sig of ["SIGINT", "SIGTERM"]) {
      const sessDir = fs.mkdtempSync(path.join(os.tmpdir(), `cuyara-p03-${sig}-`));
      try {
        const script = `
          import { useCompactAuthState, shutdownAllAuthStores } from ${JSON.stringify(pathToFileURL(path.join(work, "src/lib/system/auth-store.js")).href)};
          import { BoundedHandlerRunner, GracefulShutdownCoordinator } from ${JSON.stringify(pathToFileURL(path.join(work, "src/lib/security/runtime-guards.js")).href)};
          const events = [];
          const store = useCompactAuthState(${JSON.stringify(sessDir)});
          const origStop = store.stop.bind(store);
          const runner = new BoundedHandlerRunner({ maxConcurrency: 2, maxQueueSize: 4, timeoutMs: 2000 });
          const activeHandler = runner.submit(async () => {
            await new Promise((r) => setTimeout(r, 80));
            await store.saveCreds();
            events.push("handler_finished");
          });
          const coord = new GracefulShutdownCoordinator([
            { name: "drain", fn: async () => { await runner.drain(1000); events.push("drain_done"); } },
            { name: "auth_stop", fn: async () => { events.push("auth_stop_start"); await shutdownAllAuthStores(); events.push("auth_stop_done"); } },
          ]);
          process.on(${JSON.stringify(sig)}, async () => {
            const summary = await coord.run(${JSON.stringify(sig)});
            await activeHandler;
            console.log(JSON.stringify({ events, errors: summary.errors.length, closed: store.isClosed() }));
            process.exit(summary.errors.length > 0 ? 1 : 0);
          });
          setTimeout(() => console.log("READY"), 20);
          setInterval(() => {}, 1000);
        `;
        const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        let err = "";
        child.stdout.on("data", (d) => {
          out += d.toString();
          if (out.includes("READY") && !child._sent) {
            child._sent = true;
            process.kill(child.pid, sig);
          }
        });
        child.stderr.on("data", (d) => { err += d.toString(); });
        const code = await new Promise((resolve) => child.on("close", resolve));
        assert.equal(code, 0, `Exit ${code} stderr=${err}`);
        const report = JSON.parse(out.trim().split("\n").pop());
        assert.equal(report.errors, 0);
        assert.equal(report.closed, true);
        assert.deepEqual(report.events, ["handler_finished", "drain_done", "auth_stop_start", "auth_stop_done"]);
      } finally {
        fs.rmSync(sessDir, { recursive: true, force: true });
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
