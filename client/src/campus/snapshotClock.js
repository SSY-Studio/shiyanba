const STEP = 1 / 15;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// Wall time between packets and simulated time covered by one packet are
// different clocks. A speed change affects the latter, not the network rate.
export class SnapshotClock {
  interval = STEP;
  progress = 1;
  duration = STEP;
  span = 0;
  elapsed = 0;
  lastArrival = null;

  receive(previous, next, now) {
    const speed = next.speed ?? 1;
    const live = speed > 0 && next.status === 'live' && !next.activeUltimate;
    const ticks = next.physicsTick - previous?.physicsTick;
    if (live && ticks === 0 && previous.status === 'live' && !previous.activeUltimate) {
      // Coach commands can release a new snapshot between physics ticks.
      return false;
    }
    const gap = this.lastArrival === null ? 0 : now - this.lastArrival;
    this.lastArrival = live ? now : null;
    this.elapsed = 0;
    if (!live || !previous || gap > 0.3 || ticks < 0 || ticks > 4 || ticks === 0) {
      this.span = 0;
      this.progress = 1;
      return true;
    }

    if (gap > 0 && previous.speed === speed) {
      // A burst of queued packets must not set the cadence for the next play.
      const change = 0.12 * clamp(gap - this.interval, -0.02, 0.02);
      this.interval = clamp(this.interval + change, 0.05, 0.1);
    }
    const step = Number.isFinite(ticks) ? ticks * STEP : speed * STEP;
    // Start at the last displayed position. Pay off early/late packet time
    // gradually, without inserting another full packet of input latency.
    const residual = clamp(this.span * (1 - this.progress), -step * 0.4, step);
    this.span = step + residual;
    this.duration = this.interval * (1 + 0.65 * residual / step);
    this.progress = 0;
    return true;
  }

  advance(seconds) {
    if (!this.span) return 1;
    this.elapsed += seconds;
    const t = this.elapsed / this.duration;
    if (t <= 1) return this.progress = t;
    // Ease out during a late packet. Predict at most 25 ms of horizontal
    // motion, never a new action, shot result or vertical movement.
    const limit = 0.025 / this.span;
    return this.progress = 1 + limit * (1 - Math.exp((1 - t) / limit));
  }
}
