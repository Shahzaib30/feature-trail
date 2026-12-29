// Reads .featuretrail/ and finds where every anchor is now. Bad project content never throws:
// it ends up in the model, so the views can say what is wrong.
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  locateSnippet,
  MAX_BYTES,
  parseJson,
  validateIndex,
  validateLesson,
  type Result,
} from '../../skill/feature-trail/lib.mjs';
import type { Anchor, Feature, Located, ResolvedFeature, TrailModel } from './types';

const FOLDER = '.featuretrail';

type Problem = 'does not exist' | 'larger than 5 MB' | 'cannot be read';
type FileText = { text: string } | { problem: Problem };
type ReadSource = (path: string) => Promise<FileText>;
type Loaded<T> = { value: T } | { error: string; problem?: Problem; newer?: true };

export async function loadTrail(root: string): Promise<TrailModel> {
  const index = await readJson(root, `${FOLDER}/index.json`, validateIndex);
  if ('error' in index) {
    if (index.problem === 'does not exist') return { state: 'none', features: [] };
    return { state: index.newer ? 'newer' : 'invalid', error: index.error, features: [] };
  }

  // Many anchors share a file, so each one is read only once per load.
  const files = new Map<string, Promise<FileText>>();
  const readSource: ReadSource = (path) => {
    let file = files.get(path);
    if (!file) files.set(path, (file = readText(join(root, path))));
    return file;
  };

  const features = await Promise.all(index.value.features.map((feature) => resolveFeature(root, feature, readSource)));
  return { state: 'ok', features };
}

async function resolveFeature(root: string, feature: Feature, readSource: ReadSource): Promise<ResolvedFeature> {
  const start = await locate(feature.start, readSource);
  // Without a lesson to show, the start line is all that can go out of date.
  const resolved: ResolvedFeature = { feature, start, stale: start.status === 'missing' };
  if (feature.lesson === undefined) return resolved;

  const path = `${FOLDER}/${feature.lesson}`;
  const lesson = await readJson(root, path, validateLesson);
  if ('error' in lesson) return { ...resolved, lessonError: lesson.error, lessonNewer: lesson.newer };
  const { id } = lesson.value;
  if (id !== feature.id) {
    return { ...resolved, lessonError: `${path}: id "${id}" does not match feature "${feature.id}"` };
  }

  const steps = await Promise.all(
    lesson.value.steps.map(async (step) => ({ ...step, ...(await locate(step, readSource)) })),
  );
  const stale = steps.some((step) => step.status === 'missing');
  return { ...resolved, lesson: { lesson: lesson.value, steps }, stale };
}

async function locate({ file, line, snippet }: Anchor, readSource: ReadSource): Promise<Located> {
  const source = await readSource(file);
  if ('problem' in source) return { status: 'missing' };
  const found = locateSnippet(source.text, line, snippet);
  return found.status === 'missing' ? { status: 'missing' } : { status: found.status, currentLine: found.line };
}

/** `path` is relative to the root, and is how error messages name the file. */
async function readJson<T>(root: string, path: string, validate: (data: unknown) => Result<T>): Promise<Loaded<T>> {
  const file = await readText(join(root, path));
  if ('problem' in file) return { error: `${path}: ${file.problem}`, problem: file.problem };
  let data: unknown;
  try {
    data = parseJson(file.text);
  } catch {
    return { error: `${path}: not valid JSON` };
  }
  const result = validate(data);
  if (result.ok) return { value: result.value };
  if (result.newer) return { error: `${path}: ${result.errors[0]}; update Feature Trail`, newer: true };
  return { error: `${path}: ${result.errors[0]}` };
}

async function readText(path: string): Promise<FileText> {
  try {
    const info = await stat(path);
    // Reading a pipe or a device could hang for ever.
    if (!info.isFile()) return { problem: 'cannot be read' };
    if (info.size > MAX_BYTES) return { problem: 'larger than 5 MB' };
    return { text: await readFile(path, 'utf8') };
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    return { problem: code === 'ENOENT' || code === 'ENOTDIR' ? 'does not exist' : 'cannot be read' };
  }
}
