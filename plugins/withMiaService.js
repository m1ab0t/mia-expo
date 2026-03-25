const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod
} = require('@expo/config-plugins')
const fs = require('fs')
const path = require('path')

// ---------------------------------------------------------------------------
// 1. AndroidManifest.xml — permissions + <service> declaration
// ---------------------------------------------------------------------------
function withMiaManifest(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest

    // --- Permissions ---
    const requiredPermissions = [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'android.permission.WAKE_LOCK'
    ]

    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = []
    }

    const existing = new Set(
      manifest['uses-permission'].map((p) => p.$?.['android:name'])
    )

    for (const perm of requiredPermissions) {
      if (!existing.has(perm)) {
        manifest['uses-permission'].push({
          $: { 'android:name': perm }
        })
      }
    }

    // --- <service> declaration ---
    const app = manifest.application?.[0]
    if (app) {
      if (!app.service) app.service = []

      const hasService = app.service.some(
        (s) => s.$?.['android:name'] === '.MiaService'
      )

      if (!hasService) {
        app.service.push({
          $: {
            'android:name': '.MiaService',
            'android:foregroundServiceType': 'dataSync',
            'android:exported': 'false'
          }
        })
      }
    }

    return mod
  })
}

// ---------------------------------------------------------------------------
// 2. MainApplication — register MiaServicePackage
// ---------------------------------------------------------------------------
function withMiaMainApplication(config) {
  return withMainApplication(config, (mod) => {
    let contents = mod.modResults.contents

    // Add import if missing
    if (!contents.includes('MiaServicePackage')) {
      // Insert add(MiaServicePackage()) into getPackages()
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        'PackageList(this).packages.apply {\n              add(MiaServicePackage())'
      )
    }

    mod.modResults.contents = contents
    return mod
  })
}

// ---------------------------------------------------------------------------
// 3. Kotlin source files — MiaService, MiaServiceModule, MiaServicePackage
// ---------------------------------------------------------------------------
function withMiaSourceFiles(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const projectRoot = mod.modRequest.projectRoot
      const srcDir = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'java',
        'ai',
        'mia',
        'agent'
      )

      fs.mkdirSync(srcDir, { recursive: true })

      // --- MiaService.kt ---
      fs.writeFileSync(
        path.join(srcDir, 'MiaService.kt'),
        `package ai.mia.agent

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class MiaService : Service() {

    companion object {
        const val CHANNEL_ID = "mia-daemon-connection"
        const val NOTIFICATION_ID = 1
        private var isRunning = false

        fun isServiceRunning(): Boolean = isRunning
    }

    private var wakeLock: PowerManager.WakeLock? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (isRunning) return START_STICKY

        val notification = buildNotification()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        acquireWakeLock()
        isRunning = true

        return START_STICKY
    }

    override fun onDestroy() {
        releaseWakeLock()
        isRunning = false
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Daemon Connection",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Keeps the connection to the Mia daemon alive"
            setShowBadge(false)
        }
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Mia")
            .setContentText("Connected to daemon")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build()
    }

    private fun acquireWakeLock() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "mia:daemon-connection"
        ).apply {
            acquire(10 * 60 * 1000L)
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let {
            if (it.isHeld) it.release()
        }
        wakeLock = null
    }
}
`
      )

      // --- MiaServiceModule.kt ---
      fs.writeFileSync(
        path.join(srcDir, 'MiaServiceModule.kt'),
        `package ai.mia.agent

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MiaServiceModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "MiaService"

    @ReactMethod
    fun startService() {
        val intent = Intent(reactApplicationContext, MiaService::class.java)
        ContextCompat.startForegroundService(reactApplicationContext, intent)
    }

    @ReactMethod
    fun stopService() {
        val intent = Intent(reactApplicationContext, MiaService::class.java)
        reactApplicationContext.stopService(intent)
    }

    @ReactMethod
    fun isRunning(promise: Promise) {
        promise.resolve(MiaService.isServiceRunning())
    }

    @ReactMethod
    fun requestBatteryOptimization(promise: Promise) {
        try {
            val pm = reactApplicationContext.getSystemService(
                Context.POWER_SERVICE
            ) as PowerManager
            val packageName = reactApplicationContext.packageName

            if (pm.isIgnoringBatteryOptimizations(packageName)) {
                promise.resolve(true)
                return
            }

            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:\$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactApplicationContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }
}
`
      )

      // --- MiaServicePackage.kt ---
      fs.writeFileSync(
        path.join(srcDir, 'MiaServicePackage.kt'),
        `package ai.mia.agent

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class MiaServicePackage : ReactPackage {
    override fun createNativeModules(
        reactContext: ReactApplicationContext
    ): List<NativeModule> = listOf(MiaServiceModule(reactContext))

    override fun createViewManagers(
        reactContext: ReactApplicationContext
    ): List<ViewManager<*, *>> = emptyList()
}
`
      )

      return mod
    }
  ])
}

// ---------------------------------------------------------------------------
// Compose all mods
// ---------------------------------------------------------------------------
function withMiaService(config) {
  config = withMiaManifest(config)
  config = withMiaMainApplication(config)
  config = withMiaSourceFiles(config)
  return config
}

module.exports = withMiaService
