import JSZip from 'jszip';

import workflowYml from '../../.github/workflows/build-apk.yml?raw';
import readmeMd from '../../android-app/README.md?raw';
import settingsGradle from '../../android-app/settings.gradle.kts?raw';
import rootBuildGradle from '../../android-app/build.gradle.kts?raw';
import gradleProps from '../../android-app/gradle.properties?raw';
import appBuildGradle from '../../android-app/app/build.gradle.kts?raw';
import proguardRules from '../../android-app/app/proguard-rules.pro?raw';
import manifestXml from '../../android-app/app/src/main/AndroidManifest.xml?raw';
import netSecXml from '../../android-app/app/src/main/res/xml/network_security_config.xml?raw';
import stringsXml from '../../android-app/app/src/main/res/values/strings.xml?raw';
import themesXml from '../../android-app/app/src/main/res/values/themes.xml?raw';
import iconBgXml from '../../android-app/app/src/main/res/drawable/ic_launcher_background.xml?raw';
import iconFgXml from '../../android-app/app/src/main/res/drawable/ic_launcher_foreground.xml?raw';
import launcherXml from '../../android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml?raw';
import launcherRoundXml from '../../android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml?raw';
import mainActivityKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/MainActivity.kt?raw';
import modelsKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/data/Models.kt?raw';
import shiftKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/data/ShiftSchedule.kt?raw';
import prefsKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/data/PreferencesStore.kt?raw';
import esp32NetKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/data/Esp32Network.kt?raw';
import btManagerKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/data/BluetoothSppManager.kt?raw';
import viewModelKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/viewmodel/WtpViewModel.kt?raw';
import themeKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/ui/theme/Theme.kt?raw';
import glMathKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/gl/GlMath.kt?raw';
import glTexturesKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/gl/GlTextures.kt?raw';
import glShadersKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/gl/GlShaders.kt?raw';
import wtpSceneBuilderKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/gl/WtpSceneBuilder.kt?raw';
import wtpGlRendererKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/gl/WtpGlRenderer.kt?raw';
import schematicKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/ui/components/Schematic2D.kt?raw';
import plant3dViewKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/ui/components/Plant3DView.kt?raw';
import dialogsKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/ui/components/Dialogs.kt?raw';
import screenKt from '../../android-app/app/src/main/java/com/wtpmonitor/app/ui/WtpMonitorScreen.kt?raw';

export interface ProjectFile {
  path: string;
  group: 'GitHub Actions' | 'Gradle & Manifest' | 'Data & Konektivitas' | 'Engine 3D OpenGL ES' | 'UI Jetpack Compose';
  label: string;
  summary: string;
  content: string;
}

export const STANDALONE_WORKFLOW_YML = workflowYml
  .replace('        working-directory: android-app\n', '')
  .replace('path: android-app/app/build/outputs/apk/debug/app-debug.apk', 'path: app/build/outputs/apk/debug/app-debug.apk');

export const PROJECT_FILES: ProjectFile[] = [
  {
    path: '.github/workflows/build-apk.yml',
    group: 'GitHub Actions',
    label: 'build-apk.yml',
    summary: 'Otomatis compile proyek Kotlin menjadi file app-debug.apk di GitHub.',
    content: workflowYml,
  },
  {
    path: 'android-app/README.md',
    group: 'GitHub Actions',
    label: 'README.md',
    summary: 'Panduan singkat build APK otomatis dan fitur aplikasi.',
    content: readmeMd,
  },
  {
    path: 'android-app/settings.gradle.kts',
    group: 'Gradle & Manifest',
    label: 'settings.gradle.kts',
    summary: 'Konfigurasi repositori Maven Google dan modul :app.',
    content: settingsGradle,
  },
  {
    path: 'android-app/build.gradle.kts',
    group: 'Gradle & Manifest',
    label: 'build.gradle.kts (root)',
    summary: 'Plugin AGP 8.5.2, Kotlin 2.0.0, dan Compose Compiler.',
    content: rootBuildGradle,
  },
  {
    path: 'android-app/gradle.properties',
    group: 'Gradle & Manifest',
    label: 'gradle.properties',
    summary: 'Pengaturan memori JVM dan AndroidX.',
    content: gradleProps,
  },
  {
    path: 'android-app/app/build.gradle.kts',
    group: 'Gradle & Manifest',
    label: 'app/build.gradle.kts',
    summary: 'Dependensi Jetpack Compose, Material 3, dan Coroutines (minSdk 26, targetSdk 34).',
    content: appBuildGradle,
  },
  {
    path: 'android-app/app/proguard-rules.pro',
    group: 'Gradle & Manifest',
    label: 'proguard-rules.pro',
    summary: 'Aturan ProGuard standar.',
    content: proguardRules,
  },
  {
    path: 'android-app/app/src/main/AndroidManifest.xml',
    group: 'Gradle & Manifest',
    label: 'AndroidManifest.xml',
    summary: 'Izin Internet (HTTP lokal ESP32) dan Bluetooth Klasik SPP (Android 12+ & lama).',
    content: manifestXml,
  },
  {
    path: 'android-app/app/src/main/res/xml/network_security_config.xml',
    group: 'Gradle & Manifest',
    label: 'network_security_config.xml',
    summary: 'Mengizinkan koneksi HTTP lokal ke IP ESP32.',
    content: netSecXml,
  },
  {
    path: 'android-app/app/src/main/res/values/strings.xml',
    group: 'Gradle & Manifest',
    label: 'strings.xml',
    summary: 'Nama aplikasi Android: WTP Monitor.',
    content: stringsXml,
  },
  {
    path: 'android-app/app/src/main/res/values/themes.xml',
    group: 'Gradle & Manifest',
    label: 'themes.xml',
    summary: 'Tema status bar dan window Material Light.',
    content: themesXml,
  },
  {
    path: 'android-app/app/src/main/res/drawable/ic_launcher_background.xml',
    group: 'Gradle & Manifest',
    label: 'ic_launcher_background.xml',
    summary: 'Ikon adaptif latar belakang vektor.',
    content: iconBgXml,
  },
  {
    path: 'android-app/app/src/main/res/drawable/ic_launcher_foreground.xml',
    group: 'Gradle & Manifest',
    label: 'ic_launcher_foreground.xml',
    summary: 'Ikon adaptif tetesan air WTP vektor.',
    content: iconFgXml,
  },
  {
    path: 'android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    group: 'Gradle & Manifest',
    label: 'ic_launcher.xml',
    summary: 'Definisi adaptive launcher icon.',
    content: launcherXml,
  },
  {
    path: 'android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    group: 'Gradle & Manifest',
    label: 'ic_launcher_round.xml',
    summary: 'Definisi round launcher icon.',
    content: launcherRoundXml,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/data/Models.kt',
    group: 'Data & Konektivitas',
    label: 'Models.kt',
    summary: 'Katalog 14 pompa (WWT & Utility), enum mode, dan data demo.',
    content: modelsKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/data/ShiftSchedule.kt',
    group: 'Data & Konektivitas',
    label: 'ShiftSchedule.kt',
    summary: 'Rotasi shift 8 hari (2 Pagi, 2 Siang, 2 Malam, 2 Libur) dan daftar kru.',
    content: shiftKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/data/PreferencesStore.kt',
    group: 'Data & Konektivitas',
    label: 'PreferencesStore.kt',
    summary: 'Penyimpanan permanen IP ESP32, mode data, area, pencahayaan, dan riwayat alarm.',
    content: prefsKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/data/Esp32Network.kt',
    group: 'Data & Konektivitas',
    label: 'Esp32Network.kt',
    summary: 'HTTP polling JSON ke http://IP-ESP32/data dengan timeout 2,5 detik.',
    content: esp32NetKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/data/BluetoothSppManager.kt',
    group: 'Data & Konektivitas',
    label: 'BluetoothSppManager.kt',
    summary: 'Koneksi Bluetooth Klasik RFCOMM SPP langsung ke hingga 2 ESP32.',
    content: btManagerKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/viewmodel/WtpViewModel.kt',
    group: 'Data & Konektivitas',
    label: 'WtpViewModel.kt',
    summary: 'StateFlow controller untuk polling WiFi, stream Bluetooth, log alarm, dan jam shift.',
    content: viewModelKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/gl/GlMath.kt',
    group: 'Engine 3D OpenGL ES',
    label: 'GlMath.kt',
    summary: 'Matematika vektor 3D, VAO/VBO/IBO mesh buffer, dan builder arsitektur (atap pelana, tangga, rangka pipa, lembah).',
    content: glMathKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/gl/GlTextures.kt',
    group: 'Engine 3D OpenGL ES',
    label: 'GlTextures.kt',
    summary: 'Generator PBR prosedural 1024px/512px + Sobel normal map, anisotropic filtering, papan nama pabrik & logo PPLI.',
    content: glTexturesKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/gl/GlShaders.kt',
    group: 'Engine 3D OpenGL ES',
    label: 'GlShaders.kt',
    summary: 'Shader GLSL ES 3.0 Cook-Torrance GGX PBR, dFdx/dFdy normal mapping, 16-tap Poisson PCF shadow, HDR bloom & ACES.',
    content: glShadersKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/gl/WtpSceneBuilder.kt',
    group: 'Engine 3D OpenGL ES',
    label: 'WtpSceneBuilder.kt',
    summary: 'Kawasan WTP detail tinggi: perbukitan, 235+ pohon, pabrik Indofood, kantor 2 lantai, pos satpam, ruang panel, gudang chemical, jembatan & satwa.',
    content: wtpSceneBuilderKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/gl/WtpGlRenderer.kt',
    group: 'Engine 3D OpenGL ES',
    label: 'WtpGlRenderer.kt',
    summary: 'Renderer GLSurfaceView: 4× MSAA HDR FBO + bloom, shadow 3072×3072, uap cerobong, lampu sorot truk, palang pintu & mode kualitas.',
    content: wtpGlRendererKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/MainActivity.kt',
    group: 'UI Jetpack Compose',
    label: 'MainActivity.kt',
    summary: 'Activity utama Android dengan launcher izin Bluetooth runtime.',
    content: mainActivityKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/ui/theme/Theme.kt',
    group: 'UI Jetpack Compose',
    label: 'Theme.kt',
    summary: 'Skema warna Material 3 WTP Monitor.',
    content: themeKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/ui/WtpMonitorScreen.kt',
    group: 'UI Jetpack Compose',
    label: 'WtpMonitorScreen.kt',
    summary: 'Layar utama: header, banner TRIP, switch area/view, bar BT/WiFi, dan daftar kartu pompa.',
    content: screenKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/ui/components/Schematic2D.kt',
    group: 'UI Jetpack Compose',
    label: 'Schematic2D.kt',
    summary: 'Skema P&ID 2D digambar langsung via Compose Canvas dengan animasi aliran & kipas pompa.',
    content: schematicKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/ui/components/Plant3DView.kt',
    group: 'UI Jetpack Compose',
    label: 'Plant3DView.kt',
    summary: 'Host OpenGL ES 3.0 dengan 4× MSAA, pemilih kualitas grafis (Ringan/Tinggi/Ultra), loader PBR, layar penuh & label anti-tumpuk.',
    content: plant3dViewKt,
  },
  {
    path: 'android-app/app/src/main/java/com/wtpmonitor/app/ui/components/Dialogs.kt',
    group: 'UI Jetpack Compose',
    label: 'Dialogs.kt',
    summary: 'Dialog Pengaturan, Riwayat Alarm, Pilih Bluetooth, dan Jadwal Shift.',
    content: dialogsKt,
  },
];

export async function downloadStandaloneZip(): Promise<void> {
  const zip = new JSZip();
  zip.file('.github/workflows/build-apk.yml', STANDALONE_WORKFLOW_YML);
  PROJECT_FILES.forEach((f) => {
    if (f.path === '.github/workflows/build-apk.yml') return;
    const cleanPath = f.path.replace(/^android-app\//, '');
    zip.file(cleanPath, f.content);
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'wtp-monitor-android-native.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
