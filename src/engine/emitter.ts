/** Minimal typed event emitter. A listener may return true to consume the event. */
export type Listener<P> = (payload: P) => boolean | void;

export class Emitter<Events extends Record<string, unknown>> {
  private listeners = new Map<keyof Events, Set<Listener<any>>>();

  on<K extends keyof Events>(type: K, fn: Listener<Events[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
    return () => {
      set!.delete(fn);
    };
  }

  /** Returns true if any listener consumed the event. */
  emit<K extends keyof Events>(type: K, payload: Events[K]): boolean {
    const set = this.listeners.get(type);
    if (!set) return false;
    let consumed = false;
    for (const fn of [...set]) {
      if (fn(payload) === true) consumed = true;
    }
    return consumed;
  }

  listenerCount(type: keyof Events): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}
