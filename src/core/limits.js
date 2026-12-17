export class Cooldowns {
  #entries = new Map();
  take(key, milliseconds, now = Date.now()) {
    if (this.#entries.size > 20000) this.prune(now);
    const remaining = (this.#entries.get(key) || 0) - now;
    if (remaining > 0) return remaining;
    this.#entries.set(key, now + milliseconds);
    return 0;
  }
  prune(now = Date.now()) {
    for (const [key, expiry] of this.#entries) if (expiry <= now) this.#entries.delete(key);
  }
}

export class SlidingWindow {
  #entries = new Map();
  hit(key, windowMs, now = Date.now()) {
    const times = (this.#entries.get(key) || []).filter((time) => time > now - windowMs);
    times.push(now);
    this.#entries.set(key, times);
    return times.length;
  }
  prune(maxAge, now = Date.now()) {
    for (const [key, times] of this.#entries)
      if (times.at(-1) <= now - maxAge) this.#entries.delete(key);
  }
}
