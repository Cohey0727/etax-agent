plugins {
    id("com.android.application")
}

android {
    namespace = "jp.co.occam.etaxagent"
    compileSdk = 37

    defaultConfig {
        applicationId = "jp.co.occam.etaxagent"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"

        // 表示先 URL は Gradle プロパティ webUrl で差し替えできる。
        // 未指定の場合は本番の Web アプリを使う。
        val webUrl = ((project.findProperty("webUrl") as String?) ?: "https://etax-agent.occam.co.jp")
            .replace("\\", "\\\\")
            .replace("\"", "\\\"")
        buildConfigField("String", "WEB_URL", "\"$webUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.13.0")
    implementation("androidx.webkit:webkit:1.18.0")

    testImplementation("junit:junit:4.13.2")
}
