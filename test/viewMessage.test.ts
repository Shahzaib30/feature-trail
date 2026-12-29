import { expect, it } from 'vitest';
import type { ResolvedFeature } from '../src/core/types';
import { viewMessage } from '../src/viewMessage';

it('says why the list cannot be shown', () => {
  expect(viewMessage({ state: 'invalid', error: 'index.json: not valid JSON', features: [] })).toBe(
    'index.json: not valid JSON',
  );
});

it('says what to do when the list is empty', () => {
  expect(viewMessage({ state: 'ok', features: [] })).toBe(
    'No features listed yet. Run /feature-trail in Claude Code.',
  );
});

it('says nothing above a list, or where package.json has a welcome text', () => {
  expect(viewMessage({ state: 'ok', features: [{} as ResolvedFeature] })).toBeUndefined();
  expect(viewMessage({ state: 'none', features: [] })).toBeUndefined();
  expect(viewMessage({ state: 'newer', error: 'update Feature Trail', features: [] })).toBeUndefined();
});
