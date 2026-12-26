package com.example

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

class HumanCoreBridge(
    private val context: Context,
    private val scope: CoroutineScope,
    private val onThemeUpdate: (Boolean) -> Unit
) {
    @JavascriptInterface
    fun copyText(text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        clipboard?.setPrimaryClip(ClipData.newPlainText("HumanCore", text))
    }

    @JavascriptInterface
    fun onThemeChanged(isDark: Boolean) {
        scope.launch(Dispatchers.Main) {
            onThemeUpdate(isDark)
        }
    }

    @JavascriptInterface
    fun savePng(filename: String, dataUrl: String) {
        val safeName = filename.replace(Regex("[^A-Za-z0-9._-]"), "_")
        scope.launch(Dispatchers.IO) {
            try {
                val base64Part = dataUrl.substringAfter("base64,", "")
                if (base64Part.isEmpty()) return@launch
                val pngBytes = Base64.decode(base64Part, Base64.DEFAULT)

                // Save to device Pictures/HumanCore via MediaStore (zero storage permission on API 29+)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Images.Media.DISPLAY_NAME, safeName)
                        put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/HumanCore")
                        put(MediaStore.Images.Media.IS_PENDING, 1)
                    }
                    val resolver = context.contentResolver
                    val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        resolver.openOutputStream(uri)?.use { it.write(pngBytes) }
                        values.clear()
                        values.put(MediaStore.Images.Media.IS_PENDING, 0)
                        resolver.update(uri, values, null, null)
                    }
                }

                // Also write to FileProvider cache to open the native Share sheet immediately
                val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
                val exportFile = File(exportDir, safeName)
                exportFile.writeBytes(pngBytes)
                val shareUri = FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    exportFile
                )

                withContext(Dispatchers.Main) {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "image/png"
                        putExtra(Intent.EXTRA_STREAM, shareUri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(shareIntent, safeName).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(chooser)
                }
            } catch (_: Exception) {
                // Keep UI resilient if share target is unavailable
            }
        }
    }
}
