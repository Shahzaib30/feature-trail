// Which requests to Claude Code are under way. Nothing here may use 'vscode', so that the tests can load it.
import { join } from 'node:path';
import type { Ask } from './claude';
import type { TrailModel } from './core/types';

/** The key for the feature list. It can never be a feature id. */
export const LIST_KEY = '*list';

export type WritingStatus = 'writing' | 'stopped';

/** The key under which a request is followed. Adding a feature changes the list. */
export const askKey = (ask: Ask): string => (ask.kind === 'lesson' ? ask.featureId : LIST_KEY);

/**
 * Whether a request has to wait for the list. A lesson run also writes into index.json, which would
 * make the request for the list look finished.
 */
export const blockedByList = (ask: Ask, listStatus: WritingStatus | undefined): boolean =>
  ask.kind === 'lesson' && listStatus === 'writing';

interface Request {
  status: WritingStatus;
  stamp: string | undefined;
}

/** The file that the request of a key writes. */
export const writtenFile = (root: string, key: string): string =>
  key === LIST_KEY ? join(root, '.featuretrail', 'index.json') : join(root, '.featuretrail', 'lessons', `${key}.json`);

/**
 * Whether what was asked for is there now. The old file may still be there for a long while, so it counts
 * only once its stamp is not the one from the start.
 */
export function isWritten(
  key: string,
  stamp: string | undefined,
  model: TrailModel,
  stampNow: (key: string) => string | undefined,
): boolean {
  const usable =
    key === LIST_KEY
      ? model.state === 'ok'
      : model.features.some(({ feature, lesson }) => feature.id === key && lesson !== undefined);
  return usable && stampNow(key) !== stamp;
}

export class Writing {
  private readonly requests = new Map<string, Request>();

  constructor(private readonly onChange: () => void) {}

  /** A request was started. `stamp` says what the file was like then; undefined when there was none. */
  start(key: string, stamp: string | undefined): void {
    const before = this.status(key);
    this.requests.set(key, { status: 'writing', stamp });
    if (before !== 'writing') this.onChange();
  }

  /** The terminal of the request was closed. Only changes a key that is 'writing'. */
  stop(key: string): void {
    const request = this.requests.get(key);
    if (request?.status !== 'writing') return;
    request.status = 'stopped';
    this.onChange();
  }

  /** Forgets every key for which `done(key, stamp)` is true, also a stopped one. Returns those keys. */
  settle(done: (key: string, stamp: string | undefined) => boolean): string[] {
    const settled: string[] = [];
    for (const [key, { stamp }] of this.requests) {
      if (done(key, stamp)) settled.push(key);
    }
    for (const key of settled) this.requests.delete(key);
    if (settled.length > 0) this.onChange();
    return settled;
  }

  status(key: string): WritingStatus | undefined {
    return this.requests.get(key)?.status;
  }
}
