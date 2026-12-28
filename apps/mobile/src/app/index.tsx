import { afyattudeColors } from '@afyattude/ui-tokens';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuthSession } from '../services/app-providers';
import { getPostAuthRoute } from '../services/auth-session';

export default function IndexGateScreen() {
  const router = useRouter();
  const { isLoading, isAuthenticated, enrollmentStatus, user, sessionError, refreshSession, logout } =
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

  async function switchToSignIn() {
    try {
      await logout();
    } catch {
      // Proceed to login even if local sign-out had nothing to revoke.
    }
    router.replace('/(auth)/login');
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={afyattudeColors.primary} />
        <Text style={styles.title}>Afyattude</Text>
        <Text style={styles.subtitle}>Checking your session...</Text>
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
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => void switchToSignIn()}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>Sign in</Text>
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
  secondaryButton: {
    marginTop: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: afyattudeColors.border,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  secondaryText: {
    color: afyattudeColors.inkPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
});
