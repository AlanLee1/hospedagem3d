import type { Unsubscribe } from './port';

/** Minimal typed listener set shared by the controllers. */
export class Listeners<T> {
  private readonly set = new Set<(value: T) => void>();
  add(handler: (value: T) => void): Unsubscribe {
    this.set.add(handler);
    return () => this.set.delete(handler);
  }
  emit(value: T): void {
    for (const h of [...this.set]) h(value);
  }
  clear(): void {
    this.set.clear();
  }
}
