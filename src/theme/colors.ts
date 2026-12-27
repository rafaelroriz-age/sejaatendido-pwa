const Colors = {
  primary:      '#FF3366',
  primaryDark:  '#D50032',
  primaryLight: '#FF6B8A',
  accent:       '#FFE4EA',
  accentSoft:   '#FFF0F3',

  bg:           '#F7F8FC',
  card:         '#FFFFFF',
  inputBg:      '#F2F3F7',

  textPrimary:   '#1A1A2E',
  textSecondary: '#676E7B',
  textMuted:     '#676E7B',
  textOnPrimary: '#FFFFFF',

  border:       '#E8ECF0',
  borderLight:  '#F0F1F5',

  success:      '#15803D',
  successLight: '#E8F5E9',
  successText:  '#157D3C', // texto sobre successLight (success segue como fundo/ícone)
  warning:      '#B45309',
  warningLight: '#FFF3E0',
  error:        '#D32F2F',
  errorLight:   '#FDECEA',
  errorText:    '#CB2D2D', // texto sobre errorLight (error segue como fundo/borda/ícone)
  info:         '#0369A1',
  infoLight:    '#E3F2FD',

  doctor:       '#00897B',
  doctorLight:  '#E0F2F1',
  doctorGradientEnd: '#26A69A', // fim do gradiente do header do médico
  admin:        '#7C4DFF',
  adminLight:   '#EDE7F6',

  shadow:       '#000',
  overlay:      'rgba(0,0,0,0.05)',
  overlayDark:  'rgba(0,0,0,0.45)',

  gradientStart: '#FF3366',
  gradientEnd:   '#FF6B8A',
} as const;

/** Gradientes reutilizáveis (mesmos valores antes duplicados inline nas telas). */
export const Gradients = {
  doctorHeader: 'linear-gradient(135deg, #00897B, #26A69A)', // Colors.doctor -> Colors.doctorGradientEnd
} as const;

/** Sombras reutilizáveis (valores idênticos aos inline anteriores em Login/ForgotPassword). */
export const Shadows = {
  primaryGlow: '0 6px 12px rgba(255, 51, 102, 0.35)', // sombra do botão primário (Colors.primary)
} as const;

export const Font = {
  xs:  12,
  sm:  14,
  md:  16,
  lg:  20,
  xl:  28,
  xxl: 34,
} as const;

export const Space = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  24,
  xxl: 32,
  xxxl: 48,
} as const;

export const Radius = {
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  full: 999,
} as const;

export default Colors;
