package app.rahasya.device

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.os.SystemClock
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The few phone protections Expo's own modules don't offer. Everything here is small on purpose: the vault's
 * encryption lives in JavaScript (libsodium); this only tells the app about the phone and hides things from it.
 */
class RahasyaDeviceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  // The clipboard clear waiting to happen. Posted on the main thread's looper, it runs even while Rahasya is in the
  // background (JavaScript timers stop there), as long as Android keeps the app's process.
  private val mainThread = Handler(Looper.getMainLooper())
  private var pendingClear: Runnable? = null

  private fun clipboard() = context.applicationContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager

  private fun clearClipboard() {
    val clipboard = clipboard()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) clipboard.clearPrimaryClip()
    else clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
  }

  override fun definition() = ModuleDefinition {
    Name("RahasyaDevice")

    // When the phone last started, in ms since 1970. It changes only on a restart (or if the clock is changed),
    // which is how the app knows to ask for the master password instead of the fingerprint.
    Function("bootTime") {
      (System.currentTimeMillis() - SystemClock.elapsedRealtime()).toDouble()
    }

    // Whether the phone has a separate secure chip for keys (StrongBox, Android 9 and later). Only reported in the
    // anonymous analytics, to learn how many phones could keep the vault's keys there.
    Function("hasStrongBox") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
        context.packageManager.hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE)
    }

    // Copies text marked as sensitive, so Android 13 and later never show it in the clipboard preview, and clears
    // the clipboard clearAfterMs later, whatever is on it then (the owner chose this over leaving a password there
    // while Rahasya is in the background). A new copy replaces the waiting clear.
    AsyncFunction("copySensitive") { text: String, clearAfterMs: Double ->
      val clip = ClipData.newPlainText("", text)
      clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
      clipboard().setPrimaryClip(clip)
      pendingClear?.let { mainThread.removeCallbacks(it) }
      val clear = Runnable {
        clearClipboard()
        pendingClear = null
      }
      pendingClear = clear
      mainThread.postDelayed(clear, clearAfterMs.toLong())
    }.runOnQueue(Queues.MAIN)

    // Ignores taps while another app draws over Rahasya, so an overlay can't trick someone into pressing a button.
    OnActivityEntersForeground {
      appContext.currentActivity?.window?.decorView?.filterTouchesWhenObscured = true
    }
  }
}
