// Checks that the files in .featuretrail/ are valid and point at real lines.
// Usage: node check.mjs [project root]
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { locateSnippet, validateIndex, validateLesson } from './lib.mjs';

/** @typedef {import('../../src/core/types').Anchor} Anchor */

const FOLDER = '.featuretrail';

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

  const indexPath = `${FOLDER}/index.json`;
  const index = readJson(root, indexPath, validateIndex, problems);
  for (const [i, feature] of (index?.features ?? []).entries()) {
    checkAnchor(root, feature.start, `${indexPath}: features[${i}].start`, startProblems);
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
    if (steps < 4 || steps > 9) {
      warnings.push(`${lessonPath}: ${count(steps, 'step')}; aim for 4 to 9`);
    }
  }

  problems.push(...startProblems);
  const features = index?.features.length ?? 0;
  const summary = problems.length ? '' : `OK: ${count(features, 'feature')}, ${count(lessons, 'lesson')}`;
  return { problems, warnings, summary };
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
  const text = readText(root, path);
  if (text === undefined) {
    problems.push(`${path} does not exist`);
    return;
  }
  let data;
  try {
    data = JSON.parse(text);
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
  const text = readText(root, file);
  if (text === undefined) {
    problems.push(`${where}: ${file} does not exist`);
    return;
  }
  const found = locateSnippet(text, line, snippet);
  if (found.status === 'exact') return;
  const hint = found.status === 'moved' ? ` (found on line ${found.line})` : '';
  problems.push(`${where}: snippet is not on line ${line} of ${file}${hint}`);
}

/**
 * @param {string} root
 * @param {string} path
 * @returns {string | undefined} undefined when there is no file to read
 */
function readText(root, path) {
  try {
    return readFileSync(join(root, path), 'utf8');
  } catch (error) {
    const { code } = /** @type {NodeJS.ErrnoException} */ (error);
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR') return undefined;
    throw error;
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
  const { problems, warnings, summary } = runCheck(process.argv[2] ?? '.');
  for (const warning of warnings) console.error(`warning: ${warning}`);
  for (const line of problems.length ? problems : [summary]) console.log(line);
  process.exitCode = problems.length ? 1 : 0;
}
