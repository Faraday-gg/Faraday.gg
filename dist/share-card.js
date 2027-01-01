// Tarjeta para stories (decisión 0032): una imagen vertical de 1080 × 1920 con el resultado del día, sin destripar ninguna cifra real.
// app.js solo llama a window.ShareCard.open(día, respuestas, número de edición); todo lo demás vive aquí.
// Las dos tarjetas llevan el avatar del jugador, y hay una segunda para el resultado de un duelo (decisión 0081):
// duel.js llama a window.ShareCard.openDuel(datos).
(() => {
  const t=window.I18n?.de('share-card')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const W = 1080, H = 1920;
  const TONES = {coral:'#ff6548', mostaza:'#ffb627', verde:'#2fd67b', cian:'#3fc5f0', violeta:'#b49bff', rosa:'#ff7aa8'};
  const INK = '#202630', PAPER = '#fffdf7', NIGHT = '#23395b', CREAM = '#fff8ec';
  const GOLD = ['#ffe58a', '#ffc93d', '#e9a400'];
  const FONT = "'DM Sans', Arial, sans-serif", DISPLAY = "'Space Grotesk', Arial, sans-serif", NUM = "'Geist', 'DM Sans', Arial, sans-serif";
  const CLOSE = 1.1; // «¡Casi casi!»: a menos de 1,1× de la cifra real.

  const score = (guess, answer) => Math.max(guess / answer, answer / guess);
  const times = f => f >= 1e12 ? t('>1 billón×') : new Intl.NumberFormat(window.I18n?.locale||'es-ES', {maximumFractionDigits: f < 10 ? 2 : f < 100 ? 1 : 0, useGrouping: 'always'}).format(f) + '×';
  const whole = n => new Intl.NumberFormat(window.I18n?.locale||'es-ES', {maximumFractionDigits: 6, useGrouping: 'always'}).format(n); // Tu cifra, tal como la escribiste.
  const longDate = id => new Intl.DateTimeFormat(window.I18n?.locale||'es-ES', {day: 'numeric', month: 'long', timeZone: 'Europe/Madrid'}).format(new Date(`${id}T12:00:00Z`));

  // Una marca por pregunta: 🎯 < 1,1× · 🟩 < 1,5× · 🟨 < 3× · 🟥 el resto.
  const markOf = f => f < CLOSE ? 'target' : f < 1.5 ? 'green' : f < 3 ? 'yellow' : 'red';
  const EMOJI = {target: '🎯', green: '🟩', yellow: '🟨', red: '🟥'};
  const MARK_LABEL = {target: t('diana'), green: t('verde'), yellow: t('amarillo'), red: t('rojo')};

  function summarize(day, guesses) {
    const scores = day.questions.map((q, i) => score(guesses[i], q.answer));
    const average = scores.reduce((a, b) => a + b, 0) / scores.length;
    const marks = scores.map(markOf);
    const golden = scores.some(s => s < CLOSE);
    // La pregunta destacada: la más cercana si alguna fue «¡Casi casi!»; si no, en la que más lejos se quedó.
    let pick = 0;
    scores.forEach((s, i) => { if (golden ? s < scores[pick] : s > scores[pick]) pick = i; });
    return {scores, average, marks, golden, pick};
  }

  // La app de iOS no pinta una dirección en la imagen: el enlace de verdad va en el texto.
  const SITE = window.FaradayApp ? t('Juega a Faraday →') : t('Juega en faraday.gg →');
  function shareText(day, sum, edition) {
    return [
      t`Faraday.gg · N.º\u00a0${edition} · ${day.name} ${longDate(day.id)}`,
      sum.marks.map(m => EMOJI[m]).join(''),
      t`Distancia media: ${times(sum.average)}`,
      sum.golden ? [t('¡Casi casi! Clavé una.'), t('¡Casi casi! Clavé dos.'), t('¡Casi casi! Clavé las tres.')][sum.marks.filter(m => m === 'target').length - 1] : t('¿Te acercas más que yo?'),
      playLink()
    ].join('\n');
  }

  // ---- Dibujo ----
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function wrap(ctx, text, maxWidth, maxLines) {
    const words = String(text).split(/\s+/), lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const cut = lines.slice(0, maxLines);
      let last = cut[maxLines - 1];
      while (ctx.measureText(last + '…').width > maxWidth && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
      cut[maxLines - 1] = last + '…';
      return cut;
    }
    return lines;
  }
  function fit(ctx, text, maxWidth, weight, size, family, min) {
    let s = size;
    do { ctx.font = `${weight} ${s}px ${family}`; s -= 4; } while (ctx.measureText(text).width > maxWidth && s >= min);
  }
  function drawMark(ctx, kind, x, y, size) {
    if (kind === 'target') {
      const c = size / 2;
      [[c, '#e5372b'], [c * .72, PAPER], [c * .46, '#e5372b'], [c * .2, PAPER]].forEach(([r, color]) => { ctx.beginPath(); ctx.arc(x + c, y + c, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); });
      ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x + c, y + c, c - 3, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    roundRect(ctx, x, y, size, size, 22);
    ctx.fillStyle = {green: '#2fb768', yellow: '#ffcc33', red: '#e5372b'}[kind]; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  }
  // Iconos de categorías.js (trazos de 24 × 24) dibujados en el lienzo, sin pasar por una imagen SVG.
  function drawIcon(ctx, key, x, y, size, tone) {
    const markup = window.CATEGORIES?.[key]?.icon; if (!markup) return;
    const r = size / 2;
    ctx.save();
    ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    const k = size * .6 / 24; ctx.translate(x - 12 * k, y - 12 * k); ctx.scale(k, k);
    ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const attr = (el, name) => { const at = el.indexOf(` ${name}="`); return at < 0 ? 0 : parseFloat(el.slice(at + name.length + 3)); };
    for (const el of markup.match(/<(path|circle|rect)[^>]*>/g) || []) {
      let path;
      if (el.startsWith('<path')) path = new Path2D(el.match(/d="([^"]+)"/)[1]);
      else if (el.startsWith('<circle')) { path = new Path2D(); path.arc(attr(el, 'cx'), attr(el, 'cy'), attr(el, 'r'), 0, Math.PI * 2); }
      else { path = new Path2D(); path.roundRect(attr(el, 'x'), attr(el, 'y'), attr(el, 'width'), attr(el, 'height'), attr(el, 'rx')); }
      ctx.stroke(path);
    }
    ctx.restore();
  }
  function loadImage(src) {
    return new Promise(resolve => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous'; // Sin cabecera CORS el lienzo quedaría «manchado» y no se podría exportar: entonces va sin foto.
      img.onload = () => resolve(img); img.onerror = () => resolve(null);
      setTimeout(() => resolve(null), 6000);
      img.src = src;
    });
  }
  function drawCover(ctx, img, x, y, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / scale, sh = h / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }

  const fonts = () => Promise.all(['400 40px DM Sans', '800 40px DM Sans', '700 40px Space Grotesk', '300 40px Geist', '400 40px Geist', '500 40px Geist']
    .map(f => document.fonts?.load(f).catch(() => null)));
  // El avatar del jugador tal como lo lleva (decisión 0081): una foto fija que hace avatar3d.js.
  // Si el 3D no ha cargado o falla, la tarjeta sale sin él.
  async function avatarShot(mode, width) {
    try { await window.Avatar3D?.load?.(Avatar3D.pending(Avatar.resolve(Progress.look()))); } catch { /* sale con las formas básicas */ }
    try { return window.Avatar3D?.shot && window.Avatar && window.Progress?.look ? Avatar3D.shot(Avatar.resolve(Progress.look()), mode, width) : null; } catch { return null; }
  }
  // Dibuja el avatar de pie: centrado en x, con los pies en «bottom» y una sombra en el suelo.
  function stand(ctx, shot, x, bottom, height) {
    const width = height * shot.width / shot.height;
    ctx.save(); ctx.fillStyle = '#20263026'; ctx.beginPath(); ctx.ellipse(x, bottom - height * .075, width * .3, height * .028, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.drawImage(shot, x - width / 2, bottom - height, width, height);
  }
  const playLink = () => window.Circuito ? t`Juega conmigo: ${Circuito.link(location.origin + location.pathname)}` : t('Juega en faraday.gg');

  // «Yo dije…», en la unidad en la que se respondió (unidades.js).
  function said(q, guess) {
    const {tu} = window.Unidades.resultado(q.id, q, guess);
    return {figure: whole(tu.cifra), unit: tu.unidad};
  }
  async function draw(day, guesses, edition, sum, withPhoto = true) {
    await fonts();
    // Con avatar, las marcas, la media y la llamada se van a la derecha y él queda de pie a la izquierda.
    const me = await avatarShot('full', 640), mid = me ? 700 : W / 2;
    const q = day.questions[sum.pick], mine = said(q, guesses[sum.pick]);
    const tone = TONES[window.CATEGORIES?.[q.category]?.tone] || TONES.coral;
    const photo = withPhoto ? await loadImage(q.image?.src) : null;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';

    // Fondo: el color de la categoría de la pregunta, o dorado si hubo un «¡Casi casi!».
    if (sum.golden) {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, GOLD[0]); g.addColorStop(.5, GOLD[1]); g.addColorStop(1, GOLD[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalAlpha = .18; ctx.fillStyle = PAPER;
      for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.moveTo(W / 2, 330); const a = i / 14 * Math.PI * 2; ctx.arc(W / 2, 330, 1700, a, a + .11); ctx.fill(); }
      ctx.restore();
    } else { ctx.fillStyle = tone; ctx.fillRect(0, 0, W, H); }

    // Cabecera: marca, número y fecha de la jornada.
    // Instagram tapa unos 200 px arriba y abajo con su interfaz: lo importante queda dentro.
    const HY = 210;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(110, HY, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sum.golden ? GOLD[1] : tone; ctx.font = `500 56px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('≈', 110, HY + 20);
    ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `700 54px ${DISPLAY}`; ctx.fillText('Faraday', 170, HY + 19);
    const fw = ctx.measureText('Faraday').width; ctx.fillStyle = PAPER; ctx.fillText('.', 170 + fw, HY + 19); ctx.fillStyle = INK; ctx.fillText('gg', 170 + fw + ctx.measureText('.').width, HY + 19);
    ctx.textAlign = 'right'; ctx.font = `800 30px ${FONT}`; ctx.fillText(t`RETO N.º\u00a0${edition}`, W - 70, HY - 6);
    ctx.font = `600 30px ${FONT}`; ctx.fillText(`${day.name} · ${longDate(day.id)}`.toUpperCase(), W - 70, HY + 34);
    ctx.textAlign = 'left';

    let y = 290;
    if (sum.golden) {
      ctx.fillStyle = INK; roundRect(ctx, 70, y, 360, 74, 37); ctx.fill();
      ctx.fillStyle = GOLD[0]; ctx.font = `800 36px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(t('¡CASI CASI!'), 250, y + 50); ctx.textAlign = 'left';
      y += 104;
    }

    // Tarjeta con la pregunta destacada.
    const cx = 70, cw = W - 140, pad = 56;
    const cardTop = y, cardBottom = 1330;
    ctx.save(); ctx.shadowColor = '#20263055'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
    ctx.fillStyle = PAPER; roundRect(ctx, cx, cardTop, cw, cardBottom - cardTop, 56); ctx.fill(); ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = INK; roundRect(ctx, cx, cardTop, cw, cardBottom - cardTop, 56); ctx.stroke();

    let ty = cardTop + pad;
    if (photo) {
      const ph = sum.golden ? 300 : 360;
      ctx.save(); roundRect(ctx, cx + 28, cardTop + 28, cw - 56, ph, 36); ctx.clip(); drawCover(ctx, photo, cx + 28, cardTop + 28, cw - 56, ph); ctx.restore();
      ty = cardTop + 28 + ph + 34;
      ctx.fillStyle = '#666a6d'; ctx.font = `500 22px ${FONT}`;
      const credit = t`Foto: ${q.image.credit} · ${q.image.license}`;
      ctx.fillText(wrap(ctx, credit, cw - 2 * pad, 1)[0], cx + pad, ty); ty += 56;
    }
    const kicker = window.CATEGORIES?.[q.category]?.label || t('Pregunta');
    ctx.fillStyle = INK; ctx.font = `800 26px ${FONT}`;
    ctx.fillText(t`PREGUNTA ${sum.pick + 1} · ${kicker.toUpperCase()}`, cx + pad, ty); ty += 26;
    // «Yo dije» y la cifra real tapada, abajo de la tarjeta; la pregunta, entera, en el espacio que queda encima.
    const BOX = 230, boxY = cardBottom - pad - BOX, half = (cw - 2 * pad - 24) / 2;
    // La pregunta se lee entera: la letra baja hasta que cabe (sin foto se prefiere no pasar de cuatro líneas).
    const avail = boxY - 36 - ty;
    let titleSize = photo ? 52 : 70, lines;
    for (; titleSize >= 34; titleSize -= 2) {
      ctx.font = `700 ${titleSize}px ${DISPLAY}`;
      lines = wrap(ctx, q.title, cw - 2 * pad, 99);
      if (lines.length * titleSize * 1.14 <= avail && (photo || lines.length <= 4 || titleSize <= 54)) break;
    }
    if (titleSize < 34) { titleSize = 34; ctx.font = `700 34px ${DISPLAY}`; lines = wrap(ctx, q.title, cw - 2 * pad, Math.max(1, Math.floor(avail / (34 * 1.14)))); }
    lines.forEach(line => { ty += titleSize * 1.14; ctx.fillText(line, cx + pad, ty); });

    // Sin foto, el icono de la categoría llena el hueco entre la pregunta y las cifras.
    const room = boxY - ty - 60;
    if (!photo && room > 120) drawIcon(ctx, q.category, W / 2, ty + 30 + room / 2, Math.min(room, 300), tone);
    ctx.fillStyle = '#f2ece0'; roundRect(ctx, cx + pad, boxY, half, BOX, 32); ctx.fill();
    ctx.fillStyle = '#4d5359'; ctx.font = `800 24px ${FONT}`; ctx.fillText(t('YO DIJE'), cx + pad + 32, boxY + 54);
    ctx.fillStyle = INK; fit(ctx, mine.figure, half - 64, 400, 84, NUM, 24); ctx.fillText(mine.figure, cx + pad + 32, boxY + 146);
    ctx.fillStyle = '#4d5359'; ctx.font = `600 28px ${FONT}`; ctx.fillText(wrap(ctx, mine.unit, half - 64, 1)[0], cx + pad + 32, boxY + 196);

    const rx = cx + pad + half + 24;
    ctx.save(); roundRect(ctx, rx, boxY, half, BOX, 32); ctx.clip();
    ctx.fillStyle = NIGHT; ctx.fillRect(rx, boxY, half, BOX);
    ctx.strokeStyle = '#ffffff14'; ctx.lineWidth = 18;
    for (let s = -BOX; s < half; s += 46) { ctx.beginPath(); ctx.moveTo(rx + s, boxY + BOX); ctx.lineTo(rx + s + BOX, boxY); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#fff8ecbb'; ctx.font = `800 24px ${FONT}`; ctx.fillText(t('LA REAL'), rx + 32, boxY + 54);
    ctx.fillStyle = '#ffdb70'; ctx.font = `400 84px ${NUM}`; ctx.fillText('? ? ?', rx + 32, boxY + 146);
    ctx.fillStyle = CREAM; fit(ctx, t('¿Cuántas son de verdad?'), half - 64, 700, 28, FONT, 18); ctx.fillText(t('¿Cuántas son de verdad?'), rx + 32, boxY + 196);

    // Marcas por pregunta y distancia media.
    const size = 112, gap = 32, rowW = sum.marks.length * size + (sum.marks.length - 1) * gap;
    if (me) stand(ctx, me, 210, 1800, 470);
    sum.marks.forEach((m, i) => drawMark(ctx, m, mid - rowW / 2 + i * (size + gap), 1376, size));
    ctx.textAlign = 'center'; ctx.fillStyle = INK;
    ctx.font = `800 28px ${FONT}`; ctx.fillText(t('DISTANCIA MEDIA'), mid, 1546);
    ctx.font = `300 112px ${NUM}`; ctx.fillText(times(sum.average), mid, 1650);

    // Llamada a jugar.
    ctx.font = `800 34px ${FONT}`;
    const cta = SITE, ctaW = ctx.measureText(cta).width + 80;
    ctx.fillStyle = INK; roundRect(ctx, mid - ctaW / 2, 1688, ctaW, 84, 42); ctx.fill();
    ctx.fillStyle = PAPER; ctx.fillText(cta, mid, 1742);
    ctx.textAlign = 'left';
    return canvas;
  }

  // ---- Tarjeta de duelo (decisión 0081) ----
  // info = {result: 'win' | 'draw' | 'loss', name, rival, won, lost (rondas), level, ranked, rank, rankColor, medal}.
  // De cada resultado, el titular y la frase con el rival.
  const RESULT = {win: [t('¡VICTORIA!'), rival => t`He ganado contra ${rival}`], draw: [t('EMPATE'), rival => t`He empatado contra ${rival}`], loss: [t('DERROTA'), rival => t`He perdido contra ${rival}`]};
  // El puesto, con su frase entera: en inglés cada número tiene su terminación.
  const PLACE = {2: [t('2.º PUESTO'), rival => t`He quedado 2.º contra ${rival}`], 3: [t('3.º PUESTO'), rival => t`He quedado 3.º contra ${rival}`]};
  // En un duelo de tres (info.place = puesto) no hay «derrota»: se dice en qué puesto se ha quedado.
  const resultOf = info => !info.place || info.result === 'win' ? RESULT[info.result] || RESULT.loss
    : [PLACE[info.place]?.[0] || t`${info.place}.º PUESTO`, info.result === 'draw' ? rival => t`He empatado en cabeza contra ${rival}` : PLACE[info.place]?.[1] || (rival => t`He quedado ${info.place}.º contra ${rival}`)];
  const rivalOf = info => info.rivals ? info.rivals.reduce((one, other) => t`${one} y ${other}`) : info.rival;
  const saidOf = info => resultOf(info)[1](rivalOf(info));
  // Un duelo que acaba porque alguien se va no se cuenta por rondas: podía ir perdiendo quien ha ganado.
  const howOf = info => info.abandoned ? t('por abandono') : t`${info.won}–${info.lost} en rondas`;
  function duelText(info) {
    return [
      info.rivals ? t('Faraday.gg · Duelo de tres') : info.ranked ? t('Faraday.gg · Duelo clasificatorio') : t('Faraday.gg · Duelo'),
      `${saidOf(info)} · ${howOf(info)}`,
      [info.rank, info.medal].filter(Boolean).join(' · '),
      info.result === 'win' ? t('¿Me ganas tú?') : t('¿Lo haces mejor?'),
      playLink()
    ].filter(Boolean).join('\n');
  }
  async function drawDuel(info) {
    await fonts();
    const win = info.result === 'win', accent = win ? GOLD[1] : info.result === 'draw' ? TONES.cian : TONES.coral;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d'); ctx.textBaseline = 'alphabetic';
    // Fondo: dorado con rayos si se ganó; si no, un color liso.
    if (win) {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, GOLD[0]); g.addColorStop(.5, GOLD[1]); g.addColorStop(1, GOLD[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalAlpha = .2; ctx.fillStyle = PAPER;
      for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.moveTo(W / 2, 930); const a = i / 14 * Math.PI * 2; ctx.arc(W / 2, 930, 1700, a, a + .11); ctx.fill(); }
      ctx.restore();
    } else { ctx.fillStyle = accent; ctx.fillRect(0, 0, W, H); }
    // Cabecera: la marca y el tipo de duelo. Lo importante queda a más de 200 px de los bordes (interfaz de Instagram).
    const HY = 210;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(110, HY, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accent; ctx.font = `500 56px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('≈', 110, HY + 20);
    ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `700 54px ${DISPLAY}`; ctx.fillText('Faraday', 170, HY + 19);
    const fw = ctx.measureText('Faraday').width; ctx.fillStyle = PAPER; ctx.fillText('.', 170 + fw, HY + 19); ctx.fillStyle = INK; ctx.fillText('gg', 170 + fw + ctx.measureText('.').width, HY + 19);
    ctx.textAlign = 'right'; ctx.font = `800 30px ${FONT}`; ctx.fillText(info.rivals ? t('DUELO DE TRES') : info.ranked ? t('CLASIFICATORIA') : t('DUELO 1 VS 1'), W - 70, HY + 14);
    // Resultado y rival.
    ctx.textAlign = 'center'; ctx.fillStyle = INK;
    fit(ctx, resultOf(info)[0], W - 160, 700, 156, DISPLAY, 80); ctx.fillText(resultOf(info)[0], W / 2, 420);
    // En un duelo de tres, un rival en cada línea: así caben los dos apodos enteros.
    (info.rivals ? [t`contra ${info.rivals[0]}`, t`y ${info.rivals[1]}`] : [t`contra ${info.rival}`]).forEach((line, i, all) => {
      fit(ctx, line, W - 200, 600, all.length > 1 ? 42 : 46, FONT, 30); ctx.fillText(wrap(ctx, line, W - 200, 1)[0], W / 2, (all.length > 1 ? 484 : 492) + i * 48);
    });
    // Foco claro y, encima, el avatar de cuerpo entero.
    ctx.save(); ctx.shadowColor = '#20263055'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(W / 2, 930, 380, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(W / 2, 930, 380, 0, Math.PI * 2); ctx.stroke();
    const me = await avatarShot('full', 640);
    if (me) stand(ctx, me, W / 2, 1378, 880);
    else { ctx.fillStyle = INK; ctx.font = `500 360px ${FONT}`; ctx.fillText('≈', W / 2, 1050); }
    // Placa con el nombre.
    fit(ctx, info.name, W - 300, 700, 58, DISPLAY, 34);
    const plate = Math.max(320, ctx.measureText(info.name).width + 110);
    ctx.fillStyle = INK; roundRect(ctx, (W - plate) / 2, 1336, plate, 92, 46); ctx.fill();
    ctx.fillStyle = PAPER; ctx.fillText(info.name, W / 2, 1401);
    // Lo que se presume: nivel, rango y medalla destacada.
    const chips = [[t`Nivel ${info.level}`, PAPER, INK], info.rank && [info.rank, info.rankColor || NIGHT, '#ffffff'], info.medal && [info.medal, PAPER, INK]].filter(Boolean);
    let chipSize = 30, widths;
    for (; chipSize >= 20; chipSize -= 2) { ctx.font = `800 ${chipSize}px ${FONT}`; widths = chips.map(([label]) => ctx.measureText(label).width + chipSize * 1.8); if (widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 16 <= W - 120) break; }
    let cx = (W - widths.reduce((a, b) => a + b, 0) - (chips.length - 1) * 16) / 2;
    chips.forEach(([label, fill, color], i) => {
      ctx.fillStyle = fill; roundRect(ctx, cx, 1452, widths[i], 64, 32); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; roundRect(ctx, cx, 1452, widths[i], 64, 32); ctx.stroke();
      ctx.fillStyle = color; ctx.fillText(label, cx + widths[i] / 2, 1484 + chipSize * .36); cx += widths[i] + 16;
    });
    // Rondas ganadas y perdidas, y la llamada a jugar.
    ctx.fillStyle = INK;
    if (info.abandoned) { ctx.font = `700 64px ${DISPLAY}`; ctx.fillText(t('Por abandono'), W / 2, 1626); }
    else {
      ctx.font = `800 28px ${FONT}`; ctx.fillText(t('RONDAS'), W / 2, 1566);
      ctx.font = `300 100px ${NUM}`; ctx.fillText(`${info.won}–${info.lost}`, W / 2, 1658);
    }
    ctx.font = `800 34px ${FONT}`;
    const cta = win ? (window.FaradayApp ? t('¿Me ganas en Faraday? →') : t('¿Me ganas? faraday.gg →')) : SITE, ctaW = ctx.measureText(cta).width + 80;
    ctx.fillStyle = INK; roundRect(ctx, (W - ctaW) / 2, 1688, ctaW, 84, 42); ctx.fill();
    ctx.fillStyle = PAPER; ctx.fillText(cta, W / 2, 1742);
    ctx.textAlign = 'left';
    return canvas;
  }
  const toBlob = canvas => new Promise((resolve, reject) => { try { canvas.toBlob(b => b ? resolve(b) : reject(Error('toBlob')), 'image/png'); } catch (e) { reject(e); } });
  async function render(day, guesses, edition, sum) {
    try { return await toBlob(await draw(day, guesses, edition, sum, true)); }
    catch { return toBlob(await draw(day, guesses, edition, sum, false)); } // Lienzo manchado por la foto: se repite sin ella.
  }

  // ---- Vista previa ----
  let dialog, state = null;
  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'share-dialog'; dialog.setAttribute('aria-labelledby', 'share-title');
    dialog.innerHTML = `<button type="button" class="share-close" aria-label="${t('Cerrar')}" data-share-close><i class="icon-x" aria-hidden="true"></i></button>
<h2 id="share-title">${t('Tu tarjeta del día')}</h2>
<p class="share-hint" id="share-hint">${t('Súbela a tus stories: la cifra real va tapada para que nadie se la salte.')}</p>
<div class="share-preview" aria-busy="true"><img id="share-image" alt="" hidden><p class="share-loading" role="status">${t('Preparando la imagen…')}</p></div>
<pre class="share-text" id="share-text" aria-label="${t('Texto que se comparte')}"></pre>
<div class="share-actions"><button type="button" class="share-primary" id="share-go">${t('Compartir')}</button><button type="button" class="share-secondary" id="share-download">${t('Descargar')}</button></div>
<p class="share-status" id="share-status" role="status" aria-live="polite"></p>`;
    document.body.append(dialog);
    dialog.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); }); // Que Escape cierre solo la vista previa, no el juego.
    dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-share-close]')) dialog.close(); });
    dialog.addEventListener('close', () => { const back = state?.back; if (state?.url) URL.revokeObjectURL(state.url); state = null; (back?.isConnected ? back : document.getElementById('share-result'))?.focus(); });
    dialog.querySelector('#share-go').addEventListener('click', share);
    dialog.querySelector('#share-download').addEventListener('click', download);
    return dialog;
  }
  // Con la ventana abierta, el mensaje sale dentro, bajo sus botones; si ya se ha cerrado, en el aviso general.
  const toast = msg => { const status = dialog?.querySelector('#share-status'); if (status && dialog.open) status.textContent = msg; else window.showToast?.(msg); };
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
  }
  function download() {
    if (!state?.blob) return;
    const a = document.createElement('a'); a.href = state.url; a.download = state.fileName; document.body.append(a); a.click(); a.remove();
    toast(t('Imagen descargada. Súbela a tus stories.'));
  }
  async function share() {
    if (!state) return;
    const {blob, text, fileName} = state;
    const file = blob ? new File([blob], fileName, {type: 'image/png'}) : null;
    try {
      if (file && navigator.canShare?.({files: [file]})) { await navigator.share({files: [file], text, title: state.title || t('Mi resultado en Faraday.gg')}); return; }
      const copied = await copyText(text);
      if (blob) { download(); toast(copied ? t('Texto copiado e imagen descargada.') : t('Imagen descargada.')); }
      else toast(copied ? t('Resultado copiado al portapapeles.') : t('No se pudo compartir ahora mismo.'));
    } catch (e) { if (e?.name !== 'AbortError') toast(t('No se pudo compartir ahora mismo.')); }
  }

  // La ventana se abre por arriba: sin preventScroll, el foco en «Compartir» la arrastra hasta el botón en móviles bajos.
  function reveal(d) {
    if (!d.open) d.showModal();
    d.querySelector('#share-go').focus({preventScroll: true});
    d.scrollTop = 0;
  }

  async function open(day, guesses, edition) {
    const sum = summarize(day, guesses), text = shareText(day, sum, edition), d = ensureDialog();
    const img = d.querySelector('#share-image'), loading = d.querySelector('.share-loading'), preview = d.querySelector('.share-preview');
    d.classList.toggle('is-golden', sum.golden);
    d.querySelector('#share-title').textContent = t('Tu tarjeta del día');
    d.querySelector('#share-hint').textContent = t('Súbela a tus stories: la cifra real va tapada para que nadie se la salte.');
    d.querySelector('#share-text').textContent = text; d.querySelector('#share-status').textContent = '';
    img.hidden = true; loading.hidden = false; loading.textContent = t('Preparando la imagen…'); preview.setAttribute('aria-busy', 'true');
    const token = state = {text, fileName: `faraday-${day.id}.png`, blob: null, url: null};
    reveal(d);
    try {
      const blob = await render(day, guesses, edition, sum);
      if (state !== token) return;
      token.blob = blob; token.url = URL.createObjectURL(blob);
      const q = day.questions[sum.pick], mine = said(q, guesses[sum.pick]);
      const dice = t`Tarjeta de Faraday.gg, reto N.º\u00a0${edition}. Pregunta destacada: ${q.title} Yo dije ${mine.figure} ${mine.unit}; la cifra real va tapada. Marcas: ${sum.marks.map(m => MARK_LABEL[m]).join(', ')}. Distancia media ${times(sum.average)}.`;
      img.alt = sum.golden ? `${dice} ${t('Variante dorada: ¡Casi casi!')}` : dice;
      img.src = token.url; img.hidden = false; loading.hidden = true;
    } catch {
      if (state !== token) return;
      loading.textContent = t('No se pudo preparar la imagen. Puedes compartir el texto.');
      d.querySelector('#share-download').disabled = true;
    } finally { preview.setAttribute('aria-busy', 'false'); }
    d.querySelector('#share-download').disabled = !token.blob;
  }

  // Vista previa de la tarjeta de un duelo. back = el botón al que vuelve el foco al cerrar.
  async function openDuel(info, back = null) {
    const text = duelText(info), d = ensureDialog();
    const img = d.querySelector('#share-image'), loading = d.querySelector('.share-loading'), preview = d.querySelector('.share-preview');
    d.classList.toggle('is-golden', info.result === 'win');
    d.querySelector('#share-title').textContent = t('Tu tarjeta del duelo');
    d.querySelector('#share-hint').textContent = t('Súbela a tus stories y reta a quien la vea.');
    d.querySelector('#share-text').textContent = text; d.querySelector('#share-status').textContent = '';
    img.hidden = true; loading.hidden = false; loading.textContent = t('Preparando la imagen…'); preview.setAttribute('aria-busy', 'true');
    const token = state = {text, fileName: `faraday-duelo-${new Date().toISOString().slice(0, 10)}.png`, blob: null, url: null, back, title: t('Mi duelo en Faraday.gg')};
    reveal(d);
    try {
      const blob = await toBlob(await drawDuel(info));
      if (state !== token) return;
      token.blob = blob; token.url = URL.createObjectURL(blob);
      const kind = info.ranked ? t('Tarjeta de Faraday.gg de un duelo clasificatorio.') : t('Tarjeta de Faraday.gg de un duelo.'), how = info.abandoned ? t('por abandono') : t`${info.won} a ${info.lost} en rondas`;
      const shown = [t`Sale el avatar de ${info.name}, nivel ${info.level}`, info.rank, info.medal && t`medalla ${info.medal}`].filter(Boolean).join(', ');
      img.alt = `${kind} ${saidOf(info)}, ${how}. ${shown}.`;
      img.src = token.url; img.hidden = false; loading.hidden = true;
    } catch {
      if (state !== token) return;
      loading.textContent = t('No se pudo preparar la imagen. Puedes compartir el texto.');
    } finally { preview.setAttribute('aria-busy', 'false'); }
    d.querySelector('#share-download').disabled = !token.blob;
  }

  window.ShareCard = {open, openDuel, summarize, shareText, duelText, markOf, draw, drawDuel};
})();
