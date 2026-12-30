// Claude Code and the bundled skill. Nothing here may use 'vscode', so that the tests can load it.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { join, posix, win32 } from 'node:path';
import { ID_PATTERN } from '../skill/feature-trail/lib.mjs';

const SKILL_FILES = ['SKILL.md', 'format.md', 'example-lesson.json', 'check.mjs', 'lib.mjs'];

/** What can be asked of Claude Code. */
export type Ask = { kind: 'list' } | { kind: 'lesson'; featureId: string } | { kind: 'add'; words: string };

// Both go to a shell inside double quotes, where none of these characters means anything.
const MODEL_PATTERN = /^[A-Za-z0-9.\-_:/@[\]]{0,100}$/;
const WORDS_PATTERN = /^[\p{L}\p{M}\p{Nd} \-_,./+]{1,80}$/u;

/** Empty stands for Claude Code's own default model. */
export const validModel = (value: string): boolean => MODEL_PATTERN.test(value);

/** The model to use for a value of the setting, or undefined when that is not a model name. */
export function modelFrom(setting: unknown): string | undefined {
  if (typeof setting !== 'string') return undefined;
  const model = setting.trim();
  return validModel(model) ? model : undefined;
}

/** The words that say which feature is missing, trimmed, or undefined when they may not be used. */
export function addWords(input: string): string | undefined {
  const words = input.trim();
  return WORDS_PATTERN.test(words) ? words : undefined;
}

/** The command that does what was asked. It is typed into a shell, so this is the last check of its parts. */
export function claudeCommand(ask: Ask, model: string): string {
  if (!validModel(model)) throw new Error(`Not a model name: ${model}`);
  const option = model === '' ? '' : ` --model "${model}"`;
  return `claude${option} "/feature-trail${argument(ask)}"`;
}

/**
 * Whether a command that ended in the terminal is the one that was started there. The terminal has the
 * keyboard, so a bare Enter or Ctrl+C ends a command too. VS Code may report ours with other quoting.
 */
export function isOurEnd(endedCommandLine: string | undefined, command: string): boolean {
  if (endedCommandLine === undefined) return false;
  const ended = endedCommandLine.trim();
  // A line such as `cd ~/feature-trail` names the command's words too, but does not start Claude.
  return ended === command || (ended.startsWith('claude') && ended.includes('/feature-trail'));
}

function argument(ask: Ask): string {
  switch (ask.kind) {
    case 'list':
      return '';
    case 'lesson':
      if (!ID_PATTERN.test(ask.featureId)) throw new Error(`Not a feature id: ${ask.featureId}`);
      return ` ${ask.featureId}`;
    case 'add': {
      const words = addWords(ask.words);
      if (words === undefined) throw new Error(`Not words to add a feature by: ${ask.words}`);
      return ` add ${words}`;
    }
  }
}

/** What the terminal of a request is called, so that the reader can tell two of them apart. */
export function terminalName(ask: Ask): string {
  const what = { list: 'feature list', add: 'add feature' };
  return `Feature Trail: ${ask.kind === 'lesson' ? ask.featureId : what[ask.kind]}`;
}

const REPEAT_WINDOW = 5000;

export interface ClaudeRequest {
  command: string;
  /** In milliseconds. */
  time: number;
}

/** Whether this is the last request again, as from a double click. Running it would start a second Claude. */
export function isRepeat(command: string, now: number, last: ClaudeRequest | undefined): boolean {
  if (last?.command !== command) return false;
  const age = now - last.time;
  // The age is negative when the clock was set back.
  return age >= 0 && age < REPEAT_WINDOW;
}

/** Where a program is, looking through the folders of a PATH value in order. */
export function findOnPath(
  name: string,
  pathVar: string | undefined,
  platform: NodeJS.Platform,
  exists: (path: string) => boolean,
): string | undefined {
  const windows = platform === 'win32';
  const path = windows ? win32 : posix;
  const names = windows ? [`${name}.cmd`, `${name}.exe`] : [name];
  const folders = pathVar?.split(path.delimiter).filter(Boolean) ?? [];
  return folders.flatMap((folder) => names.map((file) => path.join(folder, file))).find(exists);
}

/** Whether Claude Code can be run now. It may have been installed since VS Code started. */
export const claudeFound = (): boolean =>
  findOnPath('claude', process.env.PATH, process.platform, existsSync) !== undefined;

/** Copies the skill, replacing an older version. */
export async function copySkill(srcDir: string, destDir: string): Promise<void> {
  await mkdir(destDir, { recursive: true });
  await Promise.all(SKILL_FILES.map((file) => copyFile(join(srcDir, file), join(destDir, file))));
}

export const skillInstalled = (destDir: string): boolean =>
  SKILL_FILES.every((file) => existsSync(join(destDir, file)));

/** Whether the installed skill is the one this version of the extension brings. */
export function skillCurrent(srcDir: string, destDir: string): boolean {
  return SKILL_FILES.every((file) => {
    try {
      return readFileSync(join(srcDir, file)).equals(readFileSync(join(destDir, file)));
    } catch {
      return false;
    }
  });
}

/** Changes when a file is written again. Undefined when the file cannot be read. */
export function fileStamp(path: string): string | undefined {
  try {
    const { mtimeMs, size } = statSync(path);
    return `${mtimeMs}:${size}`;
  } catch {
    return undefined;
  }
}
