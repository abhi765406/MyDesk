package com.mydesk.app

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader

/** Hosts the My Desk web app and gives it what a bare WebView lacks: file picker, save, share, print. */
class MainActivity : Activity() {
    private lateinit var wv: WebView
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var subject = ""
    private var body = ""

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        try { start() } catch (t: Throwable) {
            val e = TextView(this).apply { text = "Startup error - please send a screenshot:\n\n" + Log.getStackTraceString(t); textSize = 11f; setTextIsSelectable(true); setPadding(32, 32, 32, 32) }
            setContentView(ScrollView(this).apply { addView(e) })
        }
    }

    private fun start() {
        wv = WebView(this)
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = loader.shouldInterceptRequest(r.url)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.host == "appassets.androidplatform.net") return false
                try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (e: Exception) { toast("No app can open that link") }
                return true
            }
        }
        wv.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(w: WebView?, cb: ValueCallback<Array<Uri>>?, p: WebChromeClient.FileChooserParams?): Boolean {
                fileCb?.onReceiveValue(null); fileCb = cb
                return try { startActivityForResult(p!!.createIntent(), 1); true } catch (e: Exception) { fileCb = null; false }
            }
        }
        wv.settings.javaScriptEnabled = true
        wv.settings.domStorageEnabled = true
        wv.addJavascriptInterface(Bridge(), "Android")
        setContentView(wv)
        wv.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    private fun toast(m: String) = runOnUiThread { Toast.makeText(this, m, Toast.LENGTH_LONG).show() }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (::wv.isInitialized && wv.canGoBack()) wv.goBack() else super.onBackPressed() }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(rc: Int, res: Int, data: Intent?) {
        if (rc == 1) { fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null }
        else if (rc == 2 && res == RESULT_OK && data != null) {
            val uris = ArrayList<Uri>()
            data.clipData?.let { for (i in 0 until it.itemCount) uris.add(it.getItemAt(i).uri) }
            if (uris.isEmpty()) data.data?.let { uris.add(it) }
            val i = Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*").putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
                .putExtra(Intent.EXTRA_SUBJECT, subject).putExtra(Intent.EXTRA_TEXT, body).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            startActivity(Intent.createChooser(i, "Send with"))
        }
    }

    private fun saveMedia(name: String, mime: String, data: ByteArray): Uri {
        val cv = ContentValues().apply { put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, mime) }
        val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv) ?: throw java.io.IOException("Cannot create file")
        contentResolver.openOutputStream(uri)!!.use { it.write(data) }
        return uri
    }

    inner class Bridge {
        @JavascriptInterface fun save(name: String, mime: String, b64: String): String = try {
            saveMedia(name, mime, Base64.decode(b64, Base64.DEFAULT)); "Downloads/$name"
        } catch (e: Exception) { "ERR " + e.message }

        @JavascriptInterface fun share(name: String, mime: String, b64: String) {
            try {
                val uri = saveMedia(name, mime, Base64.decode(b64, Base64.DEFAULT))
                val i = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                runOnUiThread { startActivity(Intent.createChooser(i, "Share").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
            } catch (e: Exception) { toast("Share failed: " + e.message) }
        }

        @JavascriptInterface fun print() {
            runOnUiThread {
                val pm = getSystemService(PRINT_SERVICE) as PrintManager
                pm.print("My Desk", wv.createPrintDocumentAdapter("My Desk"), PrintAttributes.Builder().build())
            }
        }

        @JavascriptInterface fun attach(s: String, b: String) {
            subject = s; body = b
            runOnUiThread {
                startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), 2)
            }
        }

        @JavascriptInterface fun copy(t: String) {
            (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("text", t))
        }
    }
}
