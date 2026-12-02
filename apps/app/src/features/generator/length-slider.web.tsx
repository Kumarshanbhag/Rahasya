import { GENERATOR } from '@rahasya/config';
import { useTheme } from '@rahasya/ui';

/** On the web, the browser's own range input: arrow keys and screen readers work with it out of the box. */
export function LengthSlider({ value, onChange }: { value: number; onChange: (length: number) => void }) {
  const { color } = useTheme();
  return (
    <input
      type="range"
      aria-label="Length"
      min={GENERATOR.minLength}
      max={GENERATOR.maxLength}
      step={1}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ width: '100%', height: 40, accentColor: color.accent, cursor: 'pointer' }}
    />
  );
}
