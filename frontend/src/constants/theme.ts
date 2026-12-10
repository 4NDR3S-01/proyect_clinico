import { Platform } from "react-native";

/*
 * Sistema de diseño compartido con el frontend web (frontend-web/src/styles/tokens.css).
 * Cada color indica entre comentarios el token --ds-* del que proviene; si cambia
 * la paleta de la web, este archivo debe cambiar con ella.
 */
export const palette = {
  // Marca: verde azulado clínico (--ds-brand-*) y petróleo oscuro (login y menú web).
  navy: "#0C2A2E", // --ds-ink-950: títulos y texto principal
  navySoft: "#4D6968", // --ds-slate-600
  brandDark: "#0F2C2C", // fondo de la portada de login web
  primary: "#087F82", // --ds-brand-600 / --ds-action-primary
  primaryBright: "#0E9A9C", // --ds-brand-500
  primaryPressed: "#05565B", // --ds-brand-800 / --ds-action-primary-hover
  primarySoft: "#ECF7F6", // --ds-brand-50
  primaryBorder: "#B5D5D2", // --ds-border-action
  teal: "#0E9A9C", // --ds-brand-500
  tealSoft: "#D5EFED", // --ds-brand-100
  accent: "#5FD6CF", // --ds-accent-cyan
  // Superficies.
  canvas: "#F1F6F5", // --ds-surface-app
  surface: "#FFFFFF", // --ds-surface-raised
  surfaceMuted: "#F6FAF9", // --ds-surface-sunken
  surfaceTint: "#F0F8F7", // --ds-surface-tint
  border: "#DBE7E6", // --ds-border
  borderStrong: "#C9DBD9", // --ds-border-strong
  // Texto.
  text: "#0C2A2E", // --ds-text-primary
  textMuted: "#4D6968", // --ds-text-secondary
  textSoft: "#5A7473", // --ds-text-meta
  placeholder: "#7F9594", // --ds-text-placeholder
  // Estados (--ds-success-*, --ds-warning-*, --ds-danger-*, --ds-info-*).
  success: "#176239",
  successSoft: "#EDF9F0",
  successBorder: "#BDE2CA",
  warning: "#8D651F",
  warningSoft: "#FFF8EB",
  warningBorder: "#F3DCAE",
  danger: "#C10007",
  dangerPressed: "#9F0712",
  dangerSoft: "#FEF2F2",
  dangerBorder: "#FFC9C9",
  info: "#155253", // .admin-notice-info
  infoSoft: "#DDF9F9",
  infoBorder: "#8AE2E4",
  disabled: "#DBE7E6",
  disabledText: "#4D6968",
  white: "#FFFFFF",
  scrim: "rgba(12, 42, 46, 0.45)",
  // Alias que usan las pantallas.
  muted: "#4D6968",
  softBlue: "#ECF7F6",
  ink: "#0C2A2E",
  softGreen: "#EDF9F0",
} as const;

/** Etiquetas de estado: mismos colores que .admin-pill-* de la web. */
export const statusTones = {
  ready: { color: "#066A6D", backgroundColor: "#ECF7F6", borderColor: "#ABDFDB" },
  pending: { color: "#496D6E", backgroundColor: "#E9F4F4", borderColor: "#D5E8E8" },
  completed: { color: "#176239", backgroundColor: "#EDF9F0", borderColor: "#BDE2CA" },
  cancelled: { color: "#9A3038", backgroundColor: "#FFF1F1", borderColor: "#F1C9CD" },
  warning: { color: "#8D651F", backgroundColor: "#FFF8EB", borderColor: "#F3DCAE" },
} as const;

/**
 * Inter, la misma fuente que la web. Cada grosor es una familia propia: en Android,
 * combinar fontFamily con fontWeight hace que el sistema engrose la letra dos veces,
 * así que los estilos usan estas familias en lugar de fontWeight.
 */
export const fontFamilies = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  heavy: "Inter_800ExtraBold",
} as const;
export const font = {
  regular: { fontFamily: fontFamilies.regular },
  medium: { fontFamily: fontFamilies.medium },
  semibold: { fontFamily: fontFamilies.semibold },
  bold: { fontFamily: fontFamilies.bold },
  heavy: { fontFamily: fontFamilies.heavy },
} as const;

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;
/** --ds-radius-*: sm 8, md 10 (botones), input 11, lg 14, xl 16, panel 20 (tarjetas). */
export const radius = { sm: 8, md: 10, input: 11, lg: 14, xl: 16, panel: 20, round: 999 } as const;
export const type = {
  display: { fontSize: 30, lineHeight: 36, letterSpacing: -0.9, ...font.heavy },
  title: { fontSize: 24, lineHeight: 30, letterSpacing: -0.5, ...font.heavy },
  section: { fontSize: 18, lineHeight: 24, letterSpacing: -0.3, ...font.bold },
  body: { fontSize: 15, lineHeight: 22, ...font.regular },
  label: { fontSize: 14, lineHeight: 19, ...font.semibold },
  caption: { fontSize: 12, lineHeight: 17, ...font.semibold },
  kicker: { fontSize: 12, lineHeight: 16, letterSpacing: 1.8, textTransform: "uppercase" as const, ...font.bold },
  control: { fontSize: 15, lineHeight: 20, ...font.semibold },
} as const;
/** --ds-control-md (44) es el tamaño táctil mínimo; --ds-control-lg (48) el de los campos. */
export const control = { minHeight: 48, icon: 22, touch: 44 } as const;
/** --ds-shadow-surface: sombra amplia y muy suave, con el tono verde de la marca. */
export const elevation =
  Platform.select({
    android: { elevation: 2, shadowColor: "#103E3F" },
    default: {
      shadowColor: "#103E3F",
      shadowOpacity: 0.06,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 10 },
    },
  }) ?? {};
/** --ds-shadow-action: sombra de los botones principales. */
export const actionElevation =
  Platform.select({
    android: { elevation: 4, shadowColor: "#187A7B" },
    default: {
      shadowColor: "#187A7B",
      shadowOpacity: 0.19,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 8 },
    },
  }) ?? {};
