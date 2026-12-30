import { describe, expect, it } from 'vitest';
import { groupNames } from '../src/featureGroups';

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
