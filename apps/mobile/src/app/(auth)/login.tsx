import { afyattudeColors } from '@afyattude/ui-tokens';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  Card,
  NavButton,
  ScreenContainer,
  SectionTitle,
  StatusBanner,
  TextField,
} from '../../components/ThemeComponents';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { useAuthSession } from '../../services/app-providers';
import { firebaseAuthErrorMessage } from '../../services/firebase';
import { authSessionService, getPostAuthRoute } from '../../services/auth-session';

export default function LoginScreen() {
  const router = useRouter();
  const { login, loginWithGoogleIdToken } = useAuthSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const next = await login(email.trim(), password);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setErrorMsg(firebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async (idToken: string) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const next = await loginWithGoogleIdToken(idToken);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setErrorMsg(firebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await authSessionService.requestPasswordReset(email.trim());
      setInfoMsg('Password reset link sent. Check your email and follow the Firebase reset instructions.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.brandHeader}>
        <Text style={styles.brandName}>Afyattude</Text>
        <Text style={styles.brandTagline}>
          Metabolic Wellness & Clinician-Guided Remission
        </Text>
      </View>

      {errorMsg ? <StatusBanner title="Sign-in notice" message={errorMsg} tone="danger" /> : null}
      {infoMsg ? <StatusBanner title="Recovery update" message={infoMsg} tone="info" /> : null}

      {!resetMode ? (
        <Card>
          <SectionTitle
            title="Member sign in"
            subtitle="Sign in with Google or your email and password"
          />
          <GoogleAuthButton
            actionId="auth.login"
            label="Continue with Google"
            loading={loading}
            onIdToken={handleGoogleSignIn}
          />
          <TextField
            label="Email address"
            value={email}
            onChangeText={setEmail}
            placeholder="amina@example.co.ke"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Enter password"
            secureTextEntry
            autoCapitalize="none"
          />
          <ActionButton
            actionId="auth.login"
            label="Sign in"
            onPress={handleLogin}
            loading={loading}
          />
          <NavButton
            label="Forgot password?"
            onPress={() => setResetMode(true)}
            variant="secondary"
          />
        </Card>
      ) : (
        <Card>
          <SectionTitle
            title="Password recovery"
            subtitle="Send a secure password reset link to your email"
          />
          <TextField
            label="Email address"
            value={email}
            onChangeText={setEmail}
            placeholder="amina@example.co.ke"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <ActionButton
            actionId="auth.request_password_reset"
            label="Send password reset link"
            onPress={handleRequestReset}
            variant="accent"
            loading={loading}
          />
          <NavButton
            label="Back to sign in"
            onPress={() => setResetMode(false)}
            variant="secondary"
          />
        </Card>
      )}

      <Card>
        <SectionTitle
          title="New to Afyattude?"
          subtitle="Register your account, record Kenya DPA consent, and submit your baseline scorecard"
        />
        <NavButton
          label="Create member account"
          onPress={() => router.push('/(auth)/register')}
          variant="secondary"
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    paddingVertical: 12,
    gap: 4,
  },
  brandName: {
    fontSize: 28,
    fontWeight: '700',
    color: afyattudeColors.primary,
  },
  brandTagline: {
    fontSize: 14,
    color: afyattudeColors.inkSecondary,
  },
});
