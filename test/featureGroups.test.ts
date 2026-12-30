import { describe, expect, it } from 'vitest';
import { groupDescription, groupNames, startsOpen } from '../src/featureGroups';

const names = (...groups: string[]) => groupNames(groups.map((group) => ({ group })));

describe('groupNames', () => {
  it('names each group once, in order of first appearance', () => {
    expect(names('Clients', 'Billing', 'Clients')).toEqual(['Clients', 'Billing']);
  });

  it.each(['Behind the scenes', 'Behind the Scenes'])('puts %s last', (behind) => {
    expect(names(behind, 'Clients')).toEqual(['Clients', behind]);
  });

  it('gives no names for no features', () => {
    expect(names()).toEqual([]);
  });

  it('keeps the order of a list written by version 0.1', () => {
    expect(names('Features', 'Behind the scenes')).toEqual(['Features', 'Behind the scenes']);
  });
});

describe('groupDescription', () => {
  it('counts the features', () => {
    expect(groupDescription(1)).toBe('1 feature');
    expect(groupDescription(6)).toBe('6 features');
  });
});

describe('startsOpen', () => {
  it('opens every group of a short list, and only the first of a long one', () => {
    expect(startsOpen(1, 20)).toBe(true);
    expect(startsOpen(1, 21)).toBe(false);
    expect(startsOpen(0, 80)).toBe(true);
  });
});
