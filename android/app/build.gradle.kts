plugins {
    id("com.android.application") version "9.5.3"
}

android {
    namespace = "app.flicky.keyboard"
    compileSdk = 36
    ndkVersion = "27.1.12297006"

    defaultConfig {
        applicationId = "app.flicky.keyboard"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
    }
    // The key stays outside the repository. Without it a release build is unsigned.
    val keystore = providers.environmentVariable("FLICKY_KEYSTORE").orNull
    if (keystore != null) {
        signingConfigs.create("release") {
            storeFile = file(keystore)
            storePassword = providers.environmentVariable("FLICKY_KEYSTORE_PASSWORD").get()
            keyAlias = providers.environmentVariable("FLICKY_KEY_ALIAS").get()
            keyPassword = providers.environmentVariable("FLICKY_KEY_PASSWORD").get()
        }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("release")
    }
    externalNativeBuild {
        cmake { path = file("src/main/cpp/CMakeLists.txt") }
    }
    // The words, sounds and pictures of the HarmonyOS app.
    sourceSets["main"].assets.srcDirs("../../entry/src/main/resources/rawfile", "../../entry/src/main/resources/base/media")
    // Files stay uncompressed, so that the script reads them in place.
    androidResources { noCompress += listOf("dict", "pairs", "wav") }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.android.play:review:2.0.2")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
}
