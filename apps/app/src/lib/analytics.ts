import { startAnalytics } from '@rahasya/analytics';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as LocalAuthentication from 'expo-local-authentication';
import { getCalendars, getLocales } from 'expo-localization';
import { Dimensions, PixelRatio } from 'react-native';
import { vaultSizeRange } from '@/features/vault';
import { useThemeChoice } from '@/theme/theme-choice';
import { hasStrongBox } from './device-guard';

const GB = 1024 ** 3;
/** The phone's memory as a range, as phones report a little less than the size on the box. */
export const memoryRange = (bytes: number | null) =>
  bytes === null
    ? null
    : bytes <= 2 * GB
      ? '2 GB or less'
      : bytes <= 4 * GB
        ? '2-4 GB'
        : bytes <= 6 * GB
          ? '4-6 GB'
          : bytes <= 8 * GB
            ? '6-8 GB'
            : bytes <= 12 * GB
              ? '8-12 GB'
              : 'over 12 GB';

/**
 * Starts the anonymous usage analytics at launch, with what every event says about the phone and the app. Location
 * is left to Mixpanel, which works out the city from the connection; the app never asks for location.
 */
export async function startAppAnalytics() {
  try {
    const kinds = await LocalAuthentication.supportedAuthenticationTypesAsync().catch((): LocalAuthentication.AuthenticationType[] => []);
    const screen = Dimensions.get('screen');
    const locale = getLocales()[0];
    startAnalytics({
      token: process.env.EXPO_PUBLIC_MIXPANEL_TOKEN,
      serverURL: process.env.EXPO_PUBLIC_MIXPANEL_SERVER_URL,
      device: {
        android_version: Device.osVersion,
        api_level: Device.platformApiLevel,
        maker: Device.manufacturer,
        model: Device.modelName,
        device_type: (Device.DeviceType[Device.deviceType ?? Device.DeviceType.UNKNOWN] ?? 'UNKNOWN').toLowerCase(),
        emulator: !Device.isDevice,
        memory_range: memoryRange(Device.totalMemory),
        screen_size: `${Math.round(screen.width)}x${Math.round(screen.height)} dp`,
        text_scale: Math.round(PixelRatio.getFontScale() * 100) / 100,
        fingerprint_hardware: kinds.includes(LocalAuthentication.AuthenticationType.FINGERPRINT),
        strongbox: hasStrongBox(),
        app_version: Application.nativeApplicationVersion,
        build_number: Application.nativeBuildVersion,
        build: __DEV__ ? 'dev' : 'production',
        timezone: getCalendars()[0]?.timeZone ?? null,
        language: locale?.languageCode ?? null,
        region: locale?.regionCode ?? null,
      },
      atCallTime: () => {
        const { mode, nightTheme } = useThemeChoice.getState();
        return { theme: nightTheme, mode, vault_size: vaultSizeRange() };
      },
    });
  } catch {
    // Analytics never gets in the way of the app.
  }
}
