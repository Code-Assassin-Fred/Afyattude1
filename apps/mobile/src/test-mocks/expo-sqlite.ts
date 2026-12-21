export async function openDatabaseAsync(_name: string) {
  throw new Error('expo-sqlite native runtime is unavailable in Vitest; inject createInMemorySqliteAdapter().');
}
