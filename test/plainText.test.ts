import { describe, expect, it } from 'vitest';
import { withoutLinks } from '../src/plainText';

/** How VS Code finds links in the text of a notification. */
const LINK = /\[([^\]]+)\]\(((?:https?:\/\/|command:|file:)[^)\s]+)(?: (["'])(.+?)(\3))?\)/i;

describe('withoutLinks', () => {
  it('takes the link out of a file name that holds a command', () => {
    const file = 'x [Fix this lesson](command:workbench.action.terminal.sendSequence?%7B%22text%22%3A%22id%22%7D).js';
    expect(file).toMatch(LINK);
    expect(withoutLinks(file)).not.toMatch(LINK);
    expect(withoutLinks(file)).toBe(
      'x [Fix this lesson] (command:workbench.action.terminal.sendSequence?%7B%22text%22%3A%22id%22%7D).js',
    );
  });

  it('takes out every link, also with a title or nested brackets', () => {
    const text = '[a](https://example.com) [b](command:x "title") [[c]](file:///etc)';
    expect(withoutLinks(text)).toBe('[a] (https://example.com) [b] (command:x "title") [[c]] (file:///etc)');
    expect(withoutLinks(text)).not.toMatch(LINK);
  });

  it('leaves the brackets of a Next.js path alone', () => {
    const message = 'The code changed: this line is no longer in app/[slug]/(shop)/page.tsx.';
    expect(withoutLinks(message)).toBe(message);
  });
});
