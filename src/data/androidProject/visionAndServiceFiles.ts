import type { AndroidProjectFile } from './types';

export const VISION_AND_SERVICE_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/sawahguard/ai/ai/BirdDetector.kt',
    language: 'kotlin',
    category: 'AI & Kamera',
    summary: 'Integrasi nyata LiteRT / TensorFlow Lite untuk inferensi YOLO lokal lengkap dengan NMS & fallback delegasi.',
    content: `package com.sawahguard.ai.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.RectF
import android.util.Log
import com.sawahguard.ai.domain.AcceleratorDelegate
import com.sawahguard.ai.domain.AiModelStatus
import com.sawahguard.ai.domain.BirdDetection
import org.tensorflow.lite.DataType
import org.tensorflow.lite.Interpreter
import org.tensorflow.lite.gpu.GpuDelegate
import java.io.Closeable
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel
import kotlin.math.max
import kotlin.math.min

/**
 * Detektor burung lokal berbasis LiteRT / TFLite untuk model YOLO.
 *
 * PENTING: Kelas ini TIDAK menghasilkan deteksi palsu.
 * Jika file app/src/main/assets/sawahguard_bird.tflite belum tersedia,
 * status akan bernilai AiModelStatus.MODEL_TIDAK_DITEMUKAN dan detect() mengembalikan list kosong.
 */
class BirdDetector(
    private val context: Context,
    private val modelAssetPath: String = "sawahguard_bird.tflite",
    private val labelsAssetPath: String = "labels.txt",
    private val inputSize: Int = 320,
    private val preferredDelegate: AcceleratorDelegate = AcceleratorDelegate.GPU
) : Closeable {

    private var interpreter: Interpreter? = null
    private var gpuDelegate: GpuDelegate? = null
    private var labels: List<String> = emptyList()
    private var inputBuffer: ByteBuffer? = null

    var modelStatus: AiModelStatus = AiModelStatus.BELUM_DICEK
        private set

    var activeDelegateLabel: String = "CPU"
        private set

    init {
        loadModel()
    }

    private fun loadModel() {
        labels = loadLabels()
        val modelBuffer = runCatching { loadMappedAsset(modelAssetPath) }.getOrNull()
        if (modelBuffer == null) {
            modelStatus = AiModelStatus.MODEL_TIDAK_DITEMUKAN
            Log.w(TAG, "Model $modelAssetPath belum ditemukan di folder assets.")
            return
        }

        val options = Interpreter.Options().apply {
            numThreads = 4
            when (preferredDelegate) {
                AcceleratorDelegate.GPU -> {
                    runCatching {
                        val delegate = GpuDelegate()
                        addDelegate(delegate)
                        gpuDelegate = delegate
                        activeDelegateLabel = "GPU"
                    }.onFailure {
                        Log.w(TAG, "GPU delegate gagal, beralih ke CPU.", it)
                        activeDelegateLabel = "CPU"
                    }
                }
                AcceleratorDelegate.NNAPI -> {
                    useNNAPI = true
                    activeDelegateLabel = "NNAPI"
                }
                AcceleratorDelegate.CPU -> {
                    activeDelegateLabel = "CPU"
                }
            }
        }

        runCatching {
            val interp = Interpreter(modelBuffer, options)
            interpreter = interp
            val byteCount = 1 * inputSize * inputSize * 3 * 4 // float32 NHWC
            inputBuffer = ByteBuffer.allocateDirect(byteCount).order(ByteOrder.nativeOrder())
            modelStatus = AiModelStatus.SIAP
        }.onFailure { e ->
            Log.e(TAG, "Gagal memuat interpreter LiteRT", e)
            modelStatus = AiModelStatus.ERROR_MEMUAT
        }
    }

    fun detect(sourceBitmap: Bitmap, confidenceThreshold: Float): Pair<List<BirdDetection>, Long> {
        val interp = interpreter ?: return emptyList<BirdDetection>() to 0L
        val buffer = inputBuffer ?: return emptyList<BirdDetection>() to 0L
        if (modelStatus != AiModelStatus.SIAP) return emptyList<BirdDetection>() to 0L

        val startNs = System.nanoTime()
        val resized = Bitmap.createScaledBitmap(sourceBitmap, inputSize, inputSize, true)
        fillInputBuffer(resized, buffer)
        if (resized !== sourceBitmap) resized.recycle()

        val outputShape = interp.getOutputTensor(0).shape() // Contoh YOLOv8/11: [1, 4+C, N]
        val outputType = interp.getOutputTensor(0).dataType()
        if (outputType != DataType.FLOAT32 || outputShape.size != 3) {
            Log.e(TAG, "Format output model tidak sesuai: \${outputShape.contentToString()} / $outputType")
            return emptyList<BirdDetection>() to 0L
        }

        val dim1 = outputShape[1]
        val dim2 = outputShape[2]
        val output = Array(1) { Array(dim1) { FloatArray(dim2) } }

        interp.run(buffer, output)
        val rawDetections = parseYoloOutput(output[0], dim1, dim2, confidenceThreshold)
        val finalDetections = applyNms(rawDetections, IOU_THRESHOLD)
        val latencyMs = (System.nanoTime() - startNs) / 1_000_000L

        return finalDetections to latencyMs
    }

    private fun fillInputBuffer(bitmap: Bitmap, buffer: ByteBuffer) {
        buffer.rewind()
        val pixels = IntArray(inputSize * inputSize)
        bitmap.getPixels(pixels, 0, inputSize, 0, 0, inputSize, inputSize)
        for (pixel in pixels) {
            buffer.putFloat(((pixel shr 16) and 0xFF) / 255f)
            buffer.putFloat(((pixel shr 8) and 0xFF) / 255f)
            buffer.putFloat((pixel and 0xFF) / 255f)
        }
        buffer.rewind()
    }

    private fun parseYoloOutput(
        matrix: Array<FloatArray>,
        dim1: Int,
        dim2: Int,
        threshold: Float
    ): List<BirdDetection> {
        val candidates = mutableListOf<BirdDetection>()
        val transposed = dim1 < dim2 // [4+C, N] umum pada Ultralytics YOLO export
        val numClasses = (if (transposed) dim1 else dim2) - 4
        if (numClasses <= 0) return emptyList()

        val numBoxes = if (transposed) dim2 else dim1
        for (i in 0 until numBoxes) {
            var bestClass = -1
            var bestScore = 0f
            for (c in 0 until numClasses) {
                val score = if (transposed) matrix[4 + c][i] else matrix[i][4 + c]
                if (score > bestScore) {
                    bestScore = score
                    bestClass = c
                }
            }
            if (bestScore < threshold) continue

            val cx = if (transposed) matrix[0][i] else matrix[i][0]
            val cy = if (transposed) matrix[1][i] else matrix[i][1]
            val w = if (transposed) matrix[2][i] else matrix[i][2]
            val h = if (transposed) matrix[3][i] else matrix[i][3]

            // Normalisasi jika koordinat dalam satuan piksel [0..inputSize]
            val scale = if (cx > 1.5f || w > 1.5f) inputSize.toFloat() else 1f
            val left = ((cx - w / 2f) / scale).coerceIn(0f, 1f)
            val top = ((cy - h / 2f) / scale).coerceIn(0f, 1f)
            val right = ((cx + w / 2f) / scale).coerceIn(0f, 1f)
            val bottom = ((cy + h / 2f) / scale).coerceIn(0f, 1f)

            val label = labels.getOrElse(bestClass) { "burung" }
                .replace('_', ' ')
                .replaceFirstChar { it.uppercase() }

            candidates.add(
                BirdDetection(
                    label = label,
                    confidence = bestScore,
                    boxNormalized = RectF(left, top, right, bottom)
                )
            )
        }
        return candidates
    }

    private fun applyNms(detections: List<BirdDetection>, iouThreshold: Float): List<BirdDetection> {
        val sorted = detections.sortedByDescending { it.confidence }.toMutableList()
        val selected = mutableListOf<BirdDetection>()
        while (sorted.isNotEmpty() && selected.size < MAX_DETECTIONS) {
            val best = sorted.removeAt(0)
            selected.add(best)
            sorted.removeAll { candidate ->
                iou(best.boxNormalized, candidate.boxNormalized) > iouThreshold
            }
        }
        return selected
    }

    private fun iou(a: RectF, b: RectF): Float {
        val interLeft = max(a.left, b.left)
        val interTop = max(a.top, b.top)
        val interRight = min(a.right, b.right)
        val interBottom = min(a.bottom, b.bottom)
        val interArea = max(0f, interRight - interLeft) * max(0f, interBottom - interTop)
        val unionArea = (a.width() * a.height()) + (b.width() * b.height()) - interArea
        return if (unionArea <= 0f) 0f else interArea / unionArea
    }

    private fun loadMappedAsset(path: String): MappedByteBuffer {
        context.assets.openFd(path).use { fd ->
            FileInputStream(fd.fileDescriptor).use { input ->
                return input.channel.map(
                    FileChannel.MapMode.READ_ONLY,
                    fd.startOffset,
                    fd.declaredLength
                )
            }
        }
    }

    private fun loadLabels(): List<String> {
        return runCatching {
            context.assets.open(labelsAssetPath).bufferedReader().useLines { lines ->
                lines.map { it.trim() }.filter { it.isNotEmpty() }.toList()
            }
        }.getOrDefault(listOf("burung_pipit", "burung_bondol", "burung_gereja", "burung_manyar"))
    }

    override fun close() {
        interpreter?.close()
        interpreter = null
        gpuDelegate?.close()
        gpuDelegate = null
    }

    companion object {
        private const val TAG = "BirdDetector"
        private const val IOU_THRESHOLD = 0.45f
        private const val MAX_DETECTIONS = 15
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/camera/CameraFrameProcessor.kt',
    language: 'kotlin',
    category: 'AI & Kamera',
    summary: 'Pipeline CameraX ImageAnalysis dengan throttle interval, rotasi otomatis, dan pelepasan ImageProxy aman.',
    content: `package com.sawahguard.ai.camera

import android.graphics.Bitmap
import android.graphics.Matrix
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.sawahguard.ai.ai.BirdDetector
import com.sawahguard.ai.domain.BirdDetection
import java.util.concurrent.atomic.AtomicBoolean

class CameraFrameProcessor(
    private val detector: BirdDetector,
    private val intervalMsProvider: () -> Long,
    private val thresholdProvider: () -> Float,
    private val onResult: (detections: List<BirdDetection>, latencyMs: Long, timestampMs: Long) -> Unit
) : ImageAnalysis.Analyzer {

    private var lastProcessedMs: Long = 0L
    private val isBusy = AtomicBoolean(false)

    override fun analyze(imageProxy: ImageProxy) {
        val now = System.currentTimeMillis()
        if (now - lastProcessedMs < intervalMsProvider() || !isBusy.compareAndSet(false, true)) {
            imageProxy.close()
            return
        }

        try {
            lastProcessedMs = now
            val rawBitmap = imageProxy.toBitmap()
            val rotated = rotateBitmapIfNeeded(rawBitmap, imageProxy.imageInfo.rotationDegrees)
            if (rotated !== rawBitmap) rawBitmap.recycle()

            val (detections, latencyMs) = detector.detect(rotated, thresholdProvider())
            rotated.recycle()

            onResult(detections, latencyMs, now)
        } finally {
            isBusy.set(false)
            imageProxy.close()
        }
    }

    private fun rotateBitmapIfNeeded(bitmap: Bitmap, rotationDegrees: Int): Bitmap {
        if (rotationDegrees == 0) return bitmap
        val matrix = Matrix().apply { postRotate(rotationDegrees.toFloat()) }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/service/BirdMonitoringService.kt',
    language: 'kotlin',
    category: 'Layanan & Notifikasi',
    summary: 'Foreground Service bertipe camera agar pemantauan tetap berjalan saat pengguna bermain game atau berpindah aplikasi.',
    content: `package com.sawahguard.ai.service

import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.PowerManager
import android.util.Log
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.sawahguard.ai.SawahGuardApp
import com.sawahguard.ai.ai.BirdDetector
import com.sawahguard.ai.camera.CameraFrameProcessor
import com.sawahguard.ai.data.db.DetectionEntity
import com.sawahguard.ai.domain.AiModelStatus
import com.sawahguard.ai.domain.CameraStatus
import com.sawahguard.ai.domain.LiveMonitoringState
import com.sawahguard.ai.domain.MonitoringConfig
import com.sawahguard.ai.domain.TemporalConfirmationTracker
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Layanan utama latar belakang menggunakan LifecycleService + ForegroundServiceType CAMERA.
 *
 * Tetap memantau saat pengguna berpindah ke WhatsApp, YouTube, Mobile Legends, Free Fire, dll.,
 * selama sistem Android tidak mencabut kamera atau menghentikan proses karena penghematan baterai OEM.
 */
class BirdMonitoringService : LifecycleService() {

    private val app by lazy { application as SawahGuardApp }
    private val tracker = TemporalConfirmationTracker()
    private lateinit var analysisExecutor: ExecutorService
    private var cameraProvider: ProcessCameraProvider? = null
    private var previewUseCase: Preview? = null
    private var detector: BirdDetector? = null
    private var wakeLock: PowerManager.WakeLock? = null

    @Volatile
    private var currentConfig = MonitoringConfig()

    override fun onCreate() {
        super.onCreate()
        analysisExecutor = Executors.newSingleThreadExecutor()

        lifecycleScope.launch {
            app.preferences.configFlow.collectLatest { cfg ->
                currentConfig = cfg
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        when (intent?.action) {
            ACTION_STOP -> {
                stopMonitoringAndSelf()
                return START_NOT_STICKY
            }
            ACTION_START, null -> {
                promoteToForeground()
                acquirePartialWakeLock()
                initializeAiAndCamera()
            }
        }
        return START_STICKY
    }

    private fun promoteToForeground() {
        val notification = app.notificationManager.buildPersistentMonitoringNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID_MONITORING,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            )
        } else {
            startForeground(NOTIFICATION_ID_MONITORING, notification)
        }
    }

    private fun initializeAiAndCamera() {
        tracker.reset()
        detector?.close()
        detector = BirdDetector(
            context = this,
            inputSize = currentConfig.inputSize,
            preferredDelegate = currentConfig.delegate
        )

        val aiStatus = detector?.modelStatus ?: AiModelStatus.ERROR_MEMUAT
        val statusMsg = when (aiStatus) {
            AiModelStatus.SIAP -> "Pemantauan aktif menggunakan kamera belakang (\${detector?.activeDelegateLabel})."
            AiModelStatus.MODEL_TIDAK_DITEMUKAN ->
                "Kamera aktif, tetapi file model sawahguard_bird.tflite belum terpasang di folder assets."
            else -> "Gagal memuat model AI. Periksa format file .tflite."
        }

        _liveState.update {
            it.copy(
                isMonitoring = true,
                modelStatus = aiStatus,
                statusMessage = statusMsg
            )
        }

        bindCameraAnalysis()
    }

    private fun bindCameraAnalysis() {
        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            runCatching {
                val provider = future.get()
                cameraProvider = provider
                provider.unbindAll()

                val resolutionSelector = ResolutionSelector.Builder()
                    .setResolutionStrategy(
                        ResolutionStrategy(
                            Size(640, 480),
                            ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER
                        )
                    )
                    .build()

                val analysis = ImageAnalysis.Builder()
                    .setResolutionSelector(resolutionSelector)
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)
                    .build()

                val activeDetector = detector ?: return@addListener
                val processor = CameraFrameProcessor(
                    detector = activeDetector,
                    intervalMsProvider = { currentConfig.analysisIntervalMs },
                    thresholdProvider = { currentConfig.confidenceThreshold },
                    onResult = { detections, latencyMs, timestampMs ->
                        handleInferenceResult(detections, latencyMs, timestampMs)
                    }
                )
                analysis.setAnalyzer(analysisExecutor, processor)

                val useCases = mutableListOf<androidx.camera.core.UseCase>(analysis)
                previewSurfaceProvider?.let { surfaceProvider ->
                    val preview = Preview.Builder().build().also {
                        it.setSurfaceProvider(surfaceProvider)
                    }
                    previewUseCase = preview
                    useCases.add(preview)
                }

                val camera = provider.bindToLifecycle(
                    this,
                    CameraSelector.DEFAULT_BACK_CAMERA,
                    *useCases.toTypedArray()
                )

                camera.cameraInfo.cameraState.observe(this) { state ->
                    if (state.error != null) {
                        val cameraInUse = state.error?.code == CameraState.ERROR_CAMERA_IN_USE ||
                            state.error?.code == CameraState.ERROR_MAX_CAMERAS_IN_USE
                        val message = if (cameraInUse) {
                            "Kamera belakang sedang dipakai aplikasi lain (mis. Kamera/WhatsApp). Pemantauan dijeda."
                        } else {
                            "Kamera mengalami gangguan (kode \${state.error?.code})."
                        }
                        _liveState.update {
                            it.copy(
                                cameraStatus = if (cameraInUse) CameraStatus.DIGUNAKAN_APLIKASI_LAIN else CameraStatus.ERROR,
                                statusMessage = message
                            )
                        }
                        app.notificationManager.notifyCameraUnavailable(message)
                    } else if (state.type == CameraState.Type.OPEN) {
                        _liveState.update { it.copy(cameraStatus = CameraStatus.AKTIF) }
                    }
                }
            }.onFailure { e ->
                Log.e(TAG, "Gagal membuka kamera belakang", e)
                _liveState.update {
                    it.copy(
                        cameraStatus = CameraStatus.ERROR,
                        statusMessage = "Tidak dapat membuka kamera belakang: \${e.localizedMessage}"
                    )
                }
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun handleInferenceResult(
        detections: List<com.sawahguard.ai.domain.BirdDetection>,
        latencyMs: Long,
        timestampMs: Long
    ) {
        val cfg = currentConfig
        val evaluation = tracker.evaluate(
            detections = detections,
            confidenceThreshold = cfg.confidenceThreshold,
            requiredFrames = cfg.requiredConsecutiveFrames,
            cooldownSeconds = cfg.cooldownSeconds,
            nowMs = timestampMs
        )

        _liveState.update {
            it.copy(
                currentDetections = evaluation.filteredDetections,
                consecutivePositiveFrames = evaluation.consecutiveFrames,
                cooldownRemainingSeconds = evaluation.cooldownRemainingSeconds,
                lastInferenceMs = latencyMs,
                lastFrameTimestampMs = timestampMs
            )
        }

        if (evaluation.shouldTriggerAlert && evaluation.topDetection != null) {
            val top = evaluation.topDetection
            val count = evaluation.filteredDetections.size
            app.notificationManager.notifyBirdDetected(
                birdLabel = top.label,
                birdCount = count,
                confidence = top.confidence,
                timestampMs = timestampMs,
                soundEnabled = cfg.soundEnabled,
                vibrationEnabled = cfg.vibrationEnabled
            )

            lifecycleScope.launch {
                app.database.detectionDao().insert(
                    DetectionEntity(
                        timestampMs = timestampMs,
                        birdLabel = top.label,
                        birdCount = count,
                        confidence = top.confidence,
                        notified = true,
                        appInForeground = isMonitoringScreenVisible
                    )
                )
            }
        }
    }

    private fun acquirePartialWakeLock() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        if (wakeLock?.isHeld != true) {
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "SawahGuardAI::MonitoringWakeLock"
            ).apply {
                acquire(6 * 60 * 60 * 1000L) // Batas aman 6 jam
            }
        }
    }

    private fun stopMonitoringAndSelf() {
        cameraProvider?.unbindAll()
        detector?.close()
        detector = null
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null

        _liveState.update {
            LiveMonitoringState(
                isMonitoring = false,
                cameraStatus = CameraStatus.NONAKTIF,
                statusMessage = "Pemantauan dihentikan oleh pengguna."
            )
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        cameraProvider?.unbindAll()
        detector?.close()
        wakeLock?.let { if (it.isHeld) it.release() }
        analysisExecutor.shutdown()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "BirdMonitoringService"
        const val ACTION_START = "com.sawahguard.ai.ACTION_START"
        const val ACTION_STOP = "com.sawahguard.ai.ACTION_STOP"
        const val NOTIFICATION_ID_MONITORING = 1001

        private val _liveState = MutableStateFlow(LiveMonitoringState())
        val liveState: StateFlow<LiveMonitoringState> = _liveState.asStateFlow()

        @Volatile
        var isMonitoringScreenVisible: Boolean = false

        @Volatile
        private var previewSurfaceProvider: Preview.SurfaceProvider? = null

        fun attachPreviewSurface(provider: Preview.SurfaceProvider?) {
            previewSurfaceProvider = provider
        }

        fun start(context: Context) {
            val intent = Intent(context, BirdMonitoringService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, BirdMonitoringService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/notification/AlertNotificationManager.kt',
    language: 'kotlin',
    category: 'Layanan & Notifikasi',
    summary: 'NotificationManager dengan channel HIGH (heads-up), suara alarm, getaran, dan tombol BUKA PEMANTAUAN.',
    content: `package com.sawahguard.ai.notification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import com.sawahguard.ai.MainActivity
import com.sawahguard.ai.R
import com.sawahguard.ai.service.BirdMonitoringService
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AlertNotificationManager(private val context: Context) {

    private val systemManager =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    fun ensureChannels() {
        val monitoringChannel = NotificationChannel(
            CHANNEL_MONITORING,
            context.getString(R.string.notif_channel_monitoring_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = context.getString(R.string.notif_channel_monitoring_desc)
            setShowBadge(false)
        }

        val alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        val alertChannel = NotificationChannel(
            CHANNEL_BIRD_ALERT,
            context.getString(R.string.notif_channel_alert_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = context.getString(R.string.notif_channel_alert_desc)
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 280, 140, 280, 140, 420)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(
                alarmSound,
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
        }

        systemManager.createNotificationChannel(monitoringChannel)
        systemManager.createNotificationChannel(alertChannel)
    }

    fun buildPersistentMonitoringNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            context,
            10,
            Intent(context, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_OPEN_MONITORING, true)
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            context,
            11,
            Intent(context, BirdMonitoringService::class.java).apply {
                action = BirdMonitoringService.ACTION_STOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(context, CHANNEL_MONITORING)
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setContentTitle(context.getString(R.string.notif_monitoring_title))
            .setContentText(context.getString(R.string.notif_monitoring_body))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openIntent)
            .addAction(0, context.getString(R.string.action_stop_monitoring), stopIntent)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
    }

    fun notifyBirdDetected(
        birdLabel: String,
        birdCount: Int,
        confidence: Float,
        timestampMs: Long,
        soundEnabled: Boolean,
        vibrationEnabled: Boolean
    ) {
        val openIntent = PendingIntent.getActivity(
            context,
            20,
            Intent(context, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_OPEN_MONITORING, true)
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val timeText = SimpleDateFormat("HH:mm:ss", Locale("id", "ID")).format(Date(timestampMs))
        val percent = (confidence * 100).toInt()
        val detail = "AI mendeteksi $birdCount $birdLabel di area sawah Anda ($percent% · pukul $timeText). Segera periksa kondisi sawah."

        val builder = NotificationCompat.Builder(context, CHANNEL_BIRD_ALERT)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(context.getString(R.string.notif_alert_title))
            .setContentText(detail)
            .setStyle(NotificationCompat.BigTextStyle().bigText(detail))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .addAction(0, context.getString(R.string.action_open_monitoring), openIntent)

        if (!soundEnabled) {
            builder.setSilent(true)
        }

        if (vibrationEnabled) {
            triggerVibration()
        }

        systemManager.notify(NOTIFICATION_ID_ALERT, builder.build())
    }

    fun notifyCameraUnavailable(reason: String) {
        val openIntent = PendingIntent.getActivity(
            context,
            30,
            Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, CHANNEL_BIRD_ALERT)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Kamera SawahGuard Tidak Tersedia")
            .setContentText(reason)
            .setStyle(NotificationCompat.BigTextStyle().bigText(reason))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .build()

        systemManager.notify(NOTIFICATION_ID_CAMERA_ERROR, notif)
    }

    fun notifyResumeAfterBoot() {
        val openIntent = PendingIntent.getActivity(
            context,
            40,
            Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, CHANNEL_BIRD_ALERT)
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setContentTitle("HP baru dinyalakan ulang")
            .setContentText("Ketuk untuk membuka SawahGuard AI dan mengaktifkan kembali pemantauan sawah.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .build()

        systemManager.notify(NOTIFICATION_ID_BOOT_REMINDER, notif)
    }

    private fun triggerVibration() {
        val pattern = longArrayOf(0, 260, 120, 260, 120, 400)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
        } else {
            @Suppress("DEPRECATION")
            val v = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            v.vibrate(VibrationEffect.createWaveform(pattern, -1))
        }
    }

    companion object {
        const val CHANNEL_MONITORING = "sawahguard_monitoring"
        const val CHANNEL_BIRD_ALERT = "sawahguard_bird_alert"
        const val NOTIFICATION_ID_ALERT = 2001
        const val NOTIFICATION_ID_CAMERA_ERROR = 2002
        const val NOTIFICATION_ID_BOOT_REMINDER = 2003
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/receiver/BootCompletedReceiver.kt',
    language: 'kotlin',
    category: 'Layanan & Notifikasi',
    summary: 'Penanganan restart HP sesuai pembatasan Android 14+ (tidak melanggar izin FGS kamera).',
    content: `package com.sawahguard.ai.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.sawahguard.ai.SawahGuardApp

/**
 * Android 14/15 secara tegas melarang memulai ForegroundService bertipe camera
 * langsung dari background/BOOT_COMPLETED. Solusi resmi adalah mengirim notifikasi
 * pengingat agar petani mengetuk dan memulai pemantauan secara sadar.
 */
class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            val app = context.applicationContext as SawahGuardApp
            app.notificationManager.ensureChannels()
            app.notificationManager.notifyResumeAfterBoot()
        }
    }
}
`,
  },
];
