import { Icon, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Back button and page title, shared by the settings pages. */
export function PageHeader({ title }: { title: string }) {
  const { color } = useTheme();
  return (
    <View className="flex-row items-center gap-3">
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} className="size-11 items-center justify-center rounded-full bg-soft">
        <Icon name="back" color={color.accent} />
      </Pressable>
      <Text accessibilityRole="header" className="flex-1 font-heading text-page text-foreground">
        {title}
      </Text>
    </View>
  );
}
