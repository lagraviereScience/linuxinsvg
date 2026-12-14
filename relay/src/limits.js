// Small in-memory rate limiting primitives.

// Token bucket per key; refills continuously at `perMinute` tokens a minute.
export class RateLimiter {
  constructor(perMinute, burst = perMinute) {
    this.rate = perMinute / 60000;
    this.burst = burst;
    this.buckets = new Map();
    this.sweep = setInterval(() => this.prune(), 60000);
    this.sweep.unref();
  }

  take(key, cost = 1) {
    if (this.burst === 0) return false;
    const now = Date.now();
    let b = this.buckets.get(key);
    if (!b) {
      b = { tokens: this.burst, at: now };
      this.buckets.set(key, b);
    }
    b.tokens = Math.min(this.burst, b.tokens + (now - b.at) * this.rate);
    b.at = now;
    if (b.tokens < cost) return false;
    b.tokens -= cost;
    return true;
  }

  prune() {
    const now = Date.now();
    for (const [k, b] of this.buckets) {
      if (b.tokens + (now - b.at) * this.rate >= this.burst) this.buckets.delete(k);
    }
  }

  close() {
    clearInterval(this.sweep);
  }
}

// Counts concurrent holders per key.
export class Counter {
  constructor() {
    this.counts = new Map();
  }
  get(key) {
    return this.counts.get(key) || 0;
  }
  inc(key) {
    this.counts.set(key, this.get(key) + 1);
  }
  dec(key) {
    const n = this.get(key) - 1;
    if (n > 0) this.counts.set(key, n);
    else this.counts.delete(key);
  }
}
