import { createContext, type ReactNode, useContext } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { decorative } from '../decorative';
import { useSvgIds } from '../svg-id';
import { useTheme } from '../theme';

/** Where each aurora light sits, as fractions of the screen. */
const LIGHTS = [
  { cx: '5%', cy: '8%', r: '55%' },
  { cx: '100%', cy: '45%', r: '50%' },
  { cx: '10%', cy: '95%', r: '45%' },
];

/** Soft coloured lights behind the content, as in every theme's background. */
export function Aurora() {
  const { color, dark } = useTheme();
  const id = useSvgIds();
  return (
    // A browser doesn't stretch an <svg> to its absolute box (it falls back to 300 × 150), so the size is explicit.
    <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]} {...decorative}>
      <Defs>
        {color.aurora.map((c, i) => (
          <RadialGradient key={c} id={id(`aurora-${i}`)}>
            <Stop offset="0" stopColor={c} stopOpacity={dark ? 0.55 : 0.65} />
            <Stop offset="1" stopColor={c} stopOpacity={0} />
          </RadialGradient>
        ))}
      </Defs>
      {color.aurora.map((c, i) => (
        <Circle key={c} {...LIGHTS[i % LIGHTS.length]} fill={`url(#${id(`aurora-${i}`)})`} />
      ))}
    </Svg>
  );
}

/**
 * How a page sits on the screen. Every layout has phone side margins of 20 px (24 px on larger screens) and a
 * centred column, so nothing stretches across a tablet or desktop.
 * - centred: sign-in style pages (welcome, create account, unlock). A 420 px column; on screens 768 px and wider
 *   it sits as one group in the middle of the page, instead of a header at the top and buttons at the bottom.
 * - top: content read from the top down (an entry, a form for one). A 420 px column starting at the top.
 * - list: the vault list. A 640 px column at the top that scrolls its own list; every other layout scrolls the
 *   whole page when it doesn't fit (a short window, or once the keyboard opens).
 */
type Layout = 'centred' | 'top' | 'list';

const COLUMN: Record<Layout, string> = {
  centred: 'max-w-[468px] md:flex-none md:my-auto md:gap-10',
  top: 'max-w-[468px]',
  list: 'max-w-[688px]',
};

type Props = {
  children: ReactNode;
  layout?: Layout;
};

const InPane = createContext(false);

/** Marks a screen as one pane of the desktop layout: the window around it already draws the background. */
export function Pane({ children }: { children: ReactNode }) {
  return <InPane.Provider value>{children}</InPane.Provider>;
}

/** A full page: themed background, aurora lights and safe-area padding. Inside a desktop pane, just its column. */
export function Screen({ children, layout = 'centred' }: Props) {
  const insets = useSafeAreaInsets();
  const inPane = useContext(InPane);
  if (inPane) {
    return (
      <ScrollView className="flex-1" contentContainerClassName="grow px-8 py-6" keyboardShouldPersistTaps="handled">
        <View className={`w-full flex-1 self-center ${COLUMN[layout]}`}>{children}</View>
      </ScrollView>
    );
  }
  const body = (
    <View className={`w-full flex-1 self-center px-5 md:px-6 ${COLUMN[layout]}`} style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
      {children}
    </View>
  );
  return (
    <View className="flex-1 bg-background">
      <Aurora />
      {layout === 'list' ? (
        body
      ) : (
        <ScrollView contentContainerClassName="grow" keyboardShouldPersistTaps="handled">
          {body}
        </ScrollView>
      )}
    </View>
  );
}
