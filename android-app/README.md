# WTP Monitor — Native Android (Kotlin + Jetpack Compose)

Aplikasi Android **native asli** (tanpa WebView dan tanpa menempelkan file HTML) yang dibangun ulang dari desain **WTP Monitor**.

## Fitur Utama
- **Skema 2D Native (`Canvas`)**: Area WWT & Area Utility dengan pipa animasi aliran air, baling-baling pompa berputar saat `RUN`, indikator `TRIP` merah, dan LED panel sumur.
- **Tampilan 3D Real-Time Native (`OpenGL ES 3.0`)**: Engine 3D native kualitas game tanpa WebView/HTML dengan **4× MSAA**, HDR offscreen FBO + Gaussian Bloom + ACES tone mapping, shader **Cook-Torrance GGX PBR**, tekstur prosedural **1024px/512px + normal map** dengan anisotropic filtering, bayangan lembut **3072×3072 16-tap Poisson PCF**, pemilih kualitas grafis (`Ringan`/`Tinggi`/`Ultra`), perbukitan & 235+ pohon, pabrik Indofood detail tinggi dengan uap cerobong, kantor 2 lantai, pos satpam + palang pintu animasi, ruang panel, gudang chemical, jembatan lengkung, truk PPLI dengan sorot lampu, bendera berkibar, burung mengepak, pipa tembus, layar penuh, dan label anti-tumpang tindih.
- **3 Mode Data**:
  - **Demo**: Data contoh tetap untuk pratinjau.
  - **WiFi Live**: Membaca `http://IP-ESP32/data` secara berkala (WWT port 8080 / Utility port 8081).
  - **Bluetooth Klasik (SPP)**: Koneksi RFCOMM langsung ke maksimal 2 ESP32 (`SUM1:1:0|...`) lengkap dengan fitur cek IP dan ganti SSID/password WiFi ESP32.
- **Riwayat Alarm & Pengaturan**: Tersimpan permanen di `SharedPreferences` (maks. 200 kejadian).
- **Jadwal Shift Operator**: Rotasi 8 hari (2 Pagi, 2 Siang, 2 Malam, 2 Libur) dengan hitungan mundur pergantian shift dan uji simulasi tukar shift.

## Cara Build APK Otomatis via GitHub Actions
1. Push repositori ini ke GitHub (atau unggah isi paket ZIP ke repositori baru).
2. Buka tab **Actions** di repositori GitHub.
3. Pilih workflow **Build WTP Monitor APK** (berjalan otomatis saat push ke `main`/`master`, atau tekan **Run workflow**).
4. Setelah selesai (tanda centang hijau), unduh file **`WTP-Monitor-debug-apk`** di bagian **Artifacts**, ekstrak, lalu pasang `app-debug.apk` di HP Android.
