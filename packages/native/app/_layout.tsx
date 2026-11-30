import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { WebAppShell } from "@/components/WebAppShell";

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    "IBMPlexSansJP-400": require("../assets/fonts/IBMPlexSansJP-400.ttf"),
    "IBMPlexSansJP-500": require("../assets/fonts/IBMPlexSansJP-500.ttf"),
    "IBMPlexSansJP-600": require("../assets/fonts/IBMPlexSansJP-600.ttf"),
    "IBMPlexSansJP-700": require("../assets/fonts/IBMPlexSansJP-700.ttf"),
  });

  // ネイティブスプラッシュは無地（背景色のみ）で、フォントが読めた時点で
  // すぐ消す。起動画面として見えるのはシェル側の AnimatedSplash だけにする。
  useEffect(() => {
    if (fontsLoaded) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <WebAppShell />
    </SafeAreaProvider>
  );
}
