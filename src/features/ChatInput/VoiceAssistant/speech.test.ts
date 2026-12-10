import { describe, expect, it } from 'vitest';

import { stripMarkdownForSpeech } from './speech';

describe('stripMarkdownForSpeech', () => {
  it('drops code blocks and inline code marks', () => {
    expect(stripMarkdownForSpeech('Here is `code` and\n```js\nconst a = 1;\n```\ndone.')).toBe(
      'Here is code and done.',
    );
  });

  it('keeps link text and image alt text', () => {
    expect(
      stripMarkdownForSpeech('See [the guide](https://example.com) and ![a lion](lion.png).'),
    ).toBe('See the guide and a lion.');
  });

  it('strips headings, quotes, lists, and emphasis', () => {
    expect(
      stripMarkdownForSpeech('## Title\n> quoted\n- **bold** and *italic*\n1. first step'),
    ).toBe('Title quoted bold and italic first step');
  });

  it('truncates long replies', () => {
    const long = 'word '.repeat(1000);
    const spoken = stripMarkdownForSpeech(long);
    expect(spoken.length).toBeLessThanOrEqual(3001);
    expect(spoken.endsWith('…')).toBe(true);
  });

  it('returns an empty string for markup-only input', () => {
    expect(stripMarkdownForSpeech('```\ncode only\n```')).toBe('');
  });
});
