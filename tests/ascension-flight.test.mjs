import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = name => readFileSync(new URL(`../dist/${name}.js`, import.meta.url), 'utf8');
const window = {};
runInNewContext(script('ascension-flight'), { window });
const { profile, climb, zoneFor, tiers: gates, companion } = window.AscensionFlight;

// Cuanto más rara, más dura el vuelo: es lo que hace el suspense. Los tiempos son los del contrato.
const tiers = [[10, false, 2200], [15, false, 2400], [30, false, 2600], [60, false, 3000], [85, false, 3600], [100, false, 4200], [100, true, 4800]];
let previous = { strength: 0, duration: 0 };
for (const [points, bonus, duration] of tiers) {
  const impulse = profile(points, bonus);
  assert.equal(impulse.duration, duration, `Duración de ${points}${bonus ? ' con impulso extra' : ''}`);
  assert.ok(impulse.strength > previous.strength && impulse.duration > previous.duration);
  previous = impulse;
}

// El despegue es el mismo para todas: en los primeros 0,9 s no se distingue una de 10 de una de 100.
// Después nunca se baja y se llega justo a la altura; las balizas se cruzan en orden y la última, al final.
const marks = [];
for (const [points, bonus, duration] of tiers) {
  const metres = points * 10 + (bonus ? 500 : 0), at = climb(metres, duration, bonus ? 500 : 0);
  assert.ok(Math.abs(at(.9) - 40) < .5, `Despegue común en ${points}`);
  let last = 0;
  const crossed = [];
  for (let ms = 0; ms <= duration; ms += 10) {
    const now = at(ms / 1000);
    assert.ok(now >= last - 1e-6, `No baja en ${points} (${ms} ms)`);
    for (const { points: value } of gates) if (last < value * 10 && value * 10 <= now) crossed.push(ms);
    last = now;
  }
  assert.ok(Math.abs(at(duration / 1000) - metres) < .01 && Math.abs(at(99) - metres) < .01, `Llega a ${metres} m`);
  const reached = gates.filter(gate => gate.points <= points).length;
  assert.equal(crossed.length, reached, `Cruza ${reached} balizas con ${points}`);
  assert.deepEqual(crossed, [...crossed].sort((a, b) => a - b));
  if (!bonus) assert.ok(crossed.at(-1) > duration - 60, `La baliza de ${points} se enciende al llegar`);
  else assert.ok(duration - crossed.at(-1) >= 900, 'Antes del impulso extra ya se ha llegado a la cumbre');
  marks.push(crossed);
}
assert.deepEqual(Array.from(gates, gate => gate.points), [10, 15, 30, 60, 85, 100], 'Una baliza por nivel');
assert.equal(new Set(gates.map(gate => gate.name)).size, 6);

// El cielo cambia antes: atardecer a 700 m, noche a 2.000 y espacio a 3.500.
assert.equal(zoneFor(0), 'Plataforma');
assert.equal(zoneFor(150), 'Cielo abierto');
assert.equal(zoneFor(699), 'Cielo abierto');
assert.equal(zoneFor(700), 'Atardecer');
assert.equal(zoneFor(1300), 'Crepúsculo');
assert.equal(zoneFor(2000), 'Noche');
assert.equal(zoneFor(3500), 'Espacio');
assert.equal(zoneFor(5200), 'Espacio profundo');
assert.equal(zoneFor(9000), 'Espacio profundo');

// Sin rayas de velocidad ni estelas en el dibujo.
assert.doesNotMatch(script('ascension-flight'), /streak|contrail|speedLine/i);

// Los cinco acompañantes se pintan en un lienzo de fuera con el mismo tamaño de píxel; uno que no existe, no.
const scales = new Set();
const canvas = () => ({ width: 48, height: 48, style: {}, getContext: () => ({ setTransform(a) { if (a > 1) scales.add(a); }, clearRect() {}, drawImage() {}, fillRect() {}, set fillStyle(v) {}, set imageSmoothingEnabled(v) {} }) });
const fakeDocument = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, key) => key === 'canvas' ? {} : () => ({ data: [] }), set: () => true }) }) };
const stage = { window: {}, document: fakeDocument };
runInNewContext(script('ascension-flight'), stage);
for (const id of ['5', '14', '30', '60', '100']) assert.equal(stage.window.AscensionFlight.companion(id, canvas()), true, `Acompañante de ${id} días`);
assert.equal(stage.window.AscensionFlight.companion('7', canvas()), false);
assert.equal(companion('5', null), false);
assert.equal(scales.size, 1, 'Mismo tamaño de píxel');

const document = { hidden: false };
let tones = [], noises = [];
window.Sound = { on: true, tone(...args) { tones.push(args); }, noise(...args) { noises.push(args); } };
runInNewContext(script('ascension-audio'), { window, document });
const audio = window.AscensionAudio;

const motifs = tiers.map(([points, bonus]) => {
  tones = [];
  audio.response(points, { bonus });
  assert.ok(tones.length > 0);
  assert.ok(tones.every(([, at, duration]) => at + duration <= .8 + Number.EPSILON));
  return JSON.stringify(tones);
});
assert.equal(new Set(motifs).size, 7, 'Todos los niveles se distinguen sin subir el volumen');

// El despegue suena igual para todas: no delata la puntuación.
noises = []; tones = [];
audio.launch();
const first = JSON.stringify([tones, noises]);
noises = []; tones = [];
audio.launch(100, true);
assert.equal(JSON.stringify([tones, noises]), first);
assert.ok(tones.length + noises.length > 0);

// Cada baliza suena más aguda que la anterior.
const pitches = Array.from(gates, (_, index) => { tones = []; audio.gate(index); assert.ok(tones.length > 0); return tones[0][0]; });
assert.deepEqual(pitches, [...pitches].sort((a, b) => a - b));
assert.equal(new Set(pitches).size, gates.length);

// El motor sube con el empuje y el impulso extra tiene su propia señal y su cuenta final.
tones = []; noises = [];
audio.thrust(.2); audio.thrust(.9); audio.thrust(.9, true);
assert.ok(tones.length + noises.length >= 3);
tones = []; noises = [];
audio.gold();
assert.ok(tones.length + noises.length > 0);
const beats = Array.from({ length: 8 }, (_, index) => { tones = []; audio.beat(index + 1, 8); return tones[0]; });
assert.ok(beats.every(Boolean) && beats[7][0] > beats[0][0] && beats[7][2] > beats[0][2], 'La cuenta sube y la última nota se queda');

tones = [];
audio.response(0, { reason: 'timeout' });
assert.equal(tones.length, 2);
assert.ok(tones[0][0] > tones[1][0], 'El fin de tiempo suena descendente');
for (const kind of ['birds', 'kite', 'heli', 'balloon', 'cloud', 'cirrus', 'plane', 'jet', 'weather', 'rocket', 'satellite', 'astronaut', 'asteroid', 'ufo']) {
  tones = []; noises = [];
  audio.element(kind);
  assert.ok(tones.length + noises.length > 0, `Suena el paso de ${kind}`);
  assert.ok([...tones.map(t => t[3]?.gain), ...noises.map(n => n[2]?.gain)].every(gain => gain <= .03), `${kind} suena por debajo de la respuesta`);
}
tones = [];
audio.milestone();
assert.equal(tones.length, 2, 'Los hitos tienen campanilla');

tones = [];
noises = [];
window.Sound.on = false;
audio.element('plane');
audio.milestone();
audio.play('start');
audio.launch();
audio.gate(3);
audio.thrust(1);
audio.gold();
audio.beat(8, 8);
window.Sound.on = true;
document.hidden = true;
audio.response(100, { bonus: true });
audio.gate(5);
assert.equal(tones.length, 0);
assert.equal(noises.length, 0);

console.log('Ascensión: duración por rareza, despegue común, balizas, zonas, acompañantes y señales de audio correctas');
