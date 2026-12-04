import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

let reduced = true;
let stop: (() => void) | undefined;
const listeners = new Set<() => void>();
const getReduced = () => reduced;
const getServerReduced = () => true;

function publish(value: boolean) {
  if (value === reduced) return;
  reduced = value;
  for (const listener of listeners) listener();
}

function observe() {
  let useInitialValue = true;
  const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
    useInitialValue = false;
    publish(value);
  });
  void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled()).then(value => {
    if (useInitialValue && typeof value === 'boolean') publish(value);
  }).catch(() => undefined);
  return () => {
    useInitialValue = false;
    subscription?.remove();
    reduced = true;
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  stop ??= observe();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop?.();
      stop = undefined;
    }
  };
}

export function useReducedMotionPreference() {
  return useSyncExternalStore(subscribe, getReduced, getServerReduced);
}
