import '../styles/comic-select.css';

const controls = new WeakMap();
const nativeValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
let nextId = 0;
let active = null;

function badgeFor(select) {
  const hint = `${select.id} ${select.getAttribute('aria-label') || ''}`;
  if (/live-off|进攻/.test(hint)) return ['攻', 'red'];
  if (/live-def|防守/.test(hint)) return ['防', 'blue'];
  if (/opp|对手/.test(hint)) return ['对手', 'red'];
  if (/waive|裁员/.test(hint)) return ['裁员', 'red'];
  if (/partner|球队/.test(hint)) return ['球队', 'blue'];
  if (/match|战报/.test(hint)) return ['战报', 'accent'];
  if (/player|球员/.test(hint)) return ['球员', 'blue'];
  return ['选择', 'green'];
}

function optionText(option) {
  if (!option) return { title: '—', meta: '' };
  const title = option.label.trim();
  const suffix = option.dataset.meta == null && title.match(/^(.+?)\s*[(（]([^()（）]+)[)）]$/);
  return suffix ? { title: suffix[1], meta: suffix[2] } : { title, meta: option.dataset.meta || '' };
}

function part(parent, className, text = '', tag = 'span') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

export function closeAllComicSelects() {
  if (!active) return;
  const { trigger, menu, dock, listeners, observer } = active;
  active = null;
  listeners.abort();
  observer.disconnect();
  dock?.classList.remove('has-open-select');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.removeAttribute('aria-activedescendant');
  menu.remove();
}

function placeMenu() {
  const { select, trigger, menu } = active;
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(innerWidth - 16, Math.max(rect.width, select.dataset.selectDirection === 'up' ? 300 : 252));
  menu.style.width = `${width}px`;
  menu.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
  menu.style.maxHeight = '';
  const above = rect.top - 16;
  const below = innerHeight - rect.bottom - 16;
  const up = select.dataset.selectDirection === 'up' || (menu.offsetHeight > below && above > below);
  menu.dataset.placement = up ? 'top' : 'bottom';
  menu.style.maxHeight = `${Math.max(0, up ? above : below)}px`;
  menu.style.top = `${up ? rect.top - menu.offsetHeight - 8 : rect.bottom + 8}px`;
}

function focusOption(index, direction = 1) {
  const { trigger, list } = active;
  const items = list.children;
  while (items[index]?.ariaDisabled === 'true') index += direction;
  const item = items[index];
  if (!item) return;
  list.querySelector('.is-focused')?.classList.remove('is-focused');
  active.index = index;
  item.classList.add('is-focused');
  trigger.setAttribute('aria-activedescendant', item.id);
  const top = item.offsetTop - list.scrollTop;
  if (top < 0) list.scrollTop += top;
  else if (top + item.offsetHeight > list.clientHeight) list.scrollTop += top + item.offsetHeight - list.clientHeight;
}

function renderMenu() {
  const { select, list, menu, trigger } = active;
  list.replaceChildren();
  active.index = -1;
  trigger.removeAttribute('aria-activedescendant');
  for (const option of select.options) {
    const { title, meta } = optionText(option);
    const row = part(list, 'cs-option', '', 'div');
    row.id = `${menu.id}-opt-${option.index}`;
    row.dataset.index = option.index;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(option.selected));
    row.setAttribute('aria-disabled', String(option.matches(':disabled') || option.hidden));
    row.hidden = option.hidden;
    part(row, 'cs-opt-title', title);
    if (meta) part(row, 'cs-opt-meta', meta);
    if (option.selected) part(row, 'cs-check', '✓').setAttribute('aria-hidden', 'true');
    if (option.dataset.sub) part(row, 'cs-opt-sub', option.dataset.sub);
  }
  placeMenu();
  focusOption(Math.max(0, select.selectedIndex));
  if (active.index === -1) focusOption(0);
}

function choose(index) {
  const { select, trigger } = active;
  const option = select.options[index];
  if (select.disabled || !option || option.matches(':disabled') || option.hidden) return;
  closeAllComicSelects();
  trigger.focus({ preventScroll: true });
  if (select.selectedIndex === index) return;
  select.selectedIndex = index;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
  // A delegated change handler can rebuild the entire filter row synchronously.
  if (select.id && !trigger.isConnected && document.activeElement === document.body) {
    controls.get(document.getElementById(select.id))?.trigger.focus({ preventScroll: true });
  }
}

function openMenu(control) {
  closeAllComicSelects();
  const { select, trigger } = control;
  if (select.disabled || !trigger.isConnected) return;
  const menu = part(document.body, 'cs-menu', '', 'div');
  menu.id = trigger.getAttribute('aria-controls');
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', trigger.getAttribute('aria-label'));
  if (select.dataset.selectMenuTitle) {
    part(menu, 'cs-menu-head', select.dataset.selectMenuTitle, 'div').setAttribute('aria-hidden', 'true');
  }
  const list = part(menu, 'cs-options', '', 'div');
  const dock = trigger.closest('.hud-avoidable');
  const listeners = new AbortController();
  const observer = new MutationObserver(() => {
    if (!trigger.isConnected || !select.isConnected) closeAllComicSelects();
  });
  active = { select, trigger, menu, list, dock, listeners, observer };
  dock?.classList.add('has-open-select');
  trigger.setAttribute('aria-expanded', 'true');
  trigger.focus({ preventScroll: true });
  renderMenu();
  observer.observe(document.body, { childList: true, subtree: true });
  list.addEventListener('mousedown', (event) => event.preventDefault());
  list.addEventListener('click', (event) => {
    const item = event.target.closest('.cs-option');
    if (item && active?.menu === menu) choose(Number(item.dataset.index));
  });
  const options = { capture: true, signal: listeners.signal };
  document.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target) && !trigger.contains(event.target)) closeAllComicSelects();
  }, options);
  window.addEventListener('scroll', (event) => {
    if (event.target === window || !menu.contains(event.target)) closeAllComicSelects();
  }, options);
  window.addEventListener('resize', closeAllComicSelects, options);
}

function handleKey(event, control) {
  const open = active?.select === control.select;
  const key = event.key;
  if (key === 'Tab') {
    if (open) closeAllComicSelects();
    return;
  }
  if (key === 'Escape' && open) {
    event.preventDefault();
    event.stopPropagation();
    closeAllComicSelects();
    return;
  }
  if (!['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
  event.preventDefault();
  if (!open) openMenu(control);
  if (!active) return;
  if (key === 'Home') focusOption(0);
  else if (key === 'End') focusOption(control.select.options.length - 1, -1);
  else if (open && key === 'ArrowUp') focusOption(active.index - 1, -1);
  else if (open && key === 'ArrowDown') focusOption(active.index + 1);
  else if (open && (key === 'Enter' || key === ' ')) choose(active.index);
}

export function syncComicSelect(selectEl) {
  const control = controls.get(selectEl);
  if (!control) return;
  const { trigger, value, chip } = control;
  const { title, meta } = optionText(selectEl.options[selectEl.selectedIndex]);
  value.textContent = title;
  chip.textContent = meta;
  chip.hidden = !meta;
  trigger.title = [title, meta].filter(Boolean).join(' · ');
  trigger.disabled = selectEl.disabled;
  if (active?.select === selectEl) {
    if (trigger.disabled) closeAllComicSelects();
    else renderMenu();
  }
}

export function enhanceComicSelect(selectEl) {
  if (!selectEl || selectEl.dataset.comicSelect === 'ignore' || controls.has(selectEl)) return;
  const { selectVariant, selectSize, selectBadge, selectTone } = selectEl.dataset;
  const variant = selectVariant === 'paper' ? 'paper' : 'ink';
  const size = selectSize === 'compact' ? 'compact' : 'default';
  const [badge, tone] = badgeFor(selectEl);
  const wrap = document.createElement('div');
  wrap.className = `comic-select-wrap variant-${variant} size-${size}`;
  selectEl.before(wrap);
  wrap.append(selectEl);
  selectEl.classList.add('comic-select-native');
  selectEl.tabIndex = -1;
  selectEl.setAttribute('aria-hidden', 'true');

  const trigger = part(wrap, 'cs-trigger', '', 'button');
  trigger.type = 'button';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-label', selectEl.getAttribute('aria-label') || selectEl.labels?.[0]?.textContent.trim() || selectBadge || badge);
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', `cs-menu-${++nextId}`);
  part(trigger, 'cs-badge', selectBadge || badge).dataset.tone = selectTone || tone;
  const main = part(trigger, 'cs-main');
  const value = part(main, 'cs-value');
  const chip = part(main, 'cs-meta');
  part(trigger, 'cs-chevron', '▾').setAttribute('aria-hidden', 'true');
  const control = { select: selectEl, trigger, value, chip };
  controls.set(selectEl, control);
  trigger.addEventListener('click', () => {
    if (active?.select === selectEl) closeAllComicSelects();
    else openMenu(control);
  });
  trigger.addEventListener('keydown', (event) => handleKey(event, control));

  // Native property assignments don't emit input/change or mutate the selected attribute.
  const sync = () => syncComicSelect(selectEl);
  Object.defineProperty(selectEl, 'value', {
    configurable: true,
    get: nativeValue.get,
    set(value) {
      nativeValue.set.call(this, value);
      sync();
    },
  });
  selectEl.addEventListener('input', sync);
  selectEl.addEventListener('change', sync);
  new MutationObserver(sync).observe(selectEl, {
    childList: true, subtree: true, characterData: true, attributes: true,
  });
  sync();
}

export function enhanceComicSelects(root = document) {
  root.querySelectorAll('select').forEach(enhanceComicSelect);
}
