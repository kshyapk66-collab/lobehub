import { describe, expect, it } from 'vitest';

import { resolveNextScreen, resolvePreviousScreen } from './flow';
import { DesktopOnboardingScreen } from './types';

describe('desktop onboarding flow', () => {
  describe('resolveNextScreen', () => {
    it('continues from Welcome to Permissions on macOS for a first-time user', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.Welcome,
          everCompleted: false,
          isAuthenticated: false,
          isMac: true,
        }),
      ).toBe(DesktopOnboardingScreen.Permissions);
    });

    it('continues from Welcome to KeepAwake on non-macOS for a first-time user', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.Welcome,
          everCompleted: false,
          isAuthenticated: false,
          isMac: false,
        }),
      ).toBe(DesktopOnboardingScreen.KeepAwake);
    });

    it('continues from a stale Login screen without signing in', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.Login,
          everCompleted: false,
          isAuthenticated: false,
          isMac: false,
        }),
      ).toBe(DesktopOnboardingScreen.KeepAwake);
    });

    it('continues from a stale Login screen to Permissions on macOS', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.Login,
          everCompleted: true,
          isAuthenticated: true,
          isMac: true,
        }),
      ).toBe(DesktopOnboardingScreen.Permissions);
    });

    it('continues from Permissions to KeepAwake on macOS', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.Permissions,
          everCompleted: false,
          isAuthenticated: true,
          isMac: true,
        }),
      ).toBe(DesktopOnboardingScreen.KeepAwake);
    });

    it('continues from KeepAwake to DataMode', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.KeepAwake,
          everCompleted: false,
          isAuthenticated: true,
          isMac: false,
        }),
      ).toBe(DesktopOnboardingScreen.DataMode);
    });

    it('finishes after DataMode for a first-time user', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.DataMode,
          everCompleted: false,
          isAuthenticated: true,
          isMac: true,
        }),
      ).toBeNull();
    });

    it('finishes after DataMode without authentication', () => {
      expect(
        resolveNextScreen({
          current: DesktopOnboardingScreen.DataMode,
          everCompleted: false,
          isAuthenticated: false,
          isMac: true,
        }),
      ).toBeNull();
    });
  });

  describe('resolvePreviousScreen', () => {
    it('returns from Login to Welcome', () => {
      expect(
        resolvePreviousScreen({
          current: DesktopOnboardingScreen.Login,
          isMac: true,
        }),
      ).toBe(DesktopOnboardingScreen.Welcome);
    });

    it('returns from Permissions to Welcome', () => {
      expect(
        resolvePreviousScreen({
          current: DesktopOnboardingScreen.Permissions,
          isMac: true,
        }),
      ).toBe(DesktopOnboardingScreen.Welcome);
    });

    it('returns from DataMode to KeepAwake', () => {
      expect(
        resolvePreviousScreen({
          current: DesktopOnboardingScreen.DataMode,
          isMac: false,
        }),
      ).toBe(DesktopOnboardingScreen.KeepAwake);
    });
  });
});
