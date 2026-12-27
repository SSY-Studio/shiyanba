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

export function normalizeAssetUrl(url) {
  return typeof url === 'string'
    ? url.replace(/(\/assets\/[^?#]+)\.(?:png|jpe?g)(?=[?#]|$)/i, '$1.webp')
    : url;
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

// ---- Dramatic Comic Event: Full-Width Tilted Speed-Line Cut-In ----
export function triggerComicCutin({ mainText, kickerText = 'COACH TACTIC OVERDRIVE', art = '/assets/coach-eyecatch.webp', side = 'home' }) {
  document.querySelectorAll('.comic-cutin').forEach((n) => n.remove());
  const el = document.createElement('div');
  el.className = `comic-cutin ${side === 'home' ? 'is-home' : ''}`;
  el.innerHTML = `
    <div class="speedlines"></div>
    <img class="cutin-eyes" src="${escapeHtml(normalizeAssetUrl(art) || '/assets/coach-eyecatch.webp')}" alt="Cut-In" />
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

export function cardThumbnail(url) {
  return url?.replace(/^\/assets\/cards\/(s(?:0[1-9]|1\d|2[0-4])\.webp)$/, '/assets/cards/small-v1/$1');
}
