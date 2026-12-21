export function useCameraPermissions() {
  return [{ granted: false, canAskAgain: true }, async () => ({ granted: false })] as const;
}

export const CameraView = () => null;
