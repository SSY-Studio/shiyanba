// Keep the previous frame intact for player interpolation, audio and the HUD.
export function applySnapshotDelta(previous, delta) {
  const next = { ...previous, ...delta.state };
  for (const key of ['players', 'homeBench', 'awayBench']) {
    if (!delta[key]) continue;
    next[key] = previous[key].slice();
    for (const [index, fields] of Object.entries(delta[key])) {
      next[key][index] = { ...previous[key][index], ...fields };
    }
  }
  if (delta.liveAnalytics) next.liveAnalytics = { ...previous.liveAnalytics, ...delta.liveAnalytics };
  return next;
}
