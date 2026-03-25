package ai.mia.agent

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
                data = Uri.parse("package:$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactApplicationContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }
}
