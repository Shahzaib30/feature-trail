import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { featureContext, featureIcon, featureIdOf } from '../src/featureItem';

describe('featureIcon', () => {
  it('warns about a feature that is out of date, finished or not', () => {
    expect(featureIcon({ stale: true }, false)).toBe('warning');
    expect(featureIcon({ stale: true }, true)).toBe('warning');
  });

  it('warns about a lesson file that cannot be used', () => {
    expect(featureIcon({ stale: false, lessonError: 'login.json: not valid JSON' }, false)).toBe('warning');
  });

  it('ticks a finished lesson', () => {
    expect(featureIcon({ stale: false }, true)).toBe('pass');
  });

  it('is a circle otherwise', () => {
    expect(featureIcon({ stale: false }, false)).toBe('circle-outline');
  });
});

describe('Start Here in the list', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'));
  const isStartHere = ({ command }: { command: string }) => command === 'featureTrail.startHere';

  it('is offered on a feature whose starting line is there, and only then', () => {
    const present = featureContext({ status: 'moved', currentLine: 3 });
    expect(featureContext({ status: 'exact', currentLine: 3 })).toBe(present);
    expect(featureContext({ status: 'missing' })).not.toBe(present);
    const entry = manifest.contributes.menus['view/item/context'].find(isStartHere);
    expect(entry.when).toBe(`view == featureTrail.features && viewItem == ${present}`);
  });

  it('has the icon that VS Code needs to show it beside the feature', () => {
    expect(manifest.contributes.commands.find(isStartHere).icon).toMatch(/^\$\(/);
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
