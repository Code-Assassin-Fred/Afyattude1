import type { ActionId, GlucoseUnit } from '@afyattude/shared-types';
import { afyattudeColors } from '@afyattude/ui-tokens';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export function ScreenContainer({
  children,
  scrollable = true,
}: {
  children: ReactNode;
  scrollable?: boolean;
}) {
  return (
    <SafeAreaView style={styles.safeArea}>
      {scrollable ? (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.scrollContent}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({
  children,
  elevated = false,
}: {
  children: ReactNode;
  elevated?: boolean;
}) {
  return (
    <View style={[styles.card, elevated ? styles.cardElevated : styles.cardBase]}>
      {children}
    </View>
  );
}

export function SectionTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export type ToneVariant = 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'muted';

const TONE_MAP: Record<ToneVariant, { bg: string; border: string; fg: string }> = {
  primary: {
    bg: afyattudeColors.primarySoft,
    border: afyattudeColors.primary,
    fg: afyattudeColors.primaryTextOnSoft,
  },
  accent: {
    bg: afyattudeColors.accentSoft,
    border: afyattudeColors.accent,
    fg: afyattudeColors.accent,
  },
  success: {
    bg: afyattudeColors.successSurface,
    border: afyattudeColors.successBorder,
    fg: afyattudeColors.success,
  },
  warning: {
    bg: afyattudeColors.warningSurface,
    border: afyattudeColors.warningBorder,
    fg: afyattudeColors.warning,
  },
  danger: {
    bg: afyattudeColors.dangerSurface,
    border: afyattudeColors.dangerBorder,
    fg: afyattudeColors.danger,
  },
  info: {
    bg: afyattudeColors.infoSurface,
    border: afyattudeColors.infoBorder,
    fg: afyattudeColors.info,
  },
  muted: {
    bg: afyattudeColors.mutedSurface,
    border: afyattudeColors.mutedBorder,
    fg: afyattudeColors.inkSecondary,
  },
};

export function Badge({ label, tone = 'muted' }: { label: string; tone?: ToneVariant }) {
  const palette = TONE_MAP[tone];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function StatusBanner({
  title,
  message,
  tone = 'info',
}: {
  title: string;
  message: string;
  tone?: ToneVariant;
}) {
  const palette = TONE_MAP[tone];
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.bannerTitle, { color: palette.fg }]}>{title}</Text>
      <Text style={styles.bannerMessage}>{message}</Text>
    </View>
  );
}

export function ActionButton({
  actionId: _actionId,
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
}: {
  actionId: ActionId;
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'accent' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
}) {
  const bgMap = {
    primary: afyattudeColors.primary,
    accent: afyattudeColors.accent,
    secondary: afyattudeColors.surfaceSubtle,
    danger: afyattudeColors.danger,
  };
  const fgMap = {
    primary: afyattudeColors.onPrimary,
    accent: afyattudeColors.onAccent,
    secondary: afyattudeColors.inkPrimary,
    danger: afyattudeColors.onDanger,
  };
  const borderMap = {
    primary: afyattudeColors.primary,
    accent: afyattudeColors.accent,
    secondary: afyattudeColors.borderStrong,
    danger: afyattudeColors.danger,
  };

  const bg = disabled ? afyattudeColors.mutedSurface : bgMap[variant];
  const fg = disabled ? afyattudeColors.inkMuted : fgMap[variant];
  const border = disabled ? afyattudeColors.mutedBorder : borderMap[variant];

  return (
    <TouchableOpacity
      style={[styles.button, { backgroundColor: bg, borderColor: border }]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      testID={_actionId}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={`Action: ${_actionId}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

export function NavButton({
  label,
  onPress,
  variant = 'secondary',
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
}) {
  const isPrimary = variant === 'primary';
  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: isPrimary ? afyattudeColors.primary : afyattudeColors.surfaceSubtle,
          borderColor: isPrimary ? afyattudeColors.primary : afyattudeColors.borderStrong,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text
        style={[
          styles.buttonText,
          { color: isPrimary ? afyattudeColors.onPrimary : afyattudeColors.inkPrimary },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  secureTextEntry = false,
  multiline = false,
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChangeText: (val: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'decimal-pad' | 'phone-pad';
  secureTextEntry?: boolean;
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.input, multiline ? styles.inputMultiline : undefined]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={afyattudeColors.inkMuted}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        numberOfLines={multiline ? 3 : 1}
        autoCapitalize={autoCapitalize}
      />
    </View>
  );
}

export function UnitToggle({
  unit,
  onChange,
}: {
  unit: GlucoseUnit;
  onChange: (next: GlucoseUnit) => void;
}) {
  return (
    <View style={styles.unitToggleRow}>
      <Text style={styles.unitToggleLabel}>Lab Units</Text>
      <View style={styles.unitPillGroup}>
        <TouchableOpacity
          style={[
            styles.unitPill,
            unit === 'mmol_l' ? styles.unitPillActive : styles.unitPillInactive,
          ]}
          onPress={() => onChange('mmol_l')}
        >
          <Text
            style={[
              styles.unitPillText,
              unit === 'mmol_l' ? styles.unitPillTextActive : styles.unitPillTextInactive,
            ]}
          >
            mmol/L
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.unitPill,
            unit === 'mg_dl' ? styles.unitPillActive : styles.unitPillInactive,
          ]}
          onPress={() => onChange('mg_dl')}
        >
          <Text
            style={[
              styles.unitPillText,
              unit === 'mg_dl' ? styles.unitPillTextActive : styles.unitPillTextInactive,
            ]}
          >
            mg/dL
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function OfflineSyncPill({
  isOnline,
  pendingCount,
  isSyncing,
  onPressSync,
}: {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  onPressSync: () => void;
}) {
  const tone: ToneVariant = !isOnline
    ? 'warning'
    : pendingCount > 0
      ? 'info'
      : 'success';
  const palette = TONE_MAP[tone];
  const label = !isOnline
    ? `Offline • ${pendingCount} queued`
    : isSyncing
      ? `Syncing ${pendingCount} item(s)...`
      : pendingCount > 0
        ? `Online • Tap to sync (${pendingCount})`
        : 'Synced • Online';

  return (
    <TouchableOpacity
      style={[
        styles.syncPill,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
      onPress={onPressSync}
      disabled={isSyncing}
      accessibilityRole="button"
      accessibilityLabel="Offline sync status"
    >
      <Text style={[styles.syncPillText, { color: palette.fg }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: afyattudeColors.surface,
  },
  scrollView: {
    flex: 1,
    backgroundColor: afyattudeColors.surface,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  cardBase: {
    backgroundColor: afyattudeColors.card,
    borderColor: afyattudeColors.cardBorder,
  },
  cardElevated: {
    backgroundColor: afyattudeColors.cardElevated,
    borderColor: afyattudeColors.borderStrong,
  },
  sectionHeader: {
    gap: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: afyattudeColors.inkPrimary,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: afyattudeColors.inkSecondary,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  bannerMessage: {
    fontSize: 13,
    color: afyattudeColors.inkPrimary,
    lineHeight: 18,
  },
  button: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: afyattudeColors.inkSecondary,
  },
  input: {
    backgroundColor: afyattudeColors.surfaceSubtle,
    borderColor: afyattudeColors.borderStrong,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: afyattudeColors.inkPrimary,
  },
  inputMultiline: {
    minHeight: 82,
    textAlignVertical: 'top',
  },
  unitToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: afyattudeColors.surfaceSubtle,
    borderColor: afyattudeColors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  unitToggleLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: afyattudeColors.inkPrimary,
  },
  unitPillGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  unitPill: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  unitPillActive: {
    backgroundColor: afyattudeColors.primary,
    borderColor: afyattudeColors.primary,
  },
  unitPillInactive: {
    backgroundColor: afyattudeColors.card,
    borderColor: afyattudeColors.borderStrong,
  },
  unitPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  unitPillTextActive: {
    color: afyattudeColors.onPrimary,
  },
  unitPillTextInactive: {
    color: afyattudeColors.inkSecondary,
  },
  syncPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  syncPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
