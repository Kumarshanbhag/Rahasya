import type { ConfigContext, ExpoConfig } from 'expo/config';

// Release builds (EAS "preview" and "production") set RAHASYA_RELEASE=1. Development builds keep the internet
// permission, because they load the app's code from Metro on the computer over Wi-Fi.
const release = process.env.RAHASYA_RELEASE === '1';

/** app.json, plus the Android rules that make Rahasya an offline app. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    allowBackup: false,
    // The app never goes online, so a release build can't: Android refuses any network access without this.
    blockedPermissions: release ? ['android.permission.INTERNET'] : [],
  },
  plugins: [
    ...(config.plugins ?? []).filter((p) => p !== 'expo-secure-store'),
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['expo-local-authentication', { faceIDPermission: false }],
    './plugins/with-no-device-transfer',
  ],
});
