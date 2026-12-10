import { DesktopOnboardingScreen } from './types';

interface ResolveAdjacentScreenInput {
  current: DesktopOnboardingScreen;
  isMac: boolean;
}

interface ResolveNextScreenInput extends ResolveAdjacentScreenInput {
  // Retained for callers: onboarding no longer gates on sign-in, so these
  // are read by no step anymore.
  everCompleted: boolean;
  isAuthenticated: boolean;
}

/**
 * Desktop first-run steps. Sign-in is NOT one of them: the app opens without
 * an account, and sign-in to a remote server happens later via
 * Settings → Connection (LoginStep in `status` mode). `Login` stays in the
 * enum only so a stale saved/deep-linked screen resolves to a real step
 * instead of a dead end.
 */
const getDesktopOnboardingFlow = (isMac: boolean) =>
  isMac
    ? [
        DesktopOnboardingScreen.Welcome,
        DesktopOnboardingScreen.Permissions,
        DesktopOnboardingScreen.KeepAwake,
        DesktopOnboardingScreen.DataMode,
      ]
    : [
        DesktopOnboardingScreen.Welcome,
        DesktopOnboardingScreen.KeepAwake,
        DesktopOnboardingScreen.DataMode,
      ];

export const resolveNextScreen = ({
  current,
  isMac,
}: ResolveNextScreenInput): DesktopOnboardingScreen | null => {
  // A stale Login screen (saved before the step was removed, or a deep link)
  // continues without signing in, like any other step.
  if (current === DesktopOnboardingScreen.Login) {
    const flow = getDesktopOnboardingFlow(isMac);
    return flow[1] ?? null;
  }

  const flow = getDesktopOnboardingFlow(isMac);
  const index = flow.indexOf(current);
  const next = flow[index + 1] ?? null;

  return next;
};

export const resolvePreviousScreen = ({
  current,
  isMac,
}: ResolveAdjacentScreenInput): DesktopOnboardingScreen => {
  const flow = getDesktopOnboardingFlow(isMac);
  const index = flow.indexOf(current);
  return flow[Math.max(0, index - 1)] ?? DesktopOnboardingScreen.Welcome;
};
