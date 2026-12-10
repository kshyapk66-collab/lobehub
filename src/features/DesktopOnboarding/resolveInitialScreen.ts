import { DesktopOnboardingScreen } from './types';

interface ResolveInitialScreenInput {
  /** Has the user previously completed onboarding on this install? */
  everCompleted: boolean;
  /** Running on macOS — drives the Permissions screen fallback. */
  isMac: boolean;
  /** Explicit `?screen=` query parameter, when present and valid. */
  requested: DesktopOnboardingScreen | null;
  /** Whatever screen the component last persisted, or `null` if cleared/missing. */
  saved: DesktopOnboardingScreen | null;
}

/**
 * Pick which onboarding screen the user should land on when entering
 * `/desktop-onboarding`. Priority:
 *
 * 1. `requested` from the URL — explicit deep-link wins.
 * 2. `saved` — a mid-flow user resumes where they left off.
 * 3. `Welcome` for everyone.
 *
 * There is no Login step in desktop onboarding anymore: the app opens
 * without signing in, and sign-in happens later via Settings → Connection.
 * A stale `Login` value (saved before the step was removed, or a deep link)
 * therefore resolves to `Welcome` instead of a sign-in wall.
 *
 * On non-macOS, `Permissions` is rewritten to `KeepAwake` since the macOS-only
 * screen has no useful content.
 */
export const resolveInitialScreen = ({
  everCompleted,
  isMac,
  requested,
  saved,
}: ResolveInitialScreenInput): DesktopOnboardingScreen => {
  void everCompleted;
  const fallback = DesktopOnboardingScreen.Welcome;
  const chosen = requested ?? saved ?? fallback;

  if (chosen === DesktopOnboardingScreen.Login) return DesktopOnboardingScreen.Welcome;
  if (!isMac && chosen === DesktopOnboardingScreen.Permissions) {
    return DesktopOnboardingScreen.KeepAwake;
  }
  return chosen;
};
