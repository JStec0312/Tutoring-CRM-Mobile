import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

const HOLD_DURATION_MS = 3000;

export function useHoldToConfirm(onConfirm: () => void, disabled: boolean) {
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const [progress, setProgress] = useState(0);

  const cancel = useCallback(() => {
    if (timeout.current !== null) clearTimeout(timeout.current);
    if (interval.current !== null) clearInterval(interval.current);
    timeout.current = null;
    interval.current = null;
    setProgress(0);
  }, []);

  function start() {
    if (disabled || timeout.current !== null) return;
    const startedAt = Date.now();
    interval.current = setInterval(() => {
      setProgress(Math.min(1, (Date.now() - startedAt) / HOLD_DURATION_MS));
    }, 100);
    timeout.current = setTimeout(() => {
      cancel();
      onConfirm();
    }, HOLD_DURATION_MS);
  }

  useFocusEffect(useCallback(() => cancel, [cancel]));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') cancel();
    });
    function onVisibilityChange() {
      if (document.visibilityState !== 'visible') cancel();
    }
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('blur', cancel);
    }
    return () => {
      subscription.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('blur', cancel);
      }
      cancel();
    };
  }, [cancel]);

  return { start, cancel, progress };
}
