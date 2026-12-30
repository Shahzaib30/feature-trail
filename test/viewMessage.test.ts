import { describe, expect, it } from 'vitest';
import type { ResolvedFeature, TrailModel } from '../src/core/types';
import { viewMessage } from '../src/viewMessage';

const none: TrailModel = { state: 'none', features: [] };
const invalid: TrailModel = { state: 'invalid', error: 'index.json: not valid JSON', features: [] };
const newer: TrailModel = { state: 'newer', error: 'update Feature Trail', features: [] };
const empty: TrailModel = { state: 'ok', features: [] };
const filled: TrailModel = { state: 'ok', features: [{} as ResolvedFeature] };

// A closed terminal changes nothing: the text is about the list that is there.
describe.each([undefined, 'stopped'] as const)('with the list request %s', (list) => {
  it('says why the list cannot be shown', () => {
    expect(viewMessage(invalid, list)).toBe('index.json: not valid JSON');
  });

  it('says what to do when the list is empty', () => {
    expect(viewMessage(empty, list)).toBe('No features listed yet. Run /feature-trail in Claude Code.');
  });

  it('says nothing above a list, or where package.json has a welcome text', () => {
    for (const model of [filled, none, newer]) expect(viewMessage(model, list)).toBeUndefined();
  });
});

describe('while Claude writes the list', () => {
  it.each([none, invalid])('says so when there is no list to show ($state)', (model) => {
    expect(viewMessage(model, 'writing')).toBe(
      'Claude is writing the feature list. Look at the terminal. If Claude stopped, close the terminal.',
    );
  });

  it('says that a list that is there is being updated', () => {
    for (const model of [empty, filled]) {
      expect(viewMessage(model, 'writing')).toBe(
        'Claude is updating the feature list. Look at the terminal. If Claude stopped, close the terminal.',
      );
    }
  });

  it('leaves the welcome text for a newer list alone', () => {
    expect(viewMessage(newer, 'writing')).toBeUndefined();
  });
});
