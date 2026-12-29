export type SensitivityLevel = 'rendah' | 'sedang' | 'tinggi';

export type DelegateType = 'GPU' | 'NNAPI' | 'CPU';

export type InputResolution = 320 | 640;

export interface BoundingBox {
  id: string;
  label: string;
  confidence: number; // 0.0 - 1.0
  x: number; // normalized 0 - 1 left
  y: number; // normalized 0 - 1 top
  width: number; // normalized 0 - 1 width
  height: number; // normalized 0 - 1 height
}

export interface MonitoringConfig {
  sensitivity: SensitivityLevel;
  confidenceThreshold: number; // 0.40 - 0.95 (default 0.70)
  requiredConsecutiveFrames: number; // 1 - 6 (default 3)
  cooldownSeconds: number; // 5 - 120 (default 30)
  analysisIntervalMs: number; // 200 - 2000 (default 500 = 2 FPS)
  inputResolution: InputResolution; // 320 or 640
  delegate: DelegateType;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  overlayEnabled: boolean;
}

export interface DetectionRecord {
  id: string;
  timestampIso: string;
  label: string;
  birdCount: number;
  confidence: number; // 0.0 - 1.0
  notified: boolean;
  modeWhenDetected: 'Aplikasi Terbuka' | 'Latar Belakang / Game';
  sceneName: string;
}

export interface TrackerState {
  consecutivePositiveFrames: number;
  lastAlertTimestampMs: number | null;
  totalConfirmedEvents: number;
  totalBirdsDetected: number;
}

export interface TrackerEvaluation {
  nextState: TrackerState;
  filteredDetections: BoundingBox[];
  shouldTriggerAlert: boolean;
  inCooldown: boolean;
  cooldownRemainingSeconds: number;
  confirmationProgress: number; // 0.0 - 1.0
  topDetection: BoundingBox | null;
  reason: 'no_detection' | 'confirming' | 'cooldown_suppressed' | 'alert_triggered';
}

export const SENSITIVITY_PRESETS: Record<
  SensitivityLevel,
  {
    label: string;
    confidenceThreshold: number;
    requiredConsecutiveFrames: number;
    description: string;
  }
> = {
  rendah: {
    label: 'Rendah',
    confidenceThreshold: 0.85,
    requiredConsecutiveFrames: 4,
    description: 'Sangat selektif, minim alarm palsu dari angin atau daun.',
  },
  sedang: {
    label: 'Sedang',
    confidenceThreshold: 0.70,
    requiredConsecutiveFrames: 3,
    description: 'Seimbang untuk pemantauan harian area persawahan.',
  },
  tinggi: {
    label: 'Tinggi',
    confidenceThreshold: 0.55,
    requiredConsecutiveFrames: 2,
    description: 'Cepat merespons burung kecil di kejauhan atau cahaya redup.',
  },
};

export const DEFAULT_CONFIG: MonitoringConfig = {
  sensitivity: 'sedang',
  confidenceThreshold: 0.70,
  requiredConsecutiveFrames: 3,
  cooldownSeconds: 30,
  analysisIntervalMs: 500,
  inputResolution: 320,
  delegate: 'GPU',
  soundEnabled: true,
  vibrationEnabled: true,
  overlayEnabled: false,
};

export const INITIAL_TRACKER_STATE: TrackerState = {
  consecutivePositiveFrames: 0,
  lastAlertTimestampMs: null,
  totalConfirmedEvents: 0,
  totalBirdsDetected: 0,
};

export function createInitialTrackerState(): TrackerState {
  return { ...INITIAL_TRACKER_STATE };
}

/**
 * Pure temporal confirmation and cooldown state machine.
 * Mirrors app/src/main/java/com/sawahguard/ai/domain/TemporalConfirmationTracker.kt
 */
export function evaluateFrame(
  state: TrackerState,
  detections: BoundingBox[],
  config: Pick<
    MonitoringConfig,
    'confidenceThreshold' | 'requiredConsecutiveFrames' | 'cooldownSeconds'
  >,
  nowMs: number
): TrackerEvaluation {
  const threshold = Math.max(0.1, Math.min(0.99, config.confidenceThreshold));
  const requiredFrames = Math.max(1, Math.round(config.requiredConsecutiveFrames));
  const cooldownMs = Math.max(0, config.cooldownSeconds * 1000);

  const filteredDetections = detections
    .filter((d) => d.confidence >= threshold)
    .sort((a, b) => b.confidence - a.confidence);

  const elapsedSinceAlert =
    state.lastAlertTimestampMs === null ? Infinity : Math.max(0, nowMs - state.lastAlertTimestampMs);
  const inCooldown = state.lastAlertTimestampMs !== null && elapsedSinceAlert < cooldownMs;
  const cooldownRemainingSeconds = inCooldown
    ? Math.ceil((cooldownMs - elapsedSinceAlert) / 1000)
    : 0;

  if (filteredDetections.length === 0) {
    return {
      nextState: {
        ...state,
        consecutivePositiveFrames: 0,
      },
      filteredDetections: [],
      shouldTriggerAlert: false,
      inCooldown,
      cooldownRemainingSeconds,
      confirmationProgress: 0,
      topDetection: null,
      reason: 'no_detection',
    };
  }

  const nextConsecutive = state.consecutivePositiveFrames + 1;
  const topDetection = filteredDetections[0];
  const confirmationProgress = Math.min(1, nextConsecutive / requiredFrames);

  if (nextConsecutive < requiredFrames) {
    return {
      nextState: {
        ...state,
        consecutivePositiveFrames: nextConsecutive,
      },
      filteredDetections,
      shouldTriggerAlert: false,
      inCooldown,
      cooldownRemainingSeconds,
      confirmationProgress,
      topDetection,
      reason: 'confirming',
    };
  }

  if (inCooldown) {
    return {
      nextState: {
        ...state,
        consecutivePositiveFrames: nextConsecutive,
      },
      filteredDetections,
      shouldTriggerAlert: false,
      inCooldown: true,
      cooldownRemainingSeconds,
      confirmationProgress: 1,
      topDetection,
      reason: 'cooldown_suppressed',
    };
  }

  return {
    nextState: {
      consecutivePositiveFrames: nextConsecutive,
      lastAlertTimestampMs: nowMs,
      totalConfirmedEvents: state.totalConfirmedEvents + 1,
      totalBirdsDetected: state.totalBirdsDetected + filteredDetections.length,
    },
    filteredDetections,
    shouldTriggerAlert: true,
    inCooldown: false,
    cooldownRemainingSeconds: config.cooldownSeconds,
    confirmationProgress: 1,
    topDetection,
    reason: 'alert_triggered',
  };
}

export interface BatteryEstimate {
  estimatedPercentPerHour: string;
  thermalRisk: 'Rendah' | 'Sedang' | 'Tinggi';
  fps: number;
  note: string;
}

/**
 * Provides transparent engineering estimate based on CameraX interval and LiteRT input size.
 * Explicitly framed as an estimate (requires device testing).
 */
export function estimateBatteryImpact(
  config: Pick<MonitoringConfig, 'analysisIntervalMs' | 'inputResolution' | 'delegate'>
): BatteryEstimate {
  const fps = Math.round((1000 / Math.max(200, config.analysisIntervalMs)) * 10) / 10;
  let score = fps * 2.2;
  if (config.inputResolution === 640) score *= 1.45;
  if (config.delegate === 'CPU') score *= 1.35;
  if (config.delegate === 'NNAPI') score *= 0.9;

  if (score <= 3.5) {
    return {
      estimatedPercentPerHour: '8–12%',
      thermalRisk: 'Rendah',
      fps,
      note: 'Perkiraan kasar pada HP Android kelas menengah dengan layar redup/mati. Wajib diuji di perangkat asli.',
    };
  }
  if (score <= 7.5) {
    return {
      estimatedPercentPerHour: '13–20%',
      thermalRisk: 'Sedang',
      fps,
      note: 'Perkiraan sedang. Disarankan interval 500–1000 ms jika dipantau lebih dari 3 jam tanpa pengisi daya.',
    };
  }
  return {
    estimatedPercentPerHour: '21–32%',
    thermalRisk: 'Tinggi',
    fps,
    note: 'Risiko panas meningkat saat dipakai sambil bermain game. Kurangi FPS atau gunakan ukuran input 320×320.',
  };
}

export function formatIndonesianTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatIndonesianDateTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function buildHistoryCsv(records: DetectionRecord[]): string {
  const header = [
    'Waktu',
    'Jenis Burung',
    'Jumlah Terdeteksi',
    'Keyakinan AI (%)',
    'Notifikasi Terkirim',
    'Mode Pemantauan',
    'Kondisi / Skenario',
  ].join(',');

  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;

  const rows = records.map((r) =>
    [
      escape(formatIndonesianDateTime(r.timestampIso)),
      escape(r.label),
      String(r.birdCount),
      String(Math.round(r.confidence * 100)),
      r.notified ? 'Ya' : 'Tidak (Cooldown)',
      escape(r.modeWhenDetected),
      escape(r.sceneName),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function applySensitivityPreset(
  current: MonitoringConfig,
  sensitivity: SensitivityLevel
): MonitoringConfig {
  const preset = SENSITIVITY_PRESETS[sensitivity];
  return {
    ...current,
    sensitivity,
    confidenceThreshold: preset.confidenceThreshold,
    requiredConsecutiveFrames: preset.requiredConsecutiveFrames,
  };
}
