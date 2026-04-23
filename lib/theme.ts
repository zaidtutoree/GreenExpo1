export const colors = {
  // Brand - Vibrant & Digital
  primary: '#00D47E',
  primaryDark: '#00A862',
  primarySoft: '#E8FDF5',

  // Monochrome - Stark & Clean
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F7F7',
  white: '#FFFFFF',
  black: '#111111',

  // Text - High Contrast
  text: '#111111',
  textSecondary: '#666666',
  textTeritary: '#999999',
  textMuted: '#999999', // Backward compatibility
  textInverse: '#FFFFFF',

  // Status
  error: '#FF3B30',
  errorBackground: '#FFF2F2',
  success: '#34C759',
  warning: '#FFCC00',

  // UI Elements
  border: '#F0F0F0',
  borderDark: '#E5E5E5',
  borderLight: '#F7F7F7',
  icon: '#111111',

  // Grays for backward compatibility
  gray: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },

  transparent: 'transparent',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  '2xl': 32, // Compatibility
  '3xl': 40,
  '4xl': 64,
};

export const fontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  md: 17,
  lg: 20,
  xl: 24,
  '2xl': 34,
  '3xl': 40,
  '4xl': 60,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  full: 9999,
};

export const shadows = {
  none: {
    shadowColor: 'transparent',
    elevation: 0,
  },
  soft: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  float: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  // Backward compatibility
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
};
