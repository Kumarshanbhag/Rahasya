import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = { visible?: boolean; title: string; onClose: () => void; children: ReactNode };

/**
 * A choice or question over the current page. The whole window dims and a tap outside closes it. Phones get a sheet
 * rising from the bottom edge; wider windows get a centred card, because a bottom sheet in a wide window floats
 * oddly over whatever pane is underneath. The sheet rises above the keyboard when a field in it is being typed in.
 */
export function Sheet({ visible = true, title, onClose, children }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <View className="flex-1 justify-end bg-black/70 md:items-center md:justify-center md:p-6">
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} className="absolute inset-0" />
          <View className="max-h-[85%] w-full max-w-[468px] gap-4 self-center rounded-t-sheet border border-surface-edge bg-background px-5 pb-8 pt-5 md:rounded-sheet md:pb-6">
            <Text accessibilityRole="header" className="font-heading text-title text-foreground">
              {title}
            </Text>
            {children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
