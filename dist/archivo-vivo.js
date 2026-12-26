import { MIN_YEAR, MAX_YEAR, MAX_POINTS, scenes, scoreYear } from './archivo-vivo-rondas.js';
import { mountPanorama } from './archivo-vivo-visor.js';

const dialog = document.getElementById('archivo-vivo');
const body = document.getElementById('archivo-vivo-body');
const progress = document.getElementById('archivo-vivo-progress');
const close = dialog.querySelector('[data-av-close]');
const mode = 'archivo-vivo';
const legacyKey = 'faraday.archivo-vivo.v1';
const draftKey = 'faraday.archivo-vivo.v2.draft';
const byId = new Map(scenes.map(scene => [scene.id, scene]));
const format = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
const validYear = year => Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
const photoUrl = scene => `assets/archivo-vivo/${scene.id}-foto.jpg`;
const yearError = `Escribe un año entre ${MIN_YEAR} y ${MAX_YEAR}.`;
const panoramaIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4H4v3m13-3h3v3M4 17v3h3m13-3v3h-3"/><ellipse cx="12" cy="12" rx="7" ry="3.5"/><path d="M12 8.5c3 0 3 7 0 7s-3-7 0-7Z"/></svg>';

let run = null;
let opener;
let immersion;
let pending = false;
let viewVersion = 0;

// Tiempo por foto (Contrato 5, round-timer.js): 45 s desde que la foto se ve por primera vez, también dentro del visor
// 360°. El plazo lo lleva el servidor («archivo-ver», lib/archivo-vivo.mjs) y el reloj de la pantalla se ajusta a él;
// si no hay conexión, cuenta el del navegador, que guarda su fecha de fin por foto. Al agotarse se responde con el año
// que marque el selector si se ha tocado; si no, la foto queda sin respuesta (0 puntos).
const SECONDS = window.RoundTimer?.SECONDS.archivo || 45;
const pointsOf = (guess, scene) => guess === null ? 0 : scoreYear(guess, scene.year);
let clock = null;
// Si al agotarse el tiempo la respuesta no se puede guardar, se reintenta solo ante fallos de red o del servidor (5xx) y
// como mucho MAX_TRIES veces; después, o ante un rechazo (4xx), se recarga la partida desde el servidor y la foto que
// siga abierta se queda sin reloj (gaveUp) para que el jugador responda a mano en vez de quedarse bloqueado.
const MAX_TRIES = 4;
const gaveUp = new Set();

function stopClock() {
  clock?.stop();
  clock = null;
}

function timerSlot() {
  let slot = document.getElementById('av-timer');
  if (!slot) {
    slot = document.createElement('div');
    slot.id = 'av-timer';
    slot.className = 'av-timer';
    dialog.querySelector('.archivo-vivo-header').append(slot);
  }
  return slot;
}

async function startClock() {
  stopClock();
  if (!window.RoundTimer || !run || run.index === run.scenes.length || run.guesses.length !== run.index) return;
  const visit = viewVersion, id = run.id, index = run.index, key = `archivo:${id}:${index}`;
  const current = () => visit === viewVersion && dialog.open && run?.id === id && run.index === index && run.guesses.length === index;
  if (gaveUp.has(key)) return;
  const begin = (seconds, deadline) => {
    stopClock();
    clock = window.RoundTimer.start({ key, seconds, deadline, mount: timerSlot(), onExpire: () => timeUp(current, key) });
  };
  begin(SECONDS);
  try {
    const data = await request('archivo-ver', { id, index });
    if (!current()) return;
    if (data.guesses.length > index) {
      // El servidor ya la había cerrado: el plazo venció mientras Archivo Vivo estaba cerrado.
      adopt(data);
      render(true);
    } else if (data.clock) {
      begin(data.clock.seconds, Date.now() + data.clock.deadline - data.clock.now);
    }
  } catch {}
}

async function timeUp(current, key, attempt = 1) {
  if (!current()) return;
  // Otra petición en marcha (el jugador acaba de confirmar): se espera a que termine sin gastar un intento.
  if (pending) {
    setTimeout(() => timeUp(current, key, attempt), 1000);
    return;
  }
  backFromViewer();
  const year = Number(run.draft);
  const failure = await playAction('archivo-responder', null, run.draft && validYear(year) ? { guess: year, timeout: true } : { timeout: true });
  if (!failure || !current()) return;
  const transient = !failure.status || failure.status >= 500;
  if (transient && attempt < MAX_TRIES) {
    setTimeout(() => timeUp(current, key, attempt + 1), 3000);
    return;
  }
  gaveUp.add(key);
  stopClock();
  await load(transient ? 'No se pudo guardar la respuesta. Confirma el año cuando vuelva la conexión.' : failure.message);
}

function localRead(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function legacyRun() {
  const saved = localRead(legacyKey);
  if (!Array.isArray(saved?.guesses) || saved.guesses.length > 3 || !saved.guesses.every(validYear) ||
      !Number.isInteger(saved.index) || saved.index < 0 || saved.index > 3 ||
      (saved.index !== saved.guesses.length && saved.index !== saved.guesses.length - 1) ||
      typeof saved.draft !== 'string' || !/^\d{0,4}$/.test(saved.draft)) return null;
  return saved.guesses.length || saved.draft ? saved : null;
}

function saveDraft() {
  const key = draftKey + '.' + run.id;
  try {
    if (run.draft) localStorage.setItem(key, JSON.stringify({ index: run.index, value: run.draft }));
    else localStorage.removeItem(key);
  } catch {}
}

function adopt(data, legacy) {
  if (!Array.isArray(data?.scenes) || !data.scenes.length) {
    throw Error('No se pudo recuperar la colección fotográfica.');
  }
  if (data.scenes.some(id => !byId.has(id))) {
    // El servidor ya tiene fotos que esta pestaña no conoce. Lleva status para que no se cuente como fallo de red.
    throw Object.assign(Error('Hay fotos nuevas. Recarga la página.'), { status: 409, stale: true });
  }
  const local = localRead(draftKey + '.' + data.id);
  const draft = local && local.index === data.index && /^\d{0,4}$/.test(local.value)
    ? local.value
    : data.kind === 'legacy' && legacy?.index === data.index ? legacy.draft : '';
  run = { ...data, draft: data.index === data.guesses.length ? draft : '' };
  run.guesses.forEach((_, index) => window.RoundTimer?.clear(`archivo:${run.id}:${index}`)); // Fotos ya cerradas: su reloj sobra.
  // Estadísticas del perfil (stats.js): los puntos de cada foto respondida de esta partida.
  window.Progress?.tally?.('archivo', `${run.date}:${run.id}`, run.guesses.map((year, index) => pointsOf(year, byId.get(run.scenes[index]))), run.scenes.length);
  saveDraft();
  if (legacy) {
    try { localStorage.removeItem(legacyKey); } catch {}
  }
}

async function request(action, extra = {}) {
  await playerReady;
  const response = await fetch('/api/continuacion', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
    body: JSON.stringify({ mode, action, ...extra }), signal: AbortSignal.timeout(12000)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(data.error || 'No se pudo guardar la partida.'), { status: response.status });
  return data;
}

// note: aviso que se enseña junto al año cuando la partida se ha recargado tras un fallo.
async function load(note = '') {
  const visit = ++viewVersion;
  stopViewer();
  stopClock();
  run = null;
  pending = false;
  progress.textContent = '';
  body.innerHTML = '<section class="av-panel"><h3 tabindex="-1">Abriendo Archivo Vivo…</h3></section>';
  const legacy = legacyRun();
  try {
    const data = await request('archivo-estado', legacy ? { legacy: { index: legacy.index, guesses: legacy.guesses } } : {});
    if (visit !== viewVersion || !dialog.open) return;
    adopt(data, legacy);
    render(true);
    const status = note && body.querySelector('#av-year-feedback');
    if (status) status.textContent = note;
  } catch (error) {
    if (visit !== viewVersion || !dialog.open) return;
    body.innerHTML = '<section class="av-panel"><h3 tabindex="-1">No se pudo abrir Archivo Vivo</h3><p role="status"></p><button class="av-primary" type="button" data-av="retry">Reintentar</button></section>';
    // Con fotos nuevas, reintentar daría lo mismo: hay que recargar.
    if (error.stale) Object.assign(body.querySelector('[data-av="retry"]'), { textContent: 'Recargar' }).dataset.av = 'reload';
    body.querySelector('[role="status"]').textContent = error.status ? error.message : error instanceof SyntaxError ? '' : 'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.';
    body.querySelector('h3').focus({ preventScroll: true });
  }
}

// Devuelve null si la acción se ha guardado y el error si no, para que timeUp decida si reintenta.
async function playAction(action, button, extra) {
  if (!run || pending) return null;
  const visit = viewVersion;
  pending = true;
  if (button) button.disabled = true;
  try {
    const data = await request(action, { date: run.date, id: run.id, index: run.index, ...extra });
    if (visit !== viewVersion || !dialog.open) return null;
    adopt(data);
    render(true);
    return null;
  } catch (error) {
    if (visit === viewVersion && dialog.open) {
      const status = body.querySelector('[data-av-error],#av-year-feedback');
      if (status) {
        status.hidden = false;
        status.textContent = error.status ? error.message : error instanceof SyntaxError ? 'No se pudo guardar la partida.' : 'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.';
      }
    }
    return error;
  } finally {
    if (visit === viewVersion) {
      pending = false;
      if (button?.isConnected) button.disabled = false;
    }
  }
}

function stopViewer() {
  if (!immersion) return;
  const viewing = immersion;
  immersion = null;
  viewing.destroy();
  dialog.classList.remove('av-immersive');
  close.innerHTML = '<i class="icon-x" aria-hidden="true"></i>';
  close.setAttribute('aria-label', 'Cerrar Archivo Vivo');
}

function stopAvatar(viewing) {
  viewing.avatar?.destroy();
  viewing.avatar = null;
  viewing.avatarCanvas.hidden = true;
  viewing.feetButton.hidden = true;
}

function drawAvatar(viewing) {
  if (!viewing.view || viewing.avatarFailed || !window.Avatar3D?.firstPerson) return;
  try {
    if (!viewing.avatar) {
      const look = window.Avatar.resolve(window.Progress?.look?.());
      // Faltan dibujos del armario: en cuanto lleguen se vuelve a intentar.
      const absent = window.Avatar3D.pending?.(look) || [];
      if (absent.length) { window.Avatar3D.load(absent).then(() => drawAvatar(viewing)); return; }
      viewing.avatar = window.Avatar3D.firstPerson(viewing.avatarCanvas, look, viewing.ground);
    }
    if (viewing.avatar) {
      viewing.avatarCanvas.hidden = false;
      viewing.avatar.draw(viewing.view);
      viewing.feetButton.hidden = !viewing.viewer?.lookAtFeet;
    } else {
      viewing.avatarFailed = true;
    }
  } catch {
    viewing.avatarFailed = true;
    stopAvatar(viewing);
  }
}

// answered: con la foto ya respondida el pie no invita a investigarla, solo a volver a entrar.
function photo(scene, answered) {
  if (!scene.ground) return `<div class="av-photo"><img src="${photoUrl(scene)}" alt="${scene.alt}"></div>
    <div class="av-photo-caption"><p>Fotografía de archivo</p></div>`;
  const hint = answered ? 'Vuelve a entrar cuando quieras.'
    : matchMedia('(pointer: coarse)').matches ? 'Toca la foto para explorarla.' : 'Haz clic en la foto para explorarla.';
  // La foto y el pie son un solo botón (decisión 0109). En móvil el texto de la acción baja al pie para no tapar la foto.
  return `<button class="av-enter-hit" type="button" data-av="enter" aria-label="Entrar en el año en 360 grados" aria-describedby="av-photo-description">
    <span class="av-photo"><img id="av-photo-description" src="${photoUrl(scene)}" alt="${scene.alt}">
      <span class="av-enter">${panoramaIcon} <span class="av-enter-label">Entrar en el año</span> <span class="av-enter-degrees">360°</span></span></span>
    <span class="av-photo-caption"><span>Fotografía de archivo</span><span class="av-hint">${hint}</span><span class="av-enter-foot">Entrar en el año ›</span></span>
  </button>`;
}

function showPhoto(scene, focusAnswer) {
  stopViewer();
  body.querySelector('.av-stage').innerHTML = photo(scene, run.guesses[run.index] !== undefined);
  const target = (focusAnswer && body.querySelector('#av-year')) || body.querySelector('.av-panel h3');
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest' });
}

// Visor 360° de una foto dentro de stage. Lo usan la partida individual y el duelo (duel-games.js), para que se juegue
// igual en los dos sitios. back() es el botón que saca del visor: recibe el foco si el visor falla o si se entró con el teclado.
const viewings = new Set();
function openViewer(stage, scene, { fromKeyboard = false, back = () => null } = {}) {
  stage.innerHTML = `<div class="av-viewer">
    <img src="${photoUrl(scene)}" alt="${scene.alt}">
    <canvas class="av-panorama" hidden tabindex="0" aria-label="Panorama interactivo. Usa las flechas para girar y + o − para acercar o alejar."></canvas>
    <canvas class="av-avatar" aria-hidden="true" hidden></canvas>
    <div class="av-viewer-meta">
      <p class="av-viewer-status" role="status">Cargando panorama…</p>
      <p class="av-viewer-label">Recreación con IA</p>
    </div>
    <div class="av-viewer-controls" aria-label="Controles del panorama" role="group" hidden>
      <button class="av-feet" type="button" data-av="feet" hidden>Mirar a mis pies</button>
      <button type="button" data-av="zoom-out" aria-label="Alejar">−</button>
      <button type="button" data-av="zoom-in" aria-label="Acercar">+</button>
      <button type="button" data-av="reset-view" aria-label="Volver al encuadre inicial">⟲</button>
    </div>
  </div>`;
  const canvas = stage.querySelector('.av-panorama');
  const controls = stage.querySelector('.av-viewer-controls');
  const image = stage.querySelector('img');
  const label = stage.querySelector('.av-viewer-label');
  const status = stage.querySelector('[role="status"]');
  const viewing = {
    ground: scene.ground,
    avatarCanvas: stage.querySelector('.av-avatar'),
    feetButton: stage.querySelector('[data-av="feet"]'),
    destroy() {
      viewings.delete(viewing);
      viewing.viewer?.destroy();
      viewing.viewer = null;
      stopAvatar(viewing);
    }
  };
  viewings.add(viewing);
  viewing.viewer = mountPanorama(canvas, scene, {
    ready() {
      canvas.hidden = false;
      controls.hidden = false;
      image.hidden = true;
      status.textContent = matchMedia('(pointer: coarse)').matches
        ? 'Arrastra para mirar alrededor.'
        : 'Arrastra o usa las flechas para mirar alrededor.';
      if (fromKeyboard && document.activeElement === back()) {
        canvas.focus({ preventScroll: true });
      }
    },
    onView(view) {
      viewing.view = view;
      drawAvatar(viewing);
    },
    unavailable() {
      const focusInViewer = canvas === document.activeElement || controls.contains(document.activeElement);
      viewing.viewer?.destroy();
      viewing.viewer = null;
      viewing.view = null;
      stopAvatar(viewing);
      canvas.hidden = true;
      controls.hidden = true;
      label.hidden = true;
      image.hidden = false;
      status.textContent = 'El visor 360° no está disponible. Puedes responder mirando la foto.';
      if (focusInViewer) back()?.focus({ preventScroll: true });
    }
  });
  return viewing;
}

// Los botones del visor (acercar, alejar, encuadre y mirar a los pies).
function viewerAction(viewing, action) {
  const viewer = viewing?.viewer;
  if (!viewer) return false;
  if (action === 'zoom-in') viewer.magnify(1.25);
  else if (action === 'zoom-out') viewer.magnify(0.8);
  else if (action === 'reset-view') viewer.reset();
  else if (action === 'feet') viewer.lookAtFeet?.();
  else return false;
  return true;
}

function enterPhoto(scene, fromKeyboard) {
  if (!scene.ground) return;
  const stage = body.querySelector('.av-stage');
  dialog.classList.add('av-immersive');
  dialog.scrollTop = 0;
  close.textContent = run.guesses.length === run.index ? 'Volver a responder' : 'Volver al resultado';
  close.removeAttribute('aria-label');
  close.focus({ preventScroll: true });
  immersion = openViewer(stage, scene, { fromKeyboard, back: () => close });
}

function renderRound(scene, guess) {
  progress.textContent = `Foto ${run.index + 1} de ${run.scenes.length}`;
  const content = guess === undefined
    ? `<h3 tabindex="-1">¿De qué año es esta foto?</h3>
       <form class="av-year-form" novalidate>
         <label for="av-year">Año de la foto</label>
         <div class="av-year-controls">
           <button type="button" data-av="year-down" aria-label="Restar un año">−</button>
           <input id="av-year" name="year" type="number" inputmode="numeric" step="1" min="${MIN_YEAR}" max="${MAX_YEAR}"
             placeholder="${MIN_YEAR}–${MAX_YEAR}" value="${run.draft}" aria-describedby="av-year-feedback" required>
           <button type="button" data-av="year-up" aria-label="Sumar un año">+</button>
         </div>
         <p class="av-year-feedback" id="av-year-feedback" role="status"></p>
         <button type="submit" class="av-primary">Confirmar año</button>
       </form>
       <p class="av-time-note">Tienes ${SECONDS} segundos por foto. Si se acaban, cuenta el año que hayas marcado.</p>
       <details class="av-clue"><summary>Pista de la foto original</summary><p>${scene.detail}</p></details>`
    : `<p class="av-score">${format.format(pointsOf(guess, scene))} de ${format.format(MAX_POINTS)} puntos</p>
       <h3 tabindex="-1">${scene.year}</h3>
       <p>${guess === null ? 'Sin respuesta: se acabó el tiempo.' : guess === scene.year ? '¡Año exacto!' : `Tu respuesta: ${guess} · Diferencia: ${Math.abs(scene.year - guess)} ${Math.abs(scene.year - guess) === 1 ? 'año' : 'años'}`}</p>
       <p><strong>${scene.title}</strong><br>${scene.place}</p>
       <p>${scene.story}</p>
       <p class="av-credit">${scene.credit} · ${scene.rights}. <a href="${scene.source}" target="_blank" rel="noopener">Ver ficha de archivo</a>
         ${scene.ground && scene.ground.reference !== scene.source ? ` · <a href="${scene.ground.reference}" target="_blank" rel="noopener">Referencia de la recreación</a>` : ''}</p>
       <p role="status" data-av-error hidden></p>
       <button class="av-primary" type="button" data-av="next">${run.index === run.scenes.length - 1 ? 'Ver resultado' : 'Siguiente foto'}</button>`;
  body.innerHTML = `<div class="av-round">
    <div class="av-stage">${photo(scene, guess !== undefined)}</div>
    <section class="av-panel">${content}</section>
  </div>`;
}

function renderSummary() {
  progress.textContent = '';
  const collection = run.scenes.map(id => byId.get(id));
  const scores = run.guesses.map((year, index) => pointsOf(year, collection[index]));
  const total = format.format(scores.reduce((sum, points) => sum + points, 0));
  body.innerHTML = `<section class="av-summary">
    <h3 tabindex="-1"><span>${total}</span> de ${format.format(collection.length * MAX_POINTS)} puntos</h3>
    <ol>${collection.map((scene, index) => `<li>
      <img src="${photoUrl(scene)}" alt="">
      <div><a href="${scene.source}" target="_blank" rel="noopener">${scene.title}</a>
        <small>${scene.year} · ${run.guesses[index] === null ? 'Sin respuesta' : `Tu respuesta: ${run.guesses[index]}`}</small></div>
      <strong>${format.format(scores[index])} <small>${scores[index] === 1 ? 'punto' : 'puntos'}</small></strong>
    </li>`).join('')}</ol>
    <div data-continue-slot="${mode}"></div>
    <div data-plus-slot="archivo-vivo" data-compact="true"></div>
  </section>`;
}

function render(focus = false) {
  stopViewer();
  if (run.index === run.scenes.length) renderSummary();
  else renderRound(byId.get(run.scenes[run.index]), run.guesses[run.index]);
  dialog.scrollTop = 0;
  if (focus) body.querySelector('h3').focus({ preventScroll: true });
  startClock(); // Solo arranca si hay una foto por responder; en el resultado y el resumen quita el reloj.
}

function updateDraft(input) {
  run.draft = /^\d{0,4}$/.test(input.value) ? input.value : '';
  body.querySelector('#av-year-feedback').textContent = '';
  input.removeAttribute('aria-invalid');
  saveDraft();
}

window.PlusOffers?.register(mode, {
  title: 'Sigue explorando con Faraday Plus',
  description: 'Juega las partidas extra de Archivo Vivo sin anuncios.'
});

window.Continuations?.register(mode, async offer => {
  const visit = viewVersion;
  const data = await request('archivo-extra', { date: offer.date, ticket: offer.ticket, id: offer.id, from: run?.id });
  if (visit !== viewVersion || !dialog.open) return;
  adopt(data);
  render(true);
});

document.querySelectorAll('[data-open-archivo-vivo]').forEach(button => button.addEventListener('click', () => {
  opener = button;
  if (window.menuOpen?.()) {
    opener = document.getElementById(document.getElementById('game-shell').hidden ? 'home-menu-toggle' : 'menu-toggle');
    window.toggleMenu(false);
  }
  dialog.showModal();
  load();
}));

dialog.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-av-close')) {
    const focusAnswer = event.detail === 0 || event.pointerType === 'mouse' ||
      (!event.pointerType && matchMedia('(pointer: fine)').matches);
    if (!backFromViewer(focusAnswer)) dialog.close();
    return;
  }
  if (button.dataset.av === 'retry') {
    load();
    return;
  }
  if (button.dataset.av === 'reload') {
    location.reload();
    return;
  }
  if (!run || pending) return;
  const scene = byId.get(run.scenes[run.index]);
  switch (button.dataset.av) {
    case 'enter': enterPhoto(scene, event.detail === 0); break;
    case 'zoom-in':
    case 'zoom-out':
    case 'reset-view':
    case 'feet': viewerAction(immersion, button.dataset.av); break;
    case 'year-down':
    case 'year-up': {
      const input = body.querySelector('#av-year');
      const current = input.valueAsNumber;
      const delta = button.dataset.av === 'year-up' ? 1 : -1;
      const year = Number.isFinite(current) ? Math.round(current) + delta : (MIN_YEAR + MAX_YEAR) / 2;
      input.value = Math.max(MIN_YEAR, Math.min(MAX_YEAR, year));
      updateDraft(input);
      break;
    }
    case 'next': playAction('archivo-siguiente', button); break;
  }
});

body.addEventListener('input', event => {
  if (run && event.target.id === 'av-year') updateDraft(event.target);
});

body.addEventListener('submit', event => {
  if (!event.target.matches('.av-year-form')) return;
  event.preventDefault();
  const input = event.target.elements.year;
  if (!validYear(input.valueAsNumber)) {
    input.setAttribute('aria-invalid', 'true');
    body.querySelector('#av-year-feedback').textContent = yearError;
    input.focus({ preventScroll: true });
    return;
  }
  if (!run || run.guesses.length !== run.index) return;
  playAction('archivo-responder', event.submitter, { guess: input.valueAsNumber });
});

function backFromViewer(focusAnswer = false) {
  if (!immersion) return false;
  showPhoto(byId.get(run.scenes[run.index]), focusAnswer);
  return true;
}

dialog.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  if (!backFromViewer(true)) dialog.close();
});
dialog.addEventListener('cancel', event => {
  if (backFromViewer()) event.preventDefault();
});
dialog.addEventListener('close', () => {
  viewVersion++;
  stopViewer();
  stopClock(); // El plazo sigue corriendo: cerrar Archivo Vivo no para el tiempo de la foto abierta.
  opener?.focus({ preventScroll: true });
});
document.addEventListener('faraday:avatar3d-ready', () => {
  for (const viewing of viewings) drawAvatar(viewing);
});

// Lo que el duelo de Archivo Vivo (duel-games.js) usa de aquí: las fotos, cómo se enseñan y el visor 360°.
window.ArchivoVivo = { scene: id => byId.get(id), photo, openViewer, viewerAction, SECONDS, MIN_YEAR, MAX_YEAR, MAX_POINTS, scoreYear };
document.dispatchEvent(new Event('faraday:archivo-vivo-ready'));
document.addEventListener('faraday:before-plan', event => {
  if (!dialog.open) return;
  if (run && run.index === run.scenes.length) dialog.close();
  else event.preventDefault();
});
document.addEventListener('faraday:cuenta', () => {
  if (dialog.open) load();
});
