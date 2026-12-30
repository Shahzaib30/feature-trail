// Claude Code and the bundled skill. Nothing here may use 'vscode', so that the tests can load it.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { join, posix, win32 } from 'node:path';
import { ID_PATTERN } from '../skill/feature-trail/lib.mjs';

const SKILL_FILES = ['SKILL.md', 'format.md', 'example-lesson.json', 'check.mjs', 'lib.mjs'];

/** The command that writes the feature list, or the lesson of one feature. It is typed into a shell. */
export function claudeCommand(featureId?: string): string {
  if (featureId === undefined) return 'claude "/feature-trail"';
  if (!ID_PATTERN.test(featureId)) throw new Error(`Not a feature id: ${featureId}`);
  return `claude "/feature-trail ${featureId}"`;
}

/** What the terminal of a request is called, so that the reader can tell two of them apart. */
export const terminalName = (featureId?: string): string => `Feature Trail: ${featureId ?? 'feature list'}`;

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
