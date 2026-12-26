// ============================================================================
// COURT BOSS // Shared UI Helpers, Normalizers, Cel Jersey Crests & Cards
// ============================================================================

import { POSITION_LABELS } from '@shared/basketball-constants.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatClock(val) {
  if (val == null) return '03:00';
  if (typeof val === 'string' && val.includes(':')) return val;
  const total = Math.max(0, Math.round(Number(val) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatSalary(val) {
  const n = Number(val) || 0;
  return `$${n.toFixed(1)}M`;
}

export function ratingTierClass(rtg) {
  const r = Number(rtg) || 0;
  if (r >= 8.0) return 'star';
  if (r >= 7.0) return 'good';
  if (r >= 6.0) return 'mid';
  return 'low';
}

export function getTierFromOvr(ovr, explicitTier) {
  if (explicitTier) return String(explicitTier).toLowerCase();
  if (ovr >= 90) return 'prismatic';
  if (ovr >= 80) return 'gold';
  if (ovr >= 72) return 'silver';
  return 'common';
}

export function getTierLabel(tier) {
  if (tier === 'prismatic') return 'PRISMATIC STAR';
  if (tier === 'gold') return 'GOLD ACE';
  if (tier === 'silver') return 'SILVER ROTATION';
  return 'BENCH SQUAD';
}

// ---- Normalize Backend Player Objects Cleanly ----
export function normalizePlayer(raw) {
  if (!raw) return null;
  const pos = (raw.pos || raw.position || 'PG').toUpperCase();
  const ovr = Number(raw.ovr ?? raw.overall ?? 75);
  const tier = getTierFromOvr(ovr, raw.tier);
  const num = raw.num ?? raw.jerseyNum ?? raw.jersey_num ?? raw.jersey ?? 0;
  const nameCn = raw.nameCn || raw.name_cn || raw.name || '未知球员';
  const nameEn = raw.nameEn || raw.name_en || raw.englishName || `PLAYER #${num}`;
  const art = raw.art || raw.artUrl || raw.art_url || null;

  const ratings = raw.ratings || raw.attributes || {};
  const sht = Number(raw.sht ?? ratings.sht ?? ratings.shooting ?? Math.min(99, ovr - 2));
  const fin = Number(raw.fin ?? ratings.fin ?? ratings.finishing ?? Math.min(99, ovr - 1));
  const ply = Number(raw.ply ?? ratings.ply ?? ratings.playmaking ?? Math.min(99, ovr - 4));
  const def = Number(raw.def ?? ratings.def ?? ratings.defense ?? Math.min(99, ovr - 2));
  const ath = Number(raw.ath ?? ratings.ath ?? ratings.athleticism ?? Math.min(99, ovr));

  const stats = Array.isArray(raw.stats) && raw.stats.length >= 5
    ? raw.stats
    : [
        { key: '投射', val: sht },
        { key: '终结', val: fin },
        { key: '组织', val: ply },
        { key: '防守', val: def },
        { key: '体能', val: ath },
      ];

  let shards = raw.shards;
  if (typeof shards === 'string') {
    try { shards = JSON.parse(shards); } catch { shards = null; }
  }
  if (!Array.isArray(shards) || shards.length < 4) {
    const posPalette = {
      PG: ['#9b1b22', '#e2311f', '#1b56e0', '#ffd34d'],
      SG: ['#12327a', '#1b56e0', '#e2311f', '#ffd34d'],
      SF: ['#9e550e', '#ef4a2a', '#18936a', '#ffd34d'],
      PF: ['#0c5240', '#18936a', '#e2311f', '#ffd34d'],
      C:  ['#8a1920', '#101a4d', '#f3ae2b', '#ffd34d'],
    };
    shards = posPalette[pos] || posPalette.PG;
  }

  let tendencies = raw.tendencies;
  if (typeof tendencies === 'string') {
    try { tendencies = JSON.parse(tendencies); } catch { tendencies = null; }
  }
  if (!Array.isArray(tendencies) || !tendencies.length) {
    tendencies = [
      { left: '禁区终结', right: '外线干拔', val: Math.max(15, Math.min(88, Math.round(50 + (sht - fin) * 0.9))) },
      { left: '无球空切', right: '持球大核', val: Math.max(15, Math.min(88, Math.round(50 + (ply - 75) * 1.1))) },
      { left: '稳守阵地', right: '抢断搏杀', val: Math.max(15, Math.min(88, Math.round(50 + (ath - 76) * 1.1))) },
    ];
  }

  let career = raw.career;
  if (typeof career === 'string') {
    try { career = JSON.parse(career); } catch { career = null; }
  }
  const sStats = raw.seasonStats || raw.season_stats || {};
  if (!Array.isArray(career) || !career.length) {
    const gp = Math.max(1, Number(sStats.gp ?? sStats.games ?? 12));
    const ppg = raw.ppg ?? (sStats.pts != null ? (sStats.pts / gp).toFixed(1) : (ovr * 0.23 - 4).toFixed(1));
    const rpg = raw.rpg ?? (sStats.reb != null ? (sStats.reb / gp).toFixed(1) : (pos === 'C' || pos === 'PF' ? 8.2 : 4.1).toFixed(1));
    const apg = raw.apg ?? (sStats.ast != null ? (sStats.ast / gp).toFixed(1) : (pos === 'PG' ? 7.8 : 2.9).toFixed(1));
    const spg = raw.spg ?? (sStats.stl != null ? (sStats.stl / gp).toFixed(1) : '1.4');
    const bpg = raw.bpg ?? (sStats.blk != null ? (sStats.blk / gp).toFixed(1) : (pos === 'C' ? '2.1' : '0.6'));
    career = [
      { k: '场均分', v: String(ppg) },
      { k: '篮板', v: String(rpg) },
      { k: '助攻', v: String(apg) },
      { k: '抢断', v: String(spg) },
      { k: '盖帽', v: String(bpg) },
    ];
  }

  return {
    ...raw,
    id: raw.id,
    teamId: raw.teamId || raw.team_id || 'crimson_flame',
    num,
    nameCn,
    nameEn,
    pos,
    posCn: POSITION_LABELS[pos] || pos,
    ovr,
    potential: Number(raw.potential ?? Math.min(99, ovr + 3)),
    age: Number(raw.age ?? 23),
    salary: Number(raw.salary ?? raw.salary_m ?? raw.salaryM ?? 6.5),
    contractYears: Number(raw.contractYears ?? raw.contract_years ?? 3),
    isStarter: Boolean(raw.isStarter ?? raw.is_starter ?? (raw.lineupSlot != null && raw.lineupSlot >= 0)),
    lineupSlot: raw.lineupSlot ?? raw.lineup_slot ?? null,
    art,
    tier,
    tierLabel: raw.tierLabel || getTierLabel(tier),
    shards,
    trait: raw.trait || raw.traitCn || raw.trait_cn || '铁血斗志',
    traitEn: raw.traitEn || raw.trait_en || 'CLUTCH DNA',
    traitDesc: raw.traitDesc || raw.trait_desc || '关键回合提升投篮稳定度与防守压迫力，带动全队攻防节奏。',
    bio: raw.bio || `${POSITION_LABELS[pos] || pos} · 年薪 $${Number(raw.salary ?? raw.salary_m ?? 6.5).toFixed(1)}M`,
    stats,
    ratings: { sht, fin, ply, def, ath },
    tendencies,
    career,
    mood: raw.mood || 'normal',
    stamina: Number(raw.stamina ?? 100),
  };
}

export function normalizeTeam(raw) {
  if (!raw) return null;
  const wins = Number(raw.wins ?? 0);
  const losses = Number(raw.losses ?? 0);
  return {
    ...raw,
    id: raw.id,
    nameCn: raw.nameCn || raw.name_cn || raw.name || '未知球队',
    nameEn: raw.nameEn || raw.name_en || raw.shortName || 'TEAM',
    shortName: raw.shortName || raw.short_name || (raw.nameCn || raw.name || 'TM').slice(0, 2),
    primaryColor: raw.primaryColor || raw.primary_color || raw.color || '#1b56e0',
    secondaryColor: raw.secondaryColor || raw.secondary_color || '#ffd34d',
    wins,
    losses,
    streak: raw.streak || (wins >= losses ? `W${Math.max(1, wins % 5)}` : `L${Math.max(1, losses % 4)}`),
    offRtg: Number(raw.offRtg ?? raw.off_rtg ?? 112.4),
    defRtg: Number(raw.defRtg ?? raw.def_rtg ?? 107.2),
    chemistry: Number(raw.chemistry ?? 92),
    morale: Number(raw.morale ?? 90),
    coachName: raw.coachName || raw.coach_name || '林战',
    coachNameEn: raw.coachNameEn || raw.coach_name_en || 'LIN ZHAN',
  };
}

// ---- Bold Cel-Shaded Jersey Crest SVG for Players Without Cutout Art ----
export function renderJerseyCrestSVG(player, primaryOverride = null) {
  const p = normalizePlayer(player);
  const cMain = primaryOverride || p.shards[1] || '#1b56e0';
  const cDark = p.shards[0] || '#0d1430';
  const cAcc = p.shards[3] || '#ffd34d';
  return `
    <svg viewBox="0 0 220 250" style="width:100%;height:100%;display:block;filter:drop-shadow(5px 7px 0 rgba(13,20,48,0.62));" aria-label="${escapeHtml(p.nameCn)} 球衣徽章">
      <!-- Outer Double Cream Sticker Rim -->
      <path d="M58 18 L86 18 C92 38 128 38 134 18 L162 18 L194 64 L172 102 L162 94 L162 224 L58 224 L58 94 L48 102 L26 64 Z"
            fill="#fff5de" stroke="#fff5de" stroke-width="18" stroke-linejoin="round" />
      <!-- Navy Ink Cutout Contour -->
      <path d="M58 18 L86 18 C92 38 128 38 134 18 L162 18 L194 64 L172 102 L162 94 L162 224 L58 224 L58 94 L48 102 L26 64 Z"
            fill="${cMain}" stroke="#0d1430" stroke-width="8" stroke-linejoin="round" />
      <!-- Cool-Shifted Cel Shadow Band (Right Half) -->
      <path d="M132 18 L162 18 L194 64 L172 102 L162 94 L162 224 L118 224 L132 18 Z"
            fill="${cDark}" opacity="0.46" />
      <!-- Diagonal Racing Sash -->
      <polygon points="58,144 162,102 162,126 58,168" fill="${cAcc}" stroke="#0d1430" stroke-width="4" />
      <!-- Collar Trim -->
      <path d="M84 18 C92 44 128 44 136 18" fill="none" stroke="${cAcc}" stroke-width="8" stroke-linecap="round" />
      <!-- Bold Jersey Number -->
      <text x="110" y="128" text-anchor="middle" fill="#fbf0d9" stroke="#0d1430" stroke-width="10" paint-order="stroke fill"
            font-family="Barlow Condensed, sans-serif" font-weight="700" font-size="76">#${escapeHtml(p.num)}</text>
      <!-- Position Ribbon -->
      <rect x="64" y="176" width="92" height="30" fill="#0d1430" stroke="#fbf0d9" stroke-width="3" transform="skewX(-8) translate(16,0)" />
      <text x="110" y="198" text-anchor="middle" fill="${cAcc}" font-family="Smiley Sans, Microsoft YaHei UI, sans-serif" font-size="18">${escapeHtml(p.pos)} · ${escapeHtml(p.ovr)}</text>
    </svg>
  `;
}

// ---- Dramatic Comic Event: Full-Width Tilted Speed-Line Cut-In ----
export function triggerComicCutin({ mainText, kickerText = 'COACH TACTIC OVERDRIVE', art = '/assets/coach-eyecatch.jpg', side = 'home' }) {
  document.querySelectorAll('.comic-cutin').forEach((n) => n.remove());
  const el = document.createElement('div');
  el.className = `comic-cutin ${side === 'home' ? 'is-home' : ''}`;
  el.innerHTML = `
    <div class="speedlines"></div>
    <img class="cutin-eyes" src="${escapeHtml(art || '/assets/coach-eyecatch.jpg')}" alt="Cut-In" />
    <div class="cutin-text">
      <div class="cutin-kicker">${escapeHtml(kickerText)}</div>
      <div class="cutin-main">${escapeHtml(mainText)}</div>
    </div>
  `;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1820);
}

// ---- Dramatic Comic Event: Onomatopoeia Jagged Pop Bubble ----
export function triggerComicPop(text, anchorRect = null, variant = 'gold') {
  const pop = document.createElement('div');
  pop.className = `comic-pop ${variant === 'red' ? 'red' : ''}`;
  pop.textContent = text;
  const x = anchorRect ? Math.min(window.innerWidth - 210, Math.max(20, anchorRect.left)) : window.innerWidth * 0.44;
  const y = anchorRect ? Math.max(76, anchorRect.top - 26) : window.innerHeight * 0.34;
  const r = (Math.random() * 10 - 5).toFixed(1);
  pop.style.left = `${x}px`;
  pop.style.top = `${y}px`;
  pop.style.setProperty('--r', `${r}deg`);
  document.body.appendChild(pop);
  setTimeout(() => pop.remove(), 1100);
}

// ---- Half-Court Play Diagrams for All 4 Offensive + 5 Defensive Schemes ----
export const PLAY_DIAGRAMS = {
  horns_pnr: {
    positions: { PG: { x: 50, y: 78 }, SG: { x: 87, y: 26 }, SF: { x: 13, y: 26 }, PF: { x: 35, y: 52 }, C: { x: 65, y: 52 } },
    arrows: [
      { from: [35, 52], to: [46, 70], type: 'screen' },
      { from: [50, 78], to: [29, 44], type: 'drive' },
      { from: [65, 52], to: [54, 24], type: 'roll' },
      { from: [29, 44], to: [85, 28], type: 'pass' },
    ],
  },
  five_out: {
    positions: { PG: { x: 50, y: 82 }, SG: { x: 86, y: 58 }, SF: { x: 14, y: 58 }, PF: { x: 12, y: 22 }, C: { x: 88, y: 22 } },
    arrows: [
      { from: [50, 82], to: [82, 58], type: 'pass' },
      { from: [86, 58], to: [56, 30], type: 'drive' },
      { from: [14, 58], to: [42, 76], type: 'cut' },
      { from: [56, 30], to: [15, 24], type: 'pass' },
    ],
  },
  princeton: {
    positions: { PG: { x: 36, y: 78 }, SG: { x: 76, y: 68 }, SF: { x: 16, y: 40 }, PF: { x: 84, y: 36 }, C: { x: 50, y: 48 } },
    arrows: [
      { from: [36, 78], to: [50, 50], type: 'pass' },
      { from: [16, 40], to: [45, 20], type: 'cut' },
      { from: [76, 68], to: [56, 26], type: 'cut' },
      { from: [50, 48], to: [47, 22], type: 'pass' },
    ],
  },
  iso_clutch: {
    positions: { PG: { x: 50, y: 70 }, SG: { x: 88, y: 20 }, SF: { x: 12, y: 20 }, PF: { x: 18, y: 62 }, C: { x: 82, y: 62 } },
    arrows: [
      { from: [50, 70], to: [50, 34], type: 'drive' },
      { from: [82, 62], to: [86, 42], type: 'cut' },
      { from: [50, 34], to: [14, 22], type: 'pass' },
    ],
  },
  man_to_man: {
    positions: { PG: { x: 50, y: 74 }, SG: { x: 78, y: 56 }, SF: { x: 22, y: 56 }, PF: { x: 32, y: 30 }, C: { x: 64, y: 26 } },
    arrows: [
      { from: [50, 74], to: [50, 62], type: 'screen' },
      { from: [64, 26], to: [50, 24], type: 'cut' },
    ],
  },
  zone_23: {
    positions: { PG: { x: 36, y: 58 }, SG: { x: 64, y: 58 }, SF: { x: 22, y: 30 }, PF: { x: 78, y: 30 }, C: { x: 50, y: 24 } },
    arrows: [
      { from: [36, 58], to: [64, 58], type: 'pass' },
      { from: [22, 30], to: [50, 24], type: 'cut' },
      { from: [78, 30], to: [50, 24], type: 'cut' },
    ],
  },
  box_one: {
    positions: { PG: { x: 50, y: 78 }, SG: { x: 34, y: 54 }, SF: { x: 66, y: 54 }, PF: { x: 34, y: 26 }, C: { x: 66, y: 26 } },
    arrows: [
      { from: [50, 78], to: [50, 66], type: 'drive' },
      { from: [34, 54], to: [66, 54], type: 'pass' },
      { from: [34, 26], to: [66, 26], type: 'pass' },
    ],
  },
  switch_all: {
    positions: { PG: { x: 46, y: 68 }, SG: { x: 76, y: 52 }, SF: { x: 24, y: 52 }, PF: { x: 36, y: 34 }, C: { x: 64, y: 34 } },
    arrows: [
      { from: [46, 68], to: [36, 34], type: 'cut' },
      { from: [36, 34], to: [46, 68], type: 'roll' },
      { from: [76, 52], to: [64, 34], type: 'cut' },
    ],
  },
  full_press: {
    positions: { PG: { x: 38, y: 84 }, SG: { x: 62, y: 84 }, SF: { x: 24, y: 56 }, PF: { x: 76, y: 56 }, C: { x: 50, y: 28 } },
    arrows: [
      { from: [38, 84], to: [50, 76], type: 'drive' },
      { from: [62, 84], to: [50, 76], type: 'drive' },
      { from: [24, 56], to: [38, 44], type: 'cut' },
      { from: [76, 56], to: [62, 44], type: 'cut' },
    ],
  },
};

export function renderHalfCourtSVG(arrows = []) {
  const arrowElems = arrows
    .map((a) => {
      const [x1, y1] = a.from;
      const [x2, y2] = a.to;
      const vx1 = (x1 / 100) * 800;
      const vy1 = (y1 / 100) * 525;
      const vx2 = (x2 / 100) * 800;
      const vy2 = (y2 / 100) * 525;

      if (a.type === 'screen') {
        const dx = vx2 - vx1;
        const dy = vy2 - vy1;
        const len = Math.hypot(dx, dy) || 1;
        const px = (-dy / len) * 16;
        const py = (dx / len) * 16;
        return `
          <g>
            <line x1="${vx1}" y1="${vy1}" x2="${vx2}" y2="${vy2}" stroke="#ffd34d" stroke-width="4.5" stroke-linecap="round" />
            <line x1="${vx2 - px}" y1="${vy2 - py}" x2="${vx2 + px}" y2="${vy2 + py}" stroke="#ffd34d" stroke-width="6.5" stroke-linecap="round" />
          </g>`;
      }

      const color =
        a.type === 'drive' ? '#ff7a3c' : a.type === 'pass' ? '#38bdf8' : a.type === 'roll' ? '#ffd34d' : '#fbf0d9';
      const cls = a.type === 'pass' || a.type === 'cut' ? 'play-arrow-path' : '';
      const marker =
        a.type === 'drive'
          ? 'url(#arr-orange)'
          : a.type === 'pass'
          ? 'url(#arr-blue)'
          : a.type === 'roll'
          ? 'url(#arr-gold)'
          : 'url(#arr-cream)';

      const mx = (vx1 + vx2) / 2 + (vy2 - vy1) * 0.08;
      const my = (vy1 + vy2) / 2 - (vx2 - vx1) * 0.08;

      return `<path class="${cls}" d="M ${vx1} ${vy1} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${vx2} ${vy2}" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" marker-end="${marker}" />`;
    })
    .join('');

  return `
    <svg viewBox="0 0 800 525" preserveAspectRatio="xMidYMid slice" aria-label="Basketball Tactical Half Court">
      <defs>
        <pattern id="courtDots" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.2" fill="rgba(251,240,217,0.08)" />
        </pattern>
        <marker id="arr-gold" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffd34d" />
        </marker>
        <marker id="arr-orange" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#ff7a3c" />
        </marker>
        <marker id="arr-blue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
        </marker>
        <marker id="arr-cream" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbf0d9" />
        </marker>
      </defs>

      <rect width="800" height="525" fill="#13224a" />
      <rect width="800" height="525" fill="url(#courtDots)" />
      <rect x="28" y="18" width="744" height="489" fill="none" stroke="#fbf0d9" stroke-width="3.5" opacity="0.88" />
      <rect x="295" y="18" width="210" height="225" fill="#1d8f5d" fill-opacity="0.34" stroke="#fbf0d9" stroke-width="3.5" />
      <circle cx="400" cy="243" r="68" fill="none" stroke="#fbf0d9" stroke-width="3" />
      <path d="M 332 243 A 68 68 0 0 1 468 243" fill="none" stroke="#fbf0d9" stroke-width="2.5" stroke-dasharray="8 8" opacity="0.65" />
      <path d="M 352 62 A 48 48 0 0 0 448 62" fill="none" stroke="#fbf0d9" stroke-width="2.8" />
      <line x1="358" y1="44" x2="442" y2="44" stroke="#ffd34d" stroke-width="6" stroke-linecap="round" />
      <circle cx="400" cy="60" r="12" fill="none" stroke="#e2311f" stroke-width="4.5" />
      <line x1="88" y1="18" x2="88" y2="150" stroke="#fbf0d9" stroke-width="3.5" />
      <line x1="712" y1="18" x2="712" y2="150" stroke="#fbf0d9" stroke-width="3.5" />
      <path d="M 88 150 A 326 326 0 0 0 712 150" fill="none" stroke="#fbf0d9" stroke-width="3.5" />
      <path d="M 332 507 A 68 68 0 0 1 468 507" fill="none" stroke="#fbf0d9" stroke-width="3" opacity="0.7" />
      ${arrowElems}
    </svg>
  `;
}

// ---- 7-Layer Chamfered Collectible Card Renderers ----
function buildShardBackground(shards) {
  const [c0, c1, c2, c3] = shards;
  return `
    <svg viewBox="0 0 300 420" preserveAspectRatio="none" style="width:100%;height:100%;display:block;">
      <rect width="300" height="420" fill="${c0}" />
      <polygon points="0,0 230,0 130,210 0,165" fill="${c1}" />
      <polygon points="180,0 300,0 300,190 120,255" fill="${c2}" opacity="0.88" />
      <polygon points="0,195 300,125 300,295 0,320" fill="#101a2b" opacity="0.46" />
      <polygon points="215,0 260,0 110,290 78,290" fill="#fff3da" opacity="0.22" />
      <polygon points="0,245 300,185 300,206 0,266" fill="${c3}" opacity="0.92" />
    </svg>
  `;
}

export function renderCardFrontHTML(rawPlayer, { includeSheen = false, teamTag = "CRIMSON FLAME · '96" } = {}) {
  const p = normalizePlayer(rawPlayer);
  const statsHTML = p.stats
    .map(
      (s) => `
      <div class="card-stat-cell ${s.val >= 88 ? 'is-elite' : ''}">
        <strong>${s.val}</strong>
        <span>${escapeHtml(s.key)}</span>
      </div>`
    )
    .join('');

  const artBlock = p.art
    ? `<img src="${escapeHtml(p.art)}" alt="${escapeHtml(p.nameCn)} #${p.num}" loading="eager" />`
    : `<div style="width:76%;height:88%;display:flex;align-items:center;justify-content:center;">${renderJerseyCrestSVG(p)}</div>`;

  return `
    <div class="collectible-card tier-${p.tier} paper-grain">
      <div class="card-tier-ribbon"></div>
      <div class="card-layer-bg">${buildShardBackground(p.shards)}</div>
      <div class="card-layer-halftone"></div>
      <div class="card-layer-burst"></div>

      <div class="card-layer-type">
        <div class="card-micro-header">
          <span>${escapeHtml(teamTag)}</span>
          <span>${escapeHtml(p.tierLabel)}</span>
        </div>
        <div class="card-watermark-name">${escapeHtml(p.nameEn)}</div>
        <div class="card-jersey-big">#${escapeHtml(p.num)}</div>
      </div>

      <div class="card-layer-art">${artBlock}</div>

      <div class="card-console-rim"></div>
      <div class="card-ovr-badge">
        <span class="card-ovr-num">${p.ovr}</span>
        <span class="card-ovr-pos">${escapeHtml(p.pos)}</span>
      </div>
      <div class="card-layer-console">
        <div class="card-console-top">
          <div class="card-ovr-spacer"></div>
          <div class="card-meta-right">
            <span class="card-trait-pill">${escapeHtml(p.trait)}</span>
            <div class="card-bio-line">${escapeHtml(p.nameCn)} · ${escapeHtml(p.bio)}</div>
          </div>
        </div>
        <div class="card-stat-strip">${statsHTML}</div>
      </div>

      ${includeSheen ? '<div class="card-3d-sheen"></div>' : ''}
      <div class="card-cream-frame"></div>
    </div>
  `;
}

function buildRadarSVG(p) {
  const cx = 130;
  const cy = 112;
  const rMax = 74;
  const count = p.stats.length;

  const ptAt = (idx, ratio) => {
    const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
    return [cx + Math.cos(ang) * rMax * ratio, cy + Math.sin(ang) * rMax * ratio];
  };

  const rings = [0.33, 0.66, 1].map((ratio) => {
    const pts = Array.from({ length: count }, (_, i) => ptAt(i, ratio).map((n) => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="${ratio === 1 ? 'rgba(13,20,48,0.68)' : 'none'}" stroke="rgba(251,240,217,0.34)" stroke-width="${ratio === 1 ? 2 : 1.2}" />`;
  });

  const spokes = Array.from({ length: count }, (_, i) => {
    const [x, y] = ptAt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(251,240,217,0.22)" stroke-width="1" />`;
  });

  const valPts = p.stats.map((s, i) => ptAt(i, Math.min(100, s.val) / 100));
  const polyStr = valPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  const labels = p.stats.map((s, i) => {
    const [lx, ly] = ptAt(i, 1.27);
    const isHigh = s.val >= 85;
    return `
      <g>
        <text x="${lx.toFixed(1)}" y="${(ly - 5).toFixed(1)}" text-anchor="middle" fill="#c6cfec" font-family="Smiley Sans, Microsoft YaHei UI, sans-serif" font-size="12">${escapeHtml(s.key)}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="middle" fill="${isHigh ? '#ffce70' : '#fbf0d9'}" font-family="Barlow Condensed, sans-serif" font-weight="600" font-size="15">${s.val}</text>
      </g>
    `;
  });

  const dots = valPts
    .map(
      ([x, y], i) =>
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${p.stats[i].val >= 85 ? '#ffce70' : '#fbf0d9'}" stroke="#0d1430" stroke-width="2" />`
    )
    .join('');

  const safeId = String(p.id || 'p').replace(/[^a-zA-Z0-9_-]/g, '');
  return `
    <svg viewBox="0 0 260 226" width="244" height="210" aria-label="5-Axis Skill Radar">
      <defs>
        <linearGradient id="radarGrad-${safeId}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${p.shards[1]}" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#ffd34d" stop-opacity="0.45" />
        </linearGradient>
      </defs>
      ${rings.join('')}
      ${spokes.join('')}
      <polygon points="${polyStr}" fill="url(#radarGrad-${safeId})" stroke="#ffce70" stroke-width="3.6" stroke-linejoin="round" />
      ${dots}
      ${labels.join('')}
    </svg>
  `;
}

export function renderCardBackHTML(rawPlayer) {
  const p = normalizePlayer(rawPlayer);
  const tendenciesHTML = p.tendencies
    .map(
      (t) => `
      <div class="tendency-item">
        <div class="tendency-labels">
          <span>${escapeHtml(t.left)}</span>
          <span>${escapeHtml(t.right)}</span>
        </div>
        <div class="tendency-track">
          <div class="tendency-tick" style="left:${Math.max(5, Math.min(95, Number(t.val) || 50))}%"></div>
        </div>
      </div>`
    )
    .join('');

  const careerHTML = p.career
    .map(
      (c) => `
      <div class="card-stat-cell">
        <strong>${escapeHtml(c.v)}</strong>
        <span>${escapeHtml(c.k)}</span>
      </div>`
    )
    .join('');

  return `
    <div class="collectible-card tier-${p.tier} paper-grain">
      <div class="card-tier-ribbon"></div>
      <div class="card-back-inner">
        <div class="back-header">
          <div>
            <h3>${escapeHtml(p.nameCn)}</h3>
            <div style="font:600 11px/1 var(--font-num);color:var(--ink-muted);letter-spacing:.1em;margin-top:3px;">${escapeHtml(p.nameEn)} · ${escapeHtml(p.posCn)}</div>
          </div>
          <span>#${escapeHtml(p.num)} · OVR ${p.ovr}</span>
        </div>

        <div class="radar-wrap">${buildRadarSVG(p)}</div>
        <div class="tendency-list">${tendenciesHTML}</div>

        <div class="back-trait-box">
          <strong>★ ${escapeHtml(p.trait)} // ${escapeHtml(p.traitEn)}</strong>
          ${escapeHtml(p.traitDesc)}
        </div>

        <div class="card-stat-strip">${careerHTML}</div>
      </div>
      <div class="card-cream-frame"></div>
    </div>
  `;
}
