import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@afyattude/api-client': path.resolve(REPO_ROOT, 'packages/api-client/src/index.ts'),
      '@afyattude/clinical-math': path.resolve(REPO_ROOT, 'packages/clinical-math/src/index.ts'),
      '@afyattude/shared-types': path.resolve(REPO_ROOT, 'packages/shared-types/src/index.ts'),
      '@afyattude/ui-tokens': path.resolve(REPO_ROOT, 'packages/ui-tokens/src/index.ts'),
      'expo-sqlite': path.resolve(__dirname, 'src/test-mocks/expo-sqlite.ts'),
      'expo-secure-store': path.resolve(__dirname, 'src/test-mocks/expo-secure-store.ts'),
      'expo-camera': path.resolve(__dirname, 'src/test-mocks/expo-camera.ts'),
      'expo-router': path.resolve(__dirname, 'src/test-mocks/expo-router.ts'),
      '@react-native-community/netinfo': path.resolve(__dirname, 'src/test-mocks/netinfo.ts'),
      'react-native': path.resolve(__dirname, 'src/test-mocks/react-native.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
});
