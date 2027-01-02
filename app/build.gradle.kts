plugins {
  alias(libs.plugins.android.application)
}

android {
  namespace = "com.example"
  compileSdk = 36

  defaultConfig {
    // Zachowany applicationId natywnej wersji: ten sam pakiet i origin file://
    // pozwalają migracji zobaczyć stary zapis localStorage.
    applicationId = "com.aistudio.plinkoimperium.xkmpzq"
    minSdk = 24
    targetSdk = 36
    versionCode = 38
    versionName = "2.35.0"
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
    debug {
      // Domyślny debug keystore Androida; APK testowy do instalacji ręcznej.
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  packaging {
    resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
  }
}

dependencies {
  testImplementation(libs.junit)
}
