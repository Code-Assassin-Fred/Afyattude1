import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AnimatedLogo } from '../../components/AnimatedLogo';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { StatusBanner } from '../../components/ThemeComponents';
import { useAuthSession } from '../../services/app-providers';
import {
  authSessionService,
  EmailVerificationRequiredError,
  getPostAuthRoute,
} from '../../services/auth-session';
import { firebaseAuthErrorMessage } from '../../services/firebase';

export default function LoginScreen() {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading: authLoading,
    sessionError,
    enrollmentStatus,
    login,
    loginWithGoogleIdToken,
  } = useAuthSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && sessionError) {
      router.replace('/');
    } else if (!authLoading && isAuthenticated) {
      router.replace(getPostAuthRoute(isAuthenticated, enrollmentStatus));
    }
  }, [authLoading, enrollmentStatus, isAuthenticated, router, sessionError]);

  const handleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsVerification(false);
    setLoading(true);
    try {
      const next = await login(email.trim(), password);
      setRedirecting(true);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setRedirecting(false);
      if (err instanceof EmailVerificationRequiredError) {
        setNeedsVerification(true);
        setInfoMsg(err.message);
      } else {
        setErrorMsg(firebaseAuthErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const next = await authSessionService.completeEmailVerification(false);
      setRedirecting(true);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setRedirecting(false);
      if (err instanceof EmailVerificationRequiredError) {
        setInfoMsg('Email is not verified yet. Open the link in your inbox, then tap Continue.');
      } else {
        setErrorMsg(firebaseAuthErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await authSessionService.resendVerificationEmail();
      setInfoMsg('Verification email resent. Check your inbox (and spam folder).');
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
      setRedirecting(true);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setRedirecting(false);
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
      setInfoMsg('Password reset link sent. Check your email and follow the reset instructions.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const busy = loading || authLoading;

  if (redirecting) {
    return (
      <View style={styles.redirectingPage}>
        <AnimatedLogo />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {errorMsg ? <StatusBanner title="Sign-in notice" message={errorMsg} tone="danger" /> : null}
          {infoMsg ? <StatusBanner title="Update" message={infoMsg} tone="info" /> : null}

          {!resetMode ? (
            <>
              <GoogleAuthButton
                actionId="auth.login"
                label="Sign in with Google"
                loading={busy}
                onIdToken={handleGoogleSignIn}
              />

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>Or continue with email</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email address</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Enter your email"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Password</Text>
                <View style={styles.passwordWrap}>
                  <TextInput
                    style={styles.passwordInput}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    style={styles.eyeButton}
                  >
                    <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {needsVerification ? (
                <View style={styles.verificationStack}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, busy && styles.disabledBtn]}
                    onPress={handleCheckVerification}
                    disabled={busy}
                  >
                    <Text style={styles.primaryBtnText}>I&apos;ve verified — Continue</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={handleResendVerification}
                    disabled={busy}
                  >
                    <Text style={styles.secondaryBtnText}>Resend verification email</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.disabledBtn]}
                onPress={handleLogin}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Sign in</Text>
                )}
              </TouchableOpacity>

              <View style={styles.linksContainer}>
                <Text style={styles.mutedText}>
                  Don&apos;t have an account?{' '}
                  <Text
                    style={styles.linkText}
                    onPress={() => router.push('/(auth)/register')}
                  >
                    Sign up
                  </Text>
                </Text>
                <TouchableOpacity onPress={() => setResetMode(true)}>
                  <Text style={styles.linkText}>Forgot your password?</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.resetTitle}>Reset your password</Text>
              <Text style={styles.resetSubtitle}>
                Enter your email address and we&apos;ll send you a reset link.
              </Text>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email address</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Enter your email"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.disabledBtn]}
                onPress={handleRequestReset}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Send password reset link</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setResetMode(false)}
              >
                <Text style={styles.secondaryBtnText}>Back to sign in</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <Text style={styles.footerText}>
          By continuing, you agree to Afyattude&apos;s Terms of Service and Privacy Policy.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#F4F5F4',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 28) + 12 : 44,
  },
  redirectingPage: {
    flex: 1,
    backgroundColor: '#F4F5F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#D2D6D4',
    padding: 24,
    gap: 16,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#D2D6D4',
  },
  dividerText: {
    fontSize: 12,
    color: '#47544D',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#17211C',
  },
  input: {
    borderWidth: 1,
    borderColor: '#B5BBB8',
    borderRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#17211C',
    backgroundColor: '#FFFFFF',
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#B5BBB8',
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#17211C',
  },
  eyeButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  eyeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#47544D',
  },
  primaryBtn: {
    backgroundColor: '#144D36',
    borderRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    backgroundColor: '#5E6B64',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#B5BBB8',
    borderRadius: 4,
    paddingVertical: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: {
    color: '#17211C',
    fontSize: 13,
    fontWeight: '600',
  },
  verificationStack: {
    gap: 8,
  },
  linksContainer: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  mutedText: {
    fontSize: 12,
    color: '#64748B',
  },
  linkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0D6E4A',
  },
  resetTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  resetSubtitle: {
    fontSize: 13,
    color: '#64748B',
  },
  footerText: {
    textAlign: 'center',
    fontSize: 11,
    color: '#64748B',
    paddingHorizontal: 12,
  },
});
