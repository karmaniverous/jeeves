import { describe, expect, it } from 'vitest';

import { composeMarkdown } from './composeMarkdown.js';

describe('composeMarkdown', () => {
  it.each<[string, readonly string[], string]>([
    ['no parts', [], ''],
    ['only empty parts', ['', '\n', ' \t\n\n'], ''],
    ['one part', ['# A'], '# A\n'],
    ['two parts', ['# A', 'b'], '# A\n\nb\n'],
    [
      'leading and trailing blank lines',
      ['\n\n  \n# A\ntext\n\n\t\n', '\nb\n'],
      '# A\ntext\n\nb\n',
    ],
    ['empty parts dropped', ['a', '', '  \n', 'b'], 'a\n\nb\n'],
    ['CRLF to LF', ['a\r\nb\r\n', '\r\nc\r\n'], 'a\nb\n\nc\n'],
    [
      'inner blank lines and indentation kept',
      ['a\n\n\n  b  \n    code'],
      'a\n\n\n  b  \n    code\n',
    ],
    ['leading spaces on a content line kept', ['  indented\n'], '  indented\n'],
    [
      'front matter not interpreted',
      ['---\nx: 1\n---\nbody'],
      '---\nx: 1\n---\nbody\n',
    ],
    ['lone CR kept', ['a\rb'], 'a\rb\n'],
    ['a run of CRs before LF to LF', ['a\r\r\nb\r\r\r\n'], 'a\nb\n'],
  ])('%s', (_label, parts, expected) => {
    expect(composeMarkdown(parts)).toBe(expected);
  });

  it('is idempotent on its own output', () => {
    const once = composeMarkdown(['\n# A\r\n\r\n', 'b\n\n']);
    expect(composeMarkdown([once])).toBe(once);
  });
});
