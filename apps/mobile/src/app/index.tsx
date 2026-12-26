import { afyattudeColors } from '@afyattude/ui-tokens';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuthSession } from '../services/app-providers';
import { getPostAuthRoute } from '../services/auth-session';

export default function IndexGateScreen() {
  const { isLoading, isAuthenticated, enrollmentStatus, user, sessionError, refreshSession } =
    useAuthSession();
  const [retryError, setRetryError] = useState<string | null>(null);

  async function retrySessionCheck() {
    setRetryError(null);
    try {
      await refreshSession();
    } catch (error) {
      setRetryError(
        error instanceof Error ? error.message : 'Unable to verify your Afyattude session.',
      );
    }
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={afyattudeColors.primary} />
        <Text style={styles.title}>Afyattude</Text>
        <Text style={styles.subtitle}>Checking your clinical session...</Text>
      </View>
    );
  }

  if (sessionError) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Session check unavailable</Text>
        <Text style={styles.subtitle}>{retryError ?? sessionError}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => void retrySessionCheck()}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <Redirect href={getPostAuthRoute(isAuthenticated, enrollmentStatus, user?.role)} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: afyattudeColors.surface,
    gap: 10,
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: afyattudeColors.primary,
  },
  subtitle: {
    fontSize: 14,
    color: afyattudeColors.inkSecondary,
  },
  retryButton: {
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: afyattudeColors.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  retryText: {
    color: afyattudeColors.card,
    fontSize: 14,
    fontWeight: '700',
  },
});
