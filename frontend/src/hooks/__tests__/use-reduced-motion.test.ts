import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotionPreference } from '../use-reduced-motion';

test('respects the initial reduced motion preference and subsequent native changes', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  let changed!: (value: boolean) => void;
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_name, handler) => { changed = handler as typeof changed; return { remove }; });
  const view = renderHook(() => useReducedMotionPreference());
  await waitFor(() => expect(view.result.current).toBe(true));
  act(() => changed(false));
  expect(view.result.current).toBe(false);
  view.unmount();
  expect(remove).toHaveBeenCalled();
  jest.restoreAllMocks();
});

test('shares one native observer and retains a newer accessibility preference', async () => {
  let initial!: (value: boolean) => void;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(
    new Promise(resolve => { initial = resolve; }),
  );
  let changed!: (value: boolean) => void;
  const remove = jest.fn();
  const observe = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(
    (_name, listener) => { changed = listener as typeof changed; return { remove }; },
  );
  observe.mockClear();
  const first = renderHook(() => useReducedMotionPreference());
  const second = renderHook(() => useReducedMotionPreference());
  expect(observe).toHaveBeenCalledTimes(1);
  act(() => changed(false));
  await act(async () => initial(true));
  expect(first.result.current).toBe(false);
  expect(second.result.current).toBe(false);
  first.unmount();
  expect(remove).not.toHaveBeenCalled();
  second.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
  jest.restoreAllMocks();
});
