// Server text-to-speech for the 4LE voice assistant.
//
// The app already ships a `lambda.tts.synthesize` route that renders speech
// through the user's own configured provider keys (OpenAI TTS by default, or
// whatever provider the model's built-in card names). This file is the only
// client caller: it asks the server to speak, then plays the returned audio.
// Anything that fails here (no provider key, no network, bad model) returns
// `null` so the caller can fall back to the browser's built-in voices.

import { lambdaClient } from '@/libs/trpc/client';

export interface SynthesizeSpeechParams {
  /** Plain spoken text (already stripped of markdown by the caller). */
  input: string;
  /** TTS model id from the user's own TTS settings, e.g. `tts-1`. */
  model: string;
  /** Agent's configured voice, e.g. `nova`; omitted means the model default. */
  voice?: string;
}

export interface SynthesizedSpeech {
  audioBase64: string;
  mimeType: string;
}

export const synthesizeSpeech = async ({
  input,
  model,
  voice,
}: SynthesizeSpeechParams): Promise<SynthesizedSpeech | null> => {
  try {
    const result = await lambdaClient.tts.synthesize.mutate({ input, model, voice });
    if (!result?.audioBase64) return null;
    return { audioBase64: result.audioBase64, mimeType: result.mimeType };
  } catch {
    return null;
  }
};

export interface AudioPlaybackHandle {
  /** Resolves when playback finishes, errors, or is stopped. */
  done: Promise<void>;
  stop: () => void;
}

/** Play base64 audio bytes in an `<audio>` element. The caller owns stopping it. */
export const playBase64Audio = (audioBase64: string, mimeType: string): AudioPlaybackHandle => {
  const bytes = Uint8Array.from(atob(audioBase64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const audio = new Audio(url);

  let resolveDone: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const finish = () => {
    URL.revokeObjectURL(url);
    resolveDone();
  };
  audio.onended = finish;
  audio.onerror = finish;
  void audio.play().catch(finish);

  return {
    done,
    stop: () => {
      audio.pause();
      finish();
    },
  };
};
