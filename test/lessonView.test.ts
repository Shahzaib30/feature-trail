import { describe, expect, it } from 'vitest';
import type { Located, ResolvedFeature, Step } from '../src/core/types';
import { clampStep, lessonArrived, toLessonView } from '../src/lessonView';

const step = (id: string, located: Located = { status: 'exact', currentLine: 1 }): Step & Located => ({
  id,
  title: `Title ${id}`,
  kind: 'logic',
  file: 'a.js',
  line: 1,
  snippet: 'x',
  explain: `Explain ${id}`,
  example: `Example ${id}`,
  ...located,
});

function resolved(change: Partial<ResolvedFeature> = {}): ResolvedFeature {
  return {
    feature: {
      id: 'login',
      name: 'Login',
      summary: 'Lets a user sign in.',
      group: 'Features',
      start: { file: 'a.js', line: 1, snippet: 'x' },
    },
    start: { status: 'exact', currentLine: 1 },
    lesson: {
      lesson: {
        version: 1,
        id: 'login',
        name: 'Login',
        summary: 'Lets a user sign in.',
        example: 'A user signs in',
        steps: [step('first'), step('second'), step('third')],
        changes: [
          { want: 'Change the message', stepId: 'third', note: 'Edit the text.' },
          { want: 'Change the button', stepId: 'first', note: 'Edit the label.' },
        ],
      },
      steps: [step('first'), step('second', { status: 'moved', currentLine: 4 }), step('third', { status: 'missing' })],
    },
    stale: false,
    ...change,
  };
}

const state = { current: 0, done: [], claudeFound: true, command: 'claude "/feature-trail login"' };

describe('toLessonView', () => {
  it('points each common change at the index of its step', () => {
    expect(toLessonView(resolved(), state).changes).toEqual([
      { want: 'Change the message', stepIndex: 2, note: 'Edit the text.' },
      { want: 'Change the button', stepIndex: 0, note: 'Edit the label.' },
    ]);
  });

  it('carries the statuses, stale and the feature through', () => {
    const view = toLessonView(resolved({ stale: true, start: { status: 'missing' } }), { ...state, done: [0] });
    expect(view.steps.map(({ status }) => status)).toEqual(['exact', 'moved', 'missing']);
    expect(view).toMatchObject({
      featureId: 'login',
      name: 'Login',
      example: 'A user signs in',
      hasLesson: true,
      stale: true,
      startStatus: 'missing',
      done: [0],
      claudeFound: true,
      command: state.command,
    });
    expect(toLessonView(resolved(), state).stale).toBe(false);
  });

  it('keeps current inside the steps', () => {
    const current = (index: number) => toLessonView(resolved(), { ...state, current: index }).current;
    expect([current(1), current(9), current(-1)]).toEqual([1, 2, 0]);
  });

  it('has no steps without a lesson, and says why when its file is broken', () => {
    const none = toLessonView(resolved({ lesson: undefined }), { ...state, current: 2 });
    expect(none).toMatchObject({ hasLesson: false, steps: [], changes: [], current: 0 });
    expect(none.lessonError).toBeUndefined();
    const broken = toLessonView(resolved({ lesson: undefined, lessonError: 'login.json: not valid JSON' }), state);
    expect(broken).toMatchObject({ hasLesson: false, lessonError: 'login.json: not valid JSON', lessonNewer: false });
  });

  it('tells a lesson in a newer format apart from a broken one', () => {
    const newer = { lesson: undefined, lessonError: 'login.json: update Feature Trail', lessonNewer: true };
    expect(toLessonView(resolved(newer), state)).toMatchObject({ hasLesson: false, lessonNewer: true });
  });
});

describe('the writing status', () => {
  it('is passed through', () => {
    expect(toLessonView(resolved(), { ...state, writing: 'writing' }).writing).toBe('writing');
    expect(toLessonView(resolved({ lesson: undefined }), { ...state, writing: 'stopped' }).writing).toBe('stopped');
    expect(toLessonView(resolved(), state).writing).toBeUndefined();
  });
});

describe('lessonArrived', () => {
  const without = resolved({ lesson: undefined });
  const withLesson = resolved();

  it('is true only when a feature without a lesson has one now', () => {
    expect(lessonArrived(without, withLesson, true)).toBe(true);
    expect(lessonArrived(without, without, true)).toBe(false);
    expect(lessonArrived(withLesson, withLesson, true)).toBe(false);
    expect(lessonArrived(withLesson, without, true)).toBe(false);
  });

  it('is false while the panel is not in view, so that no code opens over what is being read', () => {
    expect(lessonArrived(without, withLesson, false)).toBe(false);
  });

  it('is false when no feature was shown before', () => {
    expect(lessonArrived(undefined, withLesson, true)).toBe(false);
  });
});

describe('clampStep', () => {
  it('returns 0 when there are no steps', () => {
    expect(clampStep(3, 0)).toBe(0);
  });
});
