import { AfyattudeApiClient } from '@afyattude/api-client';
import * as SecureStore from 'expo-secure-store';

export const ACCESS_TOKEN_KEY = 'afyattude_access_token';
export const REFRESH_TOKEN_KEY = 'afyattude_refresh_token';

export interface TokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export const expoSecureTokenStorage: TokenStorage = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItem: (key) => SecureStore.deleteItemAsync(key),
};

export function createMemoryTokenStorage(): TokenStorage {
  const store = new Map<string, string>();
  return {
    getItem: async (key) => store.get(key) ?? null,
    setItem: async (key, value) => {
      store.set(key, value);
    },
    deleteItem: async (key) => {
      store.delete(key);
    },
  };
}

export function resolveMobileApiBaseUrl(): string {
  const envUrl =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_API_URL : undefined;
  return (envUrl && envUrl.trim().length > 0 ? envUrl : 'http://localhost:4000').replace(
    /\/+$/,
    '',
  );
}

export function createMobileApiClient(options?: {
  baseUrl?: string;
  storage?: TokenStorage;
}): AfyattudeApiClient {
  const storage = options?.storage ?? expoSecureTokenStorage;
  const baseUrl = options?.baseUrl ?? resolveMobileApiBaseUrl();

  return new AfyattudeApiClient({
    baseUrl,
    credentials: 'omit',
    getAccessToken: () => storage.getItem(ACCESS_TOKEN_KEY),
  });
}

export const mobileApiClient = createMobileApiClient();
