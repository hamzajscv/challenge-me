# Keep kotlinx.serialization generated serializers for API models.
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepclassmembers @kotlinx.serialization.Serializable class * {
    *** Companion;
    *** serializer(...);
}
-keepclassmembers class com.elvik.challengeme.data.model.** {
    *** Companion;
    *** serializer(...);
}
-keep,includedescriptorclasses class com.elvik.challengeme.data.model.** { *; }
-dontnote kotlinx.serialization.**
-keep @kotlinx.serialization.Serializable class * { *; }
