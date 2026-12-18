# CUYARA — Phase 0.1 Runtime Security & Reliability Hardening

- **Target upstream**: `https://github.com/itsmecuya/cuyara`
- **Pinned baseline commit**: `cd92f4ae69a409cf634ce3caac511390e94d1570` (`2026-12-18T22:03:44Z`)
- **Original bot creator**: SURYA ALFARIZKY — `@ITSME.CUYA`
- **Status**: **Patch siap ditinjau & lolos `git apply --check` lokal; BELUM diterapkan ke upstream.** Phase 0 belum selesai sampai patch diterapkan dan diuji pada clone lokal repositori upstream.

## Isi Artefak

| File | Fungsi |
| --- | --- |
| `src/lib/security/runtime-guards.js` | Guard keamanan & keandalan zero-dependency Phase 0.1 + 0.3 (`detectDangerousShortcut`, `resolveSafeLsTarget`, `isSafeLsEntry`, `convertOggToWavSafe` + `AbortSignal`, `MessageIdempotencyCache`, `BoundedHandlerRunner` dengan laporan drain jujur, `GracefulShutdownCoordinator`, `isBackupPathExcluded`, `resolveSafePluginWritePath`, `scanUntrustedPluginCode`, `createDisabledSecurityHandler`). |
| `patches/01-phase0-upstream-hardening.patch` | Unified diff Phase 0.1 terhadap baseline commit `cd92f4ae69a409cf634ce3caac511390e94d1570` untuk 5 file: `index.js`, `src/connection.js`, `src/handler.js`, `src/lib/data/database.js`, dan `plugins/owner/ls.js`. |
| `patches/02-phase03-critical-remediation.patch` | Unified diff lanjutan Phase 0.3 (diterapkan di atas patch `01`) untuk 9 file: `plugins/owner/eval.js`, `plugins/owner/exec.js`, `plugins/owner/addplugin.js`, `plugins/owner/ganticode.js`, `plugins/owner/backupsc.js`, `plugins/stalker/mlbbstalk.js`, `src/lib/core/plugins.js`, `src/lib/system/auth-store.js`, dan `index.js`. |
| `tests/phase0-regression.test.mjs` | Suite pengujian unit & integrasi Phase 0.1 berbasis `node --test` (mock-only, tanpa mengirim pesan WhatsApp). |
| `tests/phase03-remediation.test.mjs` | Suite pengujian regresi Phase 0.3 (`eval`/`exec`, `addplugin`/`ganticode`/`plugins.js`, `backupsc`, `mlbbstalk`, serta race `SIGINT`/`SIGTERM` `auth-store`). |

## Ringkasan Keputusan Teknis Phase 0.1

1. **False Positive `detectDangerousShortcut()`**:
   - Semua blok eksekusi arbitrary JS & shell (`>>`, `!!`, `$`, `=>`, `>`, `ls`) tetap dihapus total dari `src/handler.js` tanpa pengecualian role owner.
   - Kutipan biasa (`> halo semua`, `> 100`), pesan kasual (`ls`, `ls halo`), nominal mata uang (`$50`, `$100`), dan command berprefix (`.ls`, `.ping`, `.menu`, `.calc`) tidak diblokir.
   - `shouldNotify` bernilai `false` secara default agar pesan mencurigakan tidak memicu spam auto-reply.
2. **Konsolidasi Deduplikasi**:
   - `processedMessages` (`NodeCache` 30 detik tanpa batas ukuran) di `src/connection.js` diganti dengan `MessageIdempotencyCache` (TTL 5 menit, batas 5.000 entri, key ter-scope `bot:chat:sender:msgId`) yang mencakup `status@broadcast`, pesan normal, dan `editedMessage`.
   - `connection.js` mengirim `{ deduplicated: true }` ke `onMessage` sehingga jalur utama hanya melakukan deduplikasi **satu kali**. `handler.js` tetap memiliki fallback cache hanya untuk pemanggilan langsung yang melewati `connection.js`.
   - Kedua timer dibersihkan lewat `disposeConnectionCaches()` dan `disposeMessageIdempotency()` saat shutdown.
3. **Batas Jaminan Graceful Shutdown & `AbortSignal`**:
   - `messageHandler` memeriksa `options.signal?.aborted` di titik masuk, setelah `serialize()`, sebelum proses VN (dan meneruskan `signal` ke `convertOggToWavSafe` dan `axios.post`), serta sebelum `plugin.handler()`.
   - Karena Promise JavaScript tidak dapat menghentikan paksa loop sinkron atau plugin non-kooperatif, `BoundedHandlerRunner.drain()` mengembalikan `{ drained, remainingActive, droppedQueued }` secara jujur dan `index.js` mencatat peringatan jika masih ada handler aktif yang belum selesai.
4. **Pembersihan Timer & Flush Tunggal Database**:
   - `Database.stop()` / `close()` menghentikan `flushTimer`, memblokir flush baru, melepas listener `exit`/`beforeExit`, menunggu semua `_asyncWrite` yang sedang berjalan, lalu menjalankan `flushAll()` tepat satu kali.
5. **Pengamanan Plugin `.ls` (`plugins/owner/ls.js`)**:
   - Memverifikasi `m.isOwner === true` secara defensif di dalam `handler(m)`.
   - Menggunakan `resolveSafeLsTarget()` (`path.resolve` + `fs.realpathSync`) untuk memblokir `..`, path absolut, null byte, symlink keluar direktori, dan path sensitif (`.env`, `config.js`, `storage`, `session`, `creds.json`, `keys-*.json`, `.git`, `database`, `node_modules`).
   - Entri sensitif dan symlink yang keluar `baseDir` juga disembunyikan dari daftar `.ls .`.

## Cara Menerapkan di Clone Lokal Upstream

```bash
git clone https://github.com/itsmecuya/cuyara.git
cd cuyara
git checkout -b security/phase0-hardening cd92f4ae69a409cf634ce3caac511390e94d1570

mkdir -p src/lib/security
cp /path/to/hardening/src/lib/security/runtime-guards.js src/lib/security/runtime-guards.js

git apply --check --verbose /path/to/hardening/patches/01-phase0-upstream-hardening.patch
git apply /path/to/hardening/patches/01-phase0-upstream-hardening.patch

node --check index.js src/connection.js src/handler.js src/lib/data/database.js plugins/owner/ls.js src/lib/security/runtime-guards.js
```
