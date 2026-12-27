/**
 * Feedback aptico leggero sui dispositivi mobili che supportano Vibration API.
 * Non lancia mai errori su browser desktop o iOS Safari.
 */
export function hapticTap(pattern: number | number[] = 10): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignora errori in ambienti ristretti
  }
}
