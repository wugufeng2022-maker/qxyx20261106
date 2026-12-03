import { ITINERARY, ROUTE_EVENTS, clampDistance, km, regionAt } from './itinerary.js';
import { routeMapLayout, pointOnMap, nearestMapDistance, routeMoodAt } from './route-map-layout.js';
export { nearestMapDistance } from './route-map-layout.js';
import './route-map.css';

export const NOTES_KEY = 'meadow-ride-route-notes-v1';
export const MAP_DESTINATIONS = Object.freeze([
  { at: 0, name: '起点小院' },
  { at: 600, name: '开阔草坡' },
  { at: 980, name: '自然湖畔' },
  { at: 4216, name: '金色麦田' },
  { at: 5408, name: '溪边浅滩' },
  { at: 6100, name: '幽绿森林' },
  { at: 6900, name: '清湖岸边' },
  { at: 12990, name: '湿地木桥' },
  { at: 14348, name: '树荫浅湾' },
  { at: 15520, name: '云影远路' },
  { at: 16420, name: '树影窄径' },
  { at: 16760, name: '河湾小舟' },
  { at: 16975, name: '放学的小路' },
  { at: 17520, name: '菜圃与矮墙' },
  { at: 17880, name: '杉影缓坡' },
  { at: 19986, name: '小镇面馆' },
]);
export function routePlaceName(at) {
  const selected = clampDistance(at);
  return (
    MAP_DESTINATIONS.find((place) => Math.abs(place.at - selected) < 0.5)?.name ??
    regionAt(selected).name
  );
}
export function parseNotes(raw) {
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (n) =>
          n &&
          typeof n.id === 'string' &&
          n.id.length < 100 &&
          typeof n.text === 'string' &&
          n.text.trim() &&
          n.text.length <= 2000 &&
          Number.isFinite(n.at) &&
          n.at >= 0 &&
          n.at <= 20000,
      )
      .slice(0, 200)
      .map((n) => ({ id: n.id, at: n.at, text: n.text }));
  } catch {
    return [];
  }
}
export function notesExport(notes) {
  return JSON.stringify(
    {
      route: '慢慢 · 20 km 路线',
      units: 'metres',
      notes: notes.map((n) => ({ ...n, km: km(n.at), place: regionAt(n.at).name })),
    },
    null,
    2,
  );
}
const svgNS = 'http://www.w3.org/2000/svg';
function svgNode(name, attrs = {}) {
  const node = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

export function mountRouteMap({
  getState = () => ({ distance: 0, paused: false, started: false }),
  onOpen = () => {},
  onClose = () => {},
  onDepart = () => {},
} = {}) {
  const trigger = document.createElement('button');
  trigger.className = 'route-map-toggle';
  trigger.textContent = '路线地图 · 选个起点';
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  const dialog = document.createElement('dialog');
  dialog.className = 'route-map';
  dialog.setAttribute('aria-labelledby', 'route-map-title');
  dialog.innerHTML = `<div class="route-map-head"><div><h2 id="route-map-title">想从哪里出发？</h2><small>20 公里的风景，挑一段喜欢的路。</small></div><button type="button" class="route-map-close" aria-label="关闭路线地图">关闭 ×</button></div>
    <section class="route-map-selection" aria-label="所选起点"><div class="route-map-selection-copy"><span>所选位置</span><strong class="route-map-selected-name" aria-live="polite"></strong><label for="route-map-km">里程 <input id="route-map-km" name="km" type="number" inputmode="decimal" min="0" max="20" step="0.001" required> km</label></div><button type="button" class="route-map-depart" disabled>选为起点</button><p class="route-map-scene" aria-live="polite"></p><p class="route-map-depart-description"></p><p class="route-map-depart-status" role="status"></p></section>
    <div class="route-map-scroll"><section class="route-map-places" aria-label="快捷景点"><h3>沿途停一停</h3><div class="route-map-destinations"></div></section><p class="route-map-position" aria-live="off"></p><div class="route-map-canvas"></div><p class="route-map-map-hint">点地图任意位置选择附近路段，也可以输入里程。示意图不按真实比例绘制。</p><details class="route-map-sights"><summary>沿途相遇</summary><p class="route-map-events"></p></details>
    <details class="route-map-notebook"><summary>我的路线备注 <span class="route-map-note-count"></span></summary><div class="route-map-editor"><form><h3>记下这一段路</h3><p class="route-map-note-at"></p><label>路线备注<textarea name="note" maxlength="2000" rows="3" placeholder="喜欢的风景，或希望调整的地方……" required></textarea></label><div class="route-map-actions"><button type="submit">保存备注</button><button type="button" class="route-map-new">新建备注</button></div><small>备注仅保存在此浏览器；可下载 JSON 留存或分享。</small></form><section><h3>已保存的备注</h3><ol class="route-map-notes"></ol><button type="button" class="route-map-export">下载备注 JSON</button><p class="route-map-status" role="status"></p></section></div></details></div>`;
  document.body.append(trigger, dialog);
  const form = dialog.querySelector('form'),
    input = dialog.querySelector('#route-map-km'),
    textarea = form.elements.note,
    status = dialog.querySelector('.route-map-status'),
    list = dialog.querySelector('.route-map-notes');
  const depart = dialog.querySelector('.route-map-depart'),
    departStatus = dialog.querySelector('.route-map-depart-status'),
    notebook = dialog.querySelector('.route-map-notebook');
  const destinations = dialog.querySelector('.route-map-destinations');
  let notes = [],
    selected = 0,
    editing = null,
    distance = 0,
    wasPaused = false,
    previousFocus = null,
    dirty = false,
    ready = false,
    hasSelection = false;
  try {
    notes = parseNotes(localStorage.getItem(NOTES_KEY));
  } catch {
    status.textContent = '无法读取本机存储，仍可添加并下载备注。';
  }
  const compactMedia = window.matchMedia('(max-width:650px)');
  let layout = routeMapLayout(compactMedia.matches);
  const svg = svgNode('svg', {
    viewBox: '0 0 840 610',
    role: 'group',
    'aria-label': '20 公里路线示意图，点击地图或使用路段按钮选择起点',
  });
  const pin = svgNode('circle', {
      r: 10,
      fill: '#f2bc72',
      stroke: '#8c6335',
      'stroke-width': 2,
      'pointer-events': 'none',
    }),
    current = svgNode('circle', {
      r: 8,
      fill: '#3d6c61',
      stroke: '#fff',
      'stroke-width': 3,
      'pointer-events': 'none',
    });
  function refreshSelection() {
    const name = routePlaceName(selected);
    dialog.querySelector('.route-map-selected-name').textContent = name;
    const mood = routeMoodAt(selected);
    dialog.style.setProperty('--route-accent', mood.color);
    dialog.querySelector('.route-map-scene').textContent = mood.text;
    for (const line of svg.querySelectorAll('.route-map-road')) {
      const segment = ITINERARY[Number(line.dataset.segment)];
      line.classList.toggle(
        'is-selected',
        selected >= segment.start &&
          (selected < segment.end || (selected === 20000 && segment.end === 20000)),
      );
    }
    dialog.querySelector('.route-map-note-at').textContent = `${km(selected)} km · ${name}`;
    for (const button of destinations.children)
      button.setAttribute(
        'aria-pressed',
        String(Math.abs(Number(button.dataset.at) - selected) < 0.5),
      );
    const started = Boolean(getState().started);
    depart.textContent = started ? '从这里重新出发' : '选为起点';
    depart.disabled = !ready || !input.checkValidity();
    dialog.querySelector('.route-map-depart-description').textContent = started
      ? '从所选位置开始一段新骑行，保留路线备注。'
      : '选好起点，再挑一种心情出发。';
    if (!ready) departStatus.textContent = '正在准备自行车…';
    else if (departStatus.textContent === '正在准备自行车…') departStatus.textContent = '';
  }
  function select(at, { user = false, syncInput = true } = {}) {
    selected = clampDistance(at);
    if (syncInput) input.value = km(selected);
    const p = pointOnMap(selected, layout.points);
    pin.setAttribute('cx', p.x);
    pin.setAttribute('cy', p.y);
    if (user) {
      hasSelection = true;
      if (textarea.value.trim()) dirty = true;
      departStatus.textContent = '';
    }
    refreshSelection();
  }
  for (const place of MAP_DESTINATIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.at = String(place.at);
    button.setAttribute('aria-pressed', 'false');
    const name = document.createElement('span'),
      where = document.createElement('small');
    name.textContent = place.name;
    where.textContent = `${place.at === 600 ? '600 m' : `${(place.at / 1000).toFixed(place.at % 1000 ? 2 : 0)} km`}`;
    button.append(name, where);
    button.addEventListener('click', () => select(place.at, { user: true }));
    destinations.append(button);
  }
  function drawMap() {
    const portrait = compactMedia.matches;
    layout = routeMapLayout(portrait);
    svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    svg.classList.toggle('is-portrait', portrait);
    svg.replaceChildren();
    ITINERARY.forEach((segment, i) => {
      const a = layout.points[i],
        b = layout.points[i + 1],
        coords = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-linecap': 'round' };
      svg.append(
        svgNode('line', {
          ...coords,
          stroke: '#fffdf4',
          'stroke-width': 17,
          'pointer-events': 'none',
        }),
      );
      const line = svgNode('line', {
        ...coords,
        stroke: routeMoodAt((segment.start + segment.end) / 2).color,
        'stroke-width': 8,
        class: 'route-map-road',
        'data-segment': i,
        'pointer-events': 'none',
      });
      svg.append(line);
      const hit = svgNode('line', {
        ...coords,
        stroke: 'transparent',
        'stroke-width': portrait ? 60 : 40,
        tabindex: 0,
        role: 'button',
        'data-segment': i,
        'aria-label': `${segment.name} ${km(segment.start)} 至 ${km(segment.end)} 公里`,
      });
      hit.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select((segment.start + segment.end) / 2, { user: true });
        }
      });
      svg.append(hit);
      const vertical = a.x === b.x,
        x = portrait ? 84 : (a.x + b.x) / 2 + (vertical ? (a.x > 400 ? -15 : 15) : 0),
        y = (a.y + b.y) / 2;
      const anchor = portrait ? 'start' : vertical ? (a.x > 400 ? 'end' : 'start') : 'middle';
      const label = svgNode('text', {
        x,
        y: y - (portrait ? 3 : 23),
        'text-anchor': anchor,
        'pointer-events': 'none',
        class: 'route-map-region',
      });
      label.textContent = segment.name;
      svg.append(label);
      const caption = svgNode('text', {
        x,
        y: y + (portrait ? 16 : -7),
        'text-anchor': anchor,
        'pointer-events': 'none',
        class: 'route-map-km',
      });
      caption.textContent = `${km(segment.start)}–${km(segment.end)} km`;
      svg.append(caption);
    });
    layout.points.forEach((p, i) => {
      svg.append(
        svgNode('circle', { cx: p.x, cy: p.y, r: 3.5, fill: '#fffdf1', 'pointer-events': 'none' }),
      );
      if (i === 0 || i === layout.points.length - 1) {
        const label = svgNode('text', {
          x: portrait ? 84 : p.x,
          y: p.y + (portrait ? 4 : 28),
          'text-anchor': portrait ? 'start' : 'middle',
          class: 'route-map-terminal',
          'pointer-events': 'none',
        });
        label.textContent = i === 0 ? '起点 · 0 km' : '终点 · 20 km';
        svg.append(label);
      }
    });
    if (!portrait)
      ROUTE_EVENTS.forEach((event, i) => {
        const p = pointOnMap(event.at, layout.points),
          mark = svgNode('circle', {
            cx: p.x,
            cy: p.y,
            r: 9,
            fill: '#f9f3dc',
            stroke: '#a98963',
            'stroke-width': 1,
            'pointer-events': 'none',
          }),
          label = svgNode('text', {
            x: p.x,
            y: p.y + 3,
            'text-anchor': 'middle',
            'pointer-events': 'none',
            class: 'route-map-km',
          });
        label.textContent = String(i + 1);
        svg.append(mark, label);
      });
    svg.append(pin, current);
    select(selected);
    update(distance);
  }
  svg.addEventListener('click', (event) => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const p = point.matrixTransform(matrix.inverse());
    select(nearestMapDistance(p.x, p.y, layout.points), { user: true });
  });
  dialog.querySelector('.route-map-canvas').append(svg);
  compactMedia.addEventListener('change', () => {
    const index = document.activeElement?.dataset?.segment;
    drawMap();
    if (index !== undefined)
      svg.querySelector(`[role="button"][data-segment="${index}"]`)?.focus({ preventScroll: true });
  });
  dialog.querySelector('.route-map-events').textContent =
    '路线看点：' +
    ROUTE_EVENTS.map((e, i) => `${i + 1}. ${km(e.at)} km ${e.label}`).join(' · ') +
    '。绿点：当前位置　金圈：所选位置';
  function showDraftMessage(message) {
    status.textContent = message;
    departStatus.textContent = message;
    notebook.open = true;
    textarea.focus();
  }
  function renderNotes() {
    dialog.querySelector('.route-map-note-count').textContent = notes.length
      ? `（${notes.length}）`
      : '';
    list.replaceChildren();
    if (!notes.length) {
      const item = document.createElement('li');
      item.textContent = '还没有备注。选一段路，记下想法吧。';
      list.append(item);
    }
    for (const note of notes) {
      const item = document.createElement('li'),
        label = document.createElement('strong'),
        body = document.createElement('div'),
        edit = document.createElement('button'),
        remove = document.createElement('button');
      label.textContent = `${km(note.at)} km · ${regionAt(note.at).name}`;
      body.textContent = note.text;
      edit.textContent = '修改';
      remove.textContent = '删除';
      edit.type = remove.type = 'button';
      edit.addEventListener('click', () => {
        if (dirty && textarea.value.trim()) {
          showDraftMessage('请先保存正在填写的备注，再修改另一条。');
          return;
        }
        editing = note.id;
        select(note.at);
        textarea.value = note.text;
        dirty = false;
        textarea.focus();
      });
      remove.addEventListener('click', () => {
        notes = notes.filter((n) => n.id !== note.id);
        if (editing === note.id) reset();
        save();
        renderNotes();
      });
      item.append(label, body, edit, remove);
      list.append(item);
    }
  }
  function save() {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
      status.textContent = '已保存在此浏览器。';
    } catch {
      status.textContent = '本机存储不可用，请下载 JSON 保留备注。';
    }
  }
  function reset() {
    editing = null;
    textarea.value = '';
    dirty = false;
    departStatus.textContent = '';
    refreshSelection();
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!input.reportValidity() || !form.reportValidity()) return;
    if (!textarea.value.trim()) {
      textarea.setCustomValidity('请填写路线备注');
      textarea.reportValidity();
      return;
    }
    const note = {
      id: editing || globalThis.crypto.randomUUID(),
      at: clampDistance(Number(input.value) * 1000),
      text: textarea.value.trim(),
    };
    if (editing) notes = notes.map((n) => (n.id === editing ? note : n));
    else if (notes.length < 200) notes.push(note);
    else {
      status.textContent = '最多保存 200 条，请先下载并整理已有备注。';
      return;
    }
    select(note.at);
    save();
    renderNotes();
    reset();
  });
  textarea.addEventListener('input', () => {
    textarea.setCustomValidity('');
    dirty = true;
    departStatus.textContent = '';
  });
  input.addEventListener('input', () => {
    if (input.checkValidity()) select(Number(input.value) * 1000, { user: true, syncInput: false });
    else refreshSelection();
  });
  input.addEventListener('change', () => {
    if (input.checkValidity()) select(Number(input.value) * 1000, { user: true });
  });
  dialog.querySelector('.route-map-new').addEventListener('click', () => {
    if (dirty && textarea.value.trim()) {
      showDraftMessage('请先保存正在填写的备注，再新建。');
      return;
    }
    reset();
    textarea.focus();
  });
  depart.addEventListener('click', () => {
    if (!ready || !input.reportValidity()) return;
    if (dirty && textarea.value.trim()) {
      showDraftMessage('还有未保存的备注，请先保存后再出发。');
      return;
    }
    const at = clampDistance(Number(input.value) * 1000);
    select(at);
    depart.disabled = true;
    close();
    onDepart(at);
  });
  dialog.querySelector('.route-map-export').addEventListener('click', () => {
    const url = URL.createObjectURL(
        new Blob([notesExport(notes)], { type: 'application/json;charset=utf-8' }),
      ),
      a = document.createElement('a');
    a.href = url;
    a.download = '慢慢-20km-路线修改备注.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  function open() {
    if (dialog.open) return;
    previousFocus = document.activeElement;
    const state = getState();
    wasPaused = Boolean(state.paused);
    distance = clampDistance(state.distance);
    if (!dirty && !editing && (state.started || !hasSelection)) select(distance);
    refreshSelection();
    onOpen(state);
    dialog.showModal();
    update(distance);
  }
  function close() {
    if (!dialog.open) return;
    dialog.close();
    onClose(wasPaused);
    previousFocus?.focus?.({ preventScroll: true });
  }
  trigger.addEventListener('click', open);
  dialog.querySelector('.route-map-close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  for (const name of [
    'keydown',
    'keyup',
    'pointerdown',
    'pointerup',
    'pointermove',
    'click',
    'wheel',
  ])
    dialog.addEventListener(name, (event) => event.stopPropagation());
  trigger.addEventListener('keydown', (event) => event.stopPropagation());
  trigger.addEventListener('keyup', (event) => event.stopPropagation());
  function update(at) {
    distance = clampDistance(at);
    const p = pointOnMap(distance, layout.points);
    current.setAttribute('cx', p.x);
    current.setAttribute('cy', p.y);
    if (dialog.open)
      dialog.querySelector('.route-map-position').textContent = getState().started
        ? `当前位置 ${km(distance)} km · ${regionAt(distance).name} · 浏览地图时暂停骑行`
        : '从小院到面馆，沿途风景都可以作为起点。';
  }
  function setSelection(at) {
    hasSelection = true;
    select(at);
  }
  function setReady(value) {
    ready = Boolean(value);
    refreshSelection();
  }
  renderNotes();
  drawMap();
  select(0);
  update(getState().distance);
  return { trigger, update, open, close, setSelection, setReady };
}
