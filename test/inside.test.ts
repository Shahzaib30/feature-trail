import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findInside } from '../src/core/inside';

let temp: string;
let root: string;

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'feature-trail-'));
  root = join(temp, 'project');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(temp, 'project-other'));
  writeFileSync(join(root, 'src/a.js'), '');
  writeFileSync(join(root, '..a.js'), '');
  writeFileSync(join(temp, 'project-other/secret.js'), '');
});

afterEach(() => rmSync(temp, { recursive: true, force: true }));

describe('findInside', () => {
  it('finds a file in the folder', async () => {
    expect(await findInside(root, 'src/a.js')).toEqual({ path: join(root, 'src/a.js') });
    expect(await findInside(root, '..a.js')).toEqual({ path: join(root, '..a.js') });
  });

  it('refuses a link that leads out of the folder', async () => {
    symlinkSync(join(temp, 'project-other/secret.js'), join(root, 'link.js'));
    symlinkSync(join(temp, 'project-other'), join(root, 'linked'));
    expect(await findInside(root, 'link.js')).toEqual({ problem: 'outside' });
    expect(await findInside(root, 'linked/secret.js')).toEqual({ problem: 'outside' });
    expect(await findInside(root, '../project-other/secret.js')).toEqual({ problem: 'outside' });
  });

  it('follows links that stay in the folder, and a folder that is itself a link', async () => {
    symlinkSync(join(root, 'src/a.js'), join(root, 'link.js'));
    symlinkSync(root, join(temp, 'shortcut'));
    expect(await findInside(root, 'link.js')).toEqual({ path: join(root, 'link.js') });
    expect(await findInside(join(temp, 'shortcut'), 'src/a.js')).toEqual({ path: join(temp, 'shortcut/src/a.js') });
  });

  it('says when the file is gone', async () => {
    expect(await findInside(root, 'gone.js')).toEqual({ problem: 'missing' });
  });
});
