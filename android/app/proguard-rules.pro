# Keep kotlinx.serialization serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keep,includedescriptorclasses class com.cuyara.botmanager.data.model.**$$serializer { *; }
-keepclassmembers class com.cuyara.botmanager.data.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.cuyara.botmanager.data.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}
# Prevent stripping Retrofit service interface signatures
-keepattributes Signature, Exceptions
-keep interface com.cuyara.botmanager.data.remote.CuyaraApiService { *; }
