package app.rahasya.device

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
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

  override fun definition() = ModuleDefinition {
    Name("RahasyaDevice")

    // When the phone last started, in ms since 1970. It changes only on a restart (or if the clock is changed),
    // which is how the app knows to ask for the master password instead of the fingerprint.
    Function("bootTime") {
      (System.currentTimeMillis() - SystemClock.elapsedRealtime()).toDouble()
    }

    // Copies text marked as sensitive, so Android 13 and later never show it in the clipboard preview.
    AsyncFunction("copySensitive") { text: String ->
      val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      val clip = ClipData.newPlainText("", text)
      clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
      clipboard.setPrimaryClip(clip)
    }.runOnQueue(Queues.MAIN)

    // Ignores taps while another app draws over Rahasya, so an overlay can't trick someone into pressing a button.
    OnActivityEntersForeground {
      appContext.currentActivity?.window?.decorView?.filterTouchesWhenObscured = true
    }
  }
}
