import { expect, it } from 'vitest';
import { viewTitle } from '../src/viewTitle';

it('says that only the first folder is shown when there are several', () => {
  expect(viewTitle(0)).toBe('Features');
  expect(viewTitle(1)).toBe('Features');
  expect(viewTitle(2)).toBe('Features (first folder only)');
});
