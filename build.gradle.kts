// Top-level build file. Gra jest w src/ (HTML/JS + natywny rdzeń C++20/WASM),
// Android to tylko cienki shell WebView, bez Compose/Firebase/Room.
plugins {
  alias(libs.plugins.android.application) apply false
}
