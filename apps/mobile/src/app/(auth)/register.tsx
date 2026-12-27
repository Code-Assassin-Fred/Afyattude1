import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { GoogleAuthButton } from '../../components/GoogleAuthButton';
import { StatusBanner } from '../../components/ThemeComponents';
import { useAuthSession } from '../../services/app-providers';
import {
  authSessionService,
  EmailVerificationRequiredError,
  getPostAuthRoute,
} from '../../services/auth-session';
import { firebaseAuthErrorMessage } from '../../services/firebase';

export default function RegisterScreen() {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading: authLoading,
    sessionError,
    enrollmentStatus,
    register,
    registerWithGoogleIdToken,
  } = useAuthSession();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && sessionError) {
      router.replace('/');
    } else if (!authLoading && isAuthenticated) {
      router.replace(getPostAuthRoute(isAuthenticated, enrollmentStatus));
    }
  }, [authLoading, enrollmentStatus, isAuthenticated, router, sessionError]);

  const handleRegister = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsVerification(false);
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name to continue.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const next = await register(email.trim(), password, fullName);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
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
      const next = await authSessionService.completeEmailVerification(true, fullName);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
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

  const handleGoogleRegister = async (idToken: string) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const next = await registerWithGoogleIdToken(idToken);
      router.replace(getPostAuthRoute(next.isAuthenticated, next.enrollmentStatus));
    } catch (err) {
      setErrorMsg(firebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const busy = loading || authLoading;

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
          {errorMsg ? <StatusBanner title="Sign-up error" message={errorMsg} tone="danger" /> : null}
          {infoMsg ? <StatusBanner title="Verify your email" message={infoMsg} tone="info" /> : null}

          <GoogleAuthButton
            actionId="auth.register"
            label="Sign up with Google"
            loading={busy}
            onIdToken={handleGoogleRegister}
          />

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>Or continue with email</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Full name</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Enter your full name"
              placeholderTextColor="#94A3B8"
              autoCapitalize="words"
            />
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
            <Text style={styles.label}>Password (8+ characters)</Text>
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

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Confirm password</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                style={styles.passwordInput}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm your password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                style={styles.eyeButton}
              >
                <Text style={styles.eyeText}>{showConfirmPassword ? 'Hide' : 'Show'}</Text>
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
            onPress={handleRegister}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Create account</Text>
            )}
          </TouchableOpacity>

          <View style={styles.linksContainer}>
            <Text style={styles.mutedText}>
              Already have an account?{' '}
              <Text
                style={styles.linkText}
                onPress={() => router.replace('/(auth)/login')}
              >
                Sign in
              </Text>
            </Text>
          </View>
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
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    gap: 14,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    fontSize: 12,
    color: '#64748B',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
  },
  eyeButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  eyeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  primaryBtn: {
    backgroundColor: '#0D6E4A',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  verificationStack: {
    gap: 8,
  },
  linksContainer: {
    alignItems: 'center',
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
  footerText: {
    textAlign: 'center',
    fontSize: 11,
    color: '#64748B',
    paddingHorizontal: 12,
  },
});
