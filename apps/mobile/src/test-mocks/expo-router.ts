export function useRouter() {
  return {
    push: () => {},
    replace: () => {},
    back: () => {},
  };
}
export function useSegments() {
  return [];
}
export const Redirect = () => null;
export const Link = () => null;
export const Stack = Object.assign(() => null, { Screen: () => null });
export const Tabs = Object.assign(() => null, { Screen: () => null });
