import '../styles/classic.css';
import { POSITIONS, OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, LNSY_VENUES } from '@shared/basketball-constants.js';
import { escapeHtml as esc, normalizePlayer, PLAY_DIAGRAMS, triggerComicPop } from './helpers.js';
import { api } from '../api/client.js';

const venues = { lnsy_j_east: '东场 J-East', lnsy_j_west: '西场 J-West', lnsy_l_ne: '灯光 L-NE' };
const lighting = { day: '日', dusk: '暮', night: '夜' };
const plates = { day: '白昼', dusk: '黄昏', night: '夜场' };
const rules = { rank: '顺位 #1→#24', random: '随机抽选' };
const draftRules = { rank: '超时顺位 #1→#24', random: '超时随机' };
const offense = {
  horns_pnr: ['牛角双挡拆', '顺下外弹'],
  five_out: ['五外跑轰', '拉开三分'],
  princeton: ['普林斯顿', '高位后门'],
  iso_clutch: ['王牌单挑', '四拉一单打'],
};
const defense = {
  man_to_man: ['全场人盯人', '均衡对位'],
  zone_23: ['2-3联防', '收缩护筐'],
  box_one: ['一盯四联', '锁死王牌'],
  switch_all: ['无限换防', '封锁三分'],
  full_press: ['全场紧逼', '双人包夹'],
};
const hands = { rock: '石头', scissors: '剪刀', paper: '布' };

// Stamp the silhouette behind the cel so the vinyl edge never crosses a finger.
const silhouettes = {
  rock: 'M38 91 38 69Q38 49 58 51L64 52Q70 35 88 40L95 44Q111 32 126 48L130 55Q154 46 158 71L160 114 144 148H58L50 139Q26 126 31 104Z',
  scissors: 'M54 146 45 126Q27 95 48 86L72 92 42 31Q39 14 58 13L98 77 118 18Q130 1 143 15L126 90Q153 68 167 91L155 130 137 150Z',
  paper: 'M59 149 15 92Q10 73 28 73L55 98 39 35Q41 17 58 25L77 77 74 18Q80 2 95 13L103 73 116 19Q128 7 138 22L127 80 151 45Q169 40 168 58L150 119 137 150Z',
};
const fingers = {
  rock: `<path fill="var(--cel-skin-mid)" stroke="none" d="M157 72 156 112 139 144H69L85 122Q118 125 132 94L108 87 124 81 130 59 136 79Z"/>
    <path d="M62 53 66 83Q79 98 96 83L94 45M96 83Q112 94 129 81L128 53M129 81Q136 95 157 84M41 81Q46 95 66 83"/>
    <path fill="var(--cel-skin-hi)" d="M50 139Q26 126 31 104L42 84Q48 75 69 83L105 90Q117 105 96 114L73 113 83 124"/>`,
  scissors: `<path fill="var(--cel-skin-mid)" stroke="none" d="M55 144 90 129 110 102 139 29 126 92 164 92 153 128 137 146Z"/>
    <path d="M159 107Q143 117 134 99L138 82M134 99Q116 119 105 103L109 86"/>
    <path fill="var(--cel-skin-hi)" d="M45 126Q27 95 48 86L88 91Q109 111 79 118L65 116 75 129"/>`,
  paper: `<path fill="var(--cel-skin-mid)" stroke="none" d="M68 144Q120 126 140 89L165 56 148 117 135 147Z"/>
    <path d="M57 99Q83 96 91 126M80 88Q105 100 132 89M110 129 129 108"/>`,
};

function emblem(choice, decorative = false) {
  const label = decorative ? 'aria-hidden="true"' : `aria-label="${hands[choice]}" role="img"`;
  return `<svg viewBox="0 -5 200 220" ${label}>
    <g stroke="var(--ink)" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path stroke="#fff5de" stroke-width="16" d="${silhouettes[choice]} M52 144H145L148 179H139V201H60V179H51Z"/>
      <path fill="var(--cel-skin-hi)" d="${silhouettes[choice]}"/>
      ${fingers[choice]}
      <path fill="var(--cel-skin-mid)" stroke="none" d="m62 133 38 2 43-13-9 26-68 2Z"/>
      <path fill="var(--paper)" d="M52 144H145L148 179H51Z"/>
      <path fill="var(--side)" d="M60 178H139V201H60Z"/>
      <path stroke="var(--side)" d="M63 157H134M64 167H135"/>
    </g></svg>`;
}

function header(step, title) {
  return `<header class="classic-title">
    <h1>${title}</h1><span>CLASSIC <b>// 0${step}</b></span>
    <ol aria-label="对战进度">${['猜拳', '选秀', '排阵'].map((s, i) =>
      `<li ${i + 1 === step ? 'class="active" aria-current="step"' : i + 1 < step ? 'class="done"' : ''}>0${i + 1} ${s}</li>`).join('')}</ol>
  </header>`;
}

function playDiagram(id) {
  const { positions, arrows } = PLAY_DIAGRAMS[id];
  return `<svg viewBox="0 0 100 94" aria-hidden="true" class="play-sketch">
    <path d="M3 90V4H97V90ZM34 4V39Q50 59 66 39V4M42 15H58M10 4V22A40 40 0 0 0 90 22V4" fill="none" stroke="currentColor" stroke-width="3" opacity=".6"/>
    ${arrows.map(({ from, to }) => `<path d="M${from}L${to}" stroke="currentColor" stroke-width="3" stroke-dasharray="5 3"/>`).join('')}
    ${Object.entries(positions).map(([pos, { x, y }]) =>
      `<circle cx="${x}" cy="${y}" r="${pos === 'PG' ? 8 : 5}" fill="currentColor"/>`).join('')}
  </svg>`;
}

function choices(label, key, options, current, tactical = false) {
  const group = tactical ? 'tactic' : 'config';
  return `<div class="classic-choices" role="group" aria-label="${label}" data-${group}-group="${key}">
    ${Object.entries(options).map(([id, option]) => {
      const active = current === id;
      const [name, tag] = Array.isArray(option) ? option : [option];
      const play = OFFENSIVE_PLAYS[id] || DEFENSIVE_SCHEMES[id];
      return `<button type="button" class="classic-choice${active ? ' active' : ''}" aria-pressed="${active}"
        data-${group}-key="${key}" data-${group}-val="${id}"${play ? ` title="${esc(play.desc)}"` : ''}>
        ${key === 'offensePlay' ? playDiagram(id) : ''}
        <span>${name}${key === 'plateMode' ? ` <small>${id.toUpperCase()}</small>` : ''}</span>
        ${tag ? `<small class="play-tag">${tag}</small>` : ''}
        ${key === 'venueId' ? `<small class="light-tag">${lighting[LNSY_VENUES[id].defaultPlate]}</small>` : ''}
      </button>`;
    }).join('')}
  </div>`;
}

function markChoice(group, value) {
  for (const button of group.querySelectorAll('button')) {
    const active = (button.dataset.configVal ?? button.dataset.tacticVal) === value;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

function rulesText(mode, venue, plate) {
  return `8秒限时 · ${rules[mode]} · ${venues[venue]} · ${plates[plate]}`;
}

function duel(room, venue, plate, show) {
  const r = show && room.rpsResult;
  const revealing = room.phase !== 'rps';
  const side = (n, choice) => `<div class="duel-side side-${n} ${r && !r.tie ? (r.winnerSeat === n ? 'won' : 'lost') : ''}">
    <div class="duel-plaque">
      <strong>${n ? 'AI 教练' : '我方'} <small>· ${n ? 'CHALLENGER' : 'PLAYER 01'}</small></strong>
      <span>${n ? '蓝霆精选队' : '赤焰精选队'}${r ? ` · ${hands[choice]}` : ''}</span>
    </div>
    <div class="duel-hand">${emblem(choice)}</div></div>`;
  return `${header(1, '猜拳定先手')}
    <div class="duel-arena">
      ${side(0, r?.choice || 'rock')}${side(1, r?.aiChoice || 'rock')}
      <b class="duel-vs">VS</b>
      <div class="duel-rules-sticker" aria-live="polite">${rulesText(room.autoPickMode, venue, plate)}</div>
      ${r ? `<strong role="status" class="duel-result ${r.tie ? 'tie' : ''}">${r.tie ? '平局！再来！' : r.winnerSeat ? 'AI 获得首签！' : '你赢了！获得首签权！'}</strong>` : ''}
    </div>
    <section class="classic-dock duel-dock">
      <div class="duel-body">
        <div class="duel-zones" ${revealing ? 'inert' : ''}>
          <div class="duel-pick">
            <h2 class="classic-heading">出拳决胜 <small>PICK YOUR HAND</small></h2>
            <div class="duel-actions" role="group" aria-label="选择手势">${Object.entries(hands).map(([id, name]) =>
              `<button type="button" data-hand="${id}">${emblem(id, true)}<span>${name}<small>${id.toUpperCase()}</small></span></button>`).join('')}</div>
          </div>
          <div class="duel-config">
            <h2 class="classic-heading">赛前规则 <small>PRE-DRAFT RULES</small></h2>
            <div><strong>8秒超时规则</strong>${choices('8秒超时规则', 'autoPickMode', rules, room.autoPickMode)}</div>
            <div><strong>LNSY 校园赛场</strong>${choices('LNSY 校园赛场', 'venueId', venues, venue)}</div>
          </div>
        </div>
        ${revealing ? `<div class="duel-reveal-bar">
          <strong>${room.aiPending ? 'AI 准备首签…' : '首签倒计时 <b></b>s'}</strong>
          <button type="button" class="btn-racing" data-advance>立即进入选秀 →</button>
        </div>` : ''}
      </div>
      <footer class="duel-footer">
        <ol class="duel-flow" aria-label="经典对战流程">
          <li aria-current="step">① 猜拳定先手</li><li>② 24人池 8秒 1-1选秀</li><li>③ 10人排阵战术</li><li>④ LNSY 3D 5v5决战</li>
        </ol>
        <span class="classic-room">房间 #${esc(room.roomId.slice(0, 6))} · 人机 AI · 服务端已就绪</span>
      </footer>
    </section>`;
}

const art = (p) => `<img draggable="false" src="${esc(p.art)}" alt="">`;

function rosterStrip(seat, players, last, turn) {
  return `<section class="pick-strip side-${seat.seat}${turn ? ' is-turn' : ''}">
    <h2><span>${seat.seat ? 'AI' : '我方'} <b>${seat.playerIds.length}/10</b></span>${turn ? '<small>本轮选人</small>' : ''}</h2>
    <div>${Array.from({ length: 10 }, (_, i) => {
      const p = players.get(seat.playerIds[i]);
      return p ? `<div class="draft-slot ${last === p.id ? 'just-picked' : ''}" title="${esc(p.nameCn)} · #${p.num} ${p.pos}">${art(p)}
        <b>#${p.num} <small>${p.pos}</small></b><span>${esc(p.nameCn)}</span></div>`
        : `<div class="draft-slot empty">${String(i + 1).padStart(2, '0')}</div>`;
    }).join('')}</div></section>`;
}

function board(players, room) {
  return `${header(2, '限时选秀')}
    <div class="draft-top"></div>
    <div class="draft-layout">
      <div class="draft-pool">${[...players.values()].map((p) =>
        `<button type="button" class="draft-tile" data-pick="${p.id}" data-position="${p.pos}">
          <span class="draft-photo">${art(p)}
            <b>${p.ovr}<small>${p.pos}</small></b><i class="${p.draftRank <= 3 ? 'top-rank' : ''}">#${p.draftRank}</i>
            <span>${esc(p.cardGroup)}</span></span>
          <span class="draft-name"><strong>${esc(p.nameCn)}</strong><small>⚡ ${esc(p.ultName)}</small></span>
          <em></em>
        </button>`).join('')}</div>
      <aside class="classic-scout" aria-label="球员档案"></aside>
    </div>
    <div class="classic-dock draft-options">
      <strong>超时规则</strong>${choices('超时规则', 'autoPickMode', draftRules, room.autoPickMode)}
      <button type="button" class="btn-paper" data-fast>一键快进剩余选人</button>
      <button type="button" class="btn-ink-outline" data-reset>重新开始猜拳</button>
    </div>`;
}

function scout(p, available, ai) {
  return `<div class="scout-portrait" data-position="${p.pos}">${art(p)}
      <b>${p.ovr}<small>OVR</small></b><i>顺位 #${p.draftRank}</i><span>#${p.num} · ${p.pos}</span>
    </div>
    <div class="scout-copy">
      <h2>${esc(p.nameCn)} <small>${p.h} CM</small></h2>
      <div class="scout-bars">${p.stats.map(({ key, val }) =>
        `<div>${esc(key)}<i><i style="width:${val}%"></i></i><b>${val}</b></div>`).join('')}</div>
      <p>${esc(p.bio)}</p>
      <div class="scout-ultimate">
        <span>${p.ultKind === 'guard' ? '防守绝技' : '进攻大招'}</span>
        <strong>⚡ ${esc(p.ultName)}</strong><p>${esc(p.ultTrigger)}</p>
      </div>
      <button type="button" class="btn-racing" data-confirm ${ai || !available ? 'disabled' : ''}>
        ${!available ? '已被选中' : ai ? '等待我方回合' : '选入我方阵容'}</button>
    </div>`;
}

const average = (team, stat) => team.reduce((sum, p) => sum + (stat ? p.ratings[stat] : p.ovr), 0) / team.length;

function lineupSheet(team, enemy, selected) {
  const starters = team.slice(0, 5);
  const star = starters.reduce((a, b) => a.ovr >= b.ovr ? a : b);
  const tag = enemy ? 'div' : 'button';
  return `<section class="lineup-sheet side-${Number(enemy)}">
    ${enemy ? '<span class="intel-stamp">SCOUT INTEL</span>' : ''}
    <h2><span>${enemy ? '对手球探简报' : '我方 10 人大名单'}<small>${enemy ? 'SCOUT REPORT' : 'STARTING FIVE'}</small></span>
      <span class="lineup-avg">首发均评 <b>${average(starters).toFixed(1)}</b></span></h2>
    ${enemy ? '<p>重点盯防对方首发招牌大招</p>' :
      `<p role="status" class="swap-prompt${selected ? ' active' : ''}">${selected
        ? `已选 ${esc(selected.nameCn)} · 请再点一人完成换位` : '依次点选任意两人互换位置'}</p>`}
    <div class="lineup-list">
      ${team.map((p, i) => `${i === 5 ? `<h3>轮换替补 <small>BENCH</small>
          <span class="lineup-avg">替补均评 <b>${average(team.slice(5)).toFixed(1)}</b></span></h3>` : ''}
        <${tag} class="lineup-row" data-slot="${POSITIONS[i] || 'BENCH'}"
          ${enemy ? '' : `type="button" data-swap="${p.id}" aria-pressed="${selected?.id === p.id}"`}>
          <b>${POSITIONS[i] || '替补'}</b>
          <i>${art(p)}</i>
          <span class="lineup-player">${esc(p.nameCn)} <small>#${p.num} · ${p.pos}</small>
            <span class="lineup-ult">⚡ ${esc(p.ultName)}</span>
          </span>
          <strong class="${p.ovr >= 90 ? 'elite' : ''}">${p.ovr}</strong>
        </${tag}>`).join('')}
    </div>
    ${enemy ? `<div class="threat-clip">
      <strong>头号威胁 · ${esc(star.nameCn)}</strong> <span>⚡ ${esc(star.ultName)}</span>
      <p>触发条件 · ${esc(star.ultTrigger)}</p>
    </div>` : ''}
  </section>`;
}

// Read both matchups from the same counter lists the simulation uses.
function matchupHint(plan, rival, shooting, defending, athleticism) {
  const play = OFFENSIVE_PLAYS[plan.offensePlay];
  const attack = OFFENSIVE_PLAYS[rival.offensePlay];
  const offenseTip = {
    horns_pnr: shooting >= 85 ? '挡拆后外弹' : '挡拆后顺下',
    five_out: shooting >= 82 ? '拉开投三分' : '传出空位再投',
    princeton: athleticism >= 85 ? '反跑切篮下' : '高位找空切',
    iso_clutch: shooting >= 85 ? '拉开做单打' : '强突造杀伤',
  };
  const defenseTip = {
    man_to_man: defending >= 84 ? '贴身盯防' : '注意协防',
    zone_23: defending >= 84 ? '收缩护筐' : '补防底角',
    box_one: defending >= 84 ? '专盯王牌' : '协防王牌',
    switch_all: athleticism >= 85 ? '换防守外线' : '当心错位',
    full_press: athleticism >= 88 ? '提速夹击' : '紧逼耗体能',
  };
  const off = play.counteredBy.includes(rival.defenseScheme) ? '进攻受制'
    : play.countersDefense.includes(rival.defenseScheme) ? '进攻占优' : '进攻均势';
  const def = attack.counteredBy.includes(plan.defenseScheme) ? '防守占优'
    : attack.countersDefense.includes(plan.defenseScheme) ? '防守受压' : '防守均势';
  return `${off}，${offenseTip[play.id]} · ${def}，${defenseTip[plan.defenseScheme]}`;
}

function matchup(starters, rivals, plan, ai) {
  const home = average(starters);
  const away = average(rivals);
  const diff = home - away;
  const [sht, def, ath] = ['sht', 'def', 'ath'].map((key) => average(starters, key));
  return `<div class="matchup-scores">
      <span>我方首发 <b>${home.toFixed(1)}</b></span>
      <b>Δ ${diff > 0 ? '+' : ''}${diff.toFixed(1)}</b>
      <span>AI 首发 <b>${away.toFixed(1)}</b></span>
    </div>
    <div class="matchup-meter" aria-hidden="true"><i style="width:${100 * home / (home + away)}%"></i></div>
    <div class="matchup-stats">
      <span>投射 <b>${sht.toFixed(1)}</b></span>
      <span>防守 <b>${def.toFixed(1)}</b></span>
      <span>体能 <b>${ath.toFixed(1)}</b></span>
    </div>
    <p>${matchupHint(plan, ai, sht, def, ath)}</p>`;
}

function lineup(room, players, team, venue, plate) {
  const [home, ai] = room.seats;
  const rivals = [...ai.starterIds, ...ai.benchIds].map((id) => players.get(id));
  const { offensePlay, defenseScheme, intensity } = home.tactics;
  return `${header(3, '开赛排阵')}<div class="lineup-grid">
    ${lineupSheet(team, false)}
    <form class="classic-dock lineup-book">
      <input type="hidden" name="offensePlay" value="${offensePlay}">
      <input type="hidden" name="defenseScheme" value="${defenseScheme}">
      <input type="hidden" name="venueId" value="${venue}">
      <input type="hidden" name="plateMode" value="${plate}">
      <h2 class="classic-heading">主帅战术板 <small>GAME PLAN</small></h2>
      <section class="matchup-panel" aria-label="首发对位分析" aria-live="polite">
        ${matchup(team.slice(0, 5), rivals.slice(0, 5), home.tactics, ai.tactics)}
      </section>
      <section>
        <h3 class="classic-heading">进攻战术 <small>OFFENSE</small></h3>
        ${choices('进攻战术', 'offensePlay', offense, offensePlay, true)}
      </section>
      <section>
        <h3 class="classic-heading">防守阵型 <small>DEFENSE</small></h3>
        ${choices('防守阵型', 'defenseScheme', defense, defenseScheme, true)}
      </section>
      <fieldset class="intensity-bar"><legend class="classic-heading">比赛强度 <small>INTENSITY</small></legend>
        ${['死守', '稳健', '平衡', '疾风', '狂轰'].map((name, i) =>
          `<label style="--level:var(--int-${i + 1})"><input type="radio" name="intensity" value="${i + 1}" ${intensity === i + 1 ? 'checked' : ''}>
            <span><b>${i + 1}</b> ${name}</span></label>`).join('')}
      </fieldset>
      <section>
        <h3 class="classic-heading">球场与孔版时段 <small>LNSY COURT</small></h3>
        ${choices('LNSY 校园赛场', 'venueId', venues, venue, true)}
        ${choices('孔版时段', 'plateMode', plates, plate, true)}
      </section>
      <div class="lineup-submit">
        <button class="btn-racing" type="submit">开球决战！<small>TIP-OFF 5v5</small></button>
        <button class="btn-ink-outline" type="button" data-reset>重新开始猜拳</button>
      </div>
    </form>
    ${lineupSheet(rivals, true)}
  </div>`;
}

export function createClassicView(root, ctx) {
  let stop;
  function mount() {
    const scope = new AbortController();
    const { signal } = scope;
    let room, players, venue, plate, selected, swap, ids, lastTap;
    let frame, timer, offset, aiAt, busy = false, revealing = false;
    const find = (sel) => root.querySelector(sel);
    const on = (name, handler) => root.addEventListener(name, handler, { signal });
    const remaining = () => room.pickDeadlineAt - (performance.now() + offset);
    const seconds = (ms) => (Math.ceil(Math.max(0, ms) / 100) / 10).toFixed(1);
    stop = () => {
      scope.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      root.removeAttribute('aria-busy');
      root.replaceChildren();
    };

    function syncRules(mode) {
      markChoice(find('[data-config-group="autoPickMode"]'), mode);
      const sticker = find('.duel-rules-sticker');
      if (sticker) sticker.textContent = rulesText(mode, venue, plate);
    }

    function refreshMatchup() {
      const ai = room.seats[1];
      const plan = Object.fromEntries(new FormData(find('.lineup-book')));
      find('.matchup-panel').innerHTML = matchup(ids.slice(0, 5).map((id) => players.get(id)),
        ai.starterIds.map((id) => players.get(id)), plan, ai.tactics);
    }

    function preview() {
      const p = players.get(selected);
      find('.is-inspected')?.classList.remove('is-inspected');
      find(`[data-pick="${selected}"]`).classList.add('is-inspected');
      find('.classic-scout').innerHTML = scout(p, room.pool.some((x) => x.id === selected), room.aiPending);
    }

    function paintDraft() {
      if (!find('.draft-pool')) {
        root.innerHTML = board(players, room);
        window.scrollTo(0, 0);
      }
      const strip = (n) => rosterStrip(room.seats[n], players, room.picks.at(-1)?.playerId, room.currentSeat === n);
      find('.draft-top').innerHTML = `${strip(0)}
        <div class="pick-clock ${room.aiPending ? 'ai' : ''}">
          <strong>${room.aiPending ? 'AI 挑选中...' : '轮到你挑'}</strong>
          <div><b></b>s</div><i><i></i></i>
        </div>${strip(1)}`;
      syncRules(room.autoPickMode);
      for (const tile of root.querySelectorAll('[data-pick]')) {
        const pick = room.picks.find((item) => item.playerId === tile.dataset.pick);
        tile.classList.toggle('claimed', !!pick);
        tile.setAttribute('aria-disabled', String(!!pick || room.aiPending));
        if (pick) {
          tile.classList.add('side-' + pick.seat);
          tile.querySelector('em').textContent = pick.seat ? '对手已选' : '我方已选';
        }
      }
      if (!room.pool.some((p) => p.id === selected)) selected = room.pool[0].id;
      preview();
      const clock = find('.pick-clock');
      const digits = clock.querySelector('b');
      const fuse = clock.querySelector('i i');
      function tick() {
        const left = Math.max(0, remaining());
        const time = seconds(left);
        if (digits.textContent !== time) digits.textContent = time;
        clock.classList.toggle('urgent', left < 2500);
        fuse.style.transform = `scaleX(${Math.min(1, left / 8000)})`;
        frame = requestAnimationFrame(tick);
        if (busy) return;
        if (room.aiPending && performance.now() >= aiAt) run(() => api.stepClassicAi(room.roomId));
        else if (!room.aiPending && !left) run(() => api.pickClassicPlayer(room.roomId, { resolveTimeout: true }));
      }
      tick();
    }

    function finishReveal() {
      clearTimeout(timer);
      revealing = false;
      paint();
    }

    function paint(showResult = false) {
      cancelAnimationFrame(frame);
      if (room.phase === 'rps' || showResult) {
        revealing = room.phase !== 'rps';
        if (!showResult && find('.duel-arena')) {
          syncRules(room.autoPickMode);
          return;
        }
        root.innerHTML = duel(room, venue, plate, showResult);
        if (revealing) {
          // The first clock starts on the server as soon as the duel is decided.
          const digits = find('.duel-reveal-bar b');
          if (digits) {
            function firstClock() {
              const time = seconds(remaining());
              if (digits.textContent !== time) digits.textContent = time;
              frame = requestAnimationFrame(firstClock);
            }
            firstClock();
          }
          timer = setTimeout(finishReveal, 1300);
        }
      } else if (room.phase === 'draft') {
        paintDraft();
      } else if (room.phase === 'lineup') {
        const home = room.seats[0];
        ids = [...home.starterIds, ...home.benchIds];
        swap = null;
        root.innerHTML = lineup(room, players, ids.map((id) => players.get(id)), venue, plate);
        window.scrollTo(0, 0);
      }
    }

    function accept(next, showResult, started) {
      const old = room;
      room = next;
      // Estimate the server epoch using the request midpoint, then use a monotonic clock.
      offset = room.serverNow - (started + performance.now()) / 2;
      if (old?.roomId !== room.roomId) {
        players = new Map(room.pool.map((p) => [p.id, normalizePlayer(p)]));
        lastTap = null;
        venue = room.venueId;
        window.scrollTo(0, 0);
        plate = room.plateMode;
        selected = room.pool[0].id;
      }
      if (room.aiPending && (!old?.aiPending || room.picks.length !== old.picks.length)) {
        lastTap = null;
        aiAt = performance.now() + Math.max(0, 750 - (8000 - remaining()));
      }
      const picked = room.picks.slice(old?.picks.length || 0).find((p) => p.source === 'timeout');
      if (picked) triggerComicPop(`⏱ 8秒超时 · 自动补选 ${players.get(picked.playerId).nameCn}！`);
      paint(showResult);
    }

    // A timeout, a click and an AI step must never race for the same seat.
    async function run(action, showResult = false) {
      if (busy || revealing || signal.aborted) return;
      busy = true;
      const started = performance.now();
      root.setAttribute('aria-busy', 'true');
      try {
        const result = await action();
        if (signal.aborted) return;
        if (result.initialSnapshot) {
          await ctx.launchMatch({ ...result, isClassic: true, mode: 'classic', classicRoomId: room.roomId });
          return;
        }
        accept(result, showResult, started);
      } catch (error) {
        if (signal.aborted) return;
        if (error.status !== 409 || room?.phase === 'lineup') triggerComicPop(error.message, null, 'red');
        if (room && room.phase !== 'lineup') {
          try {
            const sent = performance.now();
            const updated = await api.getClassicRoom(room.roomId);
            if (!signal.aborted) accept(updated, false, sent);
            return;
          } catch { /* The room may have expired. Offer a fresh start. */ }
        }
        if (!signal.aborted && room?.phase !== 'lineup') {
          cancelAnimationFrame(frame);
          root.innerHTML = '<div class="classic-dock">房间连接中断 <button class="btn-paper" type="button" data-reset>重新开始猜拳</button></div>';
        }
      } finally {
        busy = false;
        if (!signal.aborted) root.removeAttribute('aria-busy');
      }
    }

    function restart() {
      return run(() => api.createClassicRoom({ opponentMode: 'ai', venueId: venue, autoPickMode: room?.autoPickMode }));
    }
    function pick(id) {
      if (!room.aiPending && room.pool.some((p) => p.id === id)) {
        run(() => api.pickClassicPlayer(room.roomId, { seat: 0, playerId: id }));
      }
    }
    function inspect(event) {
      const tile = event.target.closest('[data-pick]');
      if (!tile || tile.dataset.pick === selected) return;
      selected = tile.dataset.pick;
      preview();
    }
    on('pointerover', inspect);
    on('focusin', inspect);
    function configure({ configKey, configVal }) {
      if (configKey === 'autoPickMode' && configVal !== room.autoPickMode) {
        // Paint immediately. The next server snapshot confirms or rolls back the choice.
        syncRules(configVal);
        run(() => api.updateClassicConfig(room.roomId, { autoPickMode: configVal }));
      } else if (configKey === 'venueId') {
        venue = configVal;
        plate = LNSY_VENUES[venue].defaultPlate;
        markChoice(find('[data-config-group="venueId"]'), venue);
        syncRules(room.autoPickMode);
      }
    }

    function setTactic({ tacticKey, tacticVal }) {
      find('.lineup-book').elements.namedItem(tacticKey).value = tacticVal;
      markChoice(find(`[data-tactic-group="${tacticKey}"]`), tacticVal);
      if (tacticKey === 'venueId') venue = tacticVal;
      else if (tacticKey === 'plateMode') plate = tacticVal;
      else refreshMatchup();
    }

    on('click', (event) => {
      const button = event.target.closest('button');
      if (revealing && button?.hasAttribute('data-advance')) return finishReveal();
      if (!button || busy || revealing) return;
      const data = button.dataset;
      if (data.configKey) return configure(data);
      if (data.tacticKey) return setTactic(data);
      if ('reset' in data) return restart();
      if (data.hand) run(() => api.submitClassicRps(room.roomId, { choice: data.hand, seat: 0 }), true);
      if ('fast' in data) run(() => api.quickDraftClassic(room.roomId));
      if ('confirm' in data) pick(selected);
      if (data.pick) {
        inspect(event);
        if (button.getAttribute('aria-disabled') === 'true') return;
        const touch = event.pointerType === 'touch' ||
          (!event.pointerType && event.detail && matchMedia('(pointer: coarse)').matches);
        const now = performance.now();
        if (!touch || (lastTap?.id === data.pick && now - lastTap.at < 550)) {
          lastTap = null;
          pick(data.pick);
        } else {
          lastTap = { id: data.pick, at: now };
        }
      }
      if (data.swap) {
        if (swap && swap !== data.swap) {
          const a = ids.indexOf(swap), b = ids.indexOf(data.swap);
          [ids[a], ids[b]] = [ids[b], ids[a]];
          refreshMatchup();
        }
        swap = swap ? null : data.swap;
        find('.lineup-sheet').outerHTML = lineupSheet(ids.map((id) => players.get(id)), false, players.get(swap));
        find(`[data-swap="${data.swap}"]`).focus({ preventScroll: true });
      }
    });
    on('submit', (event) => {
      event.preventDefault();
      const config = Object.fromEntries(new FormData(event.target));
      run(async () => {
        await api.updateClassicLineup(room.roomId, { ...config, intensity: Number(config.intensity), starterIds: ids.slice(0, 5) });
        if (!signal.aborted) return api.startClassicMatch(room.roomId);
      });
    });
    root.innerHTML = '<div class="classic-dock">正在创建经典对战房间…</div>';
    return restart();
  }

  return { mount, unmount: () => stop?.() };
}
