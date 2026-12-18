# CUYARA Bot Manager — Native Android App

Remote management client untuk mengelola bot WhatsApp **CUYARA Automation** (`https://github.com/itsmecuya/cuyara`) dari perangkat Android.

- **Application ID:** `com.cuyara.botmanager`
- **Minimum SDK:** Android 8.0 (API 26)
- **Target / Compile SDK:** API 35
- **Original Creator / Developer:** **SURYA ALFARIZKY — `@ITSME.CUYA`** (`itsmecuya`)

---

## Arsitektur & Teknologi

- **UI:** Kotlin 2.0.21 + Jetpack Compose (Material 3 BOM `2024.12.01`)
- **Navigasi:** Navigation Compose (`Dashboard`, `Bot Control`, `Plugins`, `Activity`, `Settings`, dan sub-screen `WhatsApp Connection`)
- **State & Concurrency:** MVVM (`CuyaraViewModel`), Kotlin Coroutines, `StateFlow` / `SharedFlow`
- **Networking:** Retrofit `2.11.0` + `kotlinx-serialization-json:1.7.3` + OkHttp `4.12.0` (REST + WebSocket)
- **Storage:** Preferences DataStore (`1.1.1`) untuk preferensi non-rahasia
- **Security:** Android Keystore AES-256-GCM (`SecureCredentialStore.kt`) untuk enkripsi API token, HTTPS wajib pada release build, cleartext HTTP dibatasi hanya untuk loopback lokal pada debug build, redaksi log otomatis, dan penghapusan kode pairing sementara saat meninggalkan layar
- **DI:** `AppContainer.kt` manual yang memisahkan `RemoteRepository` dan `MockRepository` (Demo Mode)

## Status Integrasi Backend

Repository upstream `https://github.com/itsmecuya/cuyara` saat ini **belum** menyediakan REST API atau WebSocket server manajemen (`/api/v1/*`). Aplikasi ini otomatis berjalan pada **Demo Mode** yang berlabel jelas hingga backend adapter tersedia.

## Dokumentasi Terkait

- [`BUILD_GUIDE.md`](./BUILD_GUIDE.md) — Cara membuka di Android Studio dan menjalankan `assembleDebug` serta unit test.
- [`docs/BACKEND_API_CONTRACT.md`](./docs/BACKEND_API_CONTRACT.md) — Kontrak REST API, WebSocket, enum JSON, dan autentikasi.
- [`ANDROID_VALIDATION_REPORT.md`](./ANDROID_VALIDATION_REPORT.md) — Hasil audit statis, perbaikan yang diterapkan, keamanan, dan blocker lingkungan.
