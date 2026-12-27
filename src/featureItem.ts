// How one feature behaves in the Features list, apart from what needs 'vscode'.
import type { Located, ResolvedFeature } from './core/types';

/** A problem comes before finished: the reader needs to know the lesson may be wrong or cannot be opened. */
export function featureIcon(
  { stale, lessonError }: Pick<ResolvedFeature, 'stale' | 'lessonError'>,
  finished: boolean,
): string {
  if (stale || lessonError !== undefined) return 'warning';
  return finished ? 'pass' : 'circle-outline';
}

/** The `viewItem` that package.json tests, so that Start Here is not offered when its line is gone. */
export const featureContext = (start: Located): string =>
  start.status === 'missing' ? 'featureWithoutStart' : 'feature';

/** A click on a feature passes its id to the command. A menu passes the item of the list. */
export function featureIdOf(target: unknown): string | undefined {
  if (typeof target === 'string') return target;
  return (target as Partial<ResolvedFeature> | null | undefined)?.feature?.id;
}
