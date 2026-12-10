// Hands-free voice chat for the 4LE voice assistant.
//
// One session is a loop: listen → send the transcript as a chat message →
// wait for the reply → read the reply aloud → listen again. It stops only
// when the user taps the mic again (or dictation / voice message takes over).
//
// Listening is the browser Web Speech API (no key). Speaking prefers the
// server TTS route — the user's own configured provider keys — and falls back
// to the browser's built-in voices when the server cannot speak (no key,
// no network, or an unsupported model).

import type { UIChatMessage } from '@lobechat/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';
import { useChatStore } from '@/store/chat';
import { displayMessageSelectors } from '@/store/chat/slices/message/selectors';
import { useUserStore } from '@/store/user';
import { settingsSelectors } from '@/store/user/selectors';

import { useChatInputStore } from '../store';
import { insertTranscriptIntoEditor } from './editor';
import { playBase64Audio, synthesizeSpeech } from './serverTts';
import {
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  speakWithBrowser,
  stripMarkdownForSpeech,
  type SpeechRecognition,
} from './speech';

export type VoiceAssistantStatus = 'error' | 'idle' | 'listening' | 'speaking' | 'thinking';

export type VoiceAssistantErrorCode =
  | 'MICROPHONE_NOT_SUPPORTED'
  | 'MICROPHONE_PERMISSION_DENIED'
  | 'SPEECH_SERVICE_ERROR';

/** How long to wait for a reply to land after generation ends before listening again. */
const REPLY_SETTLE_MS = 1500;
/** How long to wait for generation to start after a send before giving up. */
const GENERATION_START_TIMEOUT_MS = 20_000;
/** Pause before re-listening after the recognizer ends on silence. */
const RELISTEN_DELAY_MS = 300;

const readLastAssistantMessage = (): UIChatMessage | undefined => {
  const messages = displayMessageSelectors.mainDisplayChats(useChatStore.getState());
  return [...messages].reverse().find((message) => message.role === 'assistant' && message.content?.trim());
};

export const useVoiceAssistant = () => {
  const { i18n } = useTranslation('chat');
  const [status, setStatus] = useState<VoiceAssistantStatus>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorCode, setErrorCode] = useState<VoiceAssistantErrorCode | undefined>();
  const [supported, setSupported] = useState(false);

  const generating = useChatInputStore((s) => Boolean(s.sendButtonProps?.generating));
  const activeAudioInputMode = useChatInputStore((s) => s.activeAudioInputMode);
  const otherAudioModeActive = activeAudioInputMode !== undefined;
  const mainMessages = useChatStore(displayMessageSelectors.mainDisplayChats);
  const ttsModel = useUserStore((s) => settingsSelectors.currentTTS(s).openAI.ttsModel);
  const agentId = useAgentStore((s) => s.activeAgentId);
  const ttsVoice = useAgentStore((s) =>
    agentByIdSelectors.getAgentTTSVoiceById(agentId || '')(s),
  );

  const lastAssistant = useMemo(
    () =>
      [...mainMessages]
        .reverse()
        .find((message) => message.role === 'assistant' && message.content?.trim()),
    [mainMessages],
  );

  const statusRef = useRef(status);
  const sessionActiveRef = useRef(false);
  const expectingReplyRef = useRef(false);
  const sawGeneratingRef = useRef(false);
  const knownLastAssistantIdRef = useRef<string | undefined>(undefined);
  const recognitionRef = useRef<SpeechRecognition | undefined>(undefined);
  const restartTimerRef = useRef<number | undefined>(undefined);
  const audioStopRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
  }, []);

  const stop = useCallback(() => {
    sessionActiveRef.current = false;
    expectingReplyRef.current = false;
    sawGeneratingRef.current = false;
    window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = undefined;
    try {
      recognitionRef.current?.abort();
    } catch {
      // Already stopped; nothing to abort.
    }
    recognitionRef.current = undefined;
    audioStopRef.current?.();
    audioStopRef.current = undefined;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setInterimTranscript('');
    setErrorCode(undefined);
    setStatus('idle');
  }, []);

  // Stop on unmount so the mic and any spoken reply never outlive the button.
  useEffect(() => () => stop(), [stop]);

  const startListening = useCallback(() => {
    if (!sessionActiveRef.current) return;
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      setErrorCode('MICROPHONE_NOT_SUPPORTED');
      setStatus('error');
      sessionActiveRef.current = false;
      return;
    }
    // Never listen over dictation or a voice-message recording.
    if (useChatInputStore.getState().activeAudioInputMode !== undefined) {
      sessionActiveRef.current = false;
      setStatus('idle');
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang =
      i18n.language || (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) finalText += transcript;
        else interim += transcript;
      }
      if (interim) setInterimTranscript(interim);
      const spoken = finalText.trim();
      if (!spoken) return;
      setInterimTranscript('');
      // Stop listening before sending: the spoken reply must not be heard as input.
      expectingReplyRef.current = true;
      try {
        recognition.stop();
      } catch {
        // Already stopped.
      }
      recognitionRef.current = undefined;
      insertTranscriptIntoEditor(useChatInputStore.getState().editor, spoken);
      sawGeneratingRef.current = false;
      setStatus('thinking');
      useChatInputStore.getState().handleSendButton();
    };
    recognition.onerror = (event) => {
      const code = event.error;
      // `aborted` is our own stop; `no-speech` just ends the session quietly.
      if (code === 'aborted' || code === 'no-speech') return;
      setErrorCode(
        code === 'not-allowed' || code === 'service-not-allowed'
          ? 'MICROPHONE_PERMISSION_DENIED'
          : 'SPEECH_SERVICE_ERROR',
      );
      sessionActiveRef.current = false;
      setStatus('error');
    };
    recognition.onend = () => {
      recognitionRef.current = undefined;
      // Silence ends a non-continuous session; keep the conversation going.
      if (
        !sessionActiveRef.current ||
        expectingReplyRef.current ||
        statusRef.current !== 'listening'
      )
        return;
      restartTimerRef.current = window.setTimeout(() => {
        if (sessionActiveRef.current && statusRef.current === 'listening') startListening();
      }, RELISTEN_DELAY_MS);
    };
    recognitionRef.current = recognition;
    expectingReplyRef.current = false;
    setInterimTranscript('');
    setStatus('listening');
    try {
      recognition.start();
    } catch {
      recognitionRef.current = undefined;
      setErrorCode('SPEECH_SERVICE_ERROR');
      setStatus('error');
      sessionActiveRef.current = false;
    }
  }, [i18n.language]);

  const speakReply = useCallback(
    async (text: string) => {
      const clean = stripMarkdownForSpeech(text);
      if (!clean) {
        startListening();
        return;
      }
      setStatus('speaking');
      // 1. Server TTS with the user's own provider keys.
      const synthesized = await synthesizeSpeech({ input: clean, model: ttsModel, voice: ttsVoice });
      if (!sessionActiveRef.current) return;
      if (synthesized) {
        const playback = playBase64Audio(synthesized.audioBase64, synthesized.mimeType);
        audioStopRef.current = playback.stop;
        await playback.done;
        audioStopRef.current = undefined;
        if (!sessionActiveRef.current) return;
        startListening();
        return;
      }
      // 2. Browser voices need no key and always work where supported.
      const browserSpeech = speakWithBrowser(clean, i18n.language);
      if (browserSpeech) {
        await browserSpeech.done;
        if (!sessionActiveRef.current) return;
        startListening();
        return;
      }
      // 3. Nothing can speak — keep the conversation going in text.
      startListening();
    },
    [i18n.language, startListening, ttsModel, ttsVoice],
  );

  // When a voice turn finishes, read the fresh reply aloud, then listen again.
  useEffect(() => {
    if (!sessionActiveRef.current || status !== 'thinking') return;
    if (generating) {
      sawGeneratingRef.current = true;
      return;
    }
    if (!sawGeneratingRef.current) {
      // The send was accepted but generation hasn't started yet; don't give up early.
      const timer = window.setTimeout(() => {
        if (
          sessionActiveRef.current &&
          statusRef.current === 'thinking' &&
          !sawGeneratingRef.current
        )
          startListening();
      }, GENERATION_START_TIMEOUT_MS);
      return () => window.clearTimeout(timer);
    }
    if (lastAssistant && lastAssistant.id !== knownLastAssistantIdRef.current) {
      knownLastAssistantIdRef.current = lastAssistant.id;
      void speakReply(lastAssistant.content);
      return;
    }
    // Generation ended with no new reply (error, empty, or stopped): give the
    // message list a moment to settle, then go back to listening.
    const timer = window.setTimeout(() => {
      if (!sessionActiveRef.current || statusRef.current !== 'thinking') return;
      const latest = readLastAssistantMessage();
      if (latest && latest.id !== knownLastAssistantIdRef.current) {
        knownLastAssistantIdRef.current = latest.id;
        void speakReply(latest.content);
      } else {
        startListening();
      }
    }, REPLY_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [generating, lastAssistant, speakReply, startListening, status]);

  // Dictation or voice message starting ends the voice session (same mic).
  useEffect(() => {
    if (activeAudioInputMode !== undefined && sessionActiveRef.current) stop();
  }, [activeAudioInputMode, stop]);

  const start = useCallback(() => {
    if (!supported) {
      setErrorCode('MICROPHONE_NOT_SUPPORTED');
      setStatus('error');
      return;
    }
    if (
      useChatInputStore.getState().sendButtonProps?.generating ||
      useChatInputStore.getState().activeAudioInputMode !== undefined
    )
      return;
    // Replies that predate this session are not ours to read aloud.
    knownLastAssistantIdRef.current = readLastAssistantMessage()?.id;
    sawGeneratingRef.current = false;
    setErrorCode(undefined);
    sessionActiveRef.current = true;
    startListening();
  }, [startListening, supported]);

  const toggle = useCallback(() => {
    if (status === 'idle' || status === 'error') start();
    else stop();
  }, [start, status, stop]);

  return {
    errorCode,
    generating,
    interimTranscript,
    otherAudioModeActive,
    start,
    status,
    stop,
    supported,
    toggle,
  };
};
