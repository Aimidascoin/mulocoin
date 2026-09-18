/** Path (inside /public) to the signed Android APK served by this site. */
export const ANDROID_APK_PATH = "/downloads/mulocoin-android.apk";

/** Human-readable version shown to users — keep in sync with android-app build.gradle.kts. */
export const ANDROID_APP_VERSION = "1.1";

/** Filename suggested to the browser on download. */
export const ANDROID_APK_FILENAME = "mulocoin-android.apk";

/** Marker the MuloCoin Android WebView app appends to its user-agent. */
export const APP_UA_MARKER = "MuloCoin/";

export type AppPlatform = "android" | "ios" | "other" | "in-app";
