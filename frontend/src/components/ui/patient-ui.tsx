import { Image } from "expo-image";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Animated, {
  cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming,
} from "react-native-reanimated";
import { useReducedMotionPreference } from "@/hooks/use-reduced-motion";
import { Icon, type IconName } from "./icon";
import { Appear } from "./motion";
import {
  actionElevation,
  control,
  elevation,
  font,
  palette,
  radius,
  space,
  statusTones,
  type as typography,
} from "@/constants/theme";

export type { IconName };
export type ScreenVariant = "auth" | "stack" | "tab";
export const getScreenBottomPadding = (
  variant: ScreenVariant,
  bottomInset: number,
) => (variant === "tab" ? space.md : bottomInset + space.md);

export function Screen({
  children,
  scroll = true,
  variant = "stack",
  contentStyle,
  onRefresh,
  refreshing = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  variant?: ScreenVariant;
  contentStyle?: StyleProp<ViewStyle>;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const paddingBottom = getScreenBottomPadding(variant, insets.bottom);
  const frame = variant === "auth" ? styles.authContent : styles.pageContent;
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.content, frame, { paddingBottom }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      showsVerticalScrollIndicator={false}
      alwaysBounceVertical={Boolean(onRefresh)}
      refreshControl={onRefresh ? (
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={palette.primary}
          colors={[palette.primary]}
        />
      ) : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View
      style={[styles.content, frame, styles.fill, { paddingBottom }, contentStyle]}
    >
      {children}
    </View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <Appear style={styles.authHeader} slide>
      <View style={styles.brandMark}>
        <Image accessible={false} source={require("../../../assets/images/monograma-1024.png")} style={styles.brandImage} contentFit="contain" />
      </View>
      <Text accessibilityRole="header" style={styles.authTitle}>{title}</Text>
      <Text style={styles.authSubtitle}>{subtitle}</Text>
    </Appear>
  );
}
export function AppHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
}) {
  return (
    <View style={styles.headerRow}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={10}
          onPress={onBack}
          style={styles.back}
        >
          <Icon
            name="arrow-left"
            size={24}
            color={palette.navy}
          />
        </Pressable>
      ) : null}
      <View style={styles.headerText}>
        <Text accessibilityRole="header" style={styles.pageTitle}>{title}</Text>
        {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}
export function Title({
  children,
  subtitle,
}: {
  children: ReactNode;
  subtitle?: string;
}) {
  return <AppHeader title={String(children)} subtitle={subtitle} />;
}

export function Card({
  children,
  style,
  entryDelay,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  entryDelay?: number;
}) {
  if (entryDelay !== undefined) {
    return <Appear slide style={[styles.card, style]} delay={entryDelay}>{children}</Appear>;
  }
  return <View style={[styles.card, style]}>{children}</View>;
}
export function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: IconName;
  children: ReactNode;
}) {
  return (
    <Card>
      <View style={styles.sectionHeader}>
        {icon ? (
          <View style={styles.smallIcon}>
            <Icon
              name={icon}
              size={19}
              color={palette.primary}
            />
          </View>
        ) : null}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </Card>
  );
}

export function Field({
  label,
  error,
  icon,
  rightIcon,
  onRightPress,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  label: string;
  error?: string;
  icon?: IconName;
  rightIcon?: IconName;
  onRightPress?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputShell, focused && styles.inputFocused, error && styles.inputError]}>
        {icon ? (
          <Icon
            name={icon}
            size={20}
            color={palette.textMuted}
          />
        ) : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error}
          placeholderTextColor={palette.textSoft}
          selectionColor={palette.primary}
          style={styles.input}
          {...props}
          onFocus={event => { setFocused(true); onFocus?.(event); }}
          onBlur={event => { setFocused(false); onBlur?.(event); }}
        />
        {rightIcon && onRightPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              String(rightIcon).includes("off")
                ? "Mostrar contraseña"
                : "Ocultar contraseña"
            }
            hitSlop={8}
            onPress={onRightPress}
            style={styles.inputAction}
          >
            <Icon
              name={rightIcon}
              size={21}
              color={palette.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
export function PasswordField(
  props: Omit<
    ComponentProps<typeof Field>,
    "secureTextEntry" | "rightIcon" | "onRightPress"
  >,
) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      {...props}
      icon="lock-outline"
      secureTextEntry={!visible}
      rightIcon={visible ? "eye-outline" : "eye-off-outline"}
      onRightPress={() => setVisible((value) => !value)}
    />
  );
}

export function Button({
  title,
  onPress,
  loading = false,
  variant = "primary",
  disabled = false,
  icon,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  disabled?: boolean;
  icon?: IconName;
}) {
  const blocked = disabled || loading;
  const reduced = useReducedMotionPreference();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      android_ripple={reduced || blocked ? undefined : { color: variant === "primary" || variant === "danger" ? "#FFFFFF28" : "#087F8222" }}
      style={({ pressed }) => [
        styles.button,
        styles[`button_${variant}`],
        blocked && styles.buttonDisabled,
        pressed && !blocked && styles[`pressed_${variant}`],
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={
            variant === "primary" || variant === "danger"
              ? palette.white
              : palette.primary
          }
        />
      ) : (
        <>
          {icon ? (
            <Icon
              name={icon}
              size={20}
              color={
                variant === "primary" || variant === "danger"
                  ? palette.white
                  : variant === "ghost"
                    ? palette.textMuted
                    : palette.primary
              }
            />
          ) : null}
          <Text
            style={[
              styles.buttonText,
              variant === "secondary" && styles.buttonTextSecondary,
              variant === "ghost" && styles.buttonTextGhost,
              blocked && styles.buttonTextDisabled,
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}
export function TextLink({
  title,
  onPress,
  icon,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={onPress}
      style={styles.textLink}
    >
      {icon ? (
        <Icon name={icon} size={18} color={palette.primary} />
      ) : null}
      <Text style={styles.linkText}>{title}</Text>
    </Pressable>
  );
}

/** Colores de .admin-notice-* en la web. */
const noticeColor = { info: palette.info, error: palette.dangerPressed, success: "#075E65" } as const;
export function Notice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "error" | "success";
}) {
  const icon: IconName =
    tone === "error"
      ? "alert-circle-outline"
      : tone === "success"
        ? "check-circle-outline"
        : "information-outline";
  const content = (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion={tone === "error" ? "assertive" : "polite"}
      style={[styles.notice, styles[`notice_${tone}`]]}
    >
      <Icon
        name={icon}
        size={21}
        color={noticeColor[tone]}
      />
      <Text style={[styles.noticeText, { color: noticeColor[tone] }]}>
        {children}
      </Text>
    </View>
  );
  return tone === "success" ? <Appear>{content}</Appear> : content;
}
export function InfoRow({
  label,
  value,
  icon,
  last = false,
}: {
  label: string;
  value: string | null;
  icon?: IconName;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, !last && styles.rowBorder]}>
      {icon ? (
        <Icon
          name={icon}
          size={21}
          color={palette.navySoft}
        />
      ) : null}
      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>
          {value || "Sin información registrada"}
        </Text>
      </View>
    </View>
  );
}
type AppointmentStatusTone = "info" | "warning" | "danger" | "success";
export const getAppointmentStatusTone = (
  status: string,
): AppointmentStatusTone => {
  switch (status.toLowerCase()) {
    case "pendiente":
      return "warning";
    case "cancelada":
      return "danger";
    case "completada":
      return "success";
    default:
      return "info";
  }
};
export function StatusBadge({ status }: { status: string }) {
  // Mismas etiquetas que .admin-pill-* de la web: programada = ready, etc.
  const tone = {
    info: statusTones.ready,
    warning: statusTones.warning,
    danger: statusTones.cancelled,
    success: statusTones.completed,
  }[getAppointmentStatusTone(status)];
  return (
    <Appear key={status} style={[styles.badge, { backgroundColor: tone.backgroundColor, borderColor: tone.borderColor }]}>
      <View style={[styles.badgeDot, { backgroundColor: tone.color }]} />
      <Text style={[styles.badgeText, { color: tone.color }]}>{status}</Text>
    </Appear>
  );
}
export function CategoryChip({
  title,
  selected,
  onPress,
}: {
  title: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function LoadingState({
  label = "Cargando información…",
}: {
  label?: string;
}) {
  const reduced = useReducedMotionPreference();
  const opacity = useSharedValue(1);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  useEffect(() => {
    opacity.set(reduced ? 1 : withRepeat(withTiming(0.6, { duration: 680 }), 4, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduced]);
  return (
    <View accessibilityLiveRegion="polite" style={styles.loading}>
      <Animated.View style={[styles.skeleton, pulse]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.skeletonIcon} />
        <View style={styles.skeletonLines}>
          <View style={[styles.skeletonLine, styles.skeletonShort]} />
          <View style={styles.skeletonLine} />
          <View style={[styles.skeletonLine, styles.skeletonMedium]} />
        </View>
      </Animated.View>
      <Text style={styles.stateDetail}>{label}</Text>
    </View>
  );
}
export function EmptyState({
  title,
  detail,
  icon = "inbox-outline",
}: {
  title: string;
  detail: string;
  icon?: IconName;
}) {
  return (
    <Appear style={styles.state}>
      <View style={styles.stateIcon}>
        <Icon name={icon} size={30} color={palette.primary} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateDetail}>{detail}</Text>
    </Appear>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.sm,
    alignItems: "center",
  },
  cardTitle: { color: palette.navy, ...typography.section },
  body: { color: palette.textMuted, ...typography.body },
  link: {
    color: palette.primary,
    ...typography.label,
    paddingVertical: space.sm,
  },
  badge: {
    color: statusTones.ready.color,
    backgroundColor: statusTones.ready.backgroundColor,
    borderColor: statusTones.ready.borderColor,
    borderWidth: 1,
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.round,
    ...typography.caption,
  },
});
const styles = StyleSheet.create({
  fill: { flex: 1 },
  safe: { flex: 1, backgroundColor: palette.canvas },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
    flexGrow: 1,
  },
  authContent: { width: "100%", maxWidth: 480, alignSelf: "center" },
  pageContent: { width: "100%", maxWidth: 860, alignSelf: "center" },
  authHeader: {
    alignItems: "center",
    paddingTop: space.sm,
    paddingBottom: space.sm,
    gap: space.xs,
  },
  // Igual que .admin-brand-mark de la web: cuadro petróleo con brillo interior.
  brandMark: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: palette.brandDark,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xs,
    ...actionElevation,
  },
  brandImage: { width: 48, height: 48 },
  authTitle: {
    color: palette.navy,
    textAlign: "center",
    ...typography.display,
  },
  authSubtitle: {
    color: palette.textMuted,
    textAlign: "center",
    maxWidth: 310,
    ...typography.body,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    minHeight: 48,
    gap: space.sm,
    marginBottom: space.xxs,
  },
  back: {
    width: control.touch,
    height: control.touch,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  headerText: { flex: 1, gap: space.xxs },
  pageTitle: { color: palette.navy, ...typography.title },
  pageSubtitle: { color: palette.textMuted, ...typography.body },
  // .admin-surface + .admin-card: superficie blanca, borde suave y radio de panel.
  card: {
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: palette.border,
    padding: space.lg,
    gap: space.md,
    ...elevation,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: space.sm },
  smallIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: { color: palette.navy, ...typography.section },
  field: { gap: space.xs },
  label: { color: palette.navy, ...typography.label },
  // .admin-input: 48 px de alto, borde fuerte, radio 11.
  inputShell: {
    minHeight: control.minHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: radius.input,
    paddingHorizontal: 14,
  },
  input: { flex: 1, color: palette.text, paddingVertical: 11, ...font.regular, fontSize: 16 },
  inputFocused: { borderColor: palette.primary, borderWidth: 2, paddingHorizontal: 13 },
  inputAction: { minWidth: 36, minHeight: control.touch, alignItems: "center", justifyContent: "center", marginRight: -space.xs },
  inputError: { borderColor: palette.danger },
  error: { color: palette.danger, ...typography.caption },
  // .admin-btn: radio 10, texto semibold.
  button: {
    minHeight: control.minHeight,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderWidth: 1,
  },
  button_primary: {
    backgroundColor: palette.primary,
    borderColor: "rgba(12, 99, 100, 0.5)",
    ...actionElevation,
  },
  button_secondary: {
    backgroundColor: palette.surface,
    borderColor: palette.primaryBorder,
  },
  button_danger: {
    backgroundColor: palette.danger,
    borderColor: palette.danger,
  },
  button_ghost: { backgroundColor: "transparent", borderColor: "transparent" },
  buttonDisabled: {
    backgroundColor: palette.disabled,
    borderColor: palette.disabled,
    elevation: 0,
    shadowOpacity: 0,
  },
  pressed_primary: { backgroundColor: palette.primaryPressed, transform: [{ scale: 0.985 }] },
  pressed_secondary: { backgroundColor: "#E2FAFA", borderColor: "#72C5C1" },
  pressed_danger: { backgroundColor: palette.dangerPressed },
  pressed_ghost: { backgroundColor: palette.primarySoft },
  buttonText: { color: palette.white, textAlign: "center", flexShrink: 1, ...typography.control },
  buttonTextSecondary: { color: palette.primary },
  buttonTextGhost: { color: palette.textMuted },
  buttonTextDisabled: { color: palette.disabledText },
  textLink: {
    minHeight: control.touch,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
  },
  linkText: { color: palette.primary, textAlign: "center", flexShrink: 1, minWidth: 0, ...typography.label },
  // .admin-notice: radio 14 y colores por tono.
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  notice_info: { backgroundColor: palette.infoSoft, borderColor: palette.infoBorder },
  notice_error: { backgroundColor: palette.dangerSoft, borderColor: palette.dangerBorder },
  notice_success: { backgroundColor: "#E7F8FB", borderColor: "#C2ECF2" },
  noticeText: { flex: 1, ...typography.body, fontSize: 14, lineHeight: 20 },
  infoRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  infoText: { flex: 1, gap: 2 },
  infoLabel: { color: palette.textSoft, ...typography.caption },
  infoValue: { color: palette.navy, ...typography.body },
  // .admin-pill: píldora con borde, punto de color y texto en negrita.
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.round,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { textTransform: "capitalize", ...typography.caption, letterSpacing: 0.24 },
  chip: {
    minHeight: control.touch,
    paddingHorizontal: space.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.round,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
  },
  chipSelected: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  chipText: { color: palette.textMuted, ...typography.label },
  chipTextSelected: { color: palette.white },
  loading: { gap: space.sm, paddingVertical: space.xs },
  skeleton: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: radius.xl, padding: space.md, flexDirection: "row", alignItems: "center", gap: space.md },
  skeletonIcon: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: "#E2EFEF" },
  skeletonLines: { flex: 1, gap: space.xs },
  skeletonLine: { height: 9, borderRadius: 6, backgroundColor: "#E2EFEF" },
  skeletonShort: { width: "40%" },
  skeletonMedium: { width: "65%" },
  state: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    padding: space.xl,
  },
  stateIcon: {
    width: 58,
    height: 58,
    borderRadius: radius.xl,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xs,
  },
  stateTitle: {
    color: palette.navy,
    textAlign: "center",
    ...typography.section,
  },
  stateDetail: {
    color: palette.textMuted,
    textAlign: "center",
    ...typography.body,
  },
});
