package online.mulocoin.app

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.view.View
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.net.toUri
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import online.mulocoin.app.R.id

/**
 * MuloCoin — official Android client.
 *
 * Hosts the live MuloCoin application (https://www.mulocoin.online) inside a trusted
 * WebView. Every screen, API call and on-chain datum comes straight from the production
 * site and Solana Mainnet — there is no mock data in this app.
 *
 * Navigation rules:
 *  - mulocoin.online pages stay inside the WebView (with working back-stack).
 *  - Any external domain (Solscan, X/Twitter, WhatsApp, Phantom, explorers, etc.)
 *    is handed off to the system browser so sessions never leak.
 *  - Down/offline displays the branded error screen with a retry action — never invented data.
 */
@SuppressLint("SetJavaScriptEnabled")
class MainActivity : ComponentActivity(), DownloadListener {

    internal companion object {
        const val HOME_URL: String = "https://www.mulocoin.online/"
        val MULO_DOMAIN: String = "mulocoin.online"
    }

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var errorView: View
    private lateinit var retryButton: Button
    private lateinit var backButton: Button
    private var launchUrl: String? = null
    private var pausedAt: Long = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(id.webView)
        progressBar = findViewById(id.topProgressBar)
        errorView = findViewById(id.errorView)
        retryButton = findViewById(id.retryButton)
        backButton = findViewById(id.backButton)

        // If the Activity was opened by a mulocoin.online deep link, honour it.
        launchUrl = (intent?.data)
            ?.takeIf { it.host == MULO_DOMAIN || it.host?.endsWith(".$MULO_DOMAIN") == true }
            ?.toString()
            ?: HOME_URL

        configureWebView()

        retryButton.setOnClickListener { loadHome(launchUrl) }
        backButton.setOnClickListener { finish() }

        registerBackCallback()
        // A cold start must always show the latest deployed site, never a cached
        // copy of an older build. This is why the app "updates like the browser".
        webView.clearCache(true)
        loadHome(launchUrl)
    }

    /**
     * A deep link (e.g. https://www.mulocoin.online/tokenomics) can arrive while the task is
     * already running. Re-honour the URL instead of silently ignoring it.
     */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val newUrl = intent?.data
            ?.takeIf { it.host == MULO_DOMAIN || it.host?.endsWith(".$MULO_DOMAIN") == true }
            ?.toString()
            ?: return
        launchUrl = newUrl
        loadHome(newUrl)
    }

    // ---------------------------------------------------------------------------------
    // WebView configuration
    // ---------------------------------------------------------------------------------

    private fun configureWebView() {
        val settings: WebSettings = webView.settings

        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.setSupportMultipleWindows(false)
        settings.allowContentAccess = false
        settings.allowFileAccess = false
        settings.allowFileAccessFromFileURLs = false
        settings.allowUniversalAccessFromFileURLs = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.mediaPlaybackRequiresUserGesture = true
        settings.builtInZoomControls = false
        settings.displayZoomControls = false

        // Ignore the device's system font scale in the WebView: it would overflow
        // the fixed desktop-style layout horizontally and look "cut off on the right".
        settings.textZoom = 100

        // Give the site a stable, mobile-friendly user agent.
        val defaultUa = settings.userAgentString
        if ("MuloCoin/" !in defaultUa) {
            settings.userAgentString = "$defaultUa MuloCoin/1.0"
        }

        CookieManager.getInstance().setAcceptCookie(true)

        webView.setBackgroundColor(0xFF0D0B07.toInt())

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
            }

            override fun onReceivedTitle(view: WebView, title: String) {
                setTitle(title)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean = handleNavigation(request.url)

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return try {
                    handleNavigation(url.toUri())
                } catch (e: Exception) {
                    true
                }
            }

            override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                // Chromium commits its own "Webpage not available" page on failure; don't
                // let that replace our branded error screen.
                if (url.startsWith("chrome-error") || url.startsWith("about:")) return
                errorView.visibility = View.GONE
                webView.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (url.startsWith("chrome-error")) {
                    showError()
                    return
                }
                if (!view.originalUrl.isNullOrEmpty()) {
                    webView.visibility = View.VISIBLE
                    errorView.visibility = View.GONE
                }
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                if (request.isForMainFrame && !view.originalUrl.isNullOrEmpty()) {
                    showError()
                }
            }

            @Deprecated("Deprecated in Java")
            override fun onReceivedError(
                view: WebView,
                errorCode: Int,
                description: String,
                failingUrl: String
            ) {
                if (failingUrl.startsWith(HOME_URL) || failingUrl.contains(MULO_DOMAIN)) {
                    showError()
                }
            }

            override fun onReceivedHttpError(
                view: WebView,
                request: WebResourceRequest,
                errorResponse: WebResourceResponse
            ) {
                if (request.isForMainFrame) {
                    showError()
                }
            }
        }

        webView.setDownloadListener(this)

        // Allow driving/interaction-testing via DevTools, but only in debuggable builds.
        if (0 != (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) {
            WebViewCompat.startSafeBrowsing(applicationContext, null)
        }
    }

    // ---------------------------------------------------------------------------------
    // Navigation policy
    // ---------------------------------------------------------------------------------

    /**
     * Keeps MuloCoin pages in-app, and pushes anything else (explorers, socials,
     * wallet deeplinks, file downloads) out to the system browser/handler.
     */
    private fun handleNavigation(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase()
        val host = uri.host?.lowercase()

        // Block internal/unknown schemes; never load files or data into the WebView.
        when (scheme) {
            null, "file", "data", "blob" -> return true
            "intent", "text", "mailto", "tel", "sms", "whatsapp", "tg", "solana", "phantom" -> {
                launchExternal(uri)
                return true
            }
        }

        if (scheme !in setOf("http", "https")) {
            launchExternal(uri)
            return true
        }

        if (host != null && (host == MULO_DOMAIN || host.endsWith(".$MULO_DOMAIN"))) {
            return false // stay in-app
        }

        launchExternal(uri)
        return true
    }

    private fun launchExternal(uri: Uri) {
        try {
            startActivity(
                Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        } catch (e: Exception) {
            Toast.makeText(this, R.string.no_app_for_link, Toast.LENGTH_SHORT).show()
        }
    }

    // ---------------------------------------------------------------------------------
    // Loading / error / download handling
    // ---------------------------------------------------------------------------------

    private fun loadHome(target: String?) {
        errorView.visibility = View.GONE
        webView.visibility = View.VISIBLE
        if (!isNetworkAvailable()) {
            showError()
            return
        }
        webView.loadUrl(target ?: HOME_URL)
    }

    private fun showError() {
        webView.visibility = View.GONE
        progressBar.visibility = View.GONE
        errorView.visibility = View.VISIBLE
    }

    private fun isNetworkAvailable(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    override fun onDownloadStart(
        url: String,
        userAgent: String?,
        contentDisposition: String?,
        mimetype: String?,
        contentLength: Long
    ) {
        try {
            val request = DownloadManager.Request(Uri.parse(url))
            request.setMimeType(mimetype ?: "application/octet-stream")
            request.addRequestHeader("User-Agent", userAgent ?: "MuloCoin-Android")
            request.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
            )
            // Keep the trust-receipt file name readable on the device.
            val safeName = contentDisposition
                ?.substringAfter("filename=\"", "")
                ?.removeSuffix("\"")
                ?.takeIf { it.isNotBlank() }
                ?: url.substringAfterLast('/').take(80)

            request.setDestinationInExternalPublicDir(
                Environment.DIRECTORY_DOWNLOADS,
                "mulo-$safeName"
            )
            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(request)
            Toast.makeText(this, R.string.download_started, Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, R.string.download_failed, Toast.LENGTH_SHORT).show()
        }
    }

    // ---------------------------------------------------------------------------------
    // Back navigation & lifecycle
    // ---------------------------------------------------------------------------------

    private fun registerBackCallback() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Real (cross-document) navigations are reliably popped by WebView itself.
                if (webView.canGoBack()) {
                    webView.goBack()
                    return
                }
                // Next.js-style client-side routing (history.pushState) doesn't surface to
                // canGoBack() on every WebView build, so let the page pop its own stack.
                // history.length is the number of entries and the current one is included:
                // length > 1 means there is a previous SPA route to return to.
                webView.evaluateJavascript(
                    "if (window.history.length > 1) { window.history.back(); 'mulo:back' } " +
                        "else { 'mulo:exit' }"
                ) { result ->
                    if (result?.contains("exit") == true) {
                        moveTaskToBack(false)
                    }
                }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onRestoreInstanceState(savedInstanceState: Bundle) {
        super.onRestoreInstanceState(savedInstanceState)
        webView.restoreState(savedInstanceState)
    }

    override fun onPause() {
        super.onPause()
        pausedAt = SystemClock.elapsedRealtime()
        webView.onPause()
        webView.pauseTimers()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.resumeTimers()
        // Returning after a long background period means the page may predate the
        // latest web deploy — reload once so the app keeps showing the current site.
        if (pausedAt != 0L && SystemClock.elapsedRealtime() - pausedAt > 5 * 60 * 1000L) {
            pausedAt = 0L
            if (!webView.originalUrl.isNullOrEmpty()) {
                webView.reload()
            }
        }
    }

    override fun onDestroy() {
        webView.removeAllViews()
        webView.destroy()
        super.onDestroy()
    }
}