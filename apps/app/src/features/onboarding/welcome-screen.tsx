import { Button, GlassOrb, Screen } from '@rahasya/ui';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

/** The first screen on a phone with no vault: what Rahasya is, and the two ways to start. */
export function WelcomeScreen() {
  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-4">
        <GlassOrb />
        <Text accessibilityRole="header" className="font-heading text-display text-foreground">
          Rahasya
        </Text>
        <Text className="text-center font-body text-body text-muted">Your secrets, safely yours. Kept only on this phone, encrypted.</Text>
      </View>
      <View className="gap-3">
        <Button title="Set up new vault" onPress={() => router.push('/setup')} />
        <Button title="Restore from backup" variant="secondary" onPress={() => router.push('/restore')} />
      </View>
    </Screen>
  );
}
