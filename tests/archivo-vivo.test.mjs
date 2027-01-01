import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MIN_YEAR, MAX_YEAR, MAX_POINTS, INITIAL_SCENE_IDS, initialSceneIdsForDay, activeSceneIds, scenes, scoreYear } from '../dist/archivo-vivo-rondas.js';
import { randomUUID } from 'node:crypto';
import { createArchivoVivo } from '../lib/archivo-vivo.mjs';
import { createDuels, memoryDuels } from '../lib/duelos.mjs';
import { mountPanorama, photographPitch } from '../dist/archivo-vivo-visor.js';

assert.equal(scoreYear(1940, 1940), MAX_POINTS);
assert.equal(scoreYear(1939, 1940), scoreYear(1941, 1940));
for (let gap = 1; gap <= MAX_YEAR - MIN_YEAR; gap += 1) {
  assert.ok(scoreYear(MIN_YEAR + gap, MIN_YEAR) <= scoreYear(MIN_YEAR + gap - 1, MIN_YEAR));
  assert.ok(scoreYear(MIN_YEAR + gap, MIN_YEAR) >= 0);
}

assert.equal(new Set(scenes.map(scene => scene.id)).size, scenes.length);
assert.equal(new Set(INITIAL_SCENE_IDS).size, 3);
const active = scenes.filter(scene => activeSceneIds.includes(scene.id));
assert.ok(active.length >= 6 && active.length < scenes.length);
assert.ok(active.filter(scene => scene.year < 1900).length >= 3);
assert.ok(active.some(scene => scene.year < 1860));
assert.deepEqual(initialSceneIdsForDay('2026-11-21'), INITIAL_SCENE_IDS);
const seenInFreeCollections = new Set();
for (const date of ['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24']) {
  const ids = initialSceneIdsForDay(date);
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every(id => activeSceneIds.includes(id)));
  assert.ok(active.some(scene => ids.includes(scene.id) && scene.year < 1900));
  ids.forEach(id => seenInFreeCollections.add(id));
}
assert.deepEqual(seenInFreeCollections, new Set(activeSceneIds));
for (const scene of active) {
  assert.equal(scene.type, 'reconstruction');
  assert.ok(scene.ground.surface && scene.ground.eyeHeight >= 1.5 && scene.ground.eyeHeight <= 1.75);
  assert.ok(scene.ground.shadow > 0 && scene.ground.shadow < 1);
  assert.equal(new URL(scene.ground.reference).protocol, 'https:');
}
const archive = scenes.find(scene => scene.type === 'archive');
const reconstruction = scenes.find(scene => scene.type === 'reconstruction');
assert.ok(archive && reconstruction);
assert.equal(photographPitch(archive, archive.pitch), archive.pitch);
assert.equal(photographPitch(archive, 0.5), 0.20);
const archiveLookingDown = photographPitch(archive, -1.34);
assert.ok(archiveLookingDown < archive.pitch && archiveLookingDown > -0.20);
assert.equal(photographPitch(archive, -1.46), -0.20);
assert.equal(photographPitch(reconstruction, -1.34), -1.34);
const historicPanorama = scenes.find(scene => scene.type === 'archive' && scene.year < 1900);
assert.ok(historicPanorama);
assert.equal(photographPitch(historicPanorama, 0.5), historicPanorama.archivePitchLimit);
assert.equal(photographPitch(historicPanorama, -1.46), -historicPanorama.archivePitchLimit);
let unavailable = false;
assert.equal(mountPanorama({ getContext: () => null }, reconstruction, {
  unavailable() { unavailable = true; }
}), null);
assert.ok(unavailable);
for (const scene of scenes) {
  assert.ok(Number.isInteger(scene.year) && scene.year >= MIN_YEAR && scene.year <= MAX_YEAR);
  assert.ok(scene.credit && scene.rights && scene.detail && scene.alt);
  assert.equal(new URL(scene.source).protocol, 'https:');
  for (const variant of ['foto', 'escena']) {
    const data = readFileSync(new URL(`../dist/assets/archivo-vivo/${scene.id}-${variant}.jpg`, import.meta.url));
    assert.deepEqual([...data.subarray(0, 2)], [0xff, 0xd8], `El recurso de ${scene.id} debe ser JPEG`);
  }
}
// Una foto que la pestaña no conoce pide recargar: lleva status para no contarse como un fallo de red.
assert.match(readFileSync(new URL('../dist/archivo-vivo.js', import.meta.url), 'utf8'), /Error\(t\('Hay fotos nuevas\. Recarga la página\.'\)\), \{ status: 409, stale: true \}/);
console.log('Archivo Vivo: puntuación, créditos, recursos y cobertura del visor correctos');

// El año marcado cuenta aunque el plazo venza con la app parada (una llamada, iOS la cierra): el navegador lo apunta
// («archivo-marcar») y el servidor cierra la foto con él. Sin apuntar, o borrado, la foto queda sin respuesta.
{
  let time = Date.parse('2026-12-29T10:00:00Z');
  const rows = new Map(), key = (...parts) => parts.join('/');
  const solo = createArchivoVivo({ scope: 'preview', now: () => time, store: {
    async get(...parts) { const row = rows.get(key(...parts)); return row ? structuredClone(row) : null; },
    async put(scope, day, player, name, state, version) {
      const id = key(scope, day, player, name);
      if ((rows.get(id)?.version || 0) !== version) return false;
      rows.set(id, { state: structuredClone(state), version: version + 1 });
      return true;
    }
  } });
  const post = (action, extra) => solo('jugadora', { action, ...extra }, false);
  const run = await post('archivo-estado'), photoAt = index => ({ id: run.id, index });
  await post('archivo-ver', photoAt(0));
  await post('archivo-marcar', { ...photoAt(0), guess: 1950 });
  assert.equal('mark' in await post('archivo-marcar', { ...photoAt(0), guess: 1970 }), false);
  time += 50000; // La app vuelve pasado el plazo, sin haber confirmado nada.
  assert.deepEqual((await post('archivo-estado')).guesses, [1970]);
  assert.deepEqual((await post('archivo-marcar', { ...photoAt(0), guess: 1900 })).guesses, [1970], 'Cerrada, ya no se cambia');
  await post('archivo-siguiente', photoAt(0));
  await post('archivo-ver', photoAt(1));
  await post('archivo-marcar', { ...photoAt(1), guess: 1960 });
  await post('archivo-marcar', photoAt(1)); // Borra el campo.
  time += 50000;
  assert.deepEqual((await post('archivo-estado')).guesses, [1970, null]);
  await post('archivo-siguiente', photoAt(1));
  await post('archivo-ver', photoAt(2));
  time += 50000;
  await post('archivo-marcar', { ...photoAt(2), guess: 1930 }); // Marcado tarde: no entra.
  assert.deepEqual((await post('archivo-estado')).guesses, [1970, null, null]);

  // Lo mismo en el duelo, que promete lo mismo.
  const store = memoryDuels();
  const duels = createDuels({ duels: store, questions: new Map(), pool: () => [], now: () => time });
  const [ana, luis] = [randomUUID(), randomUUID()];
  const call = (action, player, extra) => duels.handle({ action, player, ...extra });
  const made = await call('crear', ana, { name: 'Ana', game: 'archivo' });
  const joined = await call('unirse', luis, { name: 'Luis', code: made.body.code });
  const id = joined.body.id;
  time = joined.body.round.startsAt + 1000;
  assert.equal((await call('marcar', ana, { id, guess: 1905 })).status, 200);
  const seen = await call('estado', luis, { id });
  assert.equal(JSON.stringify(seen.body).includes('1905'), false, 'El rival no ve lo marcado');
  time = joined.body.round.deadline + 3000;
  const after = await call('estado', ana, { id });
  assert.equal(after.body.round.number, 1);
  assert.equal(after.body.round.guesses[0], 1905);
}
// La pantalla solo dice «no llegó a tiempo… cuenta el X» si se confirmó un año y cuenta otro: con un año a medio escribir
// («19») y la foto cerrada sin respuesta decía «cuenta el null». Se ejecuta el adopt() de dist/archivo-vivo.js tal cual.
{
  const page = readFileSync(new URL('../dist/archivo-vivo.js', import.meta.url), 'utf8').replace(/\r/g, '');
  const code = page.slice(page.indexOf('function saveDraft()'), page.indexOf('async function request('));
  assert.ok(code.includes('function adopt('), 'dist/archivo-vivo.js ya no tiene adopt() donde se esperaba');
  const late = (saved, guess) => new Function('localRead', 'data', `let run; const draftKey = 'b', window = {}, byId = new Map([['01', {}]]),
    pointsOf = () => 0, localStorage = { setItem() {}, removeItem() {} }; ${code}; adopt(data); return run.late;`)(() => saved, { id: 'x', date: 'd', scenes: ['01'], index: 0, guesses: [guess] });
  assert.equal(late({ index: 0, value: '19', sent: false, lost: true }, null), undefined);
  assert.equal(late({ index: 0, value: '19', sent: false, lost: true }, 1965), undefined);
  assert.equal(late({ index: 0, value: '1970', sent: true, lost: true }, 1965), '1970');
}
console.log('Archivo Vivo: el año marcado cuenta aunque el plazo venza con la app parada, también en el duelo');
