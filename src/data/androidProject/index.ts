import JSZip from 'jszip';
import { CONFIG_AND_ASSET_FILES } from './configFiles';
import { CORE_KOTLIN_FILES } from './coreKotlinFiles';
import { VISION_AND_SERVICE_FILES } from './visionAndServiceFiles';
import { COMPOSE_UI_FILES } from './composeUiFiles';
import type { AndroidProjectFile } from './types';

export const ALL_ANDROID_FILES: AndroidProjectFile[] = [
  ...CONFIG_AND_ASSET_FILES,
  ...CORE_KOTLIN_FILES,
  ...VISION_AND_SERVICE_FILES,
  ...COMPOSE_UI_FILES,
];

export type { AndroidProjectFile, AndroidFileCategory } from './types';

export async function downloadAndroidProjectZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('SawahGuardAI');
  if (!root) return;

  for (const file of ALL_ANDROID_FILES) {
    root.file(file.path, file.content);
  }

  root.file(
    'README.md',
    `# SawahGuard AI — Proyek Android Studio

Proyek Kotlin + Jetpack Compose Material 3 + CameraX + LiteRT (TFLite) + Foreground Service + Room Database + DataStore.

## Langkah Build APK
1. Buka Android Studio Ladybug / terbaru.
2. Pilih **Open** dan arahkan ke folder \`SawahGuardAI\`.
3. Tunggu Gradle sync selesai (pastikan koneksi internet untuk mengunduh dependensi).
4. (Wajib untuk inferensi nyata) Letakkan model terlatih Anda di \`app/src/main/assets/sawahguard_bird.tflite\`. Lihat \`app/src/main/assets/MODEL_INSTRUCTIONS.md\`.
5. Hubungkan HP Android dengan USB Debugging aktif atau pilih **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
6. File APK hasil debug tersedia di \`app/build/outputs/apk/debug/app-debug.apk\`.

## Langkah Instalasi ke HP Petani
1. Salin \`app-debug.apk\` ke HP Android (Android 8.0 / API 26 ke atas).
2. Ketuk file APK dan izinkan instalasi dari sumber tidak dikenal jika diminta.
3. Buka SawahGuard AI, berikan izin **Kamera** dan **Notifikasi**.
4. Masuk ke Pengaturan HP > Aplikasi > SawahGuard AI > Baterai > pilih **Tidak Dibatasi**.
`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'SawahGuard-AI-Android.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
