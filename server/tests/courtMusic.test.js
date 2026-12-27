import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { gameTrack } from '../../client/src/audio/courtMusic.js';
import { MATCH_RULES, ULTIMATE_SKILLS } from '../../shared/basketball-constants.js';

test('clutch music starts in the last minute of regulation and continues in overtime', () => {
  const quarter = MATCH_RULES.quarters;
  assert.equal(gameTrack({ quarter: quarter - 1, clock: 5 }), 'court');
  assert.equal(gameTrack({ quarter }), 'court');
  assert.equal(gameTrack({ quarter, clock: 60.1 }), 'court');
  assert.equal(gameTrack({ quarter, clock: 60 }), 'clutch');
  assert.equal(gameTrack({ quarter, clock: 0 }), 'clutch');
  assert.equal(gameTrack({ quarter: quarter + 1, clock: MATCH_RULES.overtimeSeconds }), 'clutch');
});

test('each scene and signature or positional ultimate has local music', () => {
  const scenes = ['cover', 'lobby', 'studio', 'duel', 'court', 'clutch', 'victory', 'defeat'];
  for (const name of [...scenes, ...Object.keys(ULTIMATE_SKILLS)]) {
    const file = new URL(`../../client/public/assets/music/v1/${name}.mp3`, import.meta.url);
    assert.ok(statSync(file).size > 0, name);
  }
});
