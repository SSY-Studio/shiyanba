import '../styles/classic.css';
import { POSITIONS, OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, LNSY_VENUES } from '@shared/basketball-constants.js';
import { api } from '../api/client.js';
import { escapeHtml as esc, normalizePlayer, triggerComicPop } from './helpers.js';

const venues = { lnsy_j_east: 'J-East', lnsy_j_west: 'J-West', lnsy_l_ne: 'L-NE' };
const plates = { day: '白昼', dusk: '黄昏', night: '夜场' };
const rules = { rank: '按预设顺位 #1→#24', random: '随机抽选' };
const hands = { rock: '石头', scissors: '剪刀', paper: '布' };
const fingers = {
  rock: `<path d="M43 113 38 69Q38 49 58 51L64 52Q70 35 88 40L95 44Q111 32 126 48L130 55Q154 46 158 71L160 114 144 148H58Z"/>
    <path d="M62 53 66 83Q79 98 96 83L94 45M96 83Q112 94 129 81L128 53M129 81Q136 95 157 84M41 81Q46 95 66 83"/>
    <path fill="#e99b63" d="M157 86 156 112 139 144H69L85 122Q118 125 132 94Z" stroke="none"/>
    <path d="M50 139Q26 126 31 104L42 84Q48 75 69 83L105 90Q117 105 96 114L73 113 83 124"/>`,
  scissors: `<path d="M54 146 39 105Q38 88 57 86L72 92 42 31Q39 14 58 13L98 77 118 18Q130 1 143 15L126 90Q153 68 167 91L155 130 137 150Z"/>
    <path d="M159 107Q143 117 134 99L138 82M134 99Q116 119 105 103L109 86"/>
    <path d="M45 126Q27 95 48 86L88 91Q109 111 79 118L65 116 75 129"/>`,
  paper: `<path d="M59 149 15 92Q10 73 28 73L55 98 39 35Q41 17 58 25L77 77 74 18Q80 2 95 13L103 73 116 19Q128 7 138 22L127 80 151 45Q169 40 168 58L150 119 137 150Z"/>
    <path d="M57 99Q83 96 91 126M80 88Q105 100 132 89M110 129 129 108"/>`,
};

function emblem(choice) {
  return `<svg viewBox="0 0 200 200" aria-label="${hands[choice]}" role="img">
    <g stroke="#0d1430" stroke-width="6" fill="#fcd4ac" stroke-linejoin="round" stroke-linecap="round">
      ${fingers[choice]}
      <path fill="#c36d47" stroke="none" d="m62 133 38 2 43-13-9 26-68 2Z"/>
      <path fill="#fbf0d9" d="M52 144H145L148 179H51Z"/>
      <path fill="var(--side)" d="M60 178H139V201H60Z"/>
      <path stroke="var(--side)" d="M63 157H134M64 167H135"/>
    </g></svg>`;
}

function select(label, key, options, value) {
  return `<label>${label}<select name="${key}">${Object.entries(options).map(([id, opt]) =>
    `<option value="${id}" ${id === String(value) ? 'selected' : ''}>${esc(opt.nameCn || opt)}</option>`).join('')}</select></label>`;
}

function header(step, title) {
  return `<header class="classic-title">
    <h1>${title}</h1><span>CLASSIC <b>// 0${step}</b></span>
    <ol>${['猜拳', '选秀', '排阵'].map((s, i) => `<li class="${i + 1 === step ? 'active' : ''}">0${i + 1} ${s}</li>`).join('')}</ol>
  </header>`;
}

function duel(room, venue, show) {
  const r = show && room.rpsResult;
  const side = (n, title, choice) => `<div class="duel-side side-${n} ${r && !r.tie ? (r.winnerSeat === n ? 'won' : 'lost') : ''}">
    <strong>${title} <small>${r ? hands[choice] : n ? 'CHALLENGER' : 'PLAYER 01'}</small></strong>
    <div class="duel-hand">${emblem(choice)}</div></div>`;
  return `${header(1, '猜拳定先手')}
    <div class="duel-arena">
      ${side(0, '我方', r?.choice || 'rock')}${side(1, 'AI 教练', r?.aiChoice || 'rock')}
      <b class="duel-vs">VS</b>
      ${r ? `<strong role="status" class="duel-result ${r.tie ? 'tie' : ''}">${r.tie ? '平局！再来！' : r.winnerSeat ? '电脑先手！' : '你赢了！获得首签权！'}</strong>` : ''}
    </div>
    <section class="classic-dock duel-dock">
      <div class="duel-actions">${Object.entries(hands).map(([id, name]) =>
        `<button data-hand="${id}" ${room.phase !== 'rps' ? 'disabled' : ''}>${emblem(id)}${name}</button>`).join('')}</div>
      <div class="duel-config">
        ${select('8 秒超时自动选人', 'autoPickMode', rules, room.autoPickMode)}
        ${select('球场', 'venueId', venues, venue)}
      </div>
    </section>
    <div class="classic-room">房间 #${esc(room.roomId.slice(0, 6))} · 人机 AI · 服务端房间架构已就绪</div>`;
}

const art = (p) => `<img draggable="false" src="${esc(p.art)}" alt="" />`;
const kitVars = (p) => `--jersey:${p.kitPalette.primary};--trim:${p.kitPalette.secondary}`;
function rosterStrip(seat, players, last) {
  return `<section class="pick-strip side-${seat.seat}">
    <h2>${seat.seat ? 'AI' : '我方'} <b>${seat.playerIds.length}/10</b></h2>
    <div>${Array.from({ length: 10 }, (_, i) => {
      const p = players.get(seat.playerIds[i]);
      return p ? `<div class="draft-slot ${last === p.id ? 'just-picked' : ''}">${art(p)}
        <b>#${p.num} ${p.pos}</b><span>${esc(p.nameCn)}</span></div>`
        : `<div class="draft-slot empty">${String(i + 1).padStart(2, '0')}</div>`;
    }).join('')}</div></section>`;
}

function board(players, room) {
  return `${header(2, '限时选秀')}
    <div class="draft-top"></div>
    <div class="draft-layout">
      <div class="draft-pool">${[...players.values()].map((p) =>
        `<button class="draft-tile" style="${kitVars(p)}" data-pick="${p.id}">
          <div class="draft-photo">${art(p)}
            <b>${p.ovr}<small>${p.pos}</small></b><i>#${p.draftRank}</i>
            <span>${p.cardGroup}</span></div>
          <strong>${esc(p.nameCn)}</strong><small>⚡ ${esc(p.ultName)}</small>
          <em></em>
        </button>`).join('')}</div>
      <aside class="classic-scout"></aside>
    </div>
    <div class="classic-dock draft-options">
      ${select('超时规则', 'autoPickMode', rules, room.autoPickMode)}
      <button class="btn-paper" data-fast>一键快进剩余选人</button>
      <button class="btn-ink-outline" data-reset>重新开始猜拳</button>
    </div>`;
}

function scout(p, available, ai) {
  return `<div class="scout-portrait" style="${kitVars(p)}">${art(p)}
      <b>${p.ovr}</b><span>#${p.num} · ${p.pos}</span>
    </div>
    <div class="scout-copy">
      <h2>${esc(p.nameCn)} <small>${p.h} CM</small></h2>
      <div class="scout-bars">${p.stats.map(({ key, val }) =>
        `<div>${key}<i><i style="width:${val}%"></i></i><b>${val}</b></div>`).join('')}</div>
      <p>${esc(p.bio)}</p><strong>⚡ ${esc(p.ultName)}</strong>
      <p>${esc(p.ultTrigger)}</p>
      <button class="btn-racing" data-confirm ${ai || !available ? 'disabled' : ''}>
        ${!available ? '已被选中' : ai ? '等待我方回合' : '选入我方阵容'}</button>
    </div>`;
}

function lineupSheet(ids, players, enemy, selected) {
  return `<section class="lineup-sheet side-${Number(enemy)}">
    <h2>${enemy ? '对手球探报告' : '我方大名单'} <small>${enemy ? 'SCOUT REPORT' : 'STARTING FIVE'}</small></h2>
    <p>${enemy ? '留意首发的招牌大招' : '依次点选两人即可交换位置'}</p>
    ${ids.map((id, i) => {
      const p = players.get(id);
      const tag = enemy ? 'div' : 'button';
      return `${i === 5 ? '<h3>轮换替补 <small>BENCH</small></h3>' : ''}
        <${tag} class="lineup-row" ${enemy ? '' : `data-swap="${id}" aria-pressed="${selected === id}"`}>
          <b>${POSITIONS[i] || '替补'}</b>
          <i style="${kitVars(p)}">${art(p)}</i>
          <span>${esc(p.nameCn)}<small>#${p.num} · ${p.pos} ${enemy ? ' · ⚡' + esc(p.ultName) : ''}</small></span>
          <strong>${p.ovr}</strong>
        </${tag}>`;
    }).join('')}</section>`;
}

function lineup(room, players, ids, venue, plate) {
  const [home, ai] = room.seats;
  return `${header(3, '开赛排阵')}<div class="lineup-grid">
    ${lineupSheet(ids, players, false)}
    <form class="classic-dock lineup-book">
      <h2>战术板 <small>GAME PLAN</small></h2>
      ${select('进攻战术', 'offensePlay', OFFENSIVE_PLAYS, home.tactics.offensePlay)}
      ${select('防守阵型', 'defenseScheme', DEFENSIVE_SCHEMES, home.tactics.defenseScheme)}
      <fieldset><legend>比赛强度</legend>${[1, 2, 3, 4, 5].map((n) =>
        `<label><input type="radio" name="intensity" value="${n}" ${home.tactics.intensity === n ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>
      ${select('球场', 'venueId', venues, venue)}
      ${select('时段', 'plateMode', plates, plate)}
      <button class="btn-racing" type="submit">开球决战！<small>TIP-OFF (5v5)</small></button>
      <button class="btn-ink-outline" type="button" data-reset>重新开始猜拳</button>
    </form>
    ${lineupSheet([...ai.starterIds, ...ai.benchIds], players, true)}
  </div>`;
}

export function createClassicView(root, ctx) {
  let stop;
  function mount() {
    const scope = new AbortController();
    const { signal } = scope;
    let room, players, venue, plate, selected, swap, ids;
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

    function preview() {
      const p = players.get(selected);
      find('.classic-scout').innerHTML = scout(p, room.pool.some((x) => x.id === selected), room.aiPending);
    }

    function paintDraft() {
      if (!find('.draft-pool')) root.innerHTML = board(players, room);
      const strip = (n) => rosterStrip(room.seats[n], players, room.picks.at(-1)?.playerId);
      find('.draft-top').innerHTML = `${strip(0)}
        <div class="pick-clock ${room.aiPending ? 'ai' : ''}">
          <strong>${room.aiPending ? 'AI 挑选中...' : '轮到你挑'}</strong>
          <div><b></b>s</div><i><i></i></i>
        </div>${strip(1)}`;
      find('[name="autoPickMode"]').value = room.autoPickMode;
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
        root.innerHTML = duel(room, venue, showResult);
        revealing = room.phase !== 'rps';
        if (revealing) {
          // The first clock starts on the server as soon as the duel is decided.
          const dock = find('.duel-dock');
          dock.innerHTML = '<button class="btn-paper" data-advance>立即进入选秀 →</button>';
          if (!room.aiPending) {
            const digits = document.createElement('strong');
            digits.className = 'num';
            dock.prepend(digits);
            function firstClock() {
              digits.textContent = `首签倒计时 ${seconds(remaining())}s`;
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
        root.innerHTML = lineup(room, players, ids, venue, plate);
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
        venue = room.venueId;
        plate = room.plateMode;
        selected = room.pool[0].id;
      }
      if (room.aiPending && (!old?.aiPending || room.picks.length !== old.picks.length)) {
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
          root.innerHTML = '<div class="classic-dock">房间连接中断 <button class="btn-paper" data-reset>重新开始猜拳</button></div>';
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
    on('change', (event) => {
      const { name, value } = event.target;
      if (name === 'autoPickMode') {
        if (busy || revealing) event.target.value = room.autoPickMode;
        else run(() => api.updateClassicConfig(room.roomId, { autoPickMode: value }));
      }
      if (name === 'venueId') {
        venue = value;
        if (room.phase === 'rps' || revealing) plate = LNSY_VENUES[value].defaultPlate;
      }
      if (name === 'plateMode') plate = value;
    });
    on('click', (event) => {
      const button = event.target.closest('button');
      if (revealing && button?.hasAttribute('data-advance')) return finishReveal();
      if (!button || busy || revealing) return;
      const data = button.dataset;
      if ('reset' in data) restart();
      if (data.hand) run(() => api.submitClassicRps(room.roomId, { choice: data.hand, seat: 0 }), true);
      if ('fast' in data) run(() => api.quickDraftClassic(room.roomId));
      if ('confirm' in data) pick(selected);
      if (data.pick) {
        inspect(event);
        const touch = event.pointerType === 'touch' ||
          (!event.pointerType && event.detail && matchMedia('(pointer: coarse)').matches);
        if (!touch || event.detail > 1) pick(data.pick);
      }
      if (data.swap) {
        if (swap && swap !== data.swap) {
          const a = ids.indexOf(swap), b = ids.indexOf(data.swap);
          [ids[a], ids[b]] = [ids[b], ids[a]];
        }
        swap = swap ? null : data.swap;
        find('.lineup-sheet').outerHTML = lineupSheet(ids, players, false, swap);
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
