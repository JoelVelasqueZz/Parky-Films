plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.serialization)
}

// El servidor de la versión de demostración. Solo lo lleva la variante `demo`
android {
    namespace = "com.parkyfilms.core.demo"
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    defaultConfig { minSdk = 26 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}

dependencies {
    implementation(project(":core:data"))
    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
}
