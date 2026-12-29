import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySensitivityPreset,
  buildHistoryCsv,
  createInitialTrackerState,
  DEFAULT_CONFIG,
  estimateBatteryImpact,
  evaluateFrame,
  type BoundingBox,
} from './detectionEngine';

const sampleBird = (confidence: number, id = 'b1'): BoundingBox => ({
  id,
  label: 'Burung Pipit',
  confidence,
  x: 0.35,
  y: 0.4,
  width: 0.15,
  height: 0.18,
});

test('single frame detection does not immediately fire alert when required frames is 3', () => {
  const state = createInitialTrackerState();
  const result = evaluateFrame(state, [sampleBird(0.82)], DEFAULT_CONFIG, 1_000);

  assert.equal(result.shouldTriggerAlert, false);
  assert.equal(result.reason, 'confirming');
  assert.equal(result.nextState.consecutivePositiveFrames, 1);
  assert.ok(Math.abs(result.confirmationProgress - 1 / 3) < 0.001);
});

test('temporal confirmation triggers alert exactly on Nth consecutive frame', () => {
  let state = createInitialTrackerState();

  const f1 = evaluateFrame(state, [sampleBird(0.8)], DEFAULT_CONFIG, 1_000);
  assert.equal(f1.shouldTriggerAlert, false);
  state = f1.nextState;

  const f2 = evaluateFrame(state, [sampleBird(0.84)], DEFAULT_CONFIG, 1_500);
  assert.equal(f2.shouldTriggerAlert, false);
  state = f2.nextState;

  const f3 = evaluateFrame(state, [sampleBird(0.88), sampleBird(0.75, 'b2')], DEFAULT_CONFIG, 2_000);
  assert.equal(f3.shouldTriggerAlert, true);
  assert.equal(f3.reason, 'alert_triggered');
  assert.equal(f3.nextState.totalConfirmedEvents, 1);
  assert.equal(f3.nextState.totalBirdsDetected, 2);
  assert.equal(f3.topDetection?.confidence, 0.88);
});

test('empty frame resets consecutive confirmation counter', () => {
  let state = createInitialTrackerState();
  state = evaluateFrame(state, [sampleBird(0.82)], DEFAULT_CONFIG, 1_000).nextState;
  state = evaluateFrame(state, [sampleBird(0.82)], DEFAULT_CONFIG, 1_500).nextState;
  assert.equal(state.consecutivePositiveFrames, 2);

  const empty = evaluateFrame(state, [], DEFAULT_CONFIG, 2_000);
  assert.equal(empty.reason, 'no_detection');
  assert.equal(empty.nextState.consecutivePositiveFrames, 0);
});

test('detections below confidence threshold are ignored', () => {
  const state = createInitialTrackerState();
  const result = evaluateFrame(state, [sampleBird(0.62)], DEFAULT_CONFIG, 1_000);
  assert.equal(result.filteredDetections.length, 0);
  assert.equal(result.shouldTriggerAlert, false);
  assert.equal(result.reason, 'no_detection');
});

test('cooldown suppresses repeated alerts for the same flock until expired', () => {
  let state = createInitialTrackerState();
  const cfg = { ...DEFAULT_CONFIG, requiredConsecutiveFrames: 2, cooldownSeconds: 30 };

  state = evaluateFrame(state, [sampleBird(0.9)], cfg, 10_000).nextState;
  const firstAlert = evaluateFrame(state, [sampleBird(0.91)], cfg, 10_500);
  assert.equal(firstAlert.shouldTriggerAlert, true);
  state = firstAlert.nextState;

  // 10 seconds later -> still in cooldown
  const suppressed = evaluateFrame(state, [sampleBird(0.92)], cfg, 20_500);
  assert.equal(suppressed.shouldTriggerAlert, false);
  assert.equal(suppressed.inCooldown, true);
  assert.equal(suppressed.reason, 'cooldown_suppressed');
  assert.equal(suppressed.cooldownRemainingSeconds, 20);

  // 31 seconds later -> cooldown expired -> alert fires again
  const nextAlert = evaluateFrame(state, [sampleBird(0.9)], cfg, 41_500);
  assert.equal(nextAlert.shouldTriggerAlert, true);
  assert.equal(nextAlert.nextState.totalConfirmedEvents, 2);
});

test('sensitivity presets update threshold and consecutive frame count cleanly', () => {
  const high = applySensitivityPreset(DEFAULT_CONFIG, 'tinggi');
  assert.equal(high.confidenceThreshold, 0.55);
  assert.equal(high.requiredConsecutiveFrames, 2);

  const low = applySensitivityPreset(DEFAULT_CONFIG, 'rendah');
  assert.equal(low.confidenceThreshold, 0.85);
  assert.equal(low.requiredConsecutiveFrames, 4);
});

test('battery estimator differentiates low and high load profiles', () => {
  const light = estimateBatteryImpact({
    analysisIntervalMs: 1000,
    inputResolution: 320,
    delegate: 'NNAPI',
  });
  const heavy = estimateBatteryImpact({
    analysisIntervalMs: 200,
    inputResolution: 640,
    delegate: 'CPU',
  });
  assert.equal(light.thermalRisk, 'Rendah');
  assert.equal(heavy.thermalRisk, 'Tinggi');
});

test('buildHistoryCsv escapes fields and includes Indonesian column headers', () => {
  const csv = buildHistoryCsv([
    {
      id: '1',
      timestampIso: '2026-12-28T08:15:30.000Z',
      label: 'Burung Pipit',
      birdCount: 4,
      confidence: 0.87,
      notified: true,
      modeWhenDetected: 'Latar Belakang / Game',
      sceneName: 'Sawah Pagi "Blok A"',
    },
  ]);

  assert.match(csv, /Jenis Burung/);
  assert.match(csv, /Burung Pipit/);
  assert.match(csv, /87/);
  assert.match(csv, /Sawah Pagi ""Blok A""/);
});
