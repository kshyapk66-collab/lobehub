// 4LE voice assistant button — mic toggle beside the chat input.
//
// Hands-free voice chat: tap once to talk, the transcript is sent as a chat
// message, the reply is read aloud, and listening resumes until the mic is
// tapped again. The robot indicator rides on the mic button while a session
// is active. Layout is additive only: the button takes the same slot as the
// dictation button and changes nothing else about the composer.

'use client';

import { Tooltip } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Mic, X } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { isDesktop } from '@/const/version';

import { ChatInputAction } from '../ActionBar/components/ChatInputAction';
import RobotIndicator from './RobotIndicator';
import { useVoiceAssistant } from './useVoiceAssistant';

const styles = stylex.create({
  buttonWrap: { position: 'relative' },
  cancel: { color: cssVar.colorTextSecondary },
  controlRow: { display: 'flex', flex: 'none', gap: '4px', alignItems: 'center' },
  // Same active treatment as the dictation button: primary fill, slight press scale.
  listening: {
    color: {
      'default': `contrast-color(${cssVar.colorPrimary})`,
      ':hover': `contrast-color(${cssVar.colorPrimaryHover})`,
      ':active': `contrast-color(${cssVar.colorPrimaryActive})`,
    },
    backgroundColor: {
      'default': cssVar.colorPrimary,
      ':hover': cssVar.colorPrimaryHover,
      ':active': cssVar.colorPrimaryActive,
    },
    backgroundImage: { 'default': 'none', ':hover': 'none', ':active': 'none' },
    transform: { 'default': null, ':active': 'scale(0.94)' },
    transition: {
      'default': 'color 160ms ease, background 160ms ease, transform 120ms ease',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineWidth: { 'default': null, ':focus-visible': '2px' },
    outlineColor: { 'default': null, ':focus-visible': 'currentcolor' },
    outlineOffset: { 'default': null, ':focus-visible': '-3px' },
    boxShadow: { 'default': null, ':focus-visible': 'none' },
  },
  listeningStatus: {
    position: 'absolute',
    overflow: 'hidden',
    width: '1px',
    height: '1px',
    margin: '-1px',
    padding: '0',
    borderStyle: 'none',
    whiteSpace: 'nowrap',
    clip: 'rect(0, 0, 0, 0)',
  },
  status: {
    overflow: 'hidden',
    maxWidth: '160px',
    paddingInlineStart: '6px',
    paddingInlineEnd: '2px',
    fontSize: cssVar.fontSizeSM,
    color: cssVar.colorTextSecondary,
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

const VoiceAssistant = memo(() => {
  const { t } = useTranslation('chat');
  const {
    errorCode,
    generating,
    interimTranscript,
    otherAudioModeActive,
    status,
    stop,
    supported,
    toggle,
  } = useVoiceAssistant();

  // Browsers without speech recognition (Firefox) get no mic at all. On
  // desktop the mic always shows: Electron ships no Web Speech recognition,
  // so hiding the button here would leave the desktop app with no voice
  // button at all. Tapping it without recognition lands in the hook's
  // MICROPHONE_NOT_SUPPORTED error state instead of crashing.
  if (!supported && status === 'idle' && !isDesktop) return null;

  if (status === 'idle') {
    const disabled = generating || otherAudioModeActive;
    const title = generating
      ? t('voiceAssistant.replyInProgress')
      : otherAudioModeActive
        ? t('voiceAssistant.otherAudioModeActive')
        : t('voiceAssistant.action');

    return disabled ? (
      <Tooltip title={title}>
        <ChatInputAction
          disabled
          aria-label={t('voiceAssistant.action')}
          data-testid="voice-assistant-action"
          icon={Mic}
          showTooltip={false}
          title={title}
        />
      </Tooltip>
    ) : (
      <ChatInputAction
        aria-label={t('voiceAssistant.action')}
        data-testid="voice-assistant-action"
        icon={Mic}
        title={t('voiceAssistant.action')}
        onClick={toggle}
      />
    );
  }

  if (status === 'error') {
    const errorText = errorCode
      ? t(`voiceAssistant.error.${errorCode}`)
      : t('voiceAssistant.error.SPEECH_SERVICE_ERROR');
    return (
      <div
        aria-label={t('voiceAssistant.statusLabel')}
        {...stylex.props(styles.controlRow)}
        data-testid="voice-assistant-error"
        role="group"
      >
        <span aria-live="polite" {...stylex.props(styles.listeningStatus)} role="status">
          {errorText}
        </span>
        <ChatInputAction
          aria-label={t('voiceAssistant.action')}
          data-testid="voice-assistant-retry"
          icon={Mic}
          title={t('voiceAssistant.action')}
          onClick={toggle}
        />
        <ChatInputAction
          aria-label={t('voiceAssistant.dismiss')}
          className={stylex.props(styles.cancel).className}
          data-testid="voice-assistant-dismiss"
          icon={X}
          title={t('voiceAssistant.dismiss')}
          onClick={stop}
        />
        <span {...stylex.props(styles.status)}>{errorText}</span>
      </div>
    );
  }

  const statusText =
    status === 'listening'
      ? interimTranscript || t('voiceAssistant.listening')
      : status === 'thinking'
        ? t('voiceAssistant.thinking')
        : t('voiceAssistant.speaking');

  return (
    <div
      aria-label={t('voiceAssistant.statusLabel')}
      {...stylex.props(styles.controlRow)}
      data-status={status}
      data-testid="voice-assistant-controls"
      role="group"
    >
      <span aria-live="polite" {...stylex.props(styles.listeningStatus)} role="status">
        {statusText}
      </span>
      <span {...stylex.props(styles.buttonWrap)}>
        <ChatInputAction
          aria-label={t('voiceAssistant.stop')}
          className={stylex.props(styles.listening).className}
          data-testid="voice-assistant-stop"
          icon={Mic}
          style={{ borderRadius: '50%' }}
          title={t('voiceAssistant.stop')}
          onClick={toggle}
        />
        <RobotIndicator status={status} />
      </span>
      <span {...stylex.props(styles.status)}>{statusText}</span>
    </div>
  );
});

VoiceAssistant.displayName = 'VoiceAssistant';

export default VoiceAssistant;
