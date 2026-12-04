import type { ConfigContext, ExpoConfig } from 'expo/config';

/** app.json, plus the Android rules that keep the vault on this phone. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    allowBackup: false,
    // The internet permission stays: anonymous usage analytics is the app's only use of the network
    // (@rahasya/analytics; a lint rule and a test keep every other file off it).
  },
  plugins: [
    ...(config.plugins ?? []).filter((p) => p !== 'expo-secure-store'),
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['expo-local-authentication', { faceIDPermission: false }],
    './plugins/with-no-device-transfer',
  ],
});
