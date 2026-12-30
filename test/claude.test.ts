import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  claudeCommand,
  copySkill,
  fileStamp,
  findOnPath,
  isRepeat,
  skillCurrent,
  skillInstalled,
  terminalName,
} from '../src/claude';

const SKILL_FILES = ['SKILL.md', 'check.mjs', 'example-lesson.json', 'format.md', 'lib.mjs'];
const skillSource = join(__dirname, '..', 'skill', 'feature-trail');

describe('claudeCommand', () => {
  it('asks for the feature list, or for the lesson of one feature', () => {
    expect(claudeCommand()).toBe('claude "/feature-trail"');
    expect(claudeCommand('add-note')).toBe('claude "/feature-trail add-note"');
  });

  it('refuses an id that could run something else in the terminal', () => {
    expect(() => claudeCommand('x"; rm -rf ~')).toThrow();
    expect(() => claudeCommand('$(id)')).toThrow();
    expect(() => claudeCommand('')).toThrow();
    expect(() => claudeCommand('add-note\nrm -rf ~')).toThrow();
  });
});

describe('terminalName', () => {
  it('says which lesson the terminal is for, or that it is for the list', () => {
    expect(terminalName('add-note')).toBe('Feature Trail: add-note');
    expect(terminalName()).toBe('Feature Trail: feature list');
  });
});

describe('isRepeat', () => {
  const last = { command: 'claude "/feature-trail login"', time: 10_000 };

  it('is true for the same command within 5 seconds', () => {
    expect(isRepeat(last.command, 10_000, last)).toBe(true);
    expect(isRepeat(last.command, 14_999, last)).toBe(true);
  });

  it('is false once 5 seconds have passed', () => {
    expect(isRepeat(last.command, 15_000, last)).toBe(false);
  });

  it('is false for another command, and for the first one', () => {
    expect(isRepeat('claude "/feature-trail checkout"', 10_100, last)).toBe(false);
    expect(isRepeat(last.command, 10_100, undefined)).toBe(false);
  });

  it('is false when the clock was set back', () => {
    expect(isRepeat(last.command, 9_000, last)).toBe(false);
  });
});

describe('findOnPath', () => {
  it('returns the first folder on the path that has the program', () => {
    expect(findOnPath('claude', '/a:/b', 'linux', (p) => p === '/a/claude' || p === '/b/claude')).toBe('/a/claude');
  });

  it('tries .cmd and .exe on Windows', () => {
    const find = (file: string) => findOnPath('claude', 'C:\\a;C:\\b', 'win32', (p) => p === file);
    expect(find('C:\\b\\claude.cmd')).toBe('C:\\b\\claude.cmd');
    expect(find('C:\\b\\claude.exe')).toBe('C:\\b\\claude.exe');
  });

  it('finds nothing without a path', () => {
    expect(findOnPath('claude', undefined, 'linux', () => true)).toBeUndefined();
    expect(findOnPath('claude', '', 'linux', () => true)).toBeUndefined();
  });
});

describe('the installed skill', () => {
  let temp: string;
  let dest: string;

  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'feature-trail-'));
    dest = join(temp, 'skills', 'feature-trail');
  });

  afterEach(() => rm(temp, { recursive: true, force: true }));

  it('is a copy of the skill files', async () => {
    await copySkill(skillSource, dest);
    expect((await readdir(dest)).sort()).toEqual(SKILL_FILES);
    for (const name of SKILL_FILES) {
      expect(await readFile(join(dest, name), 'utf8')).toBe(await readFile(join(skillSource, name), 'utf8'));
    }
  });

  it('takes nothing else from the source folder', async () => {
    const source = join(temp, 'source');
    await mkdir(source);
    for (const name of [...SKILL_FILES, 'notes.txt']) await writeFile(join(source, name), name);
    await copySkill(source, dest);
    expect((await readdir(dest)).sort()).toEqual(SKILL_FILES);
  });

  it('replaces an older version and leaves other files alone', async () => {
    await mkdir(dest, { recursive: true });
    await writeFile(join(dest, 'SKILL.md'), 'old');
    await writeFile(join(dest, 'mine.txt'), 'keep');
    await copySkill(skillSource, dest);
    expect(await readFile(join(dest, 'SKILL.md'), 'utf8')).toBe(await readFile(join(skillSource, 'SKILL.md'), 'utf8'));
    expect(await readFile(join(dest, 'mine.txt'), 'utf8')).toBe('keep');
  });

  it('counts as installed only when every file is there', async () => {
    expect(skillInstalled(dest)).toBe(false);
    await copySkill(skillSource, dest);
    expect(skillInstalled(dest)).toBe(true);
    await rm(join(dest, 'check.mjs'));
    expect(skillInstalled(dest)).toBe(false);
  });

  it('is current only when every file has the same bytes', async () => {
    expect(skillCurrent(skillSource, dest)).toBe(false);
    await copySkill(skillSource, dest);
    expect(skillCurrent(skillSource, dest)).toBe(true);
    await writeFile(join(dest, 'lib.mjs'), 'old');
    expect(skillCurrent(skillSource, dest)).toBe(false);
    await rm(join(dest, 'lib.mjs'));
    expect(skillCurrent(skillSource, dest)).toBe(false);
  });
});

describe('fileStamp', () => {
  let temp: string;

  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'feature-trail-'));
  });

  afterEach(() => rm(temp, { recursive: true, force: true }));

  it('is undefined for a missing file', () => {
    expect(fileStamp(join(temp, 'none.json'))).toBeUndefined();
  });

  it('changes when the file is written again with another length', async () => {
    const file = join(temp, 'index.json');
    await writeFile(file, 'one');
    const before = fileStamp(file);
    expect(before).toMatch(/^[\d.]+:3$/);
    await writeFile(file, 'longer');
    expect(fileStamp(file)).not.toBe(before);
  });
});
