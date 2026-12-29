import { afyattudeColors } from '@afyattude/ui-tokens';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { useAuthSession } from '../services/app-providers';
import { getPostAuthRoute } from '../services/auth-session';

export default function IndexGateScreen() {
  const router = useRouter();
  const { isLoading, isAuthenticated, enrollmentStatus, user, sessionError, refreshSession, logout } =
    useAuthSession();
  const [introDone, setIntroDone] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), 4500);
    return () => clearTimeout(timer);
  }, []);

  async function retrySessionCheck() {
    setRetryError(null);
    setRetrying(true);
    try {
      await refreshSession();
    } catch (error) {
      setRetryError(
        error instanceof Error ? error.message : 'Unable to verify your Afyattude session.',
      );
    } finally {
      setRetrying(false);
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

  if (isLoading || !introDone || retrying) {
    return (
      <View style={styles.container}>
        <AnimatedLogo
          subtitle={retrying ? 'Reconnecting to Afyattude...' : 'Your Path to Better Health'}
        />
      </View>
    );
  }

  if (sessionError) {
    return (
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={retrying}
            onRefresh={() => void retrySessionCheck()}
            tintColor={afyattudeColors.primary}
            colors={[afyattudeColors.primary]}
          />
        }
      >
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
      </ScrollView>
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
    fontSize: 20,
    fontWeight: '700',
    color: afyattudeColors.primary,
  },
  subtitle: {
    fontSize: 14,
    color: afyattudeColors.inkSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 8,
    borderRadius: 4,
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
    borderRadius: 4,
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
