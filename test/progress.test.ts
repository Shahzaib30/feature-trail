import { describe, expect, it } from 'vitest';
import { Progress } from '../src/progress';

function fakeMemento() {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string, fallback: T) => (values.has(key) ? (values.get(key) as T) : fallback),
    update: (key: string, value: unknown) => void values.set(key, value),
  };
}

describe('Progress', () => {
  it('is finished when every step is done, in any order', () => {
    const progress = new Progress(fakeMemento());
    progress.markDone('a', 2);
    progress.markDone('a', 0);
    expect(progress.isFinished('a', 3)).toBe(false);
    progress.markDone('a', 1);
    expect(progress.isFinished('a', 3)).toBe(true);
  });

  it('stores a step once', () => {
    const progress = new Progress(fakeMemento());
    progress.markDone('a', 1);
    progress.markDone('a', 1);
    expect(progress.done('a')).toEqual([1]);
  });

  it('keeps features apart', () => {
    const progress = new Progress(fakeMemento());
    progress.markDone('a', 0);
    expect(progress.done('b')).toEqual([]);
    expect(progress.isFinished('b', 1)).toBe(false);
  });

  it('is never finished without steps', () => {
    expect(new Progress(fakeMemento()).isFinished('a', 0)).toBe(false);
  });

  it('is not finished when the lesson has grown', () => {
    const progress = new Progress(fakeMemento());
    progress.markDone('a', 0);
    expect(progress.isFinished('a', 1)).toBe(true);
    expect(progress.isFinished('a', 2)).toBe(false);
  });

  it('is kept in the memento', () => {
    const memento = fakeMemento();
    new Progress(memento).markDone('a', 0);
    expect(new Progress(memento).done('a')).toEqual([0]);
  });
});
