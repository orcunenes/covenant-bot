export class KeyedMutex {
  #pending = new Map();

  async run(key, callback) {
    const previous = this.#pending.get(key) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    this.#pending.set(key, gate);
    await previous;
    try {
      return await callback();
    } finally {
      release();
      if (this.#pending.get(key) === gate) this.#pending.delete(key);
    }
  }
}
