export type Kind = 'entry' | 'screen' | 'logic' | 'data' | 'external' | 'output';

/** An area name, such as `Clients`. */
export type Group = string;

export interface Anchor {
  file: string;
  line: number;
  snippet: string;
}

export interface Feature {
  id: string;
  name: string;
  summary: string;
  group: Group;
  start: Anchor;
  lesson?: string;
  /** The reader asked for this feature, so an update keeps it. */
  asked?: boolean;
}

export interface TrailIndex {
  version: number;
  features: Feature[];
}

export interface Step extends Anchor {
  id: string;
  title: string;
  kind: Kind;
  explain: string;
  example: string;
}

export interface Change {
  want: string;
  stepId: string;
  note: string;
}

export interface Lesson {
  version: number;
  id: string;
  name: string;
  summary: string;
  example: string;
  steps: Step[];
  changes: Change[];
}

/** Where an anchor's snippet is now. `currentLine` is absent when it is missing. */
export interface Located {
  status: 'exact' | 'moved' | 'missing';
  currentLine?: number;
}

export interface ResolvedLesson {
  lesson: Lesson;
  steps: (Step & Located)[];
}

export interface ResolvedFeature {
  feature: Feature;
  start: Located;
  lesson?: ResolvedLesson;
  lessonError?: string;
  /** The lesson could not be used because its format is newer than this version knows. */
  lessonNewer?: boolean;
  stale: boolean;
}

export interface TrailModel {
  state: 'none' | 'invalid' | 'newer' | 'ok';
  error?: string;
  features: ResolvedFeature[];
}
