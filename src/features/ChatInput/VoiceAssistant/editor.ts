// Insert a voice transcript into the chat composer.
//
// The send path reads the Lexical document directly (see
// `useChatInputStore.handleSendButton`), so text inserted here synchronously
// is what gets sent — no waiting on React state.

import type { IEditor } from '@lobehub/editor';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
} from 'lexical';

export const VOICE_ASSISTANT_UPDATE_TAG = 'voice-assistant';

/**
 * Append `text` at the end of the composer, separated from any existing draft
 * by a space. Returns `false` when there is no editor to write into.
 */
export const insertTranscriptIntoEditor = (
  editor: IEditor | null | undefined,
  text: string,
): boolean => {
  const lexicalEditor = editor?.getLexicalEditor();
  if (!lexicalEditor || !text) return false;

  lexicalEditor.update(
    () => {
      const root = $getRoot();
      const existing = root.getTextContent();
      let selection = $getSelection();
      if (!$isRangeSelection(selection)) {
        root.selectEnd();
        selection = $getSelection();
      }
      if ($isRangeSelection(selection)) {
        selection.insertText(existing ? ` ${text}` : text);
        return;
      }
      // No caret to write at (empty editor with no selection): append a line.
      const paragraph = $createParagraphNode();
      paragraph.append($createTextNode(existing ? ` ${text}` : text));
      root.append(paragraph);
    },
    { discrete: true, tag: VOICE_ASSISTANT_UPDATE_TAG },
  );
  return true;
};
