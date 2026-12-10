/**
 * FoodRush colour palette.
 *
 * Light is the main look: white screens, soft grey surfaces, and a deep
 * FoodRush orange that keeps white text readable. Dark mirrors it.
 * Screens should use these keys instead of hex strings.
 */
export const Colors = {
  light: {
    primary: '#F4511E',
    primaryPressed: '#D9410F',
    primaryLight: '#FFF1EA',
    onPrimary: '#FFFFFF',
    secondary: '#16161A',
    accent: '#FFB300', // stars
    background: '#FFFFFF',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    surfaceAlt: '#F4F4F6', // search fields, chips, image placeholders
    border: '#ECECEF',
    muted: '#8A8A94',
    mutedForeground: '#5E5E66',
    foreground: '#16161A',
    success: '#16A34A',
    successLight: '#E8F7EE',
    error: '#E5383B',
    errorLight: '#FDECEC',
    warning: '#F59E0B',
    info: '#6D28D9',
    overlay: 'rgba(10,10,12,0.45)',
    scrim: 'rgba(0,0,0,0.35)', // on top of photos
    shadow: 'rgba(16,16,24,0.08)',
    tabBar: '#FFFFFF',
    tabBarActive: '#F4511E',
    tabBarInactive: '#9A9AA3',
    webFrame: '#F1F1F3',
    radius: 16,
    radiusSmall: 10,
    radiusLarge: 24,
  },
  dark: {
    primary: '#FF6A33',
    primaryPressed: '#F4511E',
    primaryLight: '#2E1A12',
    onPrimary: '#FFFFFF',
    secondary: '#F5F5F7',
    accent: '#FFC043',
    background: '#0B0B0D',
    surface: '#17171A',
    card: '#17171A',
    surfaceAlt: '#222226',
    border: '#2A2A2F',
    muted: '#71717A',
    mutedForeground: '#A1A1AA',
    foreground: '#F5F5F7',
    success: '#22C55E',
    successLight: '#11281A',
    error: '#FF5A5F',
    errorLight: '#2E1415',
    warning: '#FBBF24',
    info: '#A78BFA',
    overlay: 'rgba(0,0,0,0.65)',
    scrim: 'rgba(0,0,0,0.45)',
    shadow: 'rgba(0,0,0,0.5)',
    tabBar: '#111114',
    tabBarActive: '#FF6A33',
    tabBarInactive: '#6B6B74',
    webFrame: '#050506',
    radius: 16,
    radiusSmall: 10,
    radiusLarge: 24,
  },
};

export type ColorScheme = typeof Colors.light;
