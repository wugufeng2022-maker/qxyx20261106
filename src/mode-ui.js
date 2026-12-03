import { STORY_SISTER, FREE_WANDER, WEATHER, homeMessage } from './game-mode.js';
import { routePlaceName } from './route-map.js';
const $ = (id) => document.getElementById(id);
export function mountModeUI({ onStart, onGaze, onStop, onPause, getSession }) {
  document.body.classList.add('dual-mode');
  $('welcome').innerHTML =
    `<div class="eyebrow">A LITTLE RIDE, A LITTLE PEACE</div><h1>慢慢骑，<br>去想去的地方。</h1><p>风吹过花田，也吹过想念。</p><div class="mode-cards"><button id="start" class="mode-card sister-card" disabled><span class="card-art" aria-hidden="true">☀</span><span class="card-title">去见妹妹</span><span>20 公里 · 带上布袋去赴约</span><b aria-hidden="true">↗</b></button><button id="wander-start" class="mode-card wander-card" disabled><span class="card-art" aria-hidden="true">≈</span><span class="card-title">出去散散心</span><span>不设终点 · 出去吹吹风</span><b aria-hidden="true">↗</b></button></div><span class="start-note" id="load-status" role="status">正在准备自行车…</span>`;
  const startPlace = document.createElement('div');
  startPlace.id = 'start-place';
  startPlace.className = 'start-place';
  startPlace.innerHTML = '<span id="start-place-label" role="status"></span>';
  $('welcome').querySelector('.mode-cards').before(startPlace);
  const layer = document.createElement('div');
  layer.id = 'mode-layer';
  layer.className = 'mode-layer';
  layer.hidden = true;
  layer.innerHTML = `<section class="weather-panel" role="dialog" aria-modal="true" aria-labelledby="weather-title"><span class="eyebrow">TAKE YOUR TIME</span><h2 id="weather-title">想吹什么样的风？</h2><div class="weather-options">${Object.entries(
    WEATHER,
  )
    .map(
      ([id, w]) =>
        `<button data-weather="${id}" class="weather-choice ${id}"><span>${w.name}</span><small>${w.note}</small>${id === 'breeze' ? '<i>推荐</i>' : ''}</button>`,
    )
    .join('')}</div><button id="weather-back" class="quiet-button">再想想</button></section>`;
  document.body.append(layer);
  const home = document.createElement('div');
  home.id = 'home-layer';
  home.className = 'mode-layer home-layer';
  home.hidden = true;
  home.innerHTML =
    '<section role="dialog" aria-modal="true" aria-labelledby="home-message"><span class="eyebrow">A LITTLE TIME FOR YOURSELF</span><h2 id="home-message"></h2><div class="home-actions"><button id="home-confirm">回到主菜单</button><button id="home-cancel" class="quiet-button">还想再吹会儿风</button></div></section>';
  document.body.append(home);
  const postcard = document.createElement('div');
  postcard.id = 'postcard-layer';
  postcard.className = 'mode-layer';
  postcard.hidden = true;
  postcard.innerHTML =
    '<section class="postcard" role="dialog" aria-modal="true" aria-label="寄给爸妈的照片"><img id="postcard-image" alt="面馆暖灯下，兄妹笑着扶住歪倒的自行车和布袋，妹妹梳着两条辫子"><p>妈，今年也吃到面了。</p><small>这一刻，寄回家。</small><div><button id="save-photo">保存这张照片</button><button id="photo-home" class="quiet-button">回到主菜单</button></div><span id="save-status" role="status"></span></section>';
  document.body.append(postcard);
  const tools = document.createElement('details');
  tools.id = 'quiet-tools';
  tools.className = 'quiet-tools';
  tools.innerHTML =
    '<summary aria-label="骑行操作">···</summary><div id="quiet-tools-content"></div>';
  $('ride-top').append(tools);
  const gaze = document.createElement('button');
  gaze.id = 'gaze';
  gaze.textContent = '停下看风景';
  gaze.setAttribute('aria-pressed', 'false');
  gaze.onclick = onGaze;
  $('quiet-tools-content').append(gaze);
  const back = document.createElement('button');
  back.id = 'go-home';
  back.textContent = '回家';
  $('ride-top').append(back);
  const stop = document.createElement('button');
  stop.id = 'sister-stop';
  stop.className = 'sister-stop';
  stop.textContent = '靠边，和她停一会儿';
  stop.hidden = true;
  stop.onclick = onStop;
  $('ride-cue').append(stop);
  const count = document.createElement('div');
  count.id = 'photo-count';
  count.setAttribute('aria-live', 'polite');
  document.body.append(count);
  const mealLight = document.createElement('div');
  mealLight.id = 'meal-light';
  mealLight.setAttribute('aria-hidden', 'true');
  document.body.append(mealLight);
  let returnFocus = null,
    homeWasPaused = false,
    photoURL;
  function modal(element, visible, focus) {
    element.hidden = !visible;
    $('ride-ui').inert = visible;
    $('welcome').inert = visible;
    document.querySelector('header').inert = visible;
    if (visible) {
      returnFocus = document.activeElement;
      focus?.focus();
    } else returnFocus?.focus?.();
  }
  function closeWeather() {
    modal(layer, false);
  }
  $('wander-start').onclick = () => modal(layer, true, layer.querySelector('[data-weather]'));
  $('weather-back').onclick = closeWeather;
  layer.querySelectorAll('[data-weather]').forEach(
    (b) =>
      (b.onclick = () => {
        closeWeather();
        onStart(FREE_WANDER, b.dataset.weather);
      }),
  );
  $('start').addEventListener('click', () => onStart(STORY_SISTER, 'breeze'));
  const toMenu = () => location.assign(location.pathname);
  back.onclick = () => {
    const session = getSession();
    homeWasPaused = document.body.dataset.paused === 'true';
    onPause(true);
    $('home-message').textContent = session.config.loop
      ? homeMessage(session.activeSeconds)
      : '这段路，随时都可以再出发。';
    $('home-cancel').textContent = session.config.loop ? '还想再吹会儿风' : '继续去见妹妹';
    document.body.classList.add('home-soft-focus');
    modal(home, true, $('home-confirm'));
  };
  function cancelHome() {
    document.body.classList.remove('home-soft-focus');
    modal(home, false);
    onPause(homeWasPaused);
  }
  $('home-cancel').onclick = cancelHome;
  $('home-confirm').onclick = toMenu;
  $('photo-home').onclick = toMenu;
  $('save-photo').onclick = () => {
    if (!photoURL) return;
    const binary = atob(photoURL.split(',')[1]),
      bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' })),
      a = document.createElement('a');
    a.href = url;
    a.download = '慢慢-妈今年也吃到面了.png';
    a.style.display = 'none';
    postcard.append(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 30000);
    $('save-status').textContent = '已发起照片下载 · 也可右键照片保存';
  };
  document.addEventListener(
    'keydown',
    (e) => {
      const active = [layer, home, postcard].find((x) => !x.hidden);
      if (!active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (active === layer) closeWeather();
        if (active === home) cancelHome();
      }
      if (e.key === 'Tab') {
        const buttons = [...active.querySelectorAll('button:not(:disabled)')];
        if (e.shiftKey && document.activeElement === buttons[0]) {
          e.preventDefault();
          buttons.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === buttons.at(-1)) {
          e.preventDefault();
          buttons[0].focus();
        }
      }
    },
    true,
  );
  return {
    setDeparture(at) {
      const distance = at < 1000 ? `${Math.round(at)} 米` : `${(at / 1000).toFixed(2)} 公里`;
      $('start-place-label').textContent = `从${routePlaceName(at)}出发 · ${distance}`;
      $('start').querySelector('span:not(.card-title):not(.card-art)').textContent =
        at === 0
          ? '20 公里 · 带上布袋去赴约'
          : at >= 20000
            ? '面馆到了 · 和妹妹合个影'
            : `还有 ${((20000 - at) / 1000).toFixed(1)} 公里 · 去赴约`;
    },
    ready() {
      $('start').disabled = false;
      $('wander-start').disabled = false;
      $('load-status').textContent = '不赶路，感受路。';
    },
    started(session) {
      document.body.dataset.gameMode = session.config.id;
      document.body.dataset.weather = session.weather;
      const content = $('quiet-tools-content');
      content.append($('ride-tools'));
      if (session.config.loop) {
        content.append(
          document.querySelector('.ride-modes'),
          $('accelerate'),
          $('walk'),
          $('view'),
          $('sound'),
        );
        document.querySelector('.mobile-controls').classList.add('wander-touch');
      }
      gaze.hidden = !session.config.loop;
      document.querySelector('.weather').innerHTML =
        `<span class="sun">${session.config.loop ? '≈' : '☼'}</span><div>${session.config.loop ? WEATHER[session.weather].name : '去见妹妹'}<span>${session.config.loop ? '不赶路，感受路' : '带上布袋 · 慢慢赴约'}</span></div>`;
    },
    update(session, state, story) {
      document.body.dataset.paused = String(state.paused);
      gaze.textContent = session.gazeRequested ? '继续慢慢骑' : '停下看风景';
      gaze.setAttribute('aria-pressed', String(session.gazeRequested));
      stop.hidden = !session.config.story || story.phase !== 'approaching';
      $('photo-count').textContent =
        story.phase === 'arrival' && story.time >= 8 && story.time < 11
          ? String(3 - Math.floor(story.time - 8))
          : '';
      mealLight.style.opacity =
        story.phase === 'arrival'
          ? String(
              Math.max(0, 1 - Math.abs(story.time - 3.0) / 1.3) * 0.92 +
                Math.max(0, 1 - Math.abs(story.time - 6.4) / 1.15) * 0.8,
            )
          : '0';
    },
    photo(renderer, scene, camera) {
      renderer.render(scene, camera);
      const shot = document.createElement('canvas');
      const source = renderer.domElement;
      shot.width = source.width;
      shot.height = source.height + 150;
      const ctx = shot.getContext('2d');
      ctx.fillStyle = '#eee5ce';
      ctx.fillRect(0, 0, shot.width, shot.height);
      ctx.drawImage(source, 16, 16, shot.width - 32, source.height - 20);
      ctx.fillStyle = '#5d5f4b';
      ctx.font = `${Math.max(23, shot.width * 0.025)}px serif`;
      ctx.textAlign = 'center';
      ctx.fillText('妈，今年也吃到面了。', shot.width / 2, shot.height - 72);
      ctx.font = '17px serif';
      ctx.fillText(new Date().toLocaleDateString('zh-CN'), shot.width / 2, shot.height - 32);
      photoURL = shot.toDataURL('image/png');
      $('postcard-image').src = photoURL;
      modal(postcard, true, $('save-photo'));
    },
  };
}
