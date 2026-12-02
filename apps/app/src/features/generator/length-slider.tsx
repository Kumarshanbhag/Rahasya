import { GENERATOR } from '@rahasya/config';
import { useTheme } from '@rahasya/ui';
import Slider from '@react-native-community/slider';

/** The password length, dragged between the shortest and longest the generator allows. */
export function LengthSlider({ value, onChange }: { value: number; onChange: (length: number) => void }) {
  const { color } = useTheme();
  return (
    <Slider
      accessibilityLabel="Length"
      minimumValue={GENERATOR.minLength}
      maximumValue={GENERATOR.maxLength}
      step={1}
      value={value}
      onValueChange={onChange}
      minimumTrackTintColor={color.accent}
      maximumTrackTintColor={color.soft}
      thumbTintColor={color.accent}
    />
  );
}
