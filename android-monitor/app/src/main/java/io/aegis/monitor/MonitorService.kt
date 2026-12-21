package io.aegis.monitor

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import io.csslabs.sdk.CssLabsMonitor

// One monitor per process. The page's bridge and the background service must
// read and write the same chain: two monitors would each hold their own
// baseline and both would register the audio and camera callbacks.
object MonitorHolder {
    @Volatile private var instance: CssLabsMonitor? = null

    fun get(context: Context): CssLabsMonitor {
        val existing = instance
        if (existing != null) return existing
        synchronized(this) {
            val again = instance
            if (again != null) return again
            val opened = CssLabsMonitor.open(context.applicationContext)
            instance = opened
            return opened
        }
    }
}

// Reads the signals the user switched on while the app is not on screen. The
// page's own timers stop when the WebView is hidden, so without this a change
// Android reports in the background would be recorded by nobody. It reads the
// same signals the switch already allows and writes them into the SDK's own
// log. It opens no connection, holds no wakelock, and stops when the switch
// is turned off.
class MonitorService : Service() {

    @Volatile private var running = false
    private var worker: Thread? = null
    private lateinit var monitor: CssLabsMonitor

    override fun onCreate() {
        super.onCreate()
        monitor = MonitorHolder.get(applicationContext)
        startForeground(NOTIFICATION_ID, buildNotification())
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!running) {
            running = true
            val t = Thread {
                while (running) {
                    try {
                        monitor.sample()
                    } catch (e: Exception) {
                        // A failed write must not end the loop. The next pass
                        // reads and records again, and the gap stays in the log.
                    }
                    try {
                        Thread.sleep(INTERVAL_MS)
                    } catch (e: InterruptedException) {
                        running = false
                    }
                }
            }
            t.name = "simm-monitor"
            worker = t
            t.start()
        }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        worker?.interrupt()
        worker = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun buildNotification(): Notification {
        val builder: Notification.Builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL_ID, "SIMM device monitor", NotificationManager.IMPORTANCE_LOW)
                )
            }
            Notification.Builder(this, CHANNEL_ID)
        } else {
            Notification.Builder(this)
        }
        return builder
            .setContentTitle("SIMM is reading the signals you switched on")
            .setContentText("Turn the signals switch off in the app to stop this.")
            .setSmallIcon(android.R.drawable.ic_menu_info_details)
            .setOngoing(true)
            .build()
    }

    companion object {
        const val CHANNEL_ID = "simm-monitor"
        const val NOTIFICATION_ID = 44
        const val INTERVAL_MS = 30000L

        fun start(context: Context) {
            try {
                val i = Intent(context, MonitorService::class.java)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(i)
                } else {
                    context.startService(i)
                }
            } catch (e: Exception) {
                // Android can refuse a background start. The page still reads
                // while it is on screen, and the log shows the gap.
            }
        }

        fun stop(context: Context) {
            try {
                context.stopService(Intent(context, MonitorService::class.java))
            } catch (e: Exception) {
                // Nothing was running.
            }
        }
    }
}
