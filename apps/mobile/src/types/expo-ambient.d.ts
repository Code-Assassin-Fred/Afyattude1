// Ambient type declarations for Expo SDK 52 & React Native packages when native node_modules are not installed in CI/offline workspace.
declare module 'react' {
  export type ReactNode =
    | string
    | number
    | boolean
    | null
    | undefined
    | { $$typeof?: symbol }
    | ReactNode[];

  export interface Context<T> {
    Provider: (props: { value: T; children?: ReactNode }) => ReactNode;
    Consumer: (props: { children: (value: T) => ReactNode }) => ReactNode;
  }

  export function createContext<T>(defaultValue: T): Context<T>;
  export function useContext<T>(context: Context<T>): T;
  export function useState<S>(initialState: S | (() => S)): [S, (value: S | ((prev: S) => S)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useCallback<T extends (...args: never[]) => unknown>(callback: T, deps: readonly unknown[]): T;
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useRef<T>(initialValue: T): { current: T };
}

declare module 'react/jsx-runtime' {
  import type { ReactNode } from 'react';
  export const Fragment: unique symbol;
  export function jsx(type: unknown, props: Record<string, unknown>, key?: string | number): ReactNode;
  export function jsxs(type: unknown, props: Record<string, unknown>, key?: string | number): ReactNode;
}

declare module 'react-native' {
  import type { ReactNode } from 'react';

  export interface ViewStyle {
    [key: string]: string | number | undefined;
  }
  export interface TextStyle {
    [key: string]: string | number | undefined;
  }
  export type StyleProp<T> = T | T[] | null | undefined | false;

  export const View: (props: {
    style?: StyleProp<ViewStyle>;
    children?: ReactNode;
    testID?: string;
  }) => ReactNode;

  export const ScrollView: (props: {
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
    children?: ReactNode;
    keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  }) => ReactNode;

  export const SafeAreaView: (props: {
    style?: StyleProp<ViewStyle>;
    children?: ReactNode;
  }) => ReactNode;

  export const Text: (props: {
    style?: StyleProp<TextStyle>;
    children?: ReactNode;
    numberOfLines?: number;
  }) => ReactNode;

  export const TextInput: (props: {
    style?: StyleProp<TextStyle>;
    value?: string;
    onChangeText?: (text: string) => void;
    placeholder?: string;
    placeholderTextColor?: string;
    secureTextEntry?: boolean;
    keyboardType?: 'default' | 'email-address' | 'numeric' | 'decimal-pad' | 'phone-pad';
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    multiline?: boolean;
    numberOfLines?: number;
    editable?: boolean;
  }) => ReactNode;

  export const TouchableOpacity: (props: {
    style?: StyleProp<ViewStyle>;
    onPress?: () => void;
    disabled?: boolean;
    activeOpacity?: number;
    accessibilityRole?: string;
    accessibilityLabel?: string;
    children?: ReactNode;
  }) => ReactNode;

  export const ActivityIndicator: (props: {
    size?: 'small' | 'large';
    color?: string;
  }) => ReactNode;

  export const Switch: (props: {
    value?: boolean;
    onValueChange?: (value: boolean) => void;
    trackColor?: { false?: string; true?: string };
    thumbColor?: string;
  }) => ReactNode;

  export const Modal: (props: {
    visible?: boolean;
    animationType?: 'none' | 'slide' | 'fade';
    transparent?: boolean;
    onRequestClose?: () => void;
    children?: ReactNode;
  }) => ReactNode;

  export const StyleSheet: {
    create<T extends Record<string, ViewStyle | TextStyle>>(styles: T): T;
  };

  export const Alert: {
    alert(title: string, message?: string, buttons?: Array<{ text: string; onPress?: () => void; style?: string }>): void;
  };

  export const Platform: {
    OS: 'ios' | 'android' | 'web';
  };
}

declare module 'expo-router' {
  import type { ReactNode } from 'react';

  export interface Router {
    push: (href: string) => void;
    replace: (href: string) => void;
    back: () => void;
  }

  export function useRouter(): Router;
  export function useSegments(): string[];
  export function Redirect(props: { href: string }): ReactNode;
  export function Link(props: { href: string; asChild?: boolean; children?: ReactNode }): ReactNode;

  export const Stack: ((props: { screenOptions?: Record<string, unknown>; children?: ReactNode }) => ReactNode) & {
    Screen: (props: { name: string; options?: Record<string, unknown> }) => ReactNode;
  };

  export const Tabs: ((props: { screenOptions?: Record<string, unknown>; children?: ReactNode }) => ReactNode) & {
    Screen: (props: { name: string; options?: Record<string, unknown> }) => ReactNode;
  };
}

declare module 'expo-status-bar' {
  import type { ReactNode } from 'react';
  export function StatusBar(props: { style?: 'auto' | 'inverted' | 'light' | 'dark'; backgroundColor?: string }): ReactNode;
}

declare module 'expo-sqlite' {
  export interface SQLiteRunResult {
    lastInsertRowId: number;
    changes: number;
  }

  export interface SQLiteDatabase {
    execAsync(source: string): Promise<void>;
    runAsync(source: string, ...params: unknown[]): Promise<SQLiteRunResult>;
    getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
    getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null>;
    closeAsync(): Promise<void>;
  }

  export function openDatabaseAsync(databaseName: string): Promise<SQLiteDatabase>;
}

declare module 'expo-secure-store' {
  export function getItemAsync(key: string): Promise<string | null>;
  export function setItemAsync(key: string, value: string): Promise<void>;
  export function deleteItemAsync(key: string): Promise<void>;
}

declare module 'expo-camera' {
  import type { ReactNode } from 'react';

  export interface BarcodeScanningResult {
    type: string;
    data: string;
  }

  export interface CameraCapturedPicture {
    uri: string;
    width: number;
    height: number;
    base64?: string;
  }

  export interface CameraViewRef {
    takePictureAsync(options?: { quality?: number; base64?: boolean }): Promise<CameraCapturedPicture | undefined>;
  }

  export function useCameraPermissions(): [
    { granted: boolean; canAskAgain: boolean } | null,
    () => Promise<{ granted: boolean }>,
  ];

  export const CameraView: (props: {
    ref?: { current: CameraViewRef | null };
    style?: unknown;
    facing?: 'front' | 'back';
    barcodeScannerSettings?: { barcodeTypes: string[] };
    onBarcodeScanned?: (result: BarcodeScanningResult) => void;
    children?: ReactNode;
  }) => ReactNode;
}

declare module '@react-native-community/netinfo' {
  export interface NetInfoState {
    isConnected: boolean | null;
    isInternetReachable: boolean | null;
    type: string;
  }

  const NetInfo: {
    fetch(): Promise<NetInfoState>;
    addEventListener(listener: (state: NetInfoState) => void): () => void;
  };
  export default NetInfo;
}
