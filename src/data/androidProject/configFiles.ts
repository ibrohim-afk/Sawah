import type { AndroidProjectFile } from './types';

export const CONFIG_AND_ASSET_FILES: AndroidProjectFile[] = [
  {
    path: 'settings.gradle.kts',
    language: 'kotlin',
    category: 'Gradle & Konfigurasi',
    summary: 'Konfigurasi repositori dan nama proyek Android Studio.',
    content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "SawahGuardAI"
include(":app")
`,
  },
  {
    path: 'build.gradle.kts',
    language: 'kotlin',
    category: 'Gradle & Konfigurasi',
    summary: 'Gradle root project dengan plugin Android, Kotlin, Compose, dan KSP.',
    content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.ksp) apply false
}
`,
  },
  {
    path: 'gradle/libs.versions.toml',
    language: 'toml',
    category: 'Gradle & Konfigurasi',
    summary: 'Katalog versi CameraX, Compose Material 3, Room, DataStore, dan LiteRT.',
    content: `[versions]
agp = "8.7.3"
kotlin = "2.1.0"
ksp = "2.1.0-1.0.29"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
navigationCompose = "2.8.5"
camerax = "1.4.1"
room = "2.6.1"
datastore = "1.1.1"
litert = "1.0.1"
coroutines = "1.9.0"
junit = "4.13.2"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-service = { group = "androidx.lifecycle", name = "lifecycle-service", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }

androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-compose-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-compose-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-compose-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-compose-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-compose-material-icons = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }

camerax-core = { group = "androidx.camera", name = "camera-core", version.ref = "camerax" }
camerax-camera2 = { group = "androidx.camera", name = "camera-camera2", version.ref = "camerax" }
camerax-lifecycle = { group = "androidx.camera", name = "camera-lifecycle", version.ref = "camerax" }
camerax-view = { group = "androidx.camera", name = "camera-view", version.ref = "camerax" }

room-runtime = { group = "androidx.room", name = "room-runtime", version.ref = "room" }
room-ktx = { group = "androidx.room", name = "room-ktx", version.ref = "room" }
room-compiler = { group = "androidx.room", name = "room-compiler", version.ref = "room" }

datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }

litert = { group = "com.google.ai.edge.litert", name = "litert", version.ref = "litert" }
litert-gpu = { group = "com.google.ai.edge.litert", name = "litert-gpu", version.ref = "litert" }
litert-support = { group = "com.google.ai.edge.litert", name = "litert-support", version.ref = "litert" }

kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
junit = { group = "junit", name = "junit", version.ref = "junit" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }
`,
  },
  {
    path: 'app/build.gradle.kts',
    language: 'kotlin',
    category: 'Gradle & Konfigurasi',
    summary: 'Konfigurasi modul aplikasi minSdk 26, targetSdk 35, noCompress tflite.',
    content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
}

android {
    namespace = "com.sawahguard.ai"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.sawahguard.ai"
        minSdk = 26 // Android 8.0+ untuk kompatibilitas CameraX, NotificationChannel & Foreground Service
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    // Pastikan file model .tflite / .litert tidak dikompresi agar dapat di-mmap langsung
    androidResources {
        noCompress += listOf("tflite", "litert")
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.service)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons)
    implementation(libs.androidx.navigation.compose)

    implementation(libs.camerax.core)
    implementation(libs.camerax.camera2)
    implementation(libs.camerax.lifecycle)
    implementation(libs.camerax.view)

    implementation(libs.room.runtime)
    implementation(libs.room.ktx)
    ksp(libs.room.compiler)

    implementation(libs.datastore.preferences)

    implementation(libs.litert)
    implementation(libs.litert.gpu)
    implementation(libs.litert.support)

    implementation(libs.kotlinx.coroutines.android)
    testImplementation(libs.junit)
}
`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    language: 'xml',
    category: 'Gradle & Konfigurasi',
    summary: 'Deklarasi izin kamera, notifikasi, Foreground Service tipe camera, dan receiver boot.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-feature
        android:name="android.hardware.camera.any"
        android:required="true" />

    <!-- Izin inti pemantauan kamera & notifikasi -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_CAMERA" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />

    <!-- Opsional: hanya aktif jika petani secara eksplisit memberikan izin di Pengaturan -->
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />

    <application
        android:name=".SawahGuardApp"
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.SawahGuardAI">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:screenOrientation="portrait">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Foreground Service resmi bertipe camera (Android 14/15 compliant) -->
        <service
            android:name=".service.BirdMonitoringService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="camera" />

        <!-- Android 14+ melarang mulai FGS camera otomatis dari BOOT_COMPLETED;
             receiver ini hanya mengirim notifikasi pengingat untuk dibuka petani. -->
        <receiver
            android:name=".receiver.BootCompletedReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
    </application>
</manifest>
`,
  },
  {
    path: 'app/src/main/res/values/strings.xml',
    language: 'xml',
    category: 'Gradle & Konfigurasi',
    summary: 'Semua label UI, notifikasi, dan pesan status dalam Bahasa Indonesia.',
    content: `<resources>
    <string name="app_name">SawahGuard AI</string>
    <string name="notif_channel_monitoring_name">Pemantauan Sawah Aktif</string>
    <string name="notif_channel_monitoring_desc">Menampilkan status pemantauan kamera belakang di latar belakang.</string>
    <string name="notif_channel_alert_name">Peringatan Burung Terdeteksi</string>
    <string name="notif_channel_alert_desc">Alarm suara, getaran, dan notifikasi penting saat burung masuk area sawah.</string>
    <string name="notif_monitoring_title">SawahGuard AI aktif memantau sawah</string>
    <string name="notif_monitoring_body">Kamera belakang sedang menganalisis area sawah secara lokal.</string>
    <string name="notif_alert_title">⚠️ BURUNG TERDETEKSI!</string>
    <string name="notif_alert_body">AI mendeteksi burung di area sawah Anda. Segera periksa kondisi sawah.</string>
    <string name="action_open_monitoring">BUKA PEMANTAUAN</string>
    <string name="action_stop_monitoring">HENTIKAN</string>
</resources>
`,
  },
  {
    path: 'app/src/main/assets/labels.txt',
    language: 'text',
    category: 'Model & Pelatihan',
    summary: 'Daftar kelas burung sawah yang harus cocok dengan urutan output model YOLO.',
    content: `burung_pipit
burung_bondol
burung_gereja
burung_manyar
`,
  },
  {
    path: 'app/src/main/assets/MODEL_INSTRUCTIONS.md',
    language: 'markdown',
    category: 'Model & Pelatihan',
    summary: 'Panduan lengkap pemasangan model sawahguard_bird.tflite asli ke folder assets.',
    content: `# Petunjuk Instalasi Model AI SawahGuard

Aplikasi ini **TIDAK** menyertakan model deteksi palsu atau hasil simulasi.

Untuk menjalankan inferensi nyata secara lokal di HP Android:

1. Siapkan atau latih model YOLO pendeteksi burung pemakan padi (contoh: burung pipit, bondol, gereja, manyar) menggunakan script \`scripts/train_and_export_yolo.py\`.
2. Pastikan hasil ekspor berformat TensorFlow Lite / LiteRT dengan **input 1×320×320×3 (float32)** atau **1×640×640×3 (float32)** dan format output standar YOLO (\`[1, 4+C, N]\` atau \`[1, N, 4+C]\`).
3. Salin file model ke lokasi:
   \`\`\`
   app/src/main/assets/sawahguard_bird.tflite
   \`\`\`
4. Pastikan urutan baris kelas di \`app/src/main/assets/labels.txt\` sama persis dengan \`data.yaml\` saat pelatihan.
5. Build ulang aplikasi di Android Studio (\`./gradlew assembleDebug\`).

## Catatan Pengujian Lapangan
- Jangan mengklaim akurasi sebelum menguji langsung dengan HP menghadap petak sawah pada pagi, siang, dan sore hari.
- Uji juga kondisi tanpa burung (angin kencang, daun padi bergerak, bayangan awan) untuk menyetel ambang confidence optimal.
`,
  },
  {
    path: 'scripts/train_and_export_yolo.py',
    language: 'python',
    category: 'Model & Pelatihan',
    summary: 'Script Python nyata (Ultralytics YOLO) untuk melatih model burung sawah dan mengekspor ke .tflite.',
    content: `"""
Script pelatihan dan ekspor model YOLO untuk SawahGuard AI (LiteRT / TFLite).

Prasyarat:
  pip install ultralytics tensorflow onnx onnx2tf

Struktur dataset (data.yaml):
  path: ./dataset_burung_sawah
  train: images/train
  val: images/val
  names:
    0: burung_pipit
    1: burung_bondol
    2: burung_gereja
    3: burung_manyar
"""

from pathlib import Path
from ultralytics import YOLO

def main():
    # 1. Gunakan YOLOv8n / YOLO11n agar ringan dijalankan lokal di HP Android
    model = YOLO("yolo11n.pt")

    # 2. Latih dengan gambar burung asli di area persawahan Indonesia
    # Disarankan minimal 1.500–3.000 gambar berlabel + 20% gambar latar sawah kosong (hard negatives)
    model.train(
        data="dataset_burung_sawah/data.yaml",
        epochs=100,
        imgsz=320,          # Gunakan 320 untuk hemat baterai, atau 640 untuk burung sangat kecil
        batch=16,
        patience=20,
        device=0,           # GPU NVIDIA lokal / Google Colab
        project="runs_sawahguard",
        name="bird_detector_v1",
        mosaic=1.0,
        mixup=0.1,
        degrees=10.0,
        scale=0.5,
        hsv_v=0.4,          # Variasi kecerahan pagi / siang / mendung
    )

    # 3. Evaluasi nyata pada set validasi lapangan
    metrics = model.val(data="dataset_burung_sawah/data.yaml", imgsz=320)
    print(f"mAP50: {metrics.box.map50:.4f} | mAP50-95: {metrics.box.map:.4f}")

    # 4. Ekspor ke TensorFlow Lite (FP16 direkomendasikan untuk keseimbangan akurasi & kecepatan)
    exported_path = model.export(
        format="tflite",
        imgsz=320,
        half=True,          # FP16. Ubah ke int8=True dengan data kalibrasi jika ingin lebih cepat
        nms=False,          # NMS ditangani di BirdDetector.kt agar fleksibel dengan threshold slider
    )

    target = Path("app/src/main/assets/sawahguard_bird.tflite")
    target.parent.mkdir(parents=True, exist_ok=True)
    Path(exported_path).replace(target)
    print(f"Model berhasil diekspor ke: {target}")

if __name__ == "__main__":
    main()
`,
  },
];
