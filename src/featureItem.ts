// How one feature behaves in the Features list, apart from what needs 'vscode'.
import type { Located, ResolvedFeature } from './core/types';
import type { WritingStatus } from './writing';

export type FeatureState = 'writing' | 'broken' | 'changed' | 'finished' | 'ready' | 'none';

/** A problem comes before finished: the reader needs to know the lesson may be wrong or cannot be opened. */
export function featureState(
  { stale, lessonError, lesson }: Pick<ResolvedFeature, 'stale' | 'lessonError' | 'lesson'>,
  finished: boolean,
  writing: WritingStatus | undefined,
): FeatureState {
  if (writing === 'writing') return 'writing';
  if (lessonError !== undefined) return 'broken';
  if (stale) return 'changed';
  if (finished) return 'finished';
  return lesson ? 'ready' : 'none';
}

/** The icon of each state, by its name in VS Code, and the text beside the feature. */
export const FEATURE_LOOK: Record<FeatureState, { icon: string; text: string }> = {
  writing: { icon: 'loading~spin', text: 'being written…' },
  broken: { icon: 'warning', text: 'cannot be shown' },
  changed: { icon: 'warning', text: 'code changed' },
  finished: { icon: 'pass', text: 'finished' },
  ready: { icon: 'book', text: 'lesson ready' },
  none: { icon: 'dash', text: 'no lesson yet' },
};

/** The `viewItem` that package.json tests, so that Open First Line is not offered when its line is gone. */
export const featureContext = (start: Located): string =>
  start.status === 'missing' ? 'featureWithoutStart' : 'feature';

/** A click on a feature passes its id to the command. A menu passes the item of the list. */
export function featureIdOf(target: unknown): string | undefined {
  if (typeof target === 'string') return target;
  return (target as Partial<ResolvedFeature> | null | undefined)?.feature?.id;
}
