import test from 'node:test';
import assert from 'node:assert/strict';
import { SnapshotClock } from '../../client/src/campus/snapshotClock.js';

const frame = (physicsTick, speed = 1) => ({ physicsTick, speed, status: 'live' });

test('control replies do not restart an in-progress motion segment', () => {
  const clock = new SnapshotClock();
  clock.receive(null, frame(0), 0);
  clock.receive(frame(0), frame(1), 0.075);
  const before = clock.advance(0.032);
  assert.ok(before > 0 && before < 1);
  assert.equal(clock.receive(frame(1), frame(1, 2), 0.11), false);
  assert.equal(clock.progress, before);
  assert.ok(clock.advance(0.01) > before);
  clock.receive(frame(1, 2), frame(3, 2), 0.15);
  assert.ok(clock.span > 2 / 15);
  assert.ok(clock.interval > 1 / 15);
});

test('late packets have a bounded lead and pauses, ultimates and reconnects reset it', () => {
  for (const end of [frame(2, 0), { ...frame(2), activeUltimate: {} },
    { ...frame(2), status: 'final' }, frame(20)]) {
    const clock = new SnapshotClock();
    clock.receive(null, frame(0), 0);
    clock.receive(frame(0), frame(1), 0.07);
    const progress = clock.advance(0.09);
    assert.ok(progress > 1);
    assert.ok((clock.advance(1) - 1) * clock.span <= 0.025);
    clock.receive(frame(1), end, 0.16);
    assert.equal(clock.advance(0.05), 1);
    assert.equal(clock.span, 0);
  }
});

test('older snapshots use playback speed and a long gap snaps to the latest position', () => {
  const clock = new SnapshotClock();
  const legacy = { speed: 4, status: 'live' };
  clock.receive(null, legacy, 0);
  clock.receive(legacy, legacy, 0.07);
  assert.equal(clock.span, 4 / 15);
  assert.ok(clock.advance(0.03) < 1);
  clock.receive(legacy, legacy, 1);
  assert.equal(clock.advance(0.01), 1);
});
