import '../styles/match-hud.css';
import { courtSfx } from '../audio/courtSoundEngine.js';
import { getShiyanPlayer, getUltimateForPlayer } from '@shared/basketball-constants.js';
import { escapeHtml as esc, formatClock } from './coreHelpers.js';

export const ULT_EYE_ANCHORS = Object.freeze({
  // Eye centers in the uncropped Flow artwork, as percentages of width and height.
  '/assets/cards/s01.webp': [57, 27],
  '/assets/cards/s02.webp': [74, 26],
  '/assets/cards/s03.webp': [55, 30],
  '/assets/cards/s04.webp': [37, 23],
  '/assets/cards/s05.webp': [47, 20],
  '/assets/cards/s06.webp': [59, 24],
  '/assets/cards/s07.webp': [52, 16],
  '/assets/cards/s08.webp': [51, 24],
  '/assets/cards/s09.webp': [54, 32],
  '/assets/cards/s10.webp': [41, 34],
  '/assets/cards/s11.webp': [59, 22],
  '/assets/cards/s12.webp': [41, 22],
  '/assets/cards/s13.webp': [50, 29],
  '/assets/cards/s14.webp': [58, 30],
  '/assets/cards/s15.webp': [62, 25],
  '/assets/cards/s16.webp': [53, 27],
  '/assets/cards/s17.webp': [50, 29],
  '/assets/cards/s18.webp': [45, 29],
  '/assets/cards/s19.webp': [45, 17],
  '/assets/cards/s20.webp': [45, 21],
  '/assets/cards/s21.webp': [47, 22],
  '/assets/cards/s22.webp': [51, 18],
  '/assets/cards/s23.webp': [46, 28],
  '/assets/cards/s24.webp': [32, 20],
  '/assets/ult/ult-pg.webp': [42, 23],
  '/assets/ult/ult-sg.webp': [55, 31],
  '/assets/ult/ult-sf.webp': [46, 27],
  '/assets/ult/ult-pf.webp': [49, 25],
  '/assets/ult/ult-c.webp': [42, 30],
  '/assets/ult/ult-rival.webp': [69, 14],
});

export function resolveUltimateEyeAnchor(art, fallbackEyeAnchor) {
  const path = String(art || '').split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/i, '');
  if (Object.hasOwn(ULT_EYE_ANCHORS, path)) return [...ULT_EYE_ANCHORS[path]];
  return [50, 25].map((defaultPct, i) => {
    const value = fallbackEyeAnchor?.[i];
    if (!Number.isFinite(value)) return defaultPct;
    return Math.max(0, Math.min(100, value <= 1 ? value * 100 : value));
  });
}

const phases = ['omen', 'cutin', 'climax', 'land'];
const seconds = { omen: 1.15, cutin: 1.45, climax: 2.25, land: 0.95 };
const phaseMs = (ev, phase) => (ev.durations?.[phase + 'Sec'] ?? seconds[phase]) * 1000;
// Older match payloads include pictographs that Smiley Sans cannot render.
export function cleanHudText(value) {
  return String(value ?? '').replace(/\u{1F42A}/gu, '★')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200D\uFE0F]/gu, '').trim();
}

const escapeHudText = (value) => esc(cleanHudText(value));
const playerLabel = (ev) => `#${escapeHudText(ev.jerseyNum)} ${escapeHudText(ev.playerName)}`;
const badgeLabels = { guard: '防守绝技', attack: '进攻大招', awaken: '王牌觉醒', camel: '沙漠突袭' };

function badge(ev, label) {
  const camel = ev.choreoId === 'desert_camel' || ev.archetype === 'desert_camel' ||
    ev.outcomeTag === 'camel_score' || ev.outcomeTag === 'camel_miss';
  const kind = camel ? 'camel' : ev.source === 'coach_awaken' ? 'awaken' : ev.kind === 'guard' ? 'guard' : 'attack';
  return `<span class="ult-badge-chip is-${kind}">★ ${escapeHudText(label || badgeLabels[kind])}</span>`;
}

const verdicts = {
  made: '进攻命中', miss: '进攻未果', block: '护筐封盖', beaten: '防守失位',
  steal: '抢断反击', escape: '夹击落空', boxout: '卡位成功', contested: '卡位受阻',
  camel_score: '沙漠突袭 · 零吹罚', camel_miss: '突袭未果',
};

function gameContext(ev) {
  const note = cleanHudText(ev.contextNote);
  const match = note.match(/^第(\d+)节\s*·\s*([\d.]+)秒\s*·\s*(\d+)\s*[–—-]\s*(\d+)$/);
  const game = match
    ? `<span class="num">Q${match[1]} ${formatClock(match[2])}</span> · ${match[3]}比${match[4]}`
    : esc(note);
  return [game, ev.triggerReason && `判定：${escapeHudText(ev.triggerReason)}`].filter(Boolean).join(' · ');
}

function applyTheme(root, ev) {
  const [x, y] = resolveUltimateEyeAnchor(ev.art, ev.eyeAnchor);
  const colors = ev.palette || getUltimateForPlayer(ev).palette;
  ['c1', 'c2', 'c3', 'ink'].forEach((key, i) => root.style.setProperty('--ult-' + key, colors[i]));
  root.style.setProperty('--eye-x', x + '%');
  root.style.setProperty('--eye-y', y + '%');
  root.style.setProperty('--ult-art', `url(${JSON.stringify(ev.art)})`);
}

// Uneven tips give the two ink plates different contours without random jitter.
function burstPoints(spikes, radius) {
  return Array.from({ length: spikes * 2 }, (_, i) => {
    const a = Math.PI * i / spikes;
    const r = radius * (i % 2 ? 0.56 : 0.8 + 0.2 * Math.sin(i * 7.2));
    return `${Math.round(500 + Math.cos(a) * r)},${Math.round(500 + Math.sin(a) * r)}`;
  }).join(' ');
}

const outerBurst = burstPoints(27, 495);
const innerBurst = burstPoints(21, 368);

function cutinPanel(ev, preview) {
  const chars = [...cleanHudText(ev.skillName)];
  const dots = preview ? 'ult-preview-dots' : 'ult-live-dots';
  return `
    <div class="ult-panel beat-1">
      <div class="ult-reveal" aria-hidden="true">
        <div class="ult-rays"></div>
        <svg class="ult-burst" viewBox="0 0 1000 1000">
          <defs><pattern id="${dots}" width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="5" cy="5" r="2.6" fill="var(--ult-ink)" opacity=".42"/>
          </pattern></defs>
          <polygon points="${outerBurst}" fill="var(--ult-c1)" stroke="var(--ink)" stroke-width="10" stroke-linejoin="round"/>
          <polygon points="${innerBurst}" fill="var(--ult-c2)"/>
          <polygon points="${innerBurst}" fill="url(#${dots})"/>
        </svg>
        <div class="ult-number">#${escapeHudText(ev.jerseyNum)}</div>
        <div class="ult-hero">
          <div class="ult-echo-color"></div><div class="ult-echo-ink"></div>
          <img src="${esc(ev.art)}" alt=""/>
        </div>
        <div class="ult-flash"></div>
      </div>
      <div class="ult-eyecatch"><div class="ult-speedlines"></div>
        <img src="${esc(ev.art)}" alt=""/>
      </div>
      <div class="ult-context">${gameContext(ev)}</div>
      <div class="ult-title" style="--char-count:${chars.length}">
        <div class="ult-byline"><span class="num">${escapeHudText(ev.pos)}</span> ${playerLabel(ev)}</div>
        <div class="ult-kanji">${chars.map((c, i) =>
          `<span class="ult-kanji-char" style="--char-idx:${i};--char-rot:${i % 2 ? -5 : 5}deg">${esc(c)}</span>`
        ).join('')}</div>
        <div class="ult-subtitle">${escapeHudText(ev.skillEn)}</div>
      </div>
    </div>`;
}

// The clock and 3D progress may arrive on different frames. Only advance a beat once.
function runBeats(panel, elapsed = 0) {
  let beat = 1;
  function advance(ms) {
    const next = ms >= 680 ? 3 : ms >= 450 ? 2 : 1;
    if (next <= beat) return;
    panel.classList.replace('beat-' + beat, 'beat-' + next);
    beat = next;
  }
  advance(elapsed);
  const timers = [450, 680].filter((ms) => ms > elapsed)
    .map((ms) => setTimeout(() => advance(ms), ms - elapsed));
  return { advance, stop: () => timers.forEach(clearTimeout) };
}

function omenPanel(ev) {
  return `<div class="ult-omen">
    <div class="ult-omen-header">
      ${badge(ev)}
      ${playerLabel(ev)} <span class="num">${escapeHudText(ev.pos)}</span>
      <strong>${escapeHudText(ev.skillName)}</strong><small>${escapeHudText(ev.skillEn)}</small>
    </div>
    <div class="ult-omen-copy"><span>判定：${escapeHudText(ev.triggerReason)}</span><span>${escapeHudText(ev.omenLine)}</span></div>
  </div>`;
}

function climaxPanel(ev) {
  return `<div class="ult-letterbox"></div>
    <div class="ult-caption">${badge(ev)} ${escapeHudText(ev.skillName)} // ${playerLabel(ev)}
      <span class="ult-reason">判定：${escapeHudText(ev.triggerReason)}</span>
    </div>`;
}

function verdictPanel(ev) {
  return `<div class="ult-verdict ${ev.success ? 'is-success' : 'is-miss'}" role="status">
    <div class="ult-result-tag">${ev.side === 'away' ? '客队' : '主队'} · ${badge(ev, verdicts[ev.outcomeTag])}
      <span class="num">${escapeHudText(ev.statTag)}</span></div>
    <div class="ult-headline">${escapeHudText(ev.outcomeHeadline)}</div>
    <div class="ult-detail">${escapeHudText(ev.outcomeDetail)}</div>
    ${ev.awakenedShots > 0 ? `<div class="ult-overdrive">★ 王牌觉醒续航 ×${escapeHudText(ev.awakenedShots)}</div>` : ''}
  </div>`;
}

export function createUltimateOverlay(mountContainer) {
  const root = document.createElement('div');
  root.className = 'ult-overlay';
  const stage = document.createElement('div');
  const button = document.createElement('button');
  button.className = 'ult-skip';
  button.textContent = '跳过动画 · ESC';
  button.addEventListener('click', skip);
  root.append(stage, button);
  mountContainer.appendChild(root);
  root.hidden = true;

  let event, callbacks, phase, beats, phaseTimer, fadeTimer, clearTimer;
  const isBlocking = () => !!event && phase !== 'land';

  function clear() {
    clearTimeout(phaseTimer);
    clearTimeout(fadeTimer);
    clearTimeout(clearTimer);
    beats?.stop();
    beats = event = callbacks = phase = null;
    root.hidden = true;
    root.classList.remove('is-fading');
    stage.replaceChildren();
    mountContainer.classList.remove('is-ult-cinema');
    delete mountContainer.dataset.ultPhase;
  }

  function fadeAfter(ms) {
    fadeTimer = setTimeout(() => {
      root.classList.add('is-fading');
      clearTimer = setTimeout(clear, 180);
    }, ms);
  }

  function enter(next, progress = 0) {
    if (!event || !phases.includes(next) || phases.indexOf(next) < phases.indexOf(phase)) return;
    if (next === phase) {
      if (phase === 'cutin') beats.advance(progress * phaseMs(event, phase));
      return;
    }
    beats?.stop();
    phase = next;
    mountContainer.dataset.ultPhase = phase;
    mountContainer.classList.toggle('is-ult-cinema', isBlocking());
    button.hidden = !isBlocking();
    const render = { omen: omenPanel, cutin: cutinPanel, climax: climaxPanel, land: verdictPanel };
    stage.innerHTML = render[phase](event);
    if (phase === 'cutin') beats = runBeats(stage.firstElementChild, progress * phaseMs(event, phase));
    if (phase === 'land') fadeAfter(2100);
  }

  // Run independently while WebGL is starting or unavailable. The first director
  // callback takes ownership of stage transitions, including after a reconnect.
  function advanceClock(index) {
    if (index === phases.length) return completeFrom3D(false);
    enter(phases[index]);
    phaseTimer = setTimeout(() => advanceClock(index + 1), phaseMs(event, phase));
  }

  function start(ev, options = {}) {
    const signature = getShiyanPlayer(ev.playerId ?? ev.id);
    if (signature) ev = { ...ev, art: signature.art };
    clear();
    event = ev;
    callbacks = options;
    applyTheme(root, ev);
    root.hidden = false;
    const art = new Image();
    art.src = ev.art;
    // Decode during the omen, ahead of the eye crop and both silhouette masks.
    art.decode?.().catch(() => {});
    advanceClock(0);
  }

  function syncPhase(next, progress = 0) {
    clearTimeout(phaseTimer);
    enter(next, progress);
  }

  function completeFrom3D(skipped = false) {
    if (!event) return;
    const complete = callbacks?.onComplete;
    callbacks = null;
    clearTimeout(phaseTimer);
    if (skipped) clear();
    else enter('land');
    complete?.(skipped);
  }

  function skip() {
    const onSkip = callbacks?.onSkip;
    clear();
    onSkip?.();
  }

  function flashCompact(ev) {
    clear();
    root.hidden = false;
    button.hidden = true;
    stage.innerHTML = `<div class="ult-compact" role="status">${badge(ev, '4× 大招速报')} ${playerLabel(ev)}【${escapeHudText(ev.skillName)}】→ ${escapeHudText(ev.outcomeHeadline)} (${escapeHudText(ev.statTag)})</div>`;
    fadeAfter(1450);
  }

  return { start, syncPhase, completeFrom3D, skip, flashCompact, isBlocking, clear,
    dispose() { clear(); root.remove(); } };
}

let closePreview;

export function playUltimateCutinPreview(playerOrEvent) {
  closePreview?.();
  const p = playerOrEvent;
  const ult = getUltimateForPlayer(p);
  const ev = {
    ...p,
    art: getShiyanPlayer(p.playerId ?? p.id)?.art || p.ultArt || p.actionArt || (p.skillName && p.art) || ult.art,
    eyeAnchor: p.eyeAnchor || ult.eyeAnchor,
    palette: p.palette || p.ultPalette || ult.palette,
    jerseyNum: p.jerseyNum ?? p.num ?? p.jersey,
    playerName: p.playerName || p.nameCn,
    skillName: p.skillName || p.ultName || ult.nameCn,
    skillEn: p.skillEn || p.ultEn || ult.nameEn,
    triggerReason: p.triggerReason || p.ultTrigger || ult.triggerSummary,
    contextNote: p.contextNote || '大招预览',
  };
  const root = document.createElement('div');
  root.className = 'ult-overlay ult-preview';
  applyTheme(root, ev);
  root.innerHTML = cutinPanel(ev, true) + '<button class="ult-skip">跳过预览 · ESC</button>';
  const previous = document.activeElement;
  document.body.appendChild(root);
  root.querySelector('button').focus({ preventScroll: true });
  const beats = runBeats(root.firstElementChild);
  courtSfx.startUltimate(ult.id);
  const timer = setTimeout(close, 2200);
  function close() {
    courtSfx.stopUltimate();
    clearTimeout(timer);
    beats.stop();
    window.removeEventListener('keydown', onKey, true);
    root.remove();
    previous?.focus({ preventScroll: true });
    closePreview = null;
  }
  function onKey(e) {
    if (e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    close();
  }
  closePreview = close;
  window.addEventListener('keydown', onKey, true);
  root.addEventListener('click', close);
  return close;
}
