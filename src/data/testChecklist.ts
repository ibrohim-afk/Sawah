export interface TestScenario {
  id: string;
  title: string;
  steps: string;
  expectedResult: string;
}

export const MANDATORY_TEST_SCENARIOS: TestScenario[] = [
  {
    id: 'test-1',
    title: 'Aplikasi dibuka dan kamera aktif',
    steps: 'Berikan izin kamera dan notifikasi, tekan MULAI PEMANTAUAN, lalu buka halaman Monitoring.',
    expectedResult: 'Preview kamera belakang tampil jernih, status Kamera AKTIF, indikator privasi hijau Android muncul.',
  },
  {
    id: 'test-2',
    title: 'Aplikasi diminimalkan',
    steps: 'Saat pemantauan aktif, tekan tombol Home Android sehingga aplikasi berpindah ke latar belakang.',
    expectedResult: 'Notifikasi permanen "SawahGuard AI aktif memantau sawah" tetap tampil dan frame kamera terus dianalisis.',
  },
  {
    id: 'test-3',
    title: 'Pengguna bermain game',
    steps: 'Buka game seperti Mobile Legends atau Free Fire selama minimal 10 menit saat layanan aktif.',
    expectedResult: 'Pemantauan tidak langsung mati. Catat penurunan baterai, suhu HP, dan apakah OEM game booster menutup layanan.',
  },
  {
    id: 'test-4',
    title: 'Burung muncul di depan kamera',
    steps: 'Arahkan kamera ke gambar/video burung pipit atau objek burung di lapangan selama minimal 3 frame berurutan.',
    expectedResult: 'Bounding box muncul dengan label kelas dan skor keyakinan ≥ ambang (default 70%).',
  },
  {
    id: 'test-5',
    title: 'Notifikasi muncul saat game berjalan',
    steps: 'Picu deteksi burung terkonfirmasi ketika pengguna sedang di dalam game atau WhatsApp.',
    expectedResult: 'Heads-up notification "BURUNG TERDETEKSI!" muncul dengan suara, getaran, waktu, skor AI, dan tombol BUKA PEMANTAUAN.',
  },
  {
    id: 'test-6',
    title: 'Pengujian tanpa burung (anti alarm palsu)',
    steps: 'Arahkan kamera ke sawah kosong, daun bergoyang karena angin, atau bayangan awan selama 15–30 menit.',
    expectedResult: 'Konfirmasi temporal menahan glitch 1 frame dan tidak memicu alarm palsu berlebihan.',
  },
  {
    id: 'test-7',
    title: 'Burung terdeteksi berulang kali (anti spam)',
    steps: 'Biarkan burung tetap berada di depan kamera selama 1 menit penuh.',
    expectedResult: 'Hanya 1 notifikasi terkirim sampai durasi cooldown (default 30 detik) berakhir.',
  },
  {
    id: 'test-8',
    title: 'Mode offline tanpa internet',
    steps: 'Aktifkan Mode Pesawat atau matikan Wi-Fi & data seluler, lalu jalankan pemantauan.',
    expectedResult: 'Inferensi LiteRT/TFLite lokal tetap berjalan normal tanpa error jaringan.',
  },
  {
    id: 'test-9',
    title: 'Pengujian izin kamera, notifikasi, dan baterai',
    steps: 'Tolak izin secara manual lalu buka kembali, serta uji mode Hemat Baterai aktif vs Tanpa Pembatasan.',
    expectedResult: 'Aplikasi memberi penjelasan bahasa Indonesia yang jelas dan tombol pintasan ke Pengaturan Android.',
  },
  {
    id: 'test-10',
    title: 'Penghentian aplikasi dan restart perangkat',
    steps: 'Tutup paksa aplikasi dari Recent Apps atau restart HP Android.',
    expectedResult: 'Riwayat Room DB tetap utuh dan BootCompletedReceiver mengirim notifikasi pengingat agar petani menyalakan ulang pemantauan.',
  },
];

export interface OemBatteryGuide {
  brand: string;
  uiName: string;
  steps: string[];
}

export const OEM_BATTERY_GUIDES: OemBatteryGuide[] = [
  {
    brand: 'Xiaomi / Redmi / POCO',
    uiName: 'MIUI / HyperOS',
    steps: [
      'Buka Info Aplikasi SawahGuard AI > Penghemat baterai > pilih "Tidak ada pembatasan".',
      'Aktifkan "Mulai otomatis di latar belakang" (Autostart).',
      'Buka Recent Apps, tekan lama kartu SawahGuard AI, lalu ketuk ikon Gembok agar tidak ditutup Game Turbo.',
    ],
  },
  {
    brand: 'OPPO / Realme / OnePlus',
    uiName: 'ColorOS / Realme UI',
    steps: [
      'Buka Info Aplikasi > Penggunaan baterai > aktifkan "Izinkan aktivitas latar belakang".',
      'Aktifkan "Izinkan mulai otomatis" dan kunci aplikasi di tampilan Aplikasi Terkini.',
      'Matikan optimasi agresif pada fitur Game Space / Games saat memantau sawah.',
    ],
  },
  {
    brand: 'vivo / iQOO',
    uiName: 'Funtouch OS',
    steps: [
      'Buka Pengaturan > Baterai > Penggunaan daya latar belakang tinggi > aktifkan SawahGuard AI.',
      'Di Manajer Izin > Mulai Otomatis, aktifkan untuk SawahGuard AI.',
    ],
  },
  {
    brand: 'Samsung',
    uiName: 'One UI',
    steps: [
      'Buka Info Aplikasi > Baterai > pilih "Tidak dibatasi" (Unrestricted).',
      'Buka Pengaturan > Perawatan perangkat > Baterai > Batas penggunaan latar belakang > tambahkan SawahGuard AI ke "Aplikasi yang tidak pernah tidur".',
    ],
  },
];

export interface LimitationItem {
  title: string;
  honestReality: string;
  solution: string;
}

export const ANDROID_LIMITATIONS: LimitationItem[] = [
  {
    title: 'Akses kamera eksklusif (satu aplikasi per waktu)',
    honestReality: 'Mayoritas HP Android hanya mengizinkan satu aplikasi memakai kamera belakang secara aktif. Jika pengguna membuka aplikasi Kamera, video call WhatsApp, atau filter AR, Android mencabut akses kamera dari SawahGuard AI.',
    solution: 'BirdMonitoringService menangkap CameraState.StateError dan segera mengirim notifikasi jujur bahwa kamera sedang dipakai aplikasi lain, lalu berhenti aman tanpa crash.',
  },
  {
    title: 'Indikator privasi titik hijau Android',
    honestReality: 'Mulai Android 12+, sistem selalu menampilkan titik hijau di pojok layar saat kamera aktif. Ini tidak boleh dan tidak akan disembunyikan.',
    solution: 'SawahGuard AI berjalan secara transparan menggunakan Foreground Service resmi bertipe camera dan notifikasi permanen.',
  },
  {
    title: 'Pembatasan Android 14/15 saat boot & dari background',
    honestReality: 'Android 14+ melarang memulai Foreground Service bertipe camera langsung dari BroadcastReceiver BOOT_COMPLETED tanpa interaksi pengguna.',
    solution: 'BootCompletedReceiver menampilkan notifikasi pengingat "Ketuk untuk mengaktifkan ulang SawahGuard AI" sehingga pemantauan dimulai ulang dengan sah saat petani mengetuk notifikasi.',
  },
  {
    title: 'Ketersediaan model AI burung sawah nyata',
    honestReality: 'Model deteksi umum (COCO) tidak cukup akurat untuk burung pipit/bondol kecil di antara batang padi. Tanpa file model sawahguard_bird.tflite yang dilatih dataset lokal, detektor Android tidak akan memalsukan hasil.',
    solution: 'Aplikasi menyertakan script train_and_export_yolo.py lengkap dan BirdDetector.kt siap pakai. Jika file .tflite belum dimasukkan, aplikasi menampilkan status jujur "Model belum terpasang".',
  },
  {
    title: 'Konsumsi baterai & panas saat bermain game',
    honestReality: 'Menjalankan CameraX + LiteRT bersamaan dengan game berat (Mobile Legends/Free Fire) menaikkan suhu SoC dan mempercepat penurunan baterai.',
    solution: 'Gunakan interval 500–1000 ms, input 320×320, delegasi GPU/NNAPI jika stabil, dan letakkan HP di tempat teduh dengan pengisi daya bila memantau berjam-jam.',
  },
  {
    title: 'Overlay di atas game layar penuh',
    honestReality: 'Android modern dan beberapa game anti-cheat membatasi jendela overlay yang memaksa muncul di atas layar game.',
    solution: 'Andalkan Notification Channel berprioritas HIGH (heads-up notification) dengan suara dan getaran. Opsi izin overlay disediakan hanya sebagai pilihan eksplisit petani.',
  },
];
