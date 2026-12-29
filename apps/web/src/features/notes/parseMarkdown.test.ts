import { describe, expect, it } from 'vitest';
import { parseMarkdown } from './parseMarkdown';

describe('parseMarkdown', () => {
  it('does not swallow the rest of the document on single-line triple-backtick code', () => {
    const blocks = parseMarkdown(
      '```js const x = 1; ```\n\nFollowing paragraph.\n\n# Next Heading',
    );

    expect(blocks).toEqual([
      { kind: 'code', lang: 'js', lines: ['const x = 1;'] },
      { kind: 'paragraph', text: 'Following paragraph.' },
      { kind: 'heading', level: 1, text: 'Next Heading' },
    ]);
  });

  it('parses a table even when there is no blank line after the preceding paragraph', () => {
    const blocks = parseMarkdown(
      'Intro text\n| Col A | Col B |\n| --- | --- |\n| 1 | 2 |',
    );

    expect(blocks).toEqual([
      { kind: 'paragraph', text: 'Intro text' },
      { kind: 'table', headers: ['Col A', 'Col B'], rows: [['1', '2']] },
    ]);
  });

  it('does not treat prose containing | followed by --- as a table', () => {
    const blocks = parseMarkdown('Use A | B operator\n---\nNext line.');

    expect(blocks.some((b) => b.kind === 'table')).toBe(false);
  });
});
