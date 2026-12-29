import type { AndroidProjectFile } from './types';

export const COMPOSE_UI_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/sawahguard/ai/ui/theme/Theme.kt',
    language: 'kotlin',
    category: 'UI Jetpack Compose',
    summary: 'Tema Material 3 warna hijau pertanian, putih bersih, dan kuning peringatan.',
    content: `package com.sawahguard.ai.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val SawahDeepGreen = Color(0xFF14532D)
val SawahPrimaryGreen = Color(0xFF15803D)
val SawahSoftMint = Color(0xFFDCFCE7)
val PanenAmber = Color(0xFFD97706)
val AlertYellow = Color(0xFFFACC15)
val FieldCanvas = Color(0xFFF7F9F7)
val InkDark = Color(0xFF142018)

private val SawahColorScheme = lightColorScheme(
    primary = SawahDeepGreen,
    onPrimary = Color.White,
    primaryContainer = SawahSoftMint,
    onPrimaryContainer = SawahDeepGreen,
    secondary = SawahPrimaryGreen,
    onSecondary = Color.White,
    tertiary = PanenAmber,
    background = FieldCanvas,
    onBackground = InkDark,
    surface = Color.White,
    onSurface = InkDark
)

@Composable
fun SawahGuardTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SawahColorScheme,
        content = content
    )
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/ui/viewmodel/MainViewModel.kt',
    language: 'kotlin',
    category: 'UI Jetpack Compose',
    summary: 'ViewModel MVVM yang menyatukan state layanan, Room DB, dan DataStore.',
    content: `package com.sawahguard.ai.ui.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.sawahguard.ai.SawahGuardApp
import com.sawahguard.ai.data.db.DetectionEntity
import com.sawahguard.ai.domain.LiveMonitoringState
import com.sawahguard.ai.domain.MonitoringConfig
import com.sawahguard.ai.domain.SensitivityLevel
import com.sawahguard.ai.service.BirdMonitoringService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val app = application as SawahGuardApp
    private val dao = app.database.detectionDao()
    private val prefs = app.preferences

    val liveState: StateFlow<LiveMonitoringState> = BirdMonitoringService.liveState

    val config: StateFlow<MonitoringConfig> = prefs.configFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        MonitoringConfig()
    )

    val detections: StateFlow<List<DetectionEntity>> = dao.observeRecent().stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        emptyList()
    )

    val totalBirdCount: StateFlow<Int> = dao.observeTotalBirdCount().stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        0
    )

    val latestDetection: StateFlow<DetectionEntity?> = dao.observeLatest().stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        null
    )

    private val _permissionNotice = MutableStateFlow<String?>(null)
    val permissionNotice: StateFlow<String?> = _permissionNotice.asStateFlow()

    private val _openMonitoringEvent = MutableStateFlow(false)
    val openMonitoringEvent: StateFlow<Boolean> = _openMonitoringEvent.asStateFlow()

    fun startMonitoringService(context: Context) {
        _permissionNotice.value = null
        BirdMonitoringService.start(context)
    }

    fun stopMonitoringService(context: Context) {
        BirdMonitoringService.stop(context)
    }

    fun onPermissionDenied(message: String) {
        _permissionNotice.value = message
    }

    fun requestOpenMonitoringTab() {
        _openMonitoringEvent.value = true
    }

    fun consumeOpenMonitoringTab() {
        _openMonitoringEvent.value = false
    }

    fun setSensitivity(level: SensitivityLevel) {
        val current = config.value
        viewModelScope.launch {
            prefs.updateConfig(
                current.copy(
                    sensitivity = level,
                    confidenceThreshold = level.confidenceThreshold,
                    requiredConsecutiveFrames = level.requiredConsecutiveFrames
                )
            )
        }
    }

    fun updateConfig(transform: (MonitoringConfig) -> MonitoringConfig) {
        viewModelScope.launch {
            prefs.updateConfig(transform(config.value))
        }
    }

    fun deleteHistoryItem(id: Long) {
        viewModelScope.launch { dao.deleteById(id) }
    }

    fun clearHistory() {
        viewModelScope.launch { dao.clearAll() }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/ui/screens/HomeScreen.kt',
    language: 'kotlin',
    category: 'UI Jetpack Compose',
    summary: 'Halaman utama Bahasa Indonesia dengan status, tombol MULAI/HENTIKAN, statistik, dan sensitivitas AI.',
    content: `package com.sawahguard.ai.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sawahguard.ai.domain.AiModelStatus
import com.sawahguard.ai.domain.SensitivityLevel
import com.sawahguard.ai.ui.theme.PanenAmber
import com.sawahguard.ai.ui.theme.SawahDeepGreen
import com.sawahguard.ai.ui.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun HomeScreen(
    viewModel: MainViewModel,
    onStartClick: () -> Unit,
    onStopClick: () -> Unit,
    onOpenMonitoring: () -> Unit,
    onOpenHistory: () -> Unit
) {
    val live by viewModel.liveState.collectAsStateWithLifecycle()
    val config by viewModel.config.collectAsStateWithLifecycle()
    val totalBirds by viewModel.totalBirdCount.collectAsStateWithLifecycle()
    val latest by viewModel.latestDetection.collectAsStateWithLifecycle()
    val permissionNotice by viewModel.permissionNotice.collectAsStateWithLifecycle()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "SawahGuard AI",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            color = SawahDeepGreen
        )
        Text(
            text = "Penjaga sawah otomatis lokal menggunakan kamera belakang HP.",
            style = MaterialTheme.typography.bodyMedium,
            color = Color(0xFF475569)
        )

        permissionNotice?.let { notice ->
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF3C7))) {
                Text(
                    text = notice,
                    modifier = Modifier.padding(14.dp),
                    color = Color(0xFF92400E),
                    style = MaterialTheme.typography.bodyMedium
                )
            }
        }

        // Kartu Status Utama
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(
                containerColor = if (live.isMonitoring) SawahDeepGreen else Color.White
            )
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                val fg = if (live.isMonitoring) Color.White else Color(0xFF142018)
                val sub = if (live.isMonitoring) Color(0xFFDCFCE7) else Color(0xFF475569)

                Text(
                    text = if (live.isMonitoring) "Status: AKTIF" else "Status: NONAKTIF",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = fg
                )
                Spacer(Modifier.height(6.dp))
                Text("Kamera: \${live.cameraStatus.name.replace('_', ' ')}", color = sub)
                Text(
                    text = "AI: " + when (live.modelStatus) {
                        AiModelStatus.SIAP -> "Model LiteRT Siap"
                        AiModelStatus.MODEL_TIDAK_DITEMUKAN -> "Model .tflite Belum Terpasang"
                        AiModelStatus.ERROR_MEMUAT -> "Gagal Memuat Model"
                        AiModelStatus.BELUM_DICEK -> "Menunggu Aktivasi"
                    },
                    color = if (live.modelStatus == AiModelStatus.MODEL_TIDAK_DITEMUKAN) PanenAmber else sub
                )
                Spacer(Modifier.height(10.dp))
                Text(live.statusMessage, color = sub, style = MaterialTheme.typography.bodySmall)
            }
        }

        // Tombol Utama
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Button(
                onClick = onStartClick,
                enabled = !live.isMonitoring,
                modifier = Modifier
                    .weight(1f)
                    .height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = SawahDeepGreen)
            ) {
                Text("MULAI", fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = onStopClick,
                enabled = live.isMonitoring,
                modifier = Modifier
                    .weight(1f)
                    .height(52.dp)
            ) {
                Text("HENTIKAN", fontWeight = FontWeight.Bold)
            }
        }

        // Ringkasan Deteksi
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Card(modifier = Modifier.weight(1f)) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Burung Terdeteksi", style = MaterialTheme.typography.bodySmall)
                    Text(
                        text = "$totalBirds",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = SawahDeepGreen
                    )
                }
            }
            Card(modifier = Modifier.weight(1f)) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Deteksi Terakhir", style = MaterialTheme.typography.bodySmall)
                    val lastText = latest?.let {
                        SimpleDateFormat("HH:mm:ss", Locale("id", "ID")).format(Date(it.timestampMs))
                    } ?: "Belum ada"
                    Text(
                        text = lastText,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        // Sensitivitas AI
        Text("Sensitivitas AI", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SensitivityLevel.entries.forEach { level ->
                FilterChip(
                    selected = config.sensitivity == level,
                    onClick = { viewModel.setSensitivity(level) },
                    label = { Text("\${level.labelId} (\${(level.confidenceThreshold * 100).toInt()}%)") }
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(onClick = onOpenMonitoring, modifier = Modifier.weight(1f)) {
                Text("Buka Kamera")
            }
            OutlinedButton(onClick = onOpenHistory, modifier = Modifier.weight(1f)) {
                Text("Lihat Riwayat")
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/ui/screens/MonitoringScreen.kt',
    language: 'kotlin',
    category: 'UI Jetpack Compose',
    summary: 'Tampilan kamera langsung CameraX + Canvas bounding box dan confidence score.',
    content: `package com.sawahguard.ai.ui.screens

import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sawahguard.ai.service.BirdMonitoringService
import com.sawahguard.ai.ui.theme.AlertYellow
import com.sawahguard.ai.ui.theme.SawahDeepGreen
import com.sawahguard.ai.ui.viewmodel.MainViewModel

@Composable
fun MonitoringScreen(
    viewModel: MainViewModel,
    onStartClick: () -> Unit,
    onStopClick: () -> Unit
) {
    val live by viewModel.liveState.collectAsStateWithLifecycle()
    val config by viewModel.config.collectAsStateWithLifecycle()

    DisposableEffect(Unit) {
        BirdMonitoringService.isMonitoringScreenVisible = true
        onDispose {
            BirdMonitoringService.isMonitoringScreenVisible = false
            BirdMonitoringService.attachPreviewSurface(null)
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .background(Color.Black)
        ) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    PreviewView(ctx).apply {
                        scaleType = PreviewView.ScaleType.FILL_CENTER
                        BirdMonitoringService.attachPreviewSurface(surfaceProvider)
                    }
                }
            )

            // Overlay Bounding Box nyata dari output YOLO LiteRT
            Canvas(modifier = Modifier.fillMaxSize()) {
                val paint = android.graphics.Paint().apply {
                    color = android.graphics.Color.BLACK
                    textSize = 36f
                    isFakeBoldText = true
                }
                val bgPaint = android.graphics.Paint().apply {
                    color = android.graphics.Color.rgb(250, 204, 21)
                }

                live.currentDetections.forEach { det ->
                    val left = det.boxNormalized.left * size.width
                    val top = det.boxNormalized.top * size.height
                    val w = det.boxNormalized.width() * size.width
                    val h = det.boxNormalized.height() * size.height

                    drawRect(
                        color = AlertYellow,
                        topLeft = Offset(left, top),
                        size = Size(w, h),
                        style = Stroke(width = 6f)
                    )

                    val labelText = "\${det.label} \${(det.confidence * 100).toInt()}%"
                    val textWidth = paint.measureText(labelText)
                    val labelTop = (top - 48f).coerceAtLeast(0f)
                    drawContext.canvas.nativeCanvas.drawRect(
                        left,
                        labelTop,
                        left + textWidth + 20f,
                        labelTop + 44f,
                        bgPaint
                    )
                    drawContext.canvas.nativeCanvas.drawText(
                        labelText,
                        left + 10f,
                        labelTop + 33f,
                        paint
                    )
                }
            }

            if (!live.isMonitoring) {
                Text(
                    text = "Kamera belum aktif. Tekan MULAI PEMANTAUAN.",
                    color = Color.White,
                    modifier = Modifier
                        .align(Alignment.Center)
                        .background(Color.Black.copy(alpha = 0.65f))
                        .padding(16.dp)
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(Color.White)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "Konfirmasi: \${live.consecutivePositiveFrames}/\${config.requiredConsecutiveFrames} frame · Cooldown: \${live.cooldownRemainingSeconds} dtk · Inferensi: \${live.lastInferenceMs} ms",
                style = MaterialTheme.typography.bodySmall,
                color = SawahDeepGreen,
                fontWeight = FontWeight.Medium
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(
                    onClick = onStartClick,
                    enabled = !live.isMonitoring,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("MULAI")
                }
                OutlinedButton(
                    onClick = onStopClick,
                    enabled = live.isMonitoring,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("HENTIKAN")
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/ui/screens/HistoryScreen.kt',
    language: 'kotlin',
    category: 'UI Jetpack Compose',
    summary: 'Daftar riwayat deteksi dari Room Database dengan fitur hapus.',
    content: `package com.sawahguard.ai.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sawahguard.ai.ui.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun HistoryScreen(viewModel: MainViewModel) {
    val items by viewModel.detections.collectAsStateWithLifecycle()
    val formatter = SimpleDateFormat("dd MMM yyyy · HH:mm:ss", Locale("id", "ID"))

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Riwayat Deteksi",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            if (items.isNotEmpty()) {
                TextButton(onClick = { viewModel.clearHistory() }) {
                    Text("Hapus Semua")
                }
            }
        }

        if (items.isEmpty()) {
            Text(
                text = "Belum ada burung yang tercatat. Saat pemantauan aktif, setiap deteksi terkonfirmasi akan tersimpan di sini.",
                style = MaterialTheme.typography.bodyMedium
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(items, key = { it.id }) { row ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text(
                                    text = "\${row.birdLabel} (\${row.birdCount} ekor)",
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    text = "\${formatter.format(Date(row.timestampMs))} · Keyakinan \${(row.confidence * 100).toInt()}%",
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            TextButton(onClick = { viewModel.deleteHistoryItem(row.id) }) {
                                Text("Hapus")
                            }
                        }
                    }
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/ui/screens/SettingsScreen.kt',
    language: 'kotlin',
    category: 'UI Jetpack Compose',
    summary: 'Pengaturan ambang confidence, cooldown, interval hemat baterai, dan pintasan optimasi baterai HP.',
    content: `package com.sawahguard.ai.ui.screens

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sawahguard.ai.ui.viewmodel.MainViewModel
import kotlin.math.roundToInt

@Composable
fun SettingsScreen(viewModel: MainViewModel) {
    val context = LocalContext.current
    val config by viewModel.config.collectAsStateWithLifecycle()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "Pengaturan AI & Baterai",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold
        )

        Text("Ambang Keyakinan (Confidence): \${(config.confidenceThreshold * 100).roundToInt()}%")
        Slider(
            value = config.confidenceThreshold,
            onValueChange = { v -> viewModel.updateConfig { it.copy(confidenceThreshold = v) } },
            valueRange = 0.45f..0.95f
        )

        Text("Konfirmasi Beruntun: \${config.requiredConsecutiveFrames} frame")
        Slider(
            value = config.requiredConsecutiveFrames.toFloat(),
            onValueChange = { v ->
                viewModel.updateConfig { it.copy(requiredConsecutiveFrames = v.roundToInt()) }
            },
            valueRange = 1f..6f,
            steps = 4
        )

        Text("Cooldown Notifikasi: \${config.cooldownSeconds} detik")
        Slider(
            value = config.cooldownSeconds.toFloat(),
            onValueChange = { v ->
                viewModel.updateConfig { it.copy(cooldownSeconds = v.roundToInt()) }
            },
            valueRange = 5f..120f
        )

        Text("Interval Analisis Kamera: \${config.analysisIntervalMs} ms")
        Slider(
            value = config.analysisIntervalMs.toFloat(),
            onValueChange = { v ->
                viewModel.updateConfig { it.copy(analysisIntervalMs = v.roundToLong()) }
            },
            valueRange = 200f..2000f
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Suara Alarm")
            Switch(
                checked = config.soundEnabled,
                onCheckedChange = { checked -> viewModel.updateConfig { it.copy(soundEnabled = checked) } }
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Getaran HP")
            Switch(
                checked = config.vibrationEnabled,
                onCheckedChange = { checked -> viewModel.updateConfig { it.copy(vibrationEnabled = checked) } }
            )
        }

        Button(
            onClick = {
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", context.packageName, null)
                )
                context.startActivity(intent)
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Atur Baterai Tanpa Pembatasan")
        }

        OutlinedButton(
            onClick = {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.fromParts("package", context.packageName, null)
                )
                context.startActivity(intent)
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Izin Overlay Opsional (Atas Game)")
        }
    }
}
`,
  },
];
