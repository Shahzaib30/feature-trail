import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addWords,
  claudeCommand,
  isOurEnd,
  copySkill,
  fileStamp,
  findOnPath,
  isRepeat,
  modelFrom,
  skillCurrent,
  skillInstalled,
  terminalName,
  validModel,
} from '../src/claude';

const SKILL_FILES = ['SKILL.md', 'check.mjs', 'example-lesson.json', 'format.md', 'lib.mjs'];
const skillSource = join(__dirname, '..', 'skill', 'feature-trail');

describe('claudeCommand', () => {
  const lesson = (featureId: string) => claudeCommand({ kind: 'lesson', featureId }, '');
  const add = (words: string) => claudeCommand({ kind: 'add', words }, '');

  it('asks for the feature list, for the lesson of one feature, or for a missing feature', () => {
    expect(claudeCommand({ kind: 'list' }, 'sonnet')).toBe('claude --model "sonnet" "/feature-trail"');
    expect(claudeCommand({ kind: 'lesson', featureId: 'add-note' }, '')).toBe('claude "/feature-trail add-note"');
    expect(claudeCommand({ kind: 'add', words: 'integrations' }, 'sonnet[1m]')).toBe(
      'claude --model "sonnet[1m]" "/feature-trail add integrations"',
    );
  });

  it('refuses an id that could run something else in the terminal', () => {
    expect(() => lesson('x"; rm -rf ~')).toThrow();
    expect(() => lesson('$(id)')).toThrow();
    expect(() => lesson('')).toThrow();
    expect(() => lesson('add-note\nrm -rf ~')).toThrow();
  });

  it('refuses words that could run something else in the terminal', () => {
    expect(() => add('a"; rm -rf ~')).toThrow();
    expect(() => add('$(id)')).toThrow();
    expect(() => add('a\nrm -rf ~')).toThrow();
    expect(() => add('   ')).toThrow();
  });

  it('refuses a model that is not a model name', () => {
    expect(() => claudeCommand({ kind: 'list' }, 'sonnet; rm -rf ~')).toThrow();
    expect(() => claudeCommand({ kind: 'list' }, 'a" "b')).toThrow();
  });
});

describe('isOurEnd', () => {
  const command = 'claude --model "sonnet" "/feature-trail add-note"';

  it('takes the command itself, also with space around it', () => {
    expect(isOurEnd(command, command)).toBe(true);
    expect(isOurEnd(`  ${command}\n`, command)).toBe(true);
  });

  it('takes a command line that is reported with other quoting', () => {
    expect(isOurEnd('claude --model sonnet /feature-trail add-note', command)).toBe(true);
  });

  it.each([undefined, '', '  ', 'ls', 'claude', 'cd /home/x/feature-trail'])('leaves another end alone (%o)', (ended) => {
    expect(isOurEnd(ended, command)).toBe(false);
  });
});

describe('validModel', () => {
  it('takes model names, ids of cloud providers, and nothing', () => {
    for (const name of [
      '',
      'sonnet',
      'claude-sonnet-5-6',
      'sonnet[1m]',
      'us.anthropic.claude-sonnet-5-6-v1:0',
      'a/b@c_d',
      'a'.repeat(100),
    ]) {
      expect(validModel(name), name).toBe(true);
    }
  });

  it('refuses anything else', () => {
    for (const name of ['son net', 'a"b', 'a`b', 'a$b', 'a;b', 'a\nb', 'sonnet\n', 'a'.repeat(101)]) {
      expect(validModel(name), name).toBe(false);
    }
  });
});

describe('modelFrom', () => {
  it('is the trimmed setting when that is a model name', () => {
    expect(modelFrom(' sonnet ')).toBe('sonnet');
    expect(modelFrom('  ')).toBe('');
  });

  it('is undefined for a setting that is not a model name', () => {
    expect(modelFrom('sonnet; rm -rf ~')).toBeUndefined();
    expect(modelFrom(5)).toBeUndefined();
    expect(modelFrom(null)).toBeUndefined();
    expect(modelFrom(undefined)).toBeUndefined();
  });
});

describe('addWords', () => {
  it('trims the text', () => {
    expect(addWords('  integrations  ')).toBe('integrations');
  });

  it('takes letters of any language, digits, spaces and a little punctuation', () => {
    for (const text of ['export clients to CSV, v2.1 +more/less_x-y', 'انضمام', 'intégrations', 'a'.repeat(80)]) {
      expect(addWords(text), text).toBe(text);
    }
    // An accent that is a character of its own is a mark.
    expect(addWords('inte\u0301grations')).toBe('inte\u0301grations');
  });

  it('refuses a blank or too long text', () => {
    expect(addWords('')).toBeUndefined();
    expect(addWords('   ')).toBeUndefined();
    expect(addWords('a'.repeat(81))).toBeUndefined();
  });

  it('refuses every character a shell could act on', () => {
    for (const char of [...'"\'$;!%&|<>(){}*?~#\\`', '\t', '\n', '\r', '\u201c', '\u201d']) {
      expect(addWords(`a${char}b`), JSON.stringify(char)).toBeUndefined();
    }
  });
});

describe('terminalName', () => {
  it('says which lesson the terminal is for, or that it is for the list or an added feature', () => {
    expect(terminalName({ kind: 'list' })).toBe('Feature Trail: feature list');
    expect(terminalName({ kind: 'lesson', featureId: 'add-note' })).toBe('Feature Trail: add-note');
    expect(terminalName({ kind: 'add', words: 'integrations' })).toBe('Feature Trail: add feature');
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
