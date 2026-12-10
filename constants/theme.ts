import { TextStyle, ViewStyle } from 'react-native';

/** Spacing scale (4-point grid). */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/** Corner radii. */
export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/**
 * Font families, registered under app-level names in app/_layout.tsx,
 * so the typeface can be changed in one place.
 */
export const font = {
  regular: 'App-Regular',
  medium: 'App-Medium',
  semibold: 'App-SemiBold',
  bold: 'App-Bold',
  extrabold: 'App-ExtraBold',
} as const;

/** Type scale. Combine with a colour from useColors(). */
export const type = {
  display: { fontFamily: font.extrabold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  h1: { fontFamily: font.extrabold, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  h2: { fontFamily: font.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  h3: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: font.medium, fontSize: 15, lineHeight: 21 },
  bodyBold: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  smallBold: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: font.bold, fontSize: 11, lineHeight: 14, letterSpacing: 0.4, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

/** Soft elevation. `color` comes from colors.shadow. */
export function shadow(color: string, level: 1 | 2 | 3 = 1): ViewStyle {
  const map = {
    1: `0px 1px 3px ${color}, 0px 2px 8px ${color}`,
    2: `0px 4px 12px ${color}, 0px 1px 3px ${color}`,
    3: `0px 12px 32px ${color}, 0px 2px 6px ${color}`,
  } as const;
  return { boxShadow: map[level], elevation: level * 2 } as ViewStyle;
}
