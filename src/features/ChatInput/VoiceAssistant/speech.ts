// Browser-native speech helpers for the 4LE voice assistant.
//
// Listening uses the Web Speech API (no key, no server round-trip). Speaking
// prefers the server TTS route (see serverTts.ts, which spends the user's own
// configured provider keys) and falls back to the browser speech synthesis
// voice implemented here.

export interface SpeechRecognitionAlternative {
  readonly confidence: number;
  readonly transcript: string;
}

export interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternative;
}

export interface SpeechRecognitionResultList {
  readonly length: number;
  [index: number]: SpeechRecognitionResult;
}

export interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

export interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

export interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onaudioend: ((event: Event) => void) | null;
  onend: ((event: Event) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onstart: ((event: Event) => void) | null;
  abort: () => void;
  start: () => void;
  stop: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognition;

/** The browser speech-recognition constructor, or `undefined` where the browser has none. */
export const getSpeechRecognitionConstructor = (): SpeechRecognitionConstructor | undefined => {
  if (typeof window === 'undefined') return undefined;
  // Read off a cast, not a `Window` augmentation: newer TS DOM libs already
  // declare these members, and augmenting them would collide.
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** True when this browser can listen at all (Firefox, for example, cannot yet). */
export const isSpeechRecognitionSupported = (): boolean =>
  getSpeechRecognitionConstructor() !== undefined;

/** True when this browser can speak with its built-in voices. */
export const isBrowserSpeechSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Longest reply the assistant reads aloud (server TTS bills per character). */
export const MAX_SPEECH_CHARS = 3000;

/**
 * Turn assistant markdown into plain spoken words: drop code, images, links
 * (keeping their text), formatting marks and HTML, then collapse whitespace.
 */
export const stripMarkdownForSpeech = (text: string): string => {
  const cleaned = text
    .replace(/```[\S\s]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+[.)]\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > MAX_SPEECH_CHARS
    ? `${cleaned.slice(0, MAX_SPEECH_CHARS).trimEnd()}…`
    : cleaned;
};

export interface BrowserSpeechHandle {
  /** Resolves when the utterance finishes, errors, or is cancelled. */
  done: Promise<void>;
  stop: () => void;
}

/**
 * Speak with the browser's built-in voices. Returns `null` when the browser
 * has no speech synthesis. The caller owns stopping it.
 */
export const speakWithBrowser = (text: string, lang?: string): BrowserSpeechHandle | null => {
  if (!isBrowserSpeechSupported()) return null;
  const utterance = new SpeechSynthesisUtterance(text);
  if (lang) utterance.lang = lang;
  // Prefer a voice in the same language when one is loaded; otherwise the
  // browser falls back to its default voice.
  const voices = window.speechSynthesis.getVoices();
  const prefix = (lang || '').split('-')[0].toLowerCase();
  const match =
    voices.find((voice) => voice.lang.toLowerCase() === (lang || '').toLowerCase()) ||
    (prefix ? voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix)) : undefined);
  if (match) utterance.voice = match;

  let resolveDone: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  utterance.onend = () => resolveDone();
  utterance.onerror = () => resolveDone();
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return {
    done,
    stop: () => {
      window.speechSynthesis.cancel();
      resolveDone();
    },
  };
};
