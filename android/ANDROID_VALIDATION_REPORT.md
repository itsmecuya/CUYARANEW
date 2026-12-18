# Android Validation Report — CUYARA Bot Manager

**Tanggal Validasi:** 18 Desember 2026  
**Package:** `com.cuyara.botmanager`  
**Reference Repo:** `https://github.com/itsmecuya/cuyara`  
**Creator:** SURYA ALFARIZKY (`@ITSME.CUYA`)

---

## 1. Validasi Statis Source Android

Seluruh file di `/android/` telah diaudit secara statis:
- **Package & struktur direktori Kotlin:** Valid (0 mismatch).
- **Resolusi import internal (`com.cuyara.botmanager.*`):** Valid (0 unresolved symbol).
- **Referensi resource AndroidManifest & XML (`@mipmap`, `@drawable`, `@xml`, `@string`, `@style`):** Valid setelah perbaikan ikon adaptif dan XML backup/extraction rules.
- **Konfigurasi Gradle Kotlin DSL:** AGP `8.7.3`, Kotlin `2.0.21`, Compose Compiler plugin `2.0.21`, `kotlinx.serialization`, Compose BOM `2024.12.01`, Retrofit `2.11.0`, OkHttp `4.12.0`, DataStore `1.1.1`, `minSdk = 26`, `compileSdk = 35`, `targetSdk = 35`.
- **Konsistensi Endpoint API:** Seluruh 13 route REST + 1 WebSocket pada `CuyaraApiService.kt` & `CuyaraWebSocketClient.kt` selaras dengan `docs/BACKEND_API_CONTRACT.md`.

## 2. Masalah yang Ditemukan dan Diperbaiki

1. **Resource ikon peluncur hilang (compile blocker):** Menambahkan `ic_launcher_background.xml`, `ic_launcher_foreground.xml`, `mipmap-anydpi-v26/ic_launcher.xml`, dan `ic_launcher_round.xml`.
2. **Aturan backup Android 12+ (`@null`):** Menambahkan `res/xml/data_extraction_rules.xml` dan `res/xml/backup_rules.xml` yang mengecualikan `cuyara_secure_vault.xml` dan folder `datastore/`.
3. **Ketidaksesuaian deserialisasi JSON enum (`SerializationException`):** Menambahkan anotasi `@SerialName("running")`, `"stopped"`, `"linked"`, `"info"`, dll. di `Models.kt`, serta mengirim parameter query `level` dalam huruf kecil di `RemoteLogsRepository`.
4. **Header cache pairing sensitif:** Menambahkan `@Headers("Cache-Control: no-store", "Pragma: no-cache")` pada `GET api/v1/whatsapp/qr`.
5. **Loop reconnect WebSocket saat kredensial ditolak:** Menghentikan reconnect otomatis pada HTTP `401` / `403` di `CuyaraWebSocketClient.kt`.
6. **Validasi URL tambahan:** Menolak URL dengan embedded credentials (`user:pass@host`) dan fragment (`#`) pada `SecurityValidators.validateServerUrl`.
7. **Kelengkapan UI native:** Menambahkan dialog detail plugin & filter status pada `PluginManagerScreen.kt`, dialog konfirmasi hapus tampilan log & empty state pada `ActivityLogsScreen.kt`, indikator loading/error/expiry pada `WhatsAppConnectionScreen.kt`, parameter langsung URL/token pada `SettingsScreen.onTestConnection`, ringkasan Privasi & Keamanan, serta info nomor WA/uptime/sync/error banner pada `DashboardScreen.kt`.
8. **Konfigurasi Gradle Wrapper:** Menambahkan `gradle/wrapper/gradle-wrapper.properties` (Gradle `8.9`).

## 3. Hasil Keamanan

- Tidak ditemukan token/password hardcoded.
- Tidak ada bypass SSL (`X509TrustManager` / `HostnameVerifier`).
- Release build melarang cleartext HTTP (`cleartextTrafficPermitted="false"`).
- API token dienkripsi dengan Android Keystore (`AES/GCM/NoPadding`, 256-bit).
- Kode pairing & QR hanya di memori sementara dan dihapus saat layar ditutup (`DisposableEffect`).
- Log sensitif (`Bearer`, `token`, `api_key`, `password`, pairing code, nomor telepon) disamarkan sebelum ditampilkan.

## 4. Blocker Lingkungan

- **JDK, Android SDK, dan Gradle tidak tersedia** di container Google AI Studio ini.
- Karena itu, `assembleDebug`, `assembleRelease`, dan `testDebugUnitTest` (JUnit Android) **belum dieksekusi**, dan file biner `gradle-wrapper.jar` / skrip `gradlew` belum dihasilkan. Lihat `BUILD_GUIDE.md` untuk kompilasi di Android Studio lokal.
- **Backend adapter belum tersedia** di repository upstream `itsmecuya/cuyara`, sehingga koneksi langsung baru aktif setelah endpoint `/api/v1/*` disediakan di server bot.
