/** The part of VS Code's `Memento` that progress needs, so tests can use a plain object. */
export interface Store {
  get<T>(key: string, fallback: T): T;
  update(key: string, value: unknown): unknown;
}

/** Remembers which steps of each feature's lesson have been read. */
export class Progress {
  constructor(private readonly store: Store) {}

  /** Indexes of the finished steps, in the order they were finished. */
  done(featureId: string): number[] {
    return this.store.get<number[]>(key(featureId), []);
  }

  markDone(featureId: string, index: number): void {
    const done = this.done(featureId);
    if (!done.includes(index)) this.store.update(key(featureId), [...done, index]);
  }

  isFinished(featureId: string, stepCount: number): boolean {
    const done = this.done(featureId);
    return stepCount > 0 && Array.from({ length: stepCount }, (_, index) => index).every((index) => done.includes(index));
  }
}

const key = (featureId: string) => `progress:${featureId}`;
