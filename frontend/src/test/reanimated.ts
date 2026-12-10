import { useState } from 'react';
import { View, Text } from 'react-native';

// Jest has no native Worklets runtime. Render the settled UI and exercise motion on Android.
const Animated = { View, Text, call: () => undefined, createAnimatedComponent: <T>(component: T) => component };
export default Animated;
export const createAnimatedComponent = Animated.createAnimatedComponent;

export function useSharedValue<T>(initial: T) {
  const [shared] = useState(() => ({
    value: initial,
    get() { return this.value; },
    set(value: T) { this.value = value; },
  }));
  return shared;
}

export const useAnimatedStyle = <T>(style: () => T) => style();
export const withTiming = <T>(value: T) => value;
export const withRepeat = <T>(value: T) => value;
export const withSequence = <T>(...values: T[]) => values.at(-1);
export const cancelAnimation = () => undefined;
export const ReduceMotion = { System: 'system' };

const builder = {
  duration: () => builder,
  reduceMotion: () => builder,
  withInitialValues: () => builder,
  delay: () => builder,
};
export const FadeIn = builder;
export const FadeInDown = builder;
