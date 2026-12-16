import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export type HapticKind = 'none' | 'light' | 'selection' | 'success';

/** Tactile confirmation for key actions. Silently skipped on web, where haptics do not exist. */
export function haptic(kind: HapticKind): void {
  if (kind === 'none' || Platform.OS === 'web') return;
  const run =
    kind === 'light'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : kind === 'selection'
        ? Haptics.selectionAsync()
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  run.catch(() => {});
}
