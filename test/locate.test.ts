import { describe, expect, it } from 'vitest';
import { locateSnippet } from '../skill/feature-trail/lib.mjs';

const snippet = 'async function onSubmit(';
const src = 'a\n  async function onSubmit(e) {\nb\n';

describe('locateSnippet', () => {
  it('finds the snippet on the stated line', () => {
    expect(locateSnippet(src, 2, snippet)).toEqual({ status: 'exact', line: 2 });
  });

  it('follows the snippet after lines were added above it', () => {
    expect(locateSnippet('x\n' + src, 2, snippet)).toEqual({ status: 'moved', line: 3 });
  });

  it('reports a snippet that is gone as missing', () => {
    expect(locateSnippet('a\nb\n', 2, snippet)).toEqual({ status: 'missing' });
    expect(locateSnippet('', 1, 'x')).toEqual({ status: 'missing' });
  });

  it('ignores Windows line endings and indentation', () => {
    expect(locateSnippet(src.replace(/\n/g, '\r\n'), 2, snippet).status).toBe('exact');
    expect(locateSnippet('a\n\t\tasync function onSubmit(e) {\n', 2, snippet).status).toBe('exact');
  });

  it('picks the match nearest the stated line, the earlier one on a tie', () => {
    expect(locateSnippet('m\nq\nq\nq\nm\n', 4, 'm')).toEqual({ status: 'moved', line: 5 });
    expect(locateSnippet('m\nq\nm\n', 2, 'm')).toEqual({ status: 'moved', line: 1 });
  });

  it('finds the snippet when the stated line is past the end', () => {
    expect(locateSnippet(src, 99, snippet)).toEqual({ status: 'moved', line: 2 });
  });
});
