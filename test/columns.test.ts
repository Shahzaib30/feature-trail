import { expect, it } from 'vitest';
import { columnsFor } from '../src/columns';

it('puts a new panel beside the code', () => {
  expect(columnsFor(undefined)).toEqual({ panel: 2, code: 1 });
});

it('keeps the panel where it is and never opens code on top of it', () => {
  expect(columnsFor(2)).toEqual({ panel: 2, code: 1 });
  expect(columnsFor(1)).toEqual({ panel: 1, code: 2 });
  expect(columnsFor(3)).toEqual({ panel: 3, code: 1 });
});
