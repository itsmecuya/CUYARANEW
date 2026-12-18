# Build Guide — CUYARA Bot Manager (Android)

Panduan ini menjelaskan cara membuka, mengompilasi, dan menguji proyek Android native di folder `/android/`.

## Prasyarat Lokal

- **Android Studio** Ladybug (2024.2+) atau versi terbaru
- **JDK 17** (bawaan Android Studio JBR atau Eclipse Temurin 17)
- **Android SDK 35** + Build Tools `35.0.0`
- **Gradle 8.9** (dikonfigurasi melalui `gradle/wrapper/gradle-wrapper.properties`)

## 1. Membuka Proyek di Android Studio

1. Salin atau clone seluruh folder `/android/` ke komputer Anda.
2. Buka **Android Studio** → **Open** → pilih folder `android/` (yang berisi `settings.gradle.kts`).
3. Android Studio akan mendeteksi proyek Gradle Kotlin DSL dan secara otomatis mengunduh Gradle 8.9 serta menyusun file wrapper (`gradlew`, `gradlew.bat`, `gradle-wrapper.jar`) saat sinkronisasi pertama.
   - Jika ingin membuat file wrapper lewat CLI: jalankan `gradle wrapper --gradle-version 8.9` di dalam folder `android/`.
4. Tunggu hingga proses **Gradle Sync** selesai tanpa error.

## 2. Mengompilasi Debug APK

Melalui Android Studio:
- Pilih **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

Atau melalui terminal di dalam folder `android/`:
```bash
# macOS / Linux
./gradlew assembleDebug

# Windows
gradlew.bat assembleDebug
```
Output APK debug akan berada di:
`app/build/outputs/apk/debug/app-debug.apk`

## 3. Menjalankan Unit Test (JUnit)

```bash
# macOS / Linux
./gradlew testDebugUnitTest

# Windows
gradlew.bat testDebugUnitTest
```
Test terletak di `app/src/test/java/com/cuyara/botmanager/CuyaraRepositoryAndStateTest.kt` dan mencakup validasi URL HTTPS/loopback/userinfo/fragment, redaksi log, perilaku simulasi `MockBotRepository` & `MockPluginRepository`, serta batas *exponential backoff* WebSocket.

## 4. Pengujian Koneksi Backend Lokal

Build **debug** mengizinkan HTTP hanya ke alamat loopback lokal (`localhost`, `127.0.0.1`, `10.0.2.2` untuk emulator Android) melalui `app/src/debug/res/xml/network_security_config.xml`.

Build **release** (`./gradlew assembleRelease`) secara ketat memblokir seluruh lalu lintas cleartext HTTP dan mewajibkan HTTPS valid dari sistem CA.
