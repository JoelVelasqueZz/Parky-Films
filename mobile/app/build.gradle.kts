import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
}

// La clave vive fuera del repositorio: -Pparky.firma=<ruta del archivo de propiedades>. Sin ella, el APK sale sin firmar
val signingFile = providers.gradleProperty("parky.firma").orNull?.let(::File)

android {
    namespace = "com.parkyfilms.app"
    compileSdk { version = release(37) { minorApiLevel = 1 } }

    defaultConfig {
        applicationId = "com.parkyfilms.app"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // La API local: «adb reverse» lleva este puerto al computador
        buildConfigField("String", "API_ORIGIN", "\"http://localhost:3100\"")
        buildConfigField("boolean", "DEMO", "false")
    }
    signingConfigs {
        if (signingFile != null) create("demo") {
            val keys = Properties().apply { signingFile.inputStream().use(::load) }
            storeFile = signingFile.resolveSibling(keys.getProperty("storeFile"))
            storePassword = keys.getProperty("storePassword")
            keyAlias = keys.getProperty("keyAlias")
            keyPassword = keys.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        // La versión para probar sin servidor: se instala junto a la normal y no sale a internet
        create("demo") {
            initWith(getByName("release"))
            matchingFallbacks += "release"
            applicationIdSuffix = ".demo"
            buildConfigField("String", "API_ORIGIN", "\"file:///android_asset\"")
            buildConfigField("boolean", "DEMO", "true")
            signingConfig = signingConfigs.findByName("demo")
        }
    }
    buildFeatures { compose = true; buildConfig = true }
    androidResources { localeFilters += "es" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    // Los dobles de la API sirven a las pruebas de lógica y a las de pantalla
    sourceSets {
        for (tests in listOf("test", "androidTest")) named(tests) { kotlin.directories += "src/sharedTest/kotlin" }
        // Con quién habla la app: la API, o la demo dentro del teléfono
        for (type in listOf("debug", "release")) named(type) { kotlin.directories += "src/server/kotlin" }
        // Las imágenes que serviría la API
        named("demo") { assets.directories += "../../backend/public" }
    }
    testOptions { unitTests.isIncludeAndroidResources = true }
}

dependencies {
    implementation(project(":core:model"))
    implementation(project(":core:data"))
    implementation(project(":core:designsystem"))
    "demoImplementation"(project(":core:demo"))
    implementation(libs.androidx.core)
    implementation(libs.androidx.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(libs.navigation3.runtime)
    implementation(libs.navigation3.ui)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.lifecycle.viewmodel.navigation3)
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    // Hilt 2.61 trae un lector que llega a Kotlin 2.4
    ksp(libs.kotlin.metadata)
    annotationProcessor(libs.kotlin.metadata)
    implementation(libs.hilt.viewmodel.compose)
    implementation(libs.coil.compose)
    implementation(libs.coil.okhttp)
    implementation(libs.credentials)
    implementation(libs.credentials.play)
    implementation(libs.googleid)
    implementation(libs.zxing)
    implementation(libs.code.scanner)
    implementation(libs.compose.tooling.preview)
    debugImplementation(libs.compose.tooling)
    debugImplementation(libs.compose.test.manifest)
    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.turbine)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.junit)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.test.junit4)
    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.test.junit4)
    androidTestImplementation(libs.compose.test.accessibility)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.runner)
    androidTestImplementation(libs.coroutines.test)
}
