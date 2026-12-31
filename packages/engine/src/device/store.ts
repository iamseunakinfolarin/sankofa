import { useCallback, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Small on-device storage for preferences, likes and saves. Nothing here leaves
// the phone. From Phase 5, likes and saves of users aged 13 and over also sync to their account.

const PREFIX = 'ps:';
const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();
let loaded = false;
let ready: Promise<void> | null = null;
let settled = false;

function notify() {
  listeners.forEach((listener) => listener());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    for (const [key, value] of await AsyncStorage.multiGet(keys)) {
      if (value != null && !cache.has(key)) cache.set(key, JSON.parse(value));
    }
  } catch {
    // Storage is a convenience. If it fails, the app still works with defaults.
  }
  settled = true;
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void (ready ??= load());
  return () => {
    listeners.delete(listener);
  };
}

function write(key: string, value: unknown) {
  cache.set(key, value);
  notify();
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

/** A value remembered on this device. */
export function useDeviceValue<T>(name: string, fallback: T): [T, (value: T) => void] {
  const key = PREFIX + name;
  const value = useSyncExternalStore(
    subscribe,
    () => (cache.has(key) ? (cache.get(key) as T) : fallback),
    () => fallback,
  );
  const set = useCallback((next: T) => write(key, next), [key]);
  return [value, set];
}

/** An on/off mark for one item, such as "liked" or "saved". */
export function useDeviceMark(kind: 'like' | 'save', itemType: string, itemId: string): [boolean, () => void] {
  const [ids, setIds] = useDeviceValue<string[]>(`${kind}:${itemType}`, []);
  const on = ids.includes(itemId);
  const toggle = useCallback(
    () => setIds(on ? ids.filter((id) => id !== itemId) : [...ids, itemId]),
    [ids, itemId, on, setIds],
  );
  return [on, toggle];
}

/** True once saved values have been read from the phone. */
export function useDeviceLoaded(): boolean {
  return useSyncExternalStore(subscribe, () => settled, () => false);
}

/** Calls back after any saved value changes. Returns a function that stops it. */
export function onDeviceChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Resolves once saved values have been read, so a write made at launch cannot replace them with defaults. */
export async function deviceReady(): Promise<void> {
  await (ready ??= load());
}

/** Reads a value outside a component. Call `deviceReady` first. */
export function getDeviceValue<T>(name: string, fallback: T): T {
  const key = PREFIX + name;
  return cache.has(key) ? (cache.get(key) as T) : fallback;
}

export function setDeviceValue(name: string, value: unknown): void {
  write(PREFIX + name, value);
}
