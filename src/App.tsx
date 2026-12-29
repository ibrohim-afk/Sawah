import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Download,
  Gamepad2,
  Play,
  Square,
  Volume2,
  AlertTriangle,
} from 'lucide-react';
import {
  PhonePreview,
  type ActiveAlertBanner,
  type FieldSceneId,
  type PhoneScreen,
} from './components/PhonePreview';
import { HistoryView } from './components/HistoryView';
import { CodeExplorerView } from './components/CodeExplorerView';
import { GuidesAndTestsView } from './components/GuidesAndTestsView';
import {
  applySensitivityPreset,
  createInitialTrackerState,
  DEFAULT_CONFIG,
  estimateBatteryImpact,
  evaluateFrame,
  formatIndonesianTime,
  SENSITIVITY_PRESETS,
  type BoundingBox,
  type DelegateType,
  type DetectionRecord,
  type MonitoringConfig,
  type SensitivityLevel,
  type TrackerState,
} from './utils/detectionEngine';
import { playBirdAlarm } from './utils/alertAudio';
import { downloadAndroidProjectZip } from './data/androidProject';

type MainTab = 'beranda' | 'riwayat' | 'kode' | 'panduan';

const STORAGE_KEYS = {
  history: 'sawahguard_history_v1',
  config: 'sawahguard_config_v1',
  checklist: 'sawahguard_checklist_v1',
};

/**
 * Coordinates calibrated to the real rice-eating munia birds in
 * /src/assets/images/rice_field_birds_detail_1798502666256.jpg
 */
const RICE_FIELD_BIRD_BOXES: BoundingBox[] = [
  { id: 'munia-center', label: 'Burung Pipit', confidence: 0.89, x: 0.35, y: 0.41, width: 0.19, height: 0.21 },
  { id: 'munia-upright', label: 'Burung Bondol', confidence: 0.85, x: 0.54, y: 0.32, width: 0.11, height: 0.21 },
  { id: 'munia-right', label: 'Burung Pipit', confidence: 0.78, x: 0.79, y: 0.43, width: 0.15, height: 0.19 },
  { id: 'munia-left', label: 'Burung Pipit', confidence: 0.74, x: 0.11, y: 0.46, width: 0.11, height: 0.15 },
  { id: 'munia-midleft', label: 'Burung Gereja', confidence: 0.68, x: 0.26, y: 0.50, width: 0.11, height: 0.14 },
];

const SCENE_LABELS: Record<FieldSceneId, string> = {
  empty: 'Sawah Kosong (Aman)',
  birds: 'Kawanan Burung Pipit',
  glitch: 'Uji Noise 1 Frame',
  camera_busy: 'Kamera Dipakai App Lain',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('beranda');
  const [phoneScreen, setPhoneScreen] = useState<PhoneScreen>('home');
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isGameMode, setIsGameMode] = useState(false);
  const [activeScene, setActiveScene] = useState<FieldSceneId>('empty');
  const [useRealWebcam, setUseRealWebcam] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const [config, setConfig] = useState<MonitoringConfig>(() =>
    loadJson<MonitoringConfig>(STORAGE_KEYS.config, DEFAULT_CONFIG)
  );
  const [history, setHistory] = useState<DetectionRecord[]>(() =>
    loadJson<DetectionRecord[]>(STORAGE_KEYS.history, [])
  );
  const [checkedTests, setCheckedTests] = useState<Record<string, boolean>>(() =>
    loadJson<Record<string, boolean>>(STORAGE_KEYS.checklist, {})
  );

  const [currentDetections, setCurrentDetections] = useState<BoundingBox[]>([]);
  const [consecutiveFrames, setConsecutiveFrames] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [activeAlert, setActiveAlert] = useState<ActiveAlertBanner | null>(null);

  const trackerRef = useRef<TrackerState>(createInitialTrackerState());
  const glitchInjectedRef = useRef(false);
  const configRef = useRef(config);
  const sceneRef = useRef(activeScene);
  const gameModeRef = useRef(isGameMode);
  const alertTimerRef = useRef<number | null>(null);

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
    } catch {
      // Ignore storage quota issues
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // Ignore storage quota issues
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(checkedTests));
    } catch {
      // Ignore storage quota issues
    }
  }, [checkedTests]);

  useEffect(() => {
    sceneRef.current = activeScene;
    if (activeScene === 'glitch') {
      glitchInjectedRef.current = false;
    }
  }, [activeScene]);

  useEffect(() => {
    gameModeRef.current = isGameMode;
  }, [isGameMode]);

  const clearAlertBanner = useCallback(() => {
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    setActiveAlert(null);
  }, []);

  const startMonitoring = useCallback(() => {
    trackerRef.current = createInitialTrackerState();
    setConsecutiveFrames(0);
    setCooldownRemaining(0);
    setCurrentDetections([]);
    setIsMonitoring(true);
    setWebcamError(null);
  }, []);

  const stopMonitoring = useCallback(() => {
    setIsMonitoring(false);
    setCurrentDetections([]);
    setConsecutiveFrames(0);
    setCooldownRemaining(0);
    setUseRealWebcam(false);
    clearAlertBanner();
  }, [clearAlertBanner]);

  // Core simulation analyzer loop driven by config.analysisIntervalMs
  useEffect(() => {
    if (!isMonitoring) return;

    const tick = () => {
      const scene = sceneRef.current;
      const cfg = configRef.current;

      if (scene === 'camera_busy') {
        setCurrentDetections([]);
        setConsecutiveFrames(0);
        return;
      }

      let rawBoxes: BoundingBox[] = [];
      if (scene === 'birds') {
        rawBoxes = RICE_FIELD_BIRD_BOXES;
      } else if (scene === 'glitch' && !glitchInjectedRef.current) {
        glitchInjectedRef.current = true;
        rawBoxes = [
          {
            id: 'glitch-1',
            label: 'Bayangan Daun',
            confidence: 0.76,
            x: 0.42,
            y: 0.56,
            width: 0.14,
            height: 0.14,
          },
        ];
      }

      const evaluation = evaluateFrame(trackerRef.current, rawBoxes, cfg, Date.now());
      trackerRef.current = evaluation.nextState;
      setCurrentDetections(evaluation.filteredDetections);
      setConsecutiveFrames(evaluation.nextState.consecutivePositiveFrames);
      setCooldownRemaining(evaluation.cooldownRemainingSeconds);

      if (evaluation.shouldTriggerAlert && evaluation.topDetection) {
        const nowIso = new Date().toISOString();
        const birdCount = evaluation.filteredDetections.length;
        const top = evaluation.topDetection;

        playBirdAlarm(cfg.soundEnabled, cfg.vibrationEnabled);

        setActiveAlert({
          id: `${Date.now()}`,
          birdLabel: top.label,
          birdCount,
          confidence: top.confidence,
          timestampIso: nowIso,
        });

        if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
        alertTimerRef.current = window.setTimeout(() => {
          setActiveAlert(null);
        }, 7000);

        const newRecord: DetectionRecord = {
          id: `det-${Date.now()}`,
          timestampIso: nowIso,
          label: top.label,
          birdCount,
          confidence: top.confidence,
          notified: true,
          modeWhenDetected: gameModeRef.current ? 'Latar Belakang / Game' : 'Aplikasi Terbuka',
          sceneName: SCENE_LABELS[scene],
        };
        setHistory((prev) => [newRecord, ...prev].slice(0, 200));
      }
    };

    const intervalId = window.setInterval(tick, config.analysisIntervalMs);
    return () => window.clearInterval(intervalId);
  }, [isMonitoring, config.analysisIntervalMs]);

  // Countdown visual refresh for cooldown timer
  useEffect(() => {
    if (!isMonitoring || cooldownRemaining <= 0) return;
    const t = window.setInterval(() => {
      const last = trackerRef.current.lastAlertTimestampMs;
      if (last === null) {
        setCooldownRemaining(0);
        return;
      }
      const rem = Math.ceil(
        Math.max(0, configRef.current.cooldownSeconds * 1000 - (Date.now() - last)) / 1000
      );
      setCooldownRemaining(rem);
    }, 500);
    return () => window.clearInterval(t);
  }, [isMonitoring, cooldownRemaining]);

  const handleToggleWebcam = async () => {
    if (useRealWebcam) {
      setUseRealWebcam(false);
      setWebcamError(null);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Browser ini tidak mendukung akses kamera langsung.');
      return;
    }
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      probe.getTracks().forEach((t) => t.stop());
      setWebcamError(null);
      setActiveScene('empty');
      setUseRealWebcam(true);
      if (!isMonitoring) startMonitoring();
      setPhoneScreen('monitor');
    } catch {
      setWebcamError('Izin kamera ditolak atau kamera tidak tersedia. Pratinjau adegan sawah tetap dapat dipakai.');
    }
  };

  const handleChangeSensitivity = (level: SensitivityLevel) => {
    setConfig((prev) => applySensitivityPreset(prev, level));
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadAndroidProjectZip();
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleOpenFromAlert = () => {
    clearAlertBanner();
    setIsGameMode(false);
    setActiveTab('beranda');
    setPhoneScreen('monitor');
  };

  const totalBirds = history.reduce((sum, item) => sum + item.birdCount, 0);
  const latestRecord = history[0] ?? null;
  const battery = estimateBatteryImpact(config);

  const navItems: { id: MainTab; label: string }[] = [
    { id: 'beranda', label: 'Beranda' },
    { id: 'riwayat', label: 'Riwayat' },
    { id: 'kode', label: 'Kode Android' },
    { id: 'panduan', label: 'Panduan' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F9F7] text-[#142018]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#DCE4DD] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setActiveTab('beranda')}
            className="font-display text-lg font-extrabold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
          >
            SawahGuard AI
          </button>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-7 md:flex">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`border-b-2 py-5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#14532D] text-[#14532D]'
                      : 'border-transparent text-[#526558] hover:text-[#142018]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloadingZip}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloadingZip ? 'Menyiapkan...' : 'Unduh Proyek ZIP'}</span>
          </button>
        </div>

        {/* Mobile Nav Row */}
        <nav
          aria-label="Navigasi mobile"
          className="grid grid-cols-4 border-t border-[#E6EFE8] bg-white md:hidden"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[42px] border-b-2 text-[11px] font-semibold whitespace-nowrap ${
                  active
                    ? 'border-[#14532D] text-[#14532D]'
                    : 'border-transparent text-[#526558]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {activeTab === 'beranda' && (
          <div className="space-y-8">
            {/* Editorial Intro */}
            <div className="flex flex-col justify-between gap-4 border-b border-[#DCE4DD] pb-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <h1 className="font-display text-[clamp(1.75rem,3.2vw,2.65rem)] font-extrabold leading-[1.12] tracking-tight text-[#142018] [text-wrap:balance]">
                  Penjaga Sawah Otomatis di Satu HP Android
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4A5D50] sm:text-base">
                  Uji alur deteksi burung, konfirmasi temporal, cooldown anti-spam, dan notifikasi latar belakang saat bermain game—lalu unduh proyek Android Studio Kotlin lengkapnya.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#526558]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                <span>
                  Inferensi AI nyata di Android membutuhkan file model{' '}
                  <code className="font-mono font-semibold text-[#142018]">sawahguard_bird.tflite</code>.
                </span>
              </div>
            </div>

            {/* Balanced 2-Column Interactive Workspace */}
            <div className="grid items-start gap-8 lg:grid-cols-[400px_minmax(0,1fr)]">
              {/* Left: Interactive Android App Preview */}
              <PhonePreview
                isMonitoring={isMonitoring}
                isGameMode={isGameMode}
                activeScreen={phoneScreen}
                activeScene={activeScene}
                useRealWebcam={useRealWebcam}
                webcamError={webcamError}
                config={config}
                currentDetections={currentDetections}
                consecutiveFrames={consecutiveFrames}
                cooldownRemaining={cooldownRemaining}
                totalBirds={totalBirds}
                history={history}
                activeAlert={activeAlert}
                onStartMonitoring={startMonitoring}
                onStopMonitoring={stopMonitoring}
                onToggleGameMode={() => setIsGameMode((v) => !v)}
                onChangeScreen={setPhoneScreen}
                onChangeSensitivity={handleChangeSensitivity}
                onUpdateConfig={setConfig}
                onDismissAlert={clearAlertBanner}
                onOpenFromAlert={handleOpenFromAlert}
                onToggleWebcam={handleToggleWebcam}
              />

              {/* Right: Farmer Controls & Verification Deck */}
              <div className="space-y-6">
                {/* Primary Monitoring Controls */}
                <div className="rounded-xl border border-[#DCE4DD] bg-white p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-[#526558]">
                        Status Layanan · Foreground Service Kamera
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-[#142018]">
                        {isMonitoring ? 'Pemantauan AKTIF' : 'Pemantauan NONAKTIF'}
                      </h2>
                      <p className="mt-1 text-xs text-[#526558]">
                        Kamera:{' '}
                        <strong className="text-[#142018]">
                          {!isMonitoring
                            ? 'Siaga'
                            : activeScene === 'camera_busy'
                              ? 'Dipakai aplikasi lain'
                              : 'Aktif (belakang)'}
                        </strong>{' '}
                        · Konfirmasi:{' '}
                        <strong className="font-mono tabular-nums text-[#142018]">
                          {Math.min(consecutiveFrames, config.requiredConsecutiveFrames)}/
                          {config.requiredConsecutiveFrames} frame
                          {consecutiveFrames >= config.requiredConsecutiveFrames
                            ? ' (Sah)'
                            : ''}
                        </strong>{' '}
                        · Cooldown:{' '}
                        <strong className="font-mono tabular-nums text-[#142018]">
                          {cooldownRemaining > 0 ? `${cooldownRemaining} dtk` : 'Siap'}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          startMonitoring();
                          setPhoneScreen('monitor');
                        }}
                        disabled={isMonitoring}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#14532D] px-5 text-xs font-bold text-white transition-colors hover:bg-[#166534] disabled:opacity-45 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        MULAI PEMANTAUAN
                      </button>
                      <button
                        type="button"
                        onClick={stopMonitoring}
                        disabled={!isMonitoring}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#C8D4CA] bg-white px-4 text-xs font-bold text-[#142018] transition-colors hover:bg-[#EFF4F0] disabled:opacity-45 whitespace-nowrap"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        HENTIKAN
                      </button>
                    </div>
                  </div>

                  {/* Scene Switcher for Testing */}
                  <div className="mt-6 border-t border-[#E6EFE8] pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#142018]">
                        Skenario Uji Lapangan (Simulasi Interaktif)
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsGameMode((v) => !v)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isGameMode
                            ? 'bg-[#142018] text-[#FACC15]'
                            : 'border border-[#CFDAD1] bg-[#F7F9F7] text-[#1F3526] hover:bg-[#EAF1EC]'
                        }`}
                      >
                        <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {isGameMode ? 'Keluar Mode Game' : 'Simulasi Main Game'}
                      </button>
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {(
                        [
                          {
                            id: 'empty' as FieldSceneId,
                            title: 'Sawah Kosong',
                            desc: 'Pastikan tidak ada alarm palsu.',
                          },
                          {
                            id: 'birds' as FieldSceneId,
                            title: 'Kawanan Burung Pipit',
                            desc: 'Uji bounding box, konfirmasi 3 frame & alarm.',
                          },
                          {
                            id: 'glitch' as FieldSceneId,
                            title: 'Gangguan 1 Frame',
                            desc: 'Buktikan filter temporal menolak salah deteksi.',
                          },
                          {
                            id: 'camera_busy' as FieldSceneId,
                            title: 'Kamera Dipakai App Lain',
                            desc: 'Lihat penanganan jujur saat kamera terkunci.',
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = activeScene === opt.id && !useRealWebcam;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setUseRealWebcam(false);
                              setActiveScene(opt.id);
                              if (!isGameMode) setPhoneScreen('monitor');
                            }}
                            className={`rounded-xl border px-3.5 py-3 text-left transition-colors ${
                              selected
                                ? 'border-[#14532D] bg-[#EAF5ED] text-[#14532D]'
                                : 'border-[#DCE4DD] bg-white text-[#142018] hover:bg-[#F7FAF7]'
                            }`}
                          >
                            <p className="text-xs font-bold">{opt.title}</p>
                            <p className="mt-0.5 text-[11px] text-[#526558]">{opt.desc}</p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#526558]">
                      <button
                        type="button"
                        onClick={() => playBirdAlarm(true, config.vibrationEnabled)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CFDAD1] bg-white px-3 font-semibold text-[#142018] hover:bg-[#EFF4F0]"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        Tes Suara Alarm
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleWebcam}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CFDAD1] bg-white px-3 font-semibold text-[#142018] hover:bg-[#EFF4F0]"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        {useRealWebcam ? 'Tutup Kamera Perangkat' : 'Buka Kamera Perangkat'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Key Metrics Strip */}
                <div className="grid grid-cols-3 divide-x divide-[#DCE4DD] rounded-xl border border-[#DCE4DD] bg-white">
                  <div className="p-4 sm:p-5">
                    <p className="text-xs text-[#526558]">Total Burung</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#14532D] sm:text-3xl">
                      {totalBirds}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <p className="text-xs text-[#526558]">Alarm Terkirim</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#142018] sm:text-3xl">
                      {history.length}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <p className="text-xs text-[#526558]">Deteksi Terakhir</p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#142018] sm:text-lg">
                      {latestRecord ? formatIndonesianTime(latestRecord.timestampIso) : '—'}
                    </p>
                  </div>
                </div>

                {/* Sensitivity & Battery Optimization */}
                <div className="rounded-xl border border-[#DCE4DD] bg-white p-6">
                  <h2 className="font-display text-base font-bold text-[#142018]">
                    Sensitivitas AI & Penghematan Baterai
                  </h2>
                  <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#EBF1EC] p-1">
                    {(['rendah', 'sedang', 'tinggi'] as SensitivityLevel[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => handleChangeSensitivity(level)}
                        className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                          config.sensitivity === level
                            ? 'bg-white text-[#14532D] shadow-sm'
                            : 'text-[#4A5D50] hover:text-[#142018]'
                        }`}
                      >
                        {SENSITIVITY_PRESETS[level].label} (
                        {Math.round(SENSITIVITY_PRESETS[level].confidenceThreshold * 100)}%)
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-[#526558]">
                    {SENSITIVITY_PRESETS[config.sensitivity].description}
                  </p>

                  <div className="mt-5 grid gap-4 border-t border-[#E6EFE8] pt-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="interval-select"
                        className="block text-xs font-semibold text-[#142018]"
                      >
                        Interval Analisis Kamera
                      </label>
                      <select
                        id="interval-select"
                        value={config.analysisIntervalMs}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            analysisIntervalMs: Number(e.target.value),
                          }))
                        }
                        className="mt-1.5 h-10 w-full rounded-lg border border-[#CFDAD1] bg-white px-3 text-xs font-medium text-[#142018]"
                      >
                        <option value={200}>200 ms (5 FPS · Cepat)</option>
                        <option value={500}>500 ms (2 FPS · Seimbang)</option>
                        <option value={1000}>1000 ms (1 FPS · Hemat Baterai)</option>
                        <option value={2000}>2000 ms (0.5 FPS · Sangat Hemat)</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="resolution-select"
                        className="block text-xs font-semibold text-[#142018]"
                      >
                        Resolusi Input LiteRT & Akselerator
                      </label>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <select
                          id="resolution-select"
                          value={config.inputResolution}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              inputResolution: Number(e.target.value) as 320 | 640,
                            }))
                          }
                          className="h-10 rounded-lg border border-[#CFDAD1] bg-white px-2.5 text-xs font-medium text-[#142018]"
                        >
                          <option value={320}>320×320</option>
                          <option value={640}>640×640</option>
                        </select>
                        <select
                          aria-label="Akselerator hardware AI"
                          value={config.delegate}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              delegate: e.target.value as DelegateType,
                            }))
                          }
                          className="h-10 rounded-lg border border-[#CFDAD1] bg-white px-2.5 text-xs font-medium text-[#142018]"
                        >
                          <option value="GPU">GPU</option>
                          <option value="NNAPI">NNAPI</option>
                          <option value="CPU">CPU</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F4F8F5] px-4 py-3 text-xs text-[#384D3E]">
                    <span>
                      Perkiraan baterai:{' '}
                      <strong className="font-mono tabular-nums text-[#14532D]">
                        {battery.estimatedPercentPerHour}/jam
                      </strong>{' '}
                      · Risiko panas: <strong>{battery.thermalRisk}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('kode')}
                      className="inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline"
                    >
                      <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Lihat kode Kotlin
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'riwayat' && (
          <HistoryView
            history={history}
            onDeleteItem={(id) => setHistory((prev) => prev.filter((item) => item.id !== id))}
            onClearAll={() => setHistory([])}
            onGoToSimulator={() => setActiveTab('beranda')}
          />
        )}

        {activeTab === 'kode' && <CodeExplorerView />}

        {activeTab === 'panduan' && (
          <GuidesAndTestsView
            checkedTests={checkedTests}
            onToggleTest={(id) =>
              setCheckedTests((prev) => ({ ...prev, [id]: !prev[id] }))
            }
            onResetChecklist={() => setCheckedTests({})}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-[#DCE4DD] bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-4 text-xs text-[#526558] sm:flex-row sm:px-6 lg:px-8">
          <p>SawahGuard AI · Proyek Android Kotlin, Jetpack Compose, CameraX & LiteRT.</p>
          <p>Tidak mengklaim akurasi atau penghematan baterai sebelum pengujian nyata di lapangan.</p>
        </div>
      </footer>
    </div>
  );
}
