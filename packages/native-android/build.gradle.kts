// ルートプロジェクト。プラグインの版数だけをここで宣言し、
// 適用は各モジュール側で行う。Kotlin は AGP 9 のビルトイン Kotlin を使うため、
// Kotlin Gradle プラグインは別途適用しない。
plugins {
    id("com.android.application") version "9.5.1" apply false
}
