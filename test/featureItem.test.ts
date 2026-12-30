import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ResolvedLesson } from '../src/core/types';
import { FEATURE_LOOK, featureContext, featureIdOf, featureState } from '../src/featureItem';

describe('featureState', () => {
  const lesson = {} as ResolvedLesson;
  const lessonError = 'login.json: not valid JSON';

  it('is writing while Claude writes the lesson, whatever else is true', () => {
    expect(featureState({ stale: false }, false, 'writing')).toBe('writing');
    expect(featureState({ stale: false, lessonError }, false, 'writing')).toBe('writing');
    expect(featureState({ stale: true, lesson }, true, 'writing')).toBe('writing');
  });

  it('is not writing once the terminal was closed', () => {
    expect(featureState({ stale: false }, false, 'stopped')).toBe('none');
    expect(featureState({ stale: false, lesson }, false, 'stopped')).toBe('ready');
  });

  it('is broken when the lesson file cannot be used, also when code changed', () => {
    expect(featureState({ stale: false, lessonError }, false, undefined)).toBe('broken');
    expect(featureState({ stale: true, lessonError }, true, undefined)).toBe('broken');
  });

  it('is changed when code changed, finished or not, with a lesson or without', () => {
    expect(featureState({ stale: true, lesson }, true, undefined)).toBe('changed');
    expect(featureState({ stale: true, lesson }, false, undefined)).toBe('changed');
    expect(featureState({ stale: true }, false, undefined)).toBe('changed');
  });

  it('is finished when every step was read', () => {
    expect(featureState({ stale: false, lesson }, true, undefined)).toBe('finished');
  });

  it('is ready with a lesson, and none without', () => {
    expect(featureState({ stale: false, lesson }, false, undefined)).toBe('ready');
    expect(featureState({ stale: false }, false, undefined)).toBe('none');
  });
});

it('gives each state its icon and text', () => {
  expect(FEATURE_LOOK).toEqual({
    writing: { icon: 'loading~spin', text: 'being written…' },
    broken: { icon: 'warning', text: 'cannot be shown' },
    changed: { icon: 'warning', text: 'code changed' },
    finished: { icon: 'pass', text: 'finished' },
    ready: { icon: 'book', text: 'lesson ready' },
    none: { icon: 'dash', text: 'no lesson yet' },
  });
});

describe('Open First Line in the list', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'));
  const isStartHere = ({ command }: { command: string }) => command === 'featureTrail.startHere';

  it('is offered on a feature whose starting line is there, and only then', () => {
    const present = featureContext({ status: 'moved', currentLine: 3 });
    expect(featureContext({ status: 'exact', currentLine: 3 })).toBe(present);
    expect(featureContext({ status: 'missing' })).not.toBe(present);
    const entry = manifest.contributes.menus['view/item/context'].find(isStartHere);
    expect(entry.when).toBe(`view == featureTrail.features && viewItem == ${present}`);
  });

  it('has its title, and the icon that VS Code needs to show it beside the feature', () => {
    const command = manifest.contributes.commands.find(isStartHere);
    expect(command.title).toBe('Open First Line');
    expect(command.icon).toMatch(/^\$\(/);
  });
});

describe('featureIdOf', () => {
  it('takes an id, or the list item that a menu passes', () => {
    expect(featureIdOf('login')).toBe('login');
    expect(featureIdOf({ feature: { id: 'login' }, stale: false })).toBe('login');
  });

  it('finds nothing in anything else', () => {
    for (const target of [undefined, null, {}, { feature: undefined }, 3]) {
      expect(featureIdOf(target)).toBeUndefined();
    }
  });
});
