# Clipify AI ProGuard / R8 Production Rules
-keep class dev.sherlock.clipifyai.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Media3 / ExoPlayer / Transformer
-keep class androidx.media3.** { *; }
-dontwarn androidx.media3.**

# Vosk Offline Speech Recognition & JNA
-keep class com.sun.jna.** { *; }
-keep class org.vosk.** { *; }
-keep class com.alphacephei.** { *; }
-dontwarn com.sun.jna.**

# ML Kit Face Detection
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**

# OkHttp & Gson
-keepattributes Signature, *Annotation*
-keep class com.google.gson.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**

# Google Mobile Ads (AdMob)
-keep class com.google.android.gms.ads.** { *; }
-dontwarn com.google.android.gms.ads.**

# WorkManager (BroadcastNotificationWorker)
-keep class androidx.work.** { *; }
-keepclassmembers class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-dontwarn androidx.work.**
