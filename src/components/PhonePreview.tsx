import { useEffect, useRef } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  Gamepad2,
  History,
  Home,
  Settings,
  ShieldCheck,
  Volume2,
  VolumeX,
  Vibrate,
  AlertTriangle,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  estimateBatteryImpact,
  formatIndonesianTime,
  SENSITIVITY_PRESETS,
  type BoundingBox,
  type DetectionRecord,
  type MonitoringConfig,
  type SensitivityLevel,
} from '../utils/detectionEngine';

export type PhoneScreen = 'home' | 'monitor' | 'history' | 'settings';

export type FieldSceneId = 'empty' | 'birds' | 'glitch' | 'camera_busy';

export interface ActiveAlertBanner {
  id: string;
  birdLabel: string;
  birdCount: number;
  confidence: number;
  timestampIso: string;
}

interface PhonePreviewProps {
  isMonitoring: boolean;
  isGameMode: boolean;
  activeScreen: PhoneScreen;
  activeScene: FieldSceneId;
  useRealWebcam: boolean;
  webcamError: string | null;
  config: MonitoringConfig;
  currentDetections: BoundingBox[];
  consecutiveFrames: number;
  cooldownRemaining: number;
  totalBirds: number;
  history: DetectionRecord[];
  activeAlert: ActiveAlertBanner | null;
  onStartMonitoring: () => void;
  onStopMonitoring: () => void;
  onToggleGameMode: () => void;
  onChangeScreen: (screen: PhoneScreen) => void;
  onChangeSensitivity: (level: SensitivityLevel) => void;
  onUpdateConfig: (updater: (prev: MonitoringConfig) => MonitoringConfig) => void;
  onDismissAlert: () => void;
  onOpenFromAlert: () => void;
  onToggleWebcam: () => void;
}

const RICE_EMPTY_IMG = '/src/assets/images/rice_field_daylight_1798502665265.jpg';
const RICE_BIRDS_IMG = '/src/assets/images/rice_field_birds_detail_1798502666256.jpg';
const APP_ICON_IMG = '/src/assets/images/sawahguard_app_icon_1798502666390.jpg';

export function PhonePreview({
  isMonitoring,
  isGameMode,
  activeScreen,
  activeScene,
  useRealWebcam,
  webcamError,
  config,
  currentDetections,
  consecutiveFrames,
  cooldownRemaining,
  totalBirds,
  history,
  activeAlert,
  onStartMonitoring,
  onStopMonitoring,
  onToggleGameMode,
  onChangeScreen,
  onChangeSensitivity,
  onUpdateConfig,
  onDismissAlert,
  onOpenFromAlert,
  onToggleWebcam,
}: PhonePreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const battery = estimateBatteryImpact(config);
  const latest = history[0] ?? null;
  const cameraActive = isMonitoring && activeScene !== 'camera_busy';

  useEffect(() => {
    let stream: MediaStream | null = null;
    if (useRealWebcam && isMonitoring && activeScreen === 'monitor' && !isGameMode) {
      navigator.mediaDevices
        ?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch(() => {
          // Error notice is handled cleanly by parent state
        });
    }
    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [useRealWebcam, isMonitoring, activeScreen, isGameMode]);

  const bgImage = activeScene === 'birds' ? RICE_BIRDS_IMG : RICE_EMPTY_IMG;

  return (
    <div className="mx-auto w-full max-w-[380px] select-none">
      {/* Android Phone Shell */}
      <div className="overflow-hidden rounded-[36px] border-[6px] border-[#1E2B22] bg-[#0F1712] shadow-[0_24px_60px_-20px_rgba(20,83,45,0.28)]">
        {/* Android Status Bar (honest green privacy dot only when cameraActive) */}
        <div className="relative flex h-8 items-center justify-between bg-[#0F1712] px-5 text-[11px] font-medium text-white/90">
          <span className="tabular-nums">08:42</span>
          <div className="flex items-center gap-2">
            {cameraActive && (
              <span
                className="flex items-center gap-1 rounded-full bg-[#16A34A] px-2 py-0.5 text-[10px] font-semibold text-white"
                title="Indikator privasi kamera aktif Android 12+"
              >
                <Camera className="h-2.5 w-2.5" aria-hidden="true" />
                Kamera
              </span>
            )}
            <span className="tabular-nums text-white/75">84%</span>
          </div>
        </div>

        {/* Phone Screen Viewport */}
        <div className="relative flex h-[610px] flex-col bg-[#F7F9F7]">
          {/* Heads-Up Notification Banner (Appears above app AND game mode) */}
          {activeAlert && (
            <div
              role="alert"
              data-testid="heads-up-alert"
              className="animate-alert-in absolute inset-x-2.5 top-2.5 z-40 rounded-2xl border border-[#FACC15]/70 bg-[#142018] p-3.5 text-white shadow-xl"
            >
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FACC15] text-[#142018]">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-bold tracking-tight text-[#FACC15]">
                      BURUNG TERDETEKSI!
                    </p>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-white/65">
                      {formatIndonesianTime(activeAlert.timestampIso)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-white/90">
                    AI mendeteksi {activeAlert.birdCount} {activeAlert.birdLabel} di area sawah (
                    {Math.round(activeAlert.confidence * 100)}%). Segera periksa kondisi sawah.
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenFromAlert}
                      className="rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#15803D] whitespace-nowrap"
                    >
                      BUKA PEMANTAUAN
                    </button>
                    <button
                      type="button"
                      onClick={onDismissAlert}
                      className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-white/70 transition-colors hover:text-white"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* GAME / BACKGROUND SIMULATION SCREEN */}
          {isGameMode ? (
            <div className="relative flex flex-1 flex-col bg-[#162335] text-white">
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <Gamepad2 className="h-12 w-12 text-[#86EFAC]/85" aria-hidden="true" />
                <p className="mt-4 font-display text-lg font-bold">Mode Latar Belakang / Game</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Simulasi saat petani membuka WhatsApp, YouTube, Mobile Legends, atau Free Fire
                  sementara Foreground Service tetap menganalisis kamera belakang.
                </p>

                {/* Persistent Android Foreground Service Notification */}
                <div className="mt-6 w-full rounded-2xl border border-white/15 bg-white/10 p-3.5 text-left backdrop-blur-sm">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#14532D] text-white">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">
                        {isMonitoring
                          ? 'SawahGuard AI aktif memantau sawah'
                          : 'Pemantauan tidak aktif'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        {isMonitoring
                          ? activeScene === 'camera_busy'
                            ? 'Kamera sedang digunakan aplikasi lain. Pemantauan dijeda.'
                            : `Konfirmasi ${Math.min(consecutiveFrames, config.requiredConsecutiveFrames)}/${config.requiredConsecutiveFrames} frame · Cooldown ${cooldownRemaining} dtk`
                          : 'Buka aplikasi untuk mengaktifkan kembali pemantauan.'}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleGameMode}
                  className="mt-6 min-h-[44px] w-full rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#142018] transition-colors hover:bg-slate-100"
                >
                  Kembali ke Aplikasi SawahGuard AI
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* App Top Bar inside Phone */}
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E1E8E2] bg-white px-4">
                <div className="flex items-center gap-2.5">
                  <img
                    src={APP_ICON_IMG}
                    alt="Logo SawahGuard AI"
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-lg object-cover"
                  />
                  <span className="font-display text-sm font-bold tracking-tight text-[#14532D]">
                    SawahGuard AI
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleGameMode}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4DFD6] px-2.5 text-[11px] font-medium text-[#1F3526] transition-colors hover:bg-[#EDF3EE] whitespace-nowrap"
                >
                  <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Uji Game
                </button>
              </div>

              {/* Screen Content */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                {/* HOME SCREEN */}
                {activeScreen === 'home' && (
                  <div className="space-y-4">
                    <div
                      className={`rounded-2xl p-4 transition-colors ${
                        isMonitoring
                          ? activeScene === 'camera_busy'
                            ? 'bg-[#92400E] text-white'
                            : 'bg-[#14532D] text-white'
                          : 'border border-[#DCE4DD] bg-white text-[#142018]'
                      }`}
                    >
                      <p className="text-[11px] font-medium opacity-80">Status Pemantauan</p>
                      <p className="mt-0.5 font-display text-2xl font-bold tracking-tight">
                        {isMonitoring ? 'AKTIF' : 'NONAKTIF'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] opacity-90">
                        <span>
                          Kamera:{' '}
                          {!isMonitoring
                            ? 'Siaga'
                            : activeScene === 'camera_busy'
                              ? 'Dipakai App Lain'
                              : 'Aktif'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>AI: Lokal (LiteRT)</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={onStartMonitoring}
                        disabled={isMonitoring}
                        className="min-h-[46px] rounded-xl bg-[#14532D] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#166534] disabled:opacity-45 whitespace-nowrap"
                      >
                        MULAI
                      </button>
                      <button
                        type="button"
                        onClick={onStopMonitoring}
                        disabled={!isMonitoring}
                        className="min-h-[46px] rounded-xl border border-[#CBD6CD] bg-white px-3 py-2 text-xs font-bold text-[#142018] transition-colors hover:bg-[#EFF4F0] disabled:opacity-45 whitespace-nowrap"
                      >
                        HENTIKAN
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-[#DCE4DD] bg-white p-3">
                        <p className="text-[11px] text-[#526558]">Burung Terdeteksi</p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#14532D]">
                          {totalBirds}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#DCE4DD] bg-white p-3">
                        <p className="text-[11px] text-[#526558]">Deteksi Terakhir</p>
                        <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#142018]">
                          {latest ? formatIndonesianTime(latest.timestampIso) : 'Belum ada'}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-[#E2EAE3] pt-3.5">
                      <p className="text-xs font-semibold text-[#142018]">Sensitivitas AI</p>
                      <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-[#EBF1EC] p-1">
                        {(['rendah', 'sedang', 'tinggi'] as SensitivityLevel[]).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => onChangeSensitivity(level)}
                            className={`min-h-[38px] rounded-lg px-2 text-[11px] font-semibold transition-colors ${
                              config.sensitivity === level
                                ? 'bg-white text-[#14532D] shadow-sm'
                                : 'text-[#4A5D50] hover:text-[#142018]'
                            }`}
                          >
                            {SENSITIVITY_PRESETS[level].label}
                          </button>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#526558]">
                        Ambang {Math.round(config.confidenceThreshold * 100)}% · Konfirmasi{' '}
                        {config.requiredConsecutiveFrames} frame
                      </p>
                    </div>

                    <div className="border-t border-[#E2EAE3] pt-3.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#142018]">Riwayat Terbaru</p>
                        <button
                          type="button"
                          onClick={() => onChangeScreen('history')}
                          className="text-[11px] font-semibold text-[#15803D] hover:underline"
                        >
                          Semua
                        </button>
                      </div>
                      {history.length === 0 ? (
                        <p className="mt-2 text-[11px] text-[#5D7062]">
                          Belum ada burung terdeteksi.
                        </p>
                      ) : (
                        <div className="mt-2 divide-y divide-[#E7EFE8]">
                          {history.slice(0, 3).map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between py-2 text-[11px]"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="truncate font-semibold text-[#142018]">
                                  {item.label} ({item.birdCount} ekor)
                                </p>
                                <p className="text-[#5D7062] tabular-nums">
                                  {formatIndonesianTime(item.timestampIso)} ·{' '}
                                  {Math.round(item.confidence * 100)}%
                                </p>
                              </div>
                              <CheckCircle2
                                className="h-3.5 w-3.5 shrink-0 text-[#15803D]"
                                aria-hidden="true"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* LIVE MONITORING SCREEN */}
                {activeScreen === 'monitor' && (
                  <div className="flex h-full flex-col gap-3">
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#0F1712]">
                      {activeScene === 'camera_busy' ? (
                        <div className="flex h-full flex-col items-center justify-center px-5 text-center text-white">
                          <VideoOff className="h-9 w-9 text-[#FACC15]" aria-hidden="true" />
                          <p className="mt-2.5 text-xs font-semibold">
                            Kamera dipakai aplikasi lain
                          </p>
                          <p className="mt-1 text-[11px] text-white/75">
                            Android hanya mengizinkan satu aplikasi menggunakan kamera belakang.
                          </p>
                        </div>
                      ) : useRealWebcam && isMonitoring ? (
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={bgImage}
                          alt="Pratinjau area persawahan"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}

                      {/* Dark scrim when inactive */}
                      {!isMonitoring && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 px-4 text-center text-white">
                          <Camera className="h-8 w-8 text-white/80" aria-hidden="true" />
                          <p className="mt-2 text-xs font-semibold">Kamera Siaga</p>
                          <p className="mt-1 text-[11px] text-white/80">
                            Tekan Mulai untuk mengaktifkan pemantauan sawah.
                          </p>
                        </div>
                      )}

                      {/* Live Bounding Boxes */}
                      {isMonitoring &&
                        activeScene !== 'camera_busy' &&
                        currentDetections.map((box) => {
                          const alignRight = box.x + box.width > 0.72;
                          return (
                            <div
                              key={box.id}
                              className="pointer-events-none absolute border-2 border-[#FACC15]"
                              style={{
                                left: `${box.x * 100}%`,
                                top: `${box.y * 100}%`,
                                width: `${box.width * 100}%`,
                                height: `${box.height * 100}%`,
                              }}
                            >
                              <span
                                className={`absolute -top-5 whitespace-nowrap bg-[#FACC15] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#142018] tabular-nums ${
                                  alignRight ? 'right-0' : 'left-0'
                                }`}
                              >
                                {box.label} {Math.round(box.confidence * 100)}%
                              </span>
                            </div>
                          );
                        })}
                    </div>

                    {webcamError && (
                      <p className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-[11px] text-[#92400E]">
                        {webcamError}
                      </p>
                    )}

                    <div className="rounded-xl border border-[#DCE4DD] bg-white p-3 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#4A5D50]">Konfirmasi Temporal</span>
                        <span className="font-mono font-semibold tabular-nums text-[#14532D]">
                          {Math.min(consecutiveFrames, config.requiredConsecutiveFrames)}/
                          {config.requiredConsecutiveFrames} frame
                          {consecutiveFrames >= config.requiredConsecutiveFrames
                            ? ' (Sah)'
                            : ''}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E6EEE7]">
                        <div
                          className="h-full bg-[#15803D] transition-all duration-200"
                          style={{
                            width: `${Math.min(100, (consecutiveFrames / config.requiredConsecutiveFrames) * 100)}%`,
                          }}
                        />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[#4A5D50]">
                        <span>Cooldown Anti-Spam</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {cooldownRemaining > 0 ? `${cooldownRemaining} dtk` : 'Siap'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleWebcam}
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#CED9CF] bg-white px-3 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#EFF4F0]"
                    >
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      {useRealWebcam ? 'Kembali ke Adegan Sawah' : 'Coba Kamera Perangkat'}
                    </button>

                    <div className="mt-auto grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={onStartMonitoring}
                        disabled={isMonitoring}
                        className="min-h-[44px] rounded-xl bg-[#14532D] text-xs font-bold text-white disabled:opacity-45"
                      >
                        MULAI
                      </button>
                      <button
                        type="button"
                        onClick={onStopMonitoring}
                        disabled={!isMonitoring}
                        className="min-h-[44px] rounded-xl border border-[#CBD6CD] bg-white text-xs font-bold text-[#142018] disabled:opacity-45"
                      >
                        HENTIKAN
                      </button>
                    </div>
                  </div>
                )}

                {/* HISTORY SCREEN */}
                {activeScreen === 'history' && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#142018]">
                      Log Deteksi Lokal ({history.length})
                    </p>
                    {history.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#CBD6CD] bg-white p-5 text-center text-[11px] text-[#526558]">
                        Belum ada catatan deteksi. Mulai pemantauan lalu uji adegan burung.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#E2EAE3] rounded-xl border border-[#DCE4DD] bg-white">
                        {history.map((item) => (
                          <div key={item.id} className="px-3.5 py-2.5 text-[11px]">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#142018]">
                                {item.label} ({item.birdCount} ekor)
                              </span>
                              <span className="font-mono tabular-nums text-[#15803D]">
                                {Math.round(item.confidence * 100)}%
                              </span>
                            </div>
                            <p className="mt-0.5 text-[#5D7062] tabular-nums">
                              {formatIndonesianTime(item.timestampIso)} · {item.modeWhenDetected}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* SETTINGS SCREEN */}
                {activeScreen === 'settings' && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <div className="flex justify-between font-medium">
                        <span>Ambang Keyakinan</span>
                        <span className="font-mono tabular-nums text-[#14532D]">
                          {Math.round(config.confidenceThreshold * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Ambang keyakinan AI di pratinjau ponsel"
                        min={45}
                        max={95}
                        value={Math.round(config.confidenceThreshold * 100)}
                        onChange={(e) =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            confidenceThreshold: Number(e.target.value) / 100,
                          }))
                        }
                        className="mt-2 w-full accent-[#14532D]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-medium">
                        <span>Konfirmasi Beruntun</span>
                        <span className="font-mono tabular-nums text-[#14532D]">
                          {config.requiredConsecutiveFrames} frame
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Jumlah konfirmasi frame di pratinjau ponsel"
                        min={1}
                        max={6}
                        value={config.requiredConsecutiveFrames}
                        onChange={(e) =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            requiredConsecutiveFrames: Number(e.target.value),
                          }))
                        }
                        className="mt-2 w-full accent-[#14532D]"
                      />
                    </div>

                    <div className="space-y-2 border-t border-[#E2EAE3] pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                        }
                        className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[#DCE4DD] bg-white px-3 font-medium"
                      >
                        <span className="flex items-center gap-2">
                          {config.soundEnabled ? (
                            <Volume2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                          ) : (
                            <VolumeX className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                          )}
                          Suara Alarm
                        </span>
                        <span className="text-[11px] font-semibold text-[#14532D]">
                          {config.soundEnabled ? 'Aktif' : 'Mati'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            vibrationEnabled: !prev.vibrationEnabled,
                          }))
                        }
                        className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[#DCE4DD] bg-white px-3 font-medium"
                      >
                        <span className="flex items-center gap-2">
                          <Vibrate className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                          Getaran HP
                        </span>
                        <span className="text-[11px] font-semibold text-[#14532D]">
                          {config.vibrationEnabled ? 'Aktif' : 'Mati'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            overlayEnabled: !prev.overlayEnabled,
                          }))
                        }
                        className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[#DCE4DD] bg-white px-3 font-medium"
                      >
                        <span className="flex items-center gap-2">
                          <Bell className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                          Overlay Opsional
                        </span>
                        <span className="text-[11px] font-semibold text-[#526558]">
                          {config.overlayEnabled ? 'Diminta' : 'Mati'}
                        </span>
                      </button>
                    </div>

                    <div className="rounded-xl bg-[#EDF3EE] p-3 text-[11px] leading-relaxed text-[#384D3E]">
                      <p className="font-semibold text-[#142018]">
                        Perkiraan Baterai: {battery.estimatedPercentPerHour}/jam
                      </p>
                      <p className="mt-0.5">
                        {battery.fps} FPS · Risiko panas {battery.thermalRisk.toLowerCase()}.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Navigation Bar inside Phone */}
              <div className="grid h-16 shrink-0 grid-cols-4 border-t border-[#E1E8E2] bg-white">
                {[
                  { id: 'home' as PhoneScreen, label: 'Beranda', icon: Home },
                  { id: 'monitor' as PhoneScreen, label: 'Kamera', icon: Camera },
                  { id: 'history' as PhoneScreen, label: 'Riwayat', icon: History },
                  { id: 'settings' as PhoneScreen, label: 'Atur', icon: Settings },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeScreen === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onChangeScreen(tab.id)}
                      className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                        active ? 'text-[#14532D]' : 'text-[#64748B] hover:text-[#142018]'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
