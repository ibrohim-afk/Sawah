import type { AndroidProjectFile } from './types';

export const CORE_KOTLIN_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/sawahguard/ai/SawahGuardApp.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Kelas Application untuk inisialisasi Database, DataStore, dan Notification Channel.',
    content: `package com.sawahguard.ai

import android.app.Application
import com.sawahguard.ai.data.db.AppDatabase
import com.sawahguard.ai.data.prefs.MonitoringPreferences
import com.sawahguard.ai.notification.AlertNotificationManager

class SawahGuardApp : Application() {

    lateinit var database: AppDatabase
        private set

    lateinit var preferences: MonitoringPreferences
        private set

    lateinit var notificationManager: AlertNotificationManager
        private set

    override fun onCreate() {
        super.onCreate()
        database = AppDatabase.getInstance(this)
        preferences = MonitoringPreferences(this)
        notificationManager = AlertNotificationManager(this)
        notificationManager.ensureChannels()
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/MainActivity.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Activity utama Jetpack Compose dengan navigasi 4 tab dan permintaan izin runtime.',
    content: `package com.sawahguard.ai

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.sawahguard.ai.ui.screens.HistoryScreen
import com.sawahguard.ai.ui.screens.HomeScreen
import com.sawahguard.ai.ui.screens.MonitoringScreen
import com.sawahguard.ai.ui.screens.SettingsScreen
import com.sawahguard.ai.ui.theme.SawahGuardTheme
import com.sawahguard.ai.ui.viewmodel.MainViewModel

private data class NavDestination(
    val route: String,
    val label: String,
    val icon: ImageVector
)

private val destinations = listOf(
    NavDestination("home", "Beranda", Icons.Filled.Home),
    NavDestination("monitor", "Kamera", Icons.Filled.Videocam),
    NavDestination("history", "Riwayat", Icons.Filled.History),
    NavDestination("settings", "Atur", Icons.Filled.Settings)
)

class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val openMonitoring = intent?.getBooleanExtra(EXTRA_OPEN_MONITORING, false) == true

        setContent {
            SawahGuardTheme {
                SawahGuardRoot(
                    viewModel = viewModel,
                    openMonitoringInitially = openMonitoring
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_OPEN_MONITORING, false)) {
            viewModel.requestOpenMonitoringTab()
        }
    }

    companion object {
        const val EXTRA_OPEN_MONITORING = "extra_open_monitoring"
    }
}

@Composable
private fun SawahGuardRoot(
    viewModel: MainViewModel,
    openMonitoringInitially: Boolean
) {
    val context = LocalContext.current
    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "home"
    val openMonitorEvent by viewModel.openMonitoringEvent.collectAsStateWithLifecycle()

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val cameraGranted = results[Manifest.permission.CAMERA] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (cameraGranted) {
            viewModel.startMonitoringService(context)
        } else {
            viewModel.onPermissionDenied("Izin kamera diperlukan untuk memantau burung di sawah.")
        }
    }

    LaunchedEffect(openMonitoringInitially, openMonitorEvent) {
        if (openMonitoringInitially || openMonitorEvent) {
            navController.navigate("monitor") { launchSingleTop = true }
            viewModel.consumeOpenMonitoringTab()
        }
    }

    fun requestPermissionsAndStart() {
        val needed = mutableListOf(Manifest.permission.CAMERA)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = needed.filter {
            ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isEmpty()) {
            viewModel.startMonitoringService(context)
        } else {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }

    Scaffold(
        bottomBar = {
            NavigationBar {
                destinations.forEach { dest ->
                    NavigationBarItem(
                        selected = currentRoute == dest.route,
                        onClick = {
                            navController.navigate(dest.route) {
                                popUpTo("home") { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(dest.icon, contentDescription = dest.label) },
                        label = { Text(dest.label) }
                    )
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = "home",
            modifier = Modifier.padding(innerPadding)
        ) {
            composable("home") {
                HomeScreen(
                    viewModel = viewModel,
                    onStartClick = { requestPermissionsAndStart() },
                    onStopClick = { viewModel.stopMonitoringService(context) },
                    onOpenMonitoring = { navController.navigate("monitor") },
                    onOpenHistory = { navController.navigate("history") }
                )
            }
            composable("monitor") {
                MonitoringScreen(
                    viewModel = viewModel,
                    onStartClick = { requestPermissionsAndStart() },
                    onStopClick = { viewModel.stopMonitoringService(context) }
                )
            }
            composable("history") {
                HistoryScreen(viewModel = viewModel)
            }
            composable("settings") {
                SettingsScreen(viewModel = viewModel)
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/domain/DetectionModels.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Model data deteksi burung, status layanan, dan preset sensitivitas.',
    content: `package com.sawahguard.ai.domain

import android.graphics.RectF

enum class SensitivityLevel(
    val labelId: String,
    val confidenceThreshold: Float,
    val requiredConsecutiveFrames: Int
) {
    RENDAH("Rendah", 0.85f, 4),
    SEDANG("Sedang", 0.70f, 3),
    TINGGI("Tinggi", 0.55f, 2)
}

enum class AiModelStatus {
    BELUM_DICEK,
    SIAP,
    MODEL_TIDAK_DITEMUKAN,
    ERROR_MEMUAT
}

enum class CameraStatus {
    NONAKTIF,
    AKTIF,
    DIGUNAKAN_APLIKASI_LAIN,
    IZIN_DITOLAK,
    ERROR
}

enum class AcceleratorDelegate(val label: String) {
    GPU("GPU"),
    NNAPI("NNAPI"),
    CPU("CPU")
}

data class BirdDetection(
    val label: String,
    val confidence: Float,
    val boxNormalized: RectF // nilai 0f..1f relatif terhadap frame
)

data class MonitoringConfig(
    val sensitivity: SensitivityLevel = SensitivityLevel.SEDANG,
    val confidenceThreshold: Float = 0.70f,
    val requiredConsecutiveFrames: Int = 3,
    val cooldownSeconds: Int = 30,
    val analysisIntervalMs: Long = 500L,
    val inputSize: Int = 320,
    val delegate: AcceleratorDelegate = AcceleratorDelegate.GPU,
    val soundEnabled: Boolean = true,
    val vibrationEnabled: Boolean = true
)

data class LiveMonitoringState(
    val isMonitoring: Boolean = false,
    val cameraStatus: CameraStatus = CameraStatus.NONAKTIF,
    val modelStatus: AiModelStatus = AiModelStatus.BELUM_DICEK,
    val statusMessage: String = "Pemantauan belum aktif.",
    val currentDetections: List<BirdDetection> = emptyList(),
    val consecutivePositiveFrames: Int = 0,
    val cooldownRemainingSeconds: Int = 0,
    val lastInferenceMs: Long = 0L,
    val lastFrameTimestampMs: Long = 0L
)
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/domain/TemporalConfirmationTracker.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Logika konfirmasi temporal N-frame & cooldown anti spam notifikasi.',
    content: `package com.sawahguard.ai.domain

/**
 * Mencegah alarm palsu dari 1 frame keliru serta mencegah spam notifikasi
 * selama burung yang sama masih berada di petak sawah.
 */
class TemporalConfirmationTracker {

    private var consecutivePositiveFrames = 0
    private var lastAlertTimestampMs: Long = 0L

    data class Evaluation(
        val filteredDetections: List<BirdDetection>,
        val shouldTriggerAlert: Boolean,
        val consecutiveFrames: Int,
        val cooldownRemainingSeconds: Int,
        val topDetection: BirdDetection?
    )

    fun reset() {
        consecutivePositiveFrames = 0
        lastAlertTimestampMs = 0L
    }

    fun evaluate(
        detections: List<BirdDetection>,
        confidenceThreshold: Float,
        requiredFrames: Int,
        cooldownSeconds: Int,
        nowMs: Long
    ): Evaluation {
        val filtered = detections
            .filter { it.confidence >= confidenceThreshold }
            .sortedByDescending { it.confidence }

        val cooldownMs = cooldownSeconds * 1000L
        val elapsed = if (lastAlertTimestampMs == 0L) Long.MAX_VALUE else (nowMs - lastAlertTimestampMs)
        val inCooldown = lastAlertTimestampMs != 0L && elapsed < cooldownMs
        val remainingSec = if (inCooldown) {
            ((cooldownMs - elapsed + 999L) / 1000L).toInt()
        } else 0

        if (filtered.isEmpty()) {
            consecutivePositiveFrames = 0
            return Evaluation(
                filteredDetections = emptyList(),
                shouldTriggerAlert = false,
                consecutiveFrames = 0,
                cooldownRemainingSeconds = remainingSec,
                topDetection = null
            )
        }

        consecutivePositiveFrames++
        val shouldTrigger = consecutivePositiveFrames >= requiredFrames.coerceAtLeast(1) && !inCooldown
        if (shouldTrigger) {
            lastAlertTimestampMs = nowMs
        }

        return Evaluation(
            filteredDetections = filtered,
            shouldTriggerAlert = shouldTrigger,
            consecutiveFrames = consecutivePositiveFrames,
            cooldownRemainingSeconds = if (shouldTrigger) cooldownSeconds else remainingSec,
            topDetection = filtered.first()
        )
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/data/db/DetectionEntity.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Entitas Room Database untuk menyimpan riwayat deteksi burung.',
    content: `package com.sawahguard.ai.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "detections")
data class DetectionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestampMs: Long,
    val birdLabel: String,
    val birdCount: Int,
    val confidence: Float,
    val notified: Boolean,
    val appInForeground: Boolean
)
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/data/db/DetectionDao.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'DAO Room untuk query reaktif Flow riwayat deteksi dan statistik.',
    content: `package com.sawahguard.ai.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface DetectionDao {
    @Insert
    suspend fun insert(entity: DetectionEntity)

    @Query("SELECT * FROM detections ORDER BY timestampMs DESC LIMIT 200")
    fun observeRecent(): Flow<List<DetectionEntity>>

    @Query("SELECT COALESCE(SUM(birdCount), 0) FROM detections")
    fun observeTotalBirdCount(): Flow<Int>

    @Query("SELECT * FROM detections ORDER BY timestampMs DESC LIMIT 1")
    fun observeLatest(): Flow<DetectionEntity?>

    @Query("DELETE FROM detections WHERE id = :id")
    suspend fun deleteById(id: Long)

    @Query("DELETE FROM detections")
    suspend fun clearAll()
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/data/db/AppDatabase.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Singleton Room Database untuk penyimpanan lokal offline.',
    content: `package com.sawahguard.ai.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(entities = [DetectionEntity::class], version = 1, exportSchema = false)
abstract class AppDatabase : RoomDatabase() {

    abstract fun detectionDao(): DetectionDao

    companion object {
        @Volatile
        private var instance: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "sawahguard_db"
                ).build().also { instance = it }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/sawahguard/ai/data/prefs/MonitoringPreferences.kt',
    language: 'kotlin',
    category: 'Data & Domain',
    summary: 'Penyimpanan pengaturan sensitivitas, interval frame, cooldown, dan alarm via DataStore.',
    content: `package com.sawahguard.ai.data.prefs

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.sawahguard.ai.domain.AcceleratorDelegate
import com.sawahguard.ai.domain.MonitoringConfig
import com.sawahguard.ai.domain.SensitivityLevel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "sawahguard_prefs")

class MonitoringPreferences(private val context: Context) {

    private object Keys {
        val SENSITIVITY = stringPreferencesKey("sensitivity")
        val THRESHOLD = floatPreferencesKey("confidence_threshold")
        val REQUIRED_FRAMES = intPreferencesKey("required_frames")
        val COOLDOWN_SEC = intPreferencesKey("cooldown_seconds")
        val INTERVAL_MS = longPreferencesKey("analysis_interval_ms")
        val INPUT_SIZE = intPreferencesKey("input_size")
        val DELEGATE = stringPreferencesKey("delegate")
        val SOUND = booleanPreferencesKey("sound_enabled")
        val VIBRATION = booleanPreferencesKey("vibration_enabled")
    }

    val configFlow: Flow<MonitoringConfig> = context.dataStore.data.map { prefs ->
        val sensitivity = prefs[Keys.SENSITIVITY]
            ?.let { runCatching { SensitivityLevel.valueOf(it) }.getOrNull() }
            ?: SensitivityLevel.SEDANG

        val delegate = prefs[Keys.DELEGATE]
            ?.let { runCatching { AcceleratorDelegate.valueOf(it) }.getOrNull() }
            ?: AcceleratorDelegate.GPU

        MonitoringConfig(
            sensitivity = sensitivity,
            confidenceThreshold = prefs[Keys.THRESHOLD] ?: sensitivity.confidenceThreshold,
            requiredConsecutiveFrames = prefs[Keys.REQUIRED_FRAMES] ?: sensitivity.requiredConsecutiveFrames,
            cooldownSeconds = prefs[Keys.COOLDOWN_SEC] ?: 30,
            analysisIntervalMs = prefs[Keys.INTERVAL_MS] ?: 500L,
            inputSize = prefs[Keys.INPUT_SIZE] ?: 320,
            delegate = delegate,
            soundEnabled = prefs[Keys.SOUND] ?: true,
            vibrationEnabled = prefs[Keys.VIBRATION] ?: true
        )
    }

    suspend fun updateConfig(config: MonitoringConfig) {
        context.dataStore.edit { prefs ->
            prefs[Keys.SENSITIVITY] = config.sensitivity.name
            prefs[Keys.THRESHOLD] = config.confidenceThreshold
            prefs[Keys.REQUIRED_FRAMES] = config.requiredConsecutiveFrames
            prefs[Keys.COOLDOWN_SEC] = config.cooldownSeconds
            prefs[Keys.INTERVAL_MS] = config.analysisIntervalMs
            prefs[Keys.INPUT_SIZE] = config.inputSize
            prefs[Keys.DELEGATE] = config.delegate.name
            prefs[Keys.SOUND] = config.soundEnabled
            prefs[Keys.VIBRATION] = config.vibrationEnabled
        }
    }
}
`,
  },
];
