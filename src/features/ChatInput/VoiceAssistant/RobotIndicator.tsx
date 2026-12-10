// Small animated robot indicator for the voice assistant.
//
// A sleek orb — not a character: a compact badge with a tiny antenna and three
// signal bars. It only renders while a voice session is active (listening,
// thinking, or speaking) and sits on the corner of the mic button. The ring
// pulses while listening, the bars dance while speaking, and the orb breathes
// slowly while the reply is being thought up.
//
// Reduced-motion note: each animated rule carries its own
// `prefers-reduced-motion` reset in the same style object (the Dictation
// pattern) — a separate reset style would wipe the animation's default value
// when the styles merge.

'use client';

import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';

import type { VoiceAssistantStatus } from './useVoiceAssistant';

const pulseRing = stylex.keyframes({
  from: { opacity: 0.7, transform: 'scale(0.55)' },
  to: { opacity: 0, transform: 'scale(1.9)' },
});

const breathe = stylex.keyframes({
  '0%': { transform: 'scale(1)' },
  '50%': { transform: 'scale(1.14)' },
  '100%': { transform: 'scale(1)' },
});

const eqBar = stylex.keyframes({
  '0%': { transform: 'scaleY(0.35)' },
  '50%': { transform: 'scaleY(1)' },
  '100%': { transform: 'scaleY(0.35)' },
});

const styles = stylex.create({
  antenna: {
    position: 'absolute',
    top: '-5px',
    left: '50%',
    width: '1.5px',
    height: '5px',
    backgroundColor: cssVar.colorPrimary,
    transform: 'translateX(-50%)',
  },
  antennaTip: {
    position: 'absolute',
    top: '-8px',
    left: '50%',
    width: '3px',
    height: '3px',
    borderRadius: '50%',
    backgroundColor: cssVar.colorPrimary,
    transform: 'translateX(-50%)',
  },
  bar: {
    width: '2px',
    borderRadius: '1px',
    backgroundColor: cssVar.colorPrimary,
    transformOrigin: 'center',
  },
  barFast: {
    animationName: { default: eqBar, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: { default: '0.7s', '@media (prefers-reduced-motion: reduce)': '0s' },
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: { default: 'infinite', '@media (prefers-reduced-motion: reduce)': 1 },
  },
  barSlow: {
    animationName: { default: eqBar, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: { default: '1.4s', '@media (prefers-reduced-motion: reduce)': '0s' },
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: { default: 'infinite', '@media (prefers-reduced-motion: reduce)': 1 },
  },
  bars: {
    display: 'flex',
    alignItems: 'center',
    gap: '1.5px',
    height: '10px',
  },
  orb: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: cssVar.colorPrimary,
    backgroundColor: cssVar.colorBgElevated,
  },
  orbThinking: {
    animationName: { default: breathe, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: { default: '1.6s', '@media (prefers-reduced-motion: reduce)': '0s' },
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: { default: 'infinite', '@media (prefers-reduced-motion: reduce)': 1 },
  },
  ring: {
    position: 'absolute',
    inset: '-4px',
    borderRadius: '50%',
    borderWidth: '1.5px',
    borderStyle: 'solid',
    borderColor: cssVar.colorPrimary,
    pointerEvents: 'none',
  },
  ringPulsing: {
    animationName: { default: pulseRing, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: { default: '1.6s', '@media (prefers-reduced-motion: reduce)': '0s' },
    animationTimingFunction: 'ease-out',
    animationIterationCount: { default: 'infinite', '@media (prefers-reduced-motion: reduce)': 1 },
  },
  root: {
    position: 'absolute',
    top: '-6px',
    insetInlineEnd: '-6px',
    zIndex: 1,
    pointerEvents: 'none',
  },
});

export interface RobotIndicatorProps {
  status: Extract<VoiceAssistantStatus, 'listening' | 'speaking' | 'thinking'>;
}

const RobotIndicator = memo<RobotIndicatorProps>(({ status }) => {
  const speaking = status === 'speaking';
  const thinking = status === 'thinking';
  return (
    <span aria-hidden {...stylex.props(styles.root)}>
      <span {...stylex.props(styles.orb, thinking && styles.orbThinking)}>
        <span {...stylex.props(styles.antenna)} />
        <span {...stylex.props(styles.antennaTip)} />
        <span {...stylex.props(styles.bars)}>
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              {...stylex.props(styles.bar, speaking ? styles.barFast : styles.barSlow)}
              style={{
                animationDelay: `${index * 0.15}s`,
                height: index === 1 ? '10px' : '7px',
              }}
            />
          ))}
        </span>
      </span>
      {!thinking && <span {...stylex.props(styles.ring, styles.ringPulsing)} />}
    </span>
  );
});

RobotIndicator.displayName = 'RobotIndicator';

export default RobotIndicator;
