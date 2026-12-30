// Turns a loaded feature into what the lesson panel draws.
import type { ResolvedFeature } from './core/types';
import type { LessonView } from './lessonHtml';

export type PanelState = Pick<LessonView, 'current' | 'done' | 'claudeFound' | 'command' | 'writing'>;

export function toLessonView(resolved: ResolvedFeature, state: PanelState): LessonView {
  const { feature, start, lesson, lessonError, lessonNewer, stale } = resolved;
  const steps = lesson?.steps ?? [];
  const changes = lesson?.lesson.changes ?? [];
  return {
    featureId: feature.id,
    name: feature.name,
    summary: feature.summary,
    example: lesson?.lesson.example,
    steps: steps.map(({ title, kind, explain, example, status }) => ({ title, kind, explain, example, status })),
    changes: changes.map(({ want, stepId, note }) => ({
      want,
      stepIndex: steps.findIndex(({ id }) => id === stepId),
      note,
    })),
    stale,
    hasLesson: lesson !== undefined,
    lessonError,
    lessonNewer: lessonNewer ?? false,
    startStatus: start.status,
    ...state,
    current: clampStep(state.current, steps.length),
  };
}

/** The nearest index that exists, or 0 when there are no steps. */
export function clampStep(index: number, stepCount: number): number {
  return Math.max(0, Math.min(index, stepCount - 1));
}
