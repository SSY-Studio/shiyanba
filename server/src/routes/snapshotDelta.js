import { isDeepStrictEqual } from 'node:util';

function sameValue(a, b) {
  return a === b || (a !== null && typeof a === 'object' && isDeepStrictEqual(a, b));
}

// Only merge records with stable fields. Replace nested values atomically so
// optional keys (e.g. a finished free throw) disappear on the receiving end.
function changedFields(before, after) {
  const changes = {};
  for (const key of Object.keys(after)) {
    const value = after[key];
    if (sameValue(before[key], value)) continue;
    if (value === undefined) return null;
    changes[key] = value;
  }
  for (const key in before) {
    if (!Object.hasOwn(after, key)) return null;
  }
  return changes;
}

export function snapshotDelta(before, after) {
  const delta = { state: {} };
  for (const key of ['players', 'homeBench', 'awayBench']) {
    const rows = after[key];
    if (rows.length !== before[key].length) return null;
    for (let i = 0; i < rows.length; i++) {
      const previous = before[key][i];
      if (rows[i].id !== previous.id) return null;
      const fields = changedFields(previous, rows[i]);
      if (!fields) return null;
      if (Object.keys(fields).length) {
        delta[key] ??= {};
        delta[key][i] = fields;
      }
    }
  }
  const analytics = changedFields(before.liveAnalytics, after.liveAnalytics);
  if (!analytics) return null;
  if (Object.keys(analytics).length) delta.liveAnalytics = analytics;
  for (const key of Object.keys(after)) {
    if (key === 'players' || key === 'homeBench' || key === 'awayBench' || key === 'liveAnalytics') continue;
    if (!sameValue(before[key], after[key])) delta.state[key] = after[key];
  }
  return delta;
}
