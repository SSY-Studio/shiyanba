import { COURT_SIM, PHYSICS_SIM } from '../../../shared/basketball-constants.js';
import { clamp, getFatigueMultiplier } from './tacticsMath.js';

export const { tickHz: TICK_HZ, tickIntervalMs: TICK_INTERVAL_MS, playerRadius: PLAYER_RADIUS } = PHYSICS_SIM;
const { limitX, limitZ, separationPasses, contactTicks, maxContacts } = PHYSICS_SIM;
const dt = 1 / TICK_HZ;
const diameter = 2 * PLAYER_RADIUS;
const massByPos = { PG:0.84, SG:0.92, SF:1, PF:1.14, C:1.28 };
const round = n => Math.round(n * 100) / 100;

export function initPlayerBody(player) {
  const base = massByPos[player.pos] ?? 1;
  const { def = 75, ath = 75 } = player.ratings ?? {};
  const weight = (player.weightKg ?? 98) - 98;
  const speed = 5.4 + 2.2 * clamp(ath / 100, 0, 1);
  const mass = base + clamp(weight * 0.002 + (def + ath - 150) * 0.001, -0.15, 0.15);
  return Object.assign(player, {
    radius:PLAYER_RADIUS, mass,
    strength:clamp(64 + (base - 1) * 42 + weight * 0.45 + (def - 75) * 0.36 + (ath - 75) * 0.2, 0, 100),
    baseSpeed:speed, maxSpeed:speed * getFatigueMultiplier(player.stamina ?? 100),
    maxAccel:15 + 11 * clamp(ath / 100, 0, 1), inverseMass:1 / mass,
    x:player.x ?? 0, y:0, z:player.z ?? 0, vx:0, vz:0, ax:0, az:0, facing:player.facing ?? 0,
    ballHand:'R', action:'idle_ready', defRole:null, hasBall:false, contactBump:null, staggerTicks:0,
    targetX:0, targetZ:0,
    screenBraceTicks:0, bumpCooldown:0, boxoutWins:0, celebrateTicks:0,
  });
}

export function steerPlayer(a, x, z, action = a.action, pace = 1) {
  if (a.bumpCooldown > 0 && --a.bumpCooldown < 5) a.contactBump = null;
  if (a.screenBraceTicks > 0) a.screenBraceTicks--;
  if (a.celebrateTicks > 0) {
    a.celebrateTicks--;
    action = 'celebrate';
    pace *= 0.45;
  }
  const stagger = a.staggerTicks > 0;
  if (stagger) {
    a.staggerTicks--;
    action = 'screen_hit_stagger';
    pace *= 0.28;
  }
  a.action = action;
  const planted = action === 'set_screen';
  a.maxSpeed = a.baseSpeed * getFatigueMultiplier(a.stamina ?? 100) * Math.max(1, pace);
  const dx = x - a.x, dz = z - a.z, d2 = dx * dx + dz * dz;
  const speed = a.maxSpeed * Math.min(1, pace);
  // Desired velocity falls linearly inside the braking radius. Bound the vector,
  // not the components, so diagonal cuts obey the same acceleration limit.
  const k = planted ? 0 : d2 * 25 > speed * speed ? speed / Math.sqrt(d2) : 5;
  let ax = (dx * k - a.vx) * (stagger ? 3 : 10);
  let az = (dz * k - a.vz) * (stagger ? 3 : 10);
  const limit = a.maxAccel * (stagger ? 0.28 : 1);
  const accel2 = ax * ax + az * az;
  if (accel2 > limit * limit) {
    const f = limit / Math.sqrt(accel2);
    ax *= f;
    az *= f;
  }
  a.ax = ax;
  a.az = az;
  a.vx = planted ? a.vx * 0.35 : a.vx + ax * dt;
  a.vz = planted ? a.vz * 0.35 : a.vz + az * dt;
  limitSpeed(a);
  a.x = clamp(a.x + a.vx * dt, -limitX, limitX);
  a.z = clamp(a.z + a.vz * dt, -limitZ, limitZ);
  if (Math.abs(a.x) === limitX) a.vx = 0;
  if (Math.abs(a.z) === limitZ) a.vz = 0;
}

function limitSpeed(a) {
  const v2 = a.vx * a.vx + a.vz * a.vz;
  if (v2 <= a.maxSpeed * a.maxSpeed) return;
  const f = a.maxSpeed / Math.sqrt(v2);
  a.vx *= f;
  a.vz *= f;
}

const heights = { screen:1.2, body_bump:1.15, boxout:1.1, block:2.8 };
const labels = { screen:'挡拆!!', body_bump:'对抗!!', boxout:'卡位!', block:'大帽!!' };

export function emitContact(g, kind, actor, target, intensity) {
  if (g.contacts.length === maxContacts) g.contacts.shift();
  g.contacts.push({
    id:`cnt_${++g.contactId}`, kind, x:round((actor.x + target.x) * 0.5), y:heights[kind],
    z:round((actor.z + target.z) * 0.5), intensity:round(intensity), label:labels[kind],
    actorId:actor.id, targetId:target.id, side:actor.side,
  });
  g.contactExpiry.push(g.physicsTick + contactTicks);
  if (g.contactExpiry.length > maxContacts) g.contactExpiry.shift();
}

function bump(p, dx, dz, kind, intensity) {
  p.contactBump = { dx:round(dx), dz:round(dz), kind, intensity:round(intensity) };
  p.bumpCooldown = kind === 'screen' ? 15 : 10;
  p.vx += dx;
  p.vz += dz;
  limitSpeed(p);
}

export function recoil(g, actor, target, kind) {
  const dx = target.x - actor.x, dz = target.z - actor.z;
  const scale = 2.4 / Math.max(0.01, Math.hypot(dx, dz));
  target.staggerTicks = 9;
  target.action = 'screen_hit_stagger';
  bump(target, dx * scale, dz * scale, kind, 1);
  emitContact(g, kind, actor, target, 1);
  resolveCollisions(g.bodies);
}

function contact(g, a, d, d2) {
  if (a.bumpCooldown || d.bumpCooldown) return;
  const play = g.play;
  const norm = d2 ? 1 / Math.sqrt(d2) : 0;
  const nx = norm ? (d.x - a.x) * norm : play.dir, nz = (d.z - a.z) * norm;
  if (a.action === 'set_screen' && d2 < 0.98 ** 2 && d === play.screenTarget) {
    const power = clamp(0.56 + (a.strength - (d.ratings.def + d.ratings.ath) * 0.5) / 70, 0, 1);
    d.staggerTicks = 7 + Math.round(6 * power);
    d.action = 'screen_hit_stagger';
    a.screenBraceTicks = 6;
    d.vx *= 0.15;
    d.vz *= 0.15;
    bump(d, nx * 2.3, nz * 2.3, 'screen', power);
    bump(a, -nx * 0.22, -nz * 0.22, 'screen', power * 0.4);
    play.screenHit = true;
    g.advanced[a.side].screenContacts++;
    emitContact(g, 'screen', a, d, power);
  } else if (a.hasBall && !play.driveContact && d2 < 0.92 ** 2 && play.dir * a.x > 5 && Math.abs(a.z) < 4.5 &&
    (a.action === 'dribble_drive' || a.action === 'post_up' || a.action === 'dunk')) {
    const edge = a.ratings.fin + a.strength - d.ratings.def - d.strength;
    const power = clamp(0.65 + Math.abs(edge) / 140, 0.5, 1);
    play.driveContact = { attacker:a, defender:d, edge, planted:d.vx ** 2 + d.vz ** 2 < 4 };
    bump(a, -nx * 0.95, -nz * 0.95, 'body_bump', power);
    bump(d, nx * 1.2, nz * 1.2, 'body_bump', power);
    emitContact(g, 'body_bump', a, d, power);
  } else if (d2 < 0.94 ** 2 && (play.phase === 'finish' || play.phase === 'rebound_battle') &&
    (a.action === 'rebound_boxout' || d.action === 'rebound_boxout') &&
    play.dir * a.x > 8 && Math.abs(a.z) < 3.4) {
    const rimX = play.dir * COURT_SIM.hoopOffsetFromCenter;
    const edge = a.strength - d.strength + 6 * (Math.abs(d.x - rimX) - Math.abs(a.x - rimX));
    const winner = edge > 0 ? a : d, loser = edge > 0 ? d : a;
    const power = clamp(0.54 + Math.abs(edge) / 100, 0.5, 1);
    const dx = loser.x - rimX, dz = loser.z;
    const f = 1.9 * power / Math.max(0.1, Math.sqrt(dx * dx + dz * dz));
    winner.boxoutWins++;
    bump(loser, dx * f, dz * f, 'boxout', power);
    bump(winner, -dx * f * 0.2, -dz * f * 0.2, 'boxout', power * 0.5);
    emitContact(g, 'boxout', winner, loser, power);
  }
}

// A pathological pile against two walls can pin several constraints together.
// Place only unresolved bodies, nearest free grid point first. Each ring expands
// towards centre court, so even ten coincident centres have a legal solution.
function unpin(players) {
  for (let i = 1; i < players.length; i++) {
    const a = players[i];
    const stepX = a.x > 0 ? -diameter : diameter, stepZ = a.z > 0 ? -diameter : diameter;
    search: for (let ring = 0; ring <= 6; ring++) {
      for (let k = 0; k <= 2 * ring; k++) {
        const x = a.x + Math.min(k, ring) * stepX, z = a.z + Math.min(2 * ring - k, ring) * stepZ;
        let j = 0;
        for (; j < i; j++) {
          const b = players[j];
          if ((b.x - x) ** 2 + (b.z - z) ** 2 < 0.839 ** 2) break;
        }
        if (j === i) { a.x = x; a.z = z; break search; }
      }
    }
  }
}

export function resolveCollisions(players, g) {
  // Also accept an externally arranged lineup, before its first steering tick.
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    a.x = clamp(a.x, -limitX, limitX);
    a.z = clamp(a.z, -limitZ, limitZ);
    a.inverseMass = 1 / (a.mass * (a.action === 'set_screen' ? 2.6 : a.action === 'rebound_boxout' ? 1.65 : 1));
  }
  // Contacts run only on the first sweep. The last sweep certifies the rounded
  // snapshot too, with clearance for 0.001 m quantisation on both axes.
  for (let pass = 0; pass < 24; pass++) {
    let corrected = false;
    const check = pass >= separationPasses;
    const min2 = check ? 0.839 ** 2 : diameter * diameter;
    for (let i = 0; i < players.length - 1; i++) {
      const a = players[i];
      for (let j = i + 1; j < players.length; j++) {
        const b = players[j], dx = b.x - a.x;
        if (dx > 0.98 || dx < -0.98) continue;
        const dz = b.z - a.z, d2 = dx * dx + dz * dz;
        if (!pass && g && d2 < 0.98 ** 2 && a.side !== b.side) {
          if (a.side === g.possession) contact(g, a, b, d2);
          else contact(g, b, a, d2);
        }
        if (d2 >= min2) continue;
        const distance = Math.sqrt(d2);
        const nx = distance ? dx / distance : a.x > 0 ? -1 : 1, nz = distance ? dz / distance : 0;
        const weight = a.inverseMass / (a.inverseMass + b.inverseMass);
        const overlap = diameter + 0.001 - distance;
        a.x = clamp(a.x - nx * overlap * weight, -limitX, limitX);
        a.z = clamp(a.z - nz * overlap * weight, -limitZ, limitZ);
        b.x = clamp(b.x + nx * overlap * (1 - weight), -limitX, limitX);
        b.z = clamp(b.z + nz * overlap * (1 - weight), -limitZ, limitZ);
        const approach = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (approach > 0) {
          a.vx -= nx * approach * weight;
          a.vz -= nz * approach * weight;
          b.vx += nx * approach * (1 - weight);
          b.vz += nz * approach * (1 - weight);
          limitSpeed(a);
          limitSpeed(b);
        }
        corrected = true;
      }
    }
    // A clean sweep at full diameter also satisfies the smaller final tolerance.
    if (!corrected) return;
  }
  unpin(players);
}
