import * as Haptics from 'expo-haptics';

export function tapHaptic(): void {
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } catch {
    // Haptics are optional (web, simulators).
  }
}
