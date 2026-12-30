import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

export const colors = {
  canvas: '#f6f6f7', paper: '#ffffff', ink: '#19191b', muted: '#626267',
  line: '#e4e4e7', border: '#d6d6da', soft: '#efeff1', hint: '#74747a',
  veil: 'rgba(20,20,24,0.36)',
};

const Motion = createContext(false);

export function MotionProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const update = (reduced: boolean) => setEnabled(!reduced);
    void AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => setEnabled(false));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => subscription.remove();
  }, []);
  return <Motion.Provider value={enabled}>{children}</Motion.Provider>;
}

export function useTransitionValue(target: number, initial = target, duration = 210) {
  const enabled = useContext(Motion);
  const [value] = useState(() => new Animated.Value(enabled ? initial : target));
  useEffect(() => {
    if (!enabled) { value.setValue(target); return; }
    const animation = Animated.timing(value, {
      toValue: target, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [value, target, enabled, duration]);
  return value;
}

export function Reveal({ children }: { children: ReactNode }) {
  const opacity = useTransitionValue(1, 0);
  const translateY = opacity.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}
