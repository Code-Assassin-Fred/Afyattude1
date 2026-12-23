import { useIdTokenAuthRequest } from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { ActionId } from '@afyattude/shared-types';
import { ActionButton, StatusBanner } from './ThemeComponents';
import {
  firebaseGoogleAndroidClientId,
  firebaseGoogleWebClientId,
} from '../services/firebase';

WebBrowser.maybeCompleteAuthSession();

export function GoogleAuthButton({
  actionId,
  label,
  loading,
  onIdToken,
}: {
  actionId: ActionId;
  label: string;
  loading: boolean;
  onIdToken: (idToken: string) => Promise<void>;
}) {
  if (!firebaseGoogleAndroidClientId) {
    return (
      <View>
        <StatusBanner
          title="Google sign-in setup needed"
          message="Add the Android OAuth client ID to apps/mobile/.env.local after registering this app's SHA-1 fingerprint in Firebase."
          tone="warning"
        />
        <ActionButton
          actionId={actionId}
          label="Google sign-in not configured"
          onPress={() => undefined}
          disabled
        />
      </View>
    );
  }

  return (
    <ConfiguredGoogleAuthButton
      actionId={actionId}
      label={label}
      loading={loading}
      onIdToken={onIdToken}
    />
  );
}

function ConfiguredGoogleAuthButton({
  actionId,
  label,
  loading,
  onIdToken,
}: {
  actionId: ActionId;
  label: string;
  loading: boolean;
  onIdToken: (idToken: string) => Promise<void>;
}) {
  const [request, response, promptAsync] = useIdTokenAuthRequest({
    androidClientId: firebaseGoogleAndroidClientId,
    webClientId: firebaseGoogleWebClientId,
    scopes: ['openid', 'profile', 'email'],
  });
  const handledResponse = useRef(false);

  useEffect(() => {
    if (response?.type !== 'success' || handledResponse.current) return;
    handledResponse.current = true;
    const idToken = response.params.id_token;
    if (!idToken) return;
    void onIdToken(idToken);
  }, [response, onIdToken]);

  return (
    <ActionButton
      actionId={actionId}
      label={label}
      onPress={() => {
        void promptAsync();
      }}
      loading={loading}
      disabled={!request || loading}
      variant="secondary"
    />
  );
}
