// Checks that the files in .featuretrail/ are valid and point at real lines.
// Usage: node check.mjs [project root] [--finish]
// With --finish, a finished feature list in the work file is put in place before the check.
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { locateSnippet, MAX_BYTES, parseJson, validateIndex, validateLesson } from './lib.mjs';

/** @typedef {import('../../src/core/types').Anchor} Anchor */

const FOLDER = '.featuretrail';
const INDEX = `${FOLDER}/index.json`;
// The list is built here and replaces the index only when it is finished.
const WORK = `${FOLDER}/index.next.json`;

/**
 * @param {string} root the project folder that holds .featuretrail/
 * @returns {{ problems: string[], warnings: string[], summary: string }}
 *   `summary` is empty when there are problems.
 */
export function runCheck(root) {
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const warnings = [];
  let lessons = 0;
  // Reported last: a lesson step says more about what to fix than the list's start line.
  /** @type {string[]} */
  const startProblems = [];

  const index = readJson(root, INDEX, validateIndex, problems);
  for (const [i, feature] of (index?.features ?? []).entries()) {
    checkAnchor(root, feature.start, `${INDEX}: features[${i}].start`, startProblems);
    if (feature.lesson === undefined) continue;

    const lessonPath = `${FOLDER}/${feature.lesson}`;
    const lesson = readJson(root, lessonPath, validateLesson, problems);
    if (!lesson) continue;
    lessons += 1;
    if (lesson.id !== feature.id) {
      problems.push(`${lessonPath}: id "${lesson.id}" does not match feature "${feature.id}"`);
    }
    for (const step of lesson.steps) {
      checkAnchor(root, step, `${lessonPath}: step ${step.id}`, problems);
    }
    const steps = lesson.steps.length;
    if (steps < 4) {
      warnings.push(`${lessonPath}: ${count(steps, 'step')}; a trigger, a save or a result is probably missing`);
    }
  }

  problems.push(...startProblems);
  const features = index?.features.length ?? 0;
  const summary = problems.length ? '' : `OK: ${count(features, 'feature')}, ${count(lessons, 'lesson')}`;
  return { problems, warnings, summary };
}

/**
 * Puts the work file in place as the list. Without a work file only the list's time is set, which
 * tells the extension that a run which changed nothing has ended.
 * @param {string} root the project folder that holds .featuretrail/
 * @param {Date} [now]
 * @returns {{ problems: string[], warnings: string[] }} nothing has changed when there are problems
 */
export function finishList(root, now = new Date()) {
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const warnings = [];
  if (!existsSync(join(root, WORK))) {
    try {
      if (existsSync(join(root, INDEX))) utimesSync(join(root, INDEX), now, now);
    } catch {
      problems.push(`${INDEX}: cannot be updated`);
    }
    return { problems, warnings };
  }

  // The file as written, not the validated value, so that fields the validator does not know survive.
  const list = readJson(root, WORK, keepWritten, problems);
  if (!list) return { problems, warnings };
  for (const feature of list.features) {
    const lesson = `lessons/${feature.id}.json`;
    if (existsSync(join(root, FOLDER, lesson))) feature.lesson = lesson;
    else delete feature.lesson;
  }

  // An old list that is missing or broken has nothing to compare with.
  const old = readJson(root, INDEX, validateIndex, []);
  const ids = new Set(list.features.map((feature) => feature.id));
  for (const { id, asked } of old?.features ?? []) {
    if (ids.has(id)) continue;
    const missing = asked ? `asked feature ${id}` : `feature ${id} of the old list`;
    warnings.push(`${missing} is not in the new list`);
  }

  const text = `${JSON.stringify(list, null, 2)}\n`;
  // The indented list is larger than the work file, and a list over the limit is not read.
  if (Buffer.byteLength(text) > MAX_BYTES) {
    return { problems: [`${INDEX}: would be larger than 5 MB`], warnings: [] };
  }

  // Written beside the list and renamed over it, so that a reader never sees half a file.
  const temporary = join(root, `${INDEX}.tmp`);
  try {
    // A project can bring a link with this name. Remove what is there and create the file anew,
    // so that nothing is written through it.
    rmSync(temporary, { force: true, recursive: true });
    writeFileSync(temporary, text, { flag: 'wx' });
    renameSync(temporary, join(root, INDEX));
  } catch {
    remove(temporary);
    return { problems: [`${INDEX} cannot be written`], warnings: [] };
  }
  if (!remove(join(root, WORK))) warnings.push(`${WORK} could not be removed; delete it`);
  return { problems, warnings };
}

/**
 * @param {string} path a file, which need not exist
 * @returns {boolean} false when it is there and cannot be removed
 */
function remove(path) {
  try {
    rmSync(path, { force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates a list and hands back the data as it was read.
 * @param {unknown} data
 * @returns {import('./lib.mjs').Result<import('../../src/core/types').TrailIndex>}
 */
function keepWritten(data) {
  const result = validateIndex(data);
  return result.ok ? { ok: true, value: /** @type {import('../../src/core/types').TrailIndex} */ (data) } : result;
}

/**
 * @template T
 * @param {string} root
 * @param {string} path relative to the root
 * @param {(data: unknown) => import('./lib.mjs').Result<T>} validate
 * @param {string[]} problems
 * @returns {T | undefined}
 */
function readJson(root, path, validate, problems) {
  const source = readText(root, path);
  if ('problem' in source) {
    problems.push(`${path} ${source.problem}`);
    return;
  }
  let data;
  try {
    data = parseJson(source.text);
  } catch {
    problems.push(`${path}: not valid JSON`);
    return;
  }
  const result = validate(data);
  if (result.ok) return result.value;
  problems.push(...result.errors.map((error) => `${path}: ${error}`));
}

/**
 * Unlike the extension, which follows a snippet that moved, this demands the stated line.
 * @param {string} root
 * @param {Anchor} anchor
 * @param {string} where
 * @param {string[]} problems
 */
function checkAnchor(root, { file, line, snippet }, where, problems) {
  const source = readText(root, file);
  if ('problem' in source) {
    problems.push(`${where}: ${file} ${source.problem}`);
    return;
  }
  const found = locateSnippet(source.text, line, snippet);
  if (found.status === 'exact') return;
  const hint = found.status === 'moved' ? ` (found on line ${found.line})` : '';
  problems.push(`${where}: snippet is not on line ${line} of ${file}${hint}`);
}

/**
 * Reads what the extension reads and nothing else: it shows a step in any other file as changed.
 * @param {string} root
 * @param {string} path
 * @returns {{ text: string } | { problem: string }} `problem` completes a sentence that starts with the path
 */
function readText(root, path) {
  try {
    const fullPath = join(root, path);
    const info = statSync(fullPath);
    if (!info.isFile()) return { problem: 'cannot be read' };
    if (info.size > MAX_BYTES) return { problem: 'is larger than 5 MB' };
    return { text: readFileSync(fullPath, 'utf8') };
  } catch (error) {
    const { code } = /** @type {NodeJS.ErrnoException} */ (error);
    return { problem: code === 'ENOENT' || code === 'ENOTDIR' ? 'does not exist' : 'cannot be read' };
  }
}

/**
 * @param {number} number
 * @param {string} noun
 */
function count(number, noun) {
  return `${number} ${noun}${number === 1 ? '' : 's'}`;
}

// The skill folder may be reached through a symlink, so compare real paths.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args.find((arg) => !arg.startsWith('--')) ?? '.';
  const finished = args.includes('--finish') ? finishList(root) : { problems: [], warnings: [] };
  // A list that was not put in place is not checked: its problems are the only thing to fix.
  const { problems, warnings, summary } = finished.problems.length ? { ...finished, summary: '' } : runCheck(root);
  // A failed finish has no warnings, so none are printed twice.
  for (const warning of [...finished.warnings, ...warnings]) console.error(`warning: ${warning}`);
  for (const line of problems.length ? problems : [summary]) console.log(line);
  process.exitCode = problems.length ? 1 : 0;
}
