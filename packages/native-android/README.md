# eTaxAgent Android アプリ

Web アプリを表示する純ネイティブ（Kotlin）の WebView シェル。
設計の正本は `docs/native-webview-shell.md`。

## ビルド

前提：JDK 17 以上、Android SDK（compileSdk 37）。

Gradle Wrapper の jar と起動スクリプトはリポジトリに含めていない。
初回だけ、インストール済みの Gradle で生成する。

```sh
gradle wrapper --gradle-version 9.9.3
./gradlew :app:assembleRelease
```

表示先 URL は Gradle プロパティ `webUrl` で差し替える
（未指定時は本番の Web アプリ）。

```sh
./gradlew :app:assembleDebug -PwebUrl=https://example.com
```

## テスト

ブリッジのディスパッチまわりの単体テストを `:app:testDebugUnitTest`
で実行する。
