import { describe, expect, it, vi } from 'vitest';
import { ID_PATTERN } from '../skill/feature-trail/lib.mjs';
import type { ResolvedFeature, TrailModel } from '../src/core/types';
import { askKey, blockedByLesson, blockedByList, isWritten, LIST_KEY, Writing } from '../src/writing';

function create() {
  const onChange = vi.fn();
  return { writing: new Writing(onChange), onChange };
}

describe('Writing', () => {
  it('knows nothing at first', () => {
    expect(create().writing.status('a')).toBeUndefined();
  });

  it('is writing after a start', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    expect(writing.status('a')).toBe('writing');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('does not report a second start, which changes no status', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    writing.start('a', '1:1');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('is stopped after a stop, and writing again after a new start', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    writing.stop('a');
    expect(writing.status('a')).toBe('stopped');
    expect(onChange).toHaveBeenCalledTimes(2);
    writing.stop('a');
    expect(onChange).toHaveBeenCalledTimes(2);
    writing.start('a', undefined);
    expect(writing.status('a')).toBe('writing');
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('ignores a stop of an unknown key', () => {
    const { writing, onChange } = create();
    writing.stop('b');
    expect(writing.status('b')).toBeUndefined();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('forgets the keys that are done and returns them', () => {
    const { writing, onChange } = create();
    writing.start('a', '1:1');
    writing.start('b', undefined);
    writing.start('c', '3:3');
    onChange.mockClear();
    const done = vi.fn((key: string) => key !== 'b');
    expect(writing.settle(done)).toEqual(['a', 'c']);
    expect(done.mock.calls).toEqual([
      ['a', '1:1'],
      ['b', undefined],
      ['c', '3:3'],
    ]);
    expect(writing.status('a')).toBeUndefined();
    expect(writing.status('b')).toBe('writing');
    expect(writing.status('c')).toBeUndefined();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('reports nothing when settling removes nothing', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    onChange.mockClear();
    expect(writing.settle(() => false)).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('settles a stopped key too', () => {
    const { writing } = create();
    writing.start('a', undefined);
    writing.stop('a');
    expect(writing.settle(() => true)).toEqual(['a']);
    expect(writing.status('a')).toBeUndefined();
  });

  it('keeps keys apart', () => {
    const { writing } = create();
    writing.start('a', undefined);
    writing.start('b', undefined);
    writing.stop('a');
    expect(writing.status('a')).toBe('stopped');
    expect(writing.status('b')).toBe('writing');
  });

  it('says that Claude exited, and reports the change once', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    onChange.mockClear();
    writing.stop('a', 'exited');
    expect(writing.status('a')).toBe('stopped');
    expect(writing.stoppedBy('a')).toBe('exited');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('takes a stop without a reason as a closed terminal', () => {
    const { writing } = create();
    writing.start('a', undefined);
    expect(writing.stoppedBy('a')).toBeUndefined();
    writing.stop('a');
    expect(writing.stoppedBy('a')).toBe('closed');
  });

  it('keeps the first reason of a stop', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    writing.stop('a', 'exited');
    writing.stop('a');
    expect(writing.stoppedBy('a')).toBe('exited');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('does not bring back a settled key when its command ends', () => {
    const { writing, onChange } = create();
    writing.start('a', undefined);
    writing.settle(() => true);
    onChange.mockClear();
    writing.stop('a', 'exited');
    writing.stop('never', 'exited');
    expect(writing.status('a')).toBeUndefined();
    expect(writing.stoppedBy('a')).toBeUndefined();
    expect(writing.status('never')).toBeUndefined();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('forgets why it stopped on a new start', () => {
    const { writing } = create();
    writing.start('a', undefined);
    writing.stop('a', 'exited');
    writing.start('a', undefined);
    expect(writing.stoppedBy('a')).toBeUndefined();
  });

  it('settles a key whose command ended, once its file is there', () => {
    const { writing } = create();
    writing.start('a', undefined);
    writing.stop('a', 'exited');
    expect(writing.settle(() => true)).toEqual(['a']);
    expect(writing.status('a')).toBeUndefined();
    expect(writing.stoppedBy('a')).toBeUndefined();
  });

  it('says that a lesson is being written only while one is', () => {
    const { writing } = create();
    expect(writing.lessonWriting()).toBe(false);
    writing.start(LIST_KEY, undefined);
    expect(writing.lessonWriting()).toBe(false);
    writing.start('a', undefined);
    expect(writing.lessonWriting()).toBe(true);
    writing.stop('a');
    expect(writing.lessonWriting()).toBe(false);
    writing.start('b', undefined);
    expect(writing.lessonWriting()).toBe(true);
    writing.settle((key) => key === 'b');
    expect(writing.lessonWriting()).toBe(false);
  });

  it('has a key for the list that is not a feature id', () => {
    expect(ID_PATTERN.test(LIST_KEY)).toBe(false);
  });
});

describe('askKey', () => {
  it('is the feature id for a lesson, and the key of the list otherwise', () => {
    expect(askKey({ kind: 'lesson', featureId: 'login' })).toBe('login');
    expect(askKey({ kind: 'list' })).toBe(LIST_KEY);
    expect(askKey({ kind: 'add', words: 'login' })).toBe(LIST_KEY);
  });
});

describe('blockedByList', () => {
  const lesson = { kind: 'lesson', featureId: 'login' } as const;

  it('blocks a lesson while the list is being written', () => {
    expect(blockedByList(lesson, 'writing')).toBe(true);
  });

  it('lets a lesson through once the list request is stopped or over', () => {
    expect(blockedByList(lesson, 'stopped')).toBe(false);
    expect(blockedByList(lesson, undefined)).toBe(false);
  });

  it('never blocks a request for the list', () => {
    expect(blockedByList({ kind: 'list' }, 'writing')).toBe(false);
    expect(blockedByList({ kind: 'add', words: 'integrations' }, 'writing')).toBe(false);
  });
});

describe('blockedByLesson', () => {
  const list = { kind: 'list' } as const;
  const add = { kind: 'add', words: 'integrations' } as const;

  it('blocks a request for the list while a lesson is being written', () => {
    expect(blockedByLesson(list, true)).toBe(true);
    expect(blockedByLesson(add, true)).toBe(true);
  });

  it('lets a request for the list through when the only lesson is stopped', () => {
    const { writing } = create();
    writing.start('login', undefined);
    writing.stop('login');
    expect(blockedByLesson(list, writing.lessonWriting())).toBe(false);
    expect(blockedByLesson(add, writing.lessonWriting())).toBe(false);
  });

  it('never blocks a lesson', () => {
    expect(blockedByLesson({ kind: 'lesson', featureId: 'login' }, true)).toBe(false);
  });
});

describe('isWritten', () => {
  const feature = (extra: Partial<ResolvedFeature> = {}): ResolvedFeature => ({
    feature: {
      id: 'login',
      name: 'Log in',
      summary: 'Signs a user in.',
      group: 'Features',
      start: { file: 'a.ts', line: 1, snippet: 'x' },
    },
    start: { status: 'exact', currentLine: 1 },
    stale: false,
    ...extra,
  });
  const lesson: ResolvedFeature['lesson'] = {
    lesson: { version: 1, id: 'login', name: 'Log in', summary: '', example: '', steps: [], changes: [] },
    steps: [],
  };
  const model = (...features: ResolvedFeature[]): TrailModel => ({ state: 'ok', features });
  const now = (stamp: string | undefined) => () => stamp;

  it('is false while there is no lesson', () => {
    expect(isWritten('login', undefined, model(feature()), now('2:2'))).toBe(false);
  });

  it('is false while the lesson is the one there was before', () => {
    expect(isWritten('login', '1:1', model(feature({ lesson })), now('1:1'))).toBe(false);
  });

  it('is true for a lesson with a new stamp', () => {
    expect(isWritten('login', undefined, model(feature({ lesson })), now('2:2'))).toBe(true);
    expect(isWritten('login', '1:1', model(feature({ lesson })), now('2:2'))).toBe(true);
  });

  it('is false for a lesson that could not be used', () => {
    expect(isWritten('login', undefined, model(feature({ lessonError: 'Not JSON.' })), now('2:2'))).toBe(false);
  });

  it('is false for a feature that is not in the model', () => {
    expect(isWritten('logout', undefined, model(feature({ lesson })), now('2:2'))).toBe(false);
  });

  it('looks at the lesson file of the key', () => {
    const stampNow = vi.fn(() => '2:2');
    isWritten('login', '1:1', model(feature({ lesson })), stampNow);
    expect(stampNow).toHaveBeenCalledWith('login');
  });

  it('is true for a list that was written again', () => {
    expect(isWritten(LIST_KEY, undefined, model(), now('2:2'))).toBe(true);
    expect(isWritten(LIST_KEY, '1:1', model(), now('2:2'))).toBe(true);
  });

  it('is false for a list that is unchanged or cannot be used', () => {
    expect(isWritten(LIST_KEY, '1:1', model(), now('1:1'))).toBe(false);
    expect(isWritten(LIST_KEY, '1:1', { state: 'invalid', features: [] }, now('2:2'))).toBe(false);
  });
});
