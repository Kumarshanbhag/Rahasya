import '../global.css';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MessageHost, Splash, ThemeSpreadHost } from '@rahasya/motion';
import { KeyholeMark, stops, ThemeProvider, useTheme } from '@rahasya/ui';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
// import { usePreventScreenCapture } from 'expo-screen-capture';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { session, useSession } from '@/features/session';
import { markActive, useAutoLock } from '@/features/session/auto-lock';
import { startAppAnalytics } from '@/lib/analytics';
import { fonts } from '@/theme/fonts';
import { useApplyTheme } from '@/theme/use-theme';

SplashScreen.preventAutoHideAsync();
session.getState().load();
startAppAnalytics();

const LAUNCHED_KEY = 'rahasya-launched';

/** Drawn above every screen: the copy pill and toasts, the theme-switch circle, and the opening animation. */
function Overlays({ firstLaunch }: { firstLaunch: boolean }) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const [splash, setSplash] = useState(true);
  return (
    <>
      <MessageHost accent={stops(color.accentGradient)} topInset={insets.top} bottomInset={insets.bottom} />
      <ThemeSpreadHost />
      {splash && (
        <Splash first={firstLaunch} background={color.background} colors={color.accentGradient} keyhole={<KeyholeMark />} onDone={() => setSplash(false)} />
      )}
    </>
  );
}

/**
 * Wraps every screen: holds the system splash until fonts load and the phone's vault record (if any) has been read,
 * then applies the user's theme everywhere and plays the opening animation over the first screen.
 */
export default function RootLayout() {
  const theme = useApplyTheme();
  // No screenshots, screen recording or recent-apps preview of any screen (Android's FLAG_SECURE).
  // TODO: turned off by the owner while testing on a phone, so problems can be screenshotted. Turn back on (uncomment
  // this and its import) before any release: it is one of the app's privacy protections.
  // usePreventScreenCapture();
  useAutoLock();
  const [fontsReady] = useFonts(fonts);
  const sessionReady = useSession((s) => s.status) !== 'loading';
  // The opening animation plays in full the first time the app runs on this device, shorter afterwards.
  const [firstLaunch, setFirstLaunch] = useState<boolean>();
  useEffect(() => {
    AsyncStorage.getItem(LAUNCHED_KEY)
      .then((seen) => {
        setFirstLaunch(seen === null);
        if (seen === null) return AsyncStorage.setItem(LAUNCHED_KEY, '1');
      })
      .catch(() => setFirstLaunch(false));
  }, []);
  const ready = fontsReady && sessionReady && firstLaunch !== undefined;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider theme={theme}>
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          {/* Every touch on any screen counts as activity for auto-lock; returning false leaves the touch to its target. */}
          <View style={{ flex: 1 }} onStartShouldSetResponderCapture={() => (markActive(), false)}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.color.background } }} />
            <Overlays firstLaunch={firstLaunch} />
          </View>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
