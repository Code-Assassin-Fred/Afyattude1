/**
 * Afyattude Design System Tokens
 *
 * STRICT INVARIANT: Every background, surface, card, and semantic status token
 * MUST be a 100% solid opaque hex color. Partially transparent backgrounds,
 * blur filters, and translucent color channels are strictly forbidden.
 */

export const afyattudeColors = {
  // Crisp rough-white & stone-white solid surfaces (no warm reddish/cream tint)
  surface: '#F4F5F4',
  surfaceSubtle: '#EAECEB',
  surfaceMuted: '#DFE2E0',

  // Crisp solid card surfaces
  card: '#FFFFFF',
  cardElevated: '#F9FAFA',
  cardBorder: '#D2D6D4',
  border: '#D2D6D4',
  borderStrong: '#B5BBB8',

  // Brand Forest Green
  primary: '#144D36',
  primaryHover: '#0E3928',
  primaryActive: '#0A2B1E',
  primarySoft: '#E3EFEA',
  primaryTextOnSoft: '#0E3928',
  onPrimary: '#FFFFFF',

  // Solid Blue Accent (replaces reddish terracotta)
  accent: '#18538A',
  accentHover: '#123F69',
  accentSoft: '#E4EFF9',
  onAccent: '#FFFFFF',

  // Solid Typography Ink
  inkPrimary: '#17211C',
  inkSecondary: '#47544D',
  inkMuted: '#68756E',
  inkInverse: '#FFFFFF',

  // Solid Semantic Status & Clinical Risk Band Tokens
  success: '#176B3E',
  successSurface: '#E3F3EA',
  successBorder: '#9FD3B6',
  onSuccess: '#FFFFFF',

  warning: '#A65107',
  warningSurface: '#FDF0DB',
  warningBorder: '#F2C57C',
  onWarning: '#FFFFFF',

  danger: '#B3261E',
  dangerSurface: '#FCE8E6',
  dangerBorder: '#F2B2AD',
  onDanger: '#FFFFFF',

  info: '#18538A',
  infoSurface: '#E4EFF9',
  infoBorder: '#A9CAE9',
  onInfo: '#FFFFFF',

  muted: '#5E6B64',
  mutedSurface: '#E6E8E7',
  mutedBorder: '#C8CDCA',
  onMuted: '#FFFFFF',
} as const;

export const afyattudeTypography = {
  fontFamily: {
    sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
    display: ['Fraunces', 'Georgia', 'serif'],
    mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
  },
  fontSize: {
    xs: ['0.75rem', { lineHeight: '1.125rem' }],
    sm: ['0.875rem', { lineHeight: '1.25rem' }],
    base: ['1rem', { lineHeight: '1.5rem' }],
    lg: ['1.125rem', { lineHeight: '1.75rem' }],
    xl: ['1.25rem', { lineHeight: '1.75rem' }],
    '2xl': ['1.5rem', { lineHeight: '2rem' }],
    '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
    '4xl': ['2.25rem', { lineHeight: '2.625rem' }],
  },
  fontWeight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

export const afyattudeSpacing = {
  0: '0px',
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  12: '48px',
  16: '64px',
} as const;

export const afyattudeRadius = {
  none: '0px',
  sm: '2px',
  md: '3px',
  lg: '4px',
  xl: '4px',
  full: '4px',
} as const;

export const afyattudeTailwindPreset = {
  theme: {
    extend: {
      colors: {
        surface: afyattudeColors.surface,
        'surface-subtle': afyattudeColors.surfaceSubtle,
        'surface-muted': afyattudeColors.surfaceMuted,
        card: afyattudeColors.card,
        'card-elevated': afyattudeColors.cardElevated,
        border: afyattudeColors.border,
        'border-strong': afyattudeColors.borderStrong,
        primary: {
          DEFAULT: afyattudeColors.primary,
          hover: afyattudeColors.primaryHover,
          active: afyattudeColors.primaryActive,
          soft: afyattudeColors.primarySoft,
          foreground: afyattudeColors.onPrimary,
        },
        accent: {
          DEFAULT: afyattudeColors.accent,
          hover: afyattudeColors.accentHover,
          soft: afyattudeColors.accentSoft,
          foreground: afyattudeColors.onAccent,
        },
        ink: {
          primary: afyattudeColors.inkPrimary,
          secondary: afyattudeColors.inkSecondary,
          muted: afyattudeColors.inkMuted,
          inverse: afyattudeColors.inkInverse,
        },
        success: {
          DEFAULT: afyattudeColors.success,
          surface: afyattudeColors.successSurface,
          border: afyattudeColors.successBorder,
          foreground: afyattudeColors.onSuccess,
        },
        warning: {
          DEFAULT: afyattudeColors.warning,
          surface: afyattudeColors.warningSurface,
          border: afyattudeColors.warningBorder,
          foreground: afyattudeColors.onWarning,
        },
        danger: {
          DEFAULT: afyattudeColors.danger,
          surface: afyattudeColors.dangerSurface,
          border: afyattudeColors.dangerBorder,
          foreground: afyattudeColors.onDanger,
        },
        info: {
          DEFAULT: afyattudeColors.info,
          surface: afyattudeColors.infoSurface,
          border: afyattudeColors.infoBorder,
          foreground: afyattudeColors.onInfo,
        },
        muted: {
          DEFAULT: afyattudeColors.muted,
          surface: afyattudeColors.mutedSurface,
          border: afyattudeColors.mutedBorder,
          foreground: afyattudeColors.onMuted,
        },
      },
      fontFamily: afyattudeTypography.fontFamily,
      borderRadius: afyattudeRadius,
    },
  },
} as const;

export type AfyattudeColorToken = keyof typeof afyattudeColors;
