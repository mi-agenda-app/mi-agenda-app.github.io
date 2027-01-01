/* Tahará — motor de cálculo (calendario hebreo, hefsek, shivá nekiím, onot perishá).
   Todas las fechas se manejan como 'YYYY-MM-DD' (fecha gregoriana local).
   "Día hebreo" (hd) = la fecha gregoriana cuyo DÍA (de amanecer a shekiá) corresponde a esa fecha hebrea.
   Una oná de NOCHE de un día hebreo hd cae en la noche gregoriana anterior (hd-1, desde la shekiá). */
(function (G) {
  'use strict';

  // ---------- Fechas ----------
  const pad = n => String(n).padStart(2, '0');
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
  function add(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function diff(a, b) { return Math.round((parse(a) - parse(b)) / 864e5); } // a - b en días
  function today() { return G.__TL_TODAY || iso(new Date()); }

  // ---------- Calendario hebreo ----------
  const MONTHS = {
    'Tishri': 'Tishrei', 'Heshvan': 'Jeshván', 'Kislev': 'Kislev', 'Tevet': 'Tevet',
    'Shevat': 'Shvat', 'Adar': 'Adar', 'Adar I': 'Adar I', 'Adar II': 'Adar II',
    'Nisan': 'Nisán', 'Iyar': 'Iyar', 'Sivan': 'Siván', 'Tamuz': 'Tamuz', 'Av': 'Av', 'Elul': 'Elul'
  };
  const MONTHS_HE = {
    'Tishri': 'תשרי', 'Heshvan': 'חשון', 'Kislev': 'כסלו', 'Tevet': 'טבת', 'Shevat': 'שבט',
    'Adar': 'אדר', 'Adar I': 'אדר א׳', 'Adar II': 'אדר ב׳', 'Nisan': 'ניסן', 'Iyar': 'אייר',
    'Sivan': 'סיון', 'Tamuz': 'תמוז', 'Av': 'אב', 'Elul': 'אלול'
  };
  let fmt;
  const cache = new Map();
  function heb(s) {
    if (cache.has(s)) return cache.get(s);
    if (!fmt) fmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' });
    const p = fmt.formatToParts(parse(s));
    const get = t => (p.find(x => x.type === t) || {}).value;
    const key = get('month');
    const r = { day: +get('day'), key, month: MONTHS[key] || key, monthHe: MONTHS_HE[key] || key, year: +get('year') };
    cache.set(s, r);
    return r;
  }
  function gematria(n) {
    if (n === 15) return 'ט״ו';
    if (n === 16) return 'ט״ז';
    const tens = ['', 'י', 'כ', 'ל'], ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
    const t = tens[Math.floor(n / 10)] + ones[n % 10];
    return t.length > 1 ? t.slice(0, -1) + '״' + t.slice(-1) : t + '׳';
  }
  function hebLabel(s) { const h = heb(s); return h.day + ' de ' + h.month + ' ' + h.year; }

  // ---------- Shekiá (puesta del sol, algoritmo tipo SunCalc) ----------
  function sunset(s, lat, lng, rise) {
    const rad = Math.PI / 180, J0 = 0.0009, e = rad * 23.4397;
    const d = parse(s).valueOf() / 864e5 - 0.5 + 2440588 - 2451545;
    const lw = rad * -lng, phi = rad * lat;
    const n = Math.round(d - J0 - lw / (2 * Math.PI));
    const ds = J0 + lw / (2 * Math.PI) + n;
    const M = rad * (357.5291 + 0.98560028 * ds);
    const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const L = M + C + rad * 102.9372 + Math.PI;
    const dec = Math.asin(Math.sin(e) * Math.sin(L));
    const h = -0.833 * rad;
    const w = Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
    if (isNaN(w)) return null;
    const corr = 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
    const Jset = 2451545 + J0 + (w + lw) / (2 * Math.PI) + n + corr;
    const Jnoon = 2451545 + J0 + lw / (2 * Math.PI) + n + corr;
    const toDate = J => new Date((J + 0.5 - 2440588) * 864e5);
    return rise ? toDate(Jnoon - (Jset - Jnoon)) : toDate(Jset);
  }
  // Amanecer (salida del sol)
  const sunrise = (s, lat, lng) => sunset(s, lat, lng, true);

  // ---------- Ajustes por defecto (a definir con el rav) ----------
  const DEFAULTS = {
    minDays: 5,          // días mínimos hasta el hefsek (contando el día del inicio)
    morning: '07:00',    // alarma de bedika de la mañana
    beforeShkia: 15,     // minutos antes de la shekiá para la bedika de la tarde
    msgMorning: 'Recordatorio',  // texto de la alarma de la mañana (lo elige cada mujer)
    msgEvening: 'Recordatorio',  // texto de la alarma de la tarde
    showDay: false,      // agregar el número de día (1/7) al texto
    msgOna: 'Recordatorio',  // texto del recordatorio de oná
    onaSame: true, onaSameTime: '08:00',   // avisar el mismo día de la oná
    onaPrev: false, onaPrevTime: '21:00',  // avisar el día anterior
    pushBedika: true, pushOna: true,       // qué avisar por notificación
    calMode: 'greg',     // calendario principal: 'greg' (gregoriano) o 'heb' (hebreo)
    day31: false,        // agregar el día 31 a la oná benonit
    orZarua: false,      // cuidar también la oná anterior (or zarúa)
    lat: -34.6037, lng: -58.3816, city: 'Buenos Aires'
  };

  // Día hebreo del inicio: si empezó de noche (después de la shekiá) ya es el día hebreo siguiente.
  // Si fue antes del amanecer (madrugada), la noche ya es de ese mismo día hebreo.
  const startHd = c => c.onah === 'night' ? (c.preDawn ? c.onset : add(c.onset, 1)) : c.onset;

  // ---------- Onot perishá ----------
  function sameHebDayNextMonth(hd) {
    const h = heb(hd);
    for (let i = 25; i <= 32; i++) {
      const s = add(hd, i), x = heb(s);
      if (x.key !== h.key && x.day === h.day) return { hd: s };
    }
    return { hd: null, missing: true }; // el mes siguiente no tiene ese día (p. ej. 30)
  }
  const prevOnah = o => o.onah === 'day' ? { hd: o.hd, onah: 'night' } : { hd: add(o.hd, -1), onah: 'day' };

  // cycles ordenados por fecha ascendente
  // ---------- Veset kavúa ----------
  // Detecta un patrón de 3 veces seguidas: mismo día del mes hebreo (veset hajódesh)
  // o mismo intervalo (veset haflagá, hacen falta 4 períodos). Siempre en la misma oná.
  function detectKavua(cycles) {
    const n = cycles.length;
    if (n < 3) return null;
    const hds = cycles.map(startHd);
    const L = cycles.slice(-3), H = hds.slice(-3), d0 = heb(H[0]).day;
    const sameOnah = arr => arr.every(c => c.onah === arr[0].onah);
    const g1 = diff(H[1], H[0]), g2 = diff(H[2], H[1]);
    if (H.every(h => heb(h).day === d0) && sameOnah(L) && g1 >= 25 && g1 <= 35 && g2 >= 25 && g2 <= 35)
      return { type: 'jodesh', value: d0, onah: L[0].onah, basis: H };
    if (n >= 4) {
      const H4 = hds.slice(-4), a = diff(H4[1], H4[0]), b = diff(H4[2], H4[1]), c = diff(H4[3], H4[2]);
      if (a === b && b === c && a >= 14 && sameOnah(L)) return { type: 'haflaga', value: a, onah: L[0].onah, basis: H4 };
    }
    return null;
  }
  const kavuaSig = k => k ? k.type + ':' + k.value + ':' + k.onah : '';
  function kavuaOna(cycles, K) {
    const c = cycles[cycles.length - 1], hd = startHd(c);
    let khd = null, note;
    if (K.type === 'jodesh') {
      for (let i = 1; i <= 35; i++) { const d = add(hd, i); const h = heb(d); if (h.day === K.value && (h.key !== heb(hd).key || heb(hd).day < K.value)) { khd = d; break; } }
      // si esa fecha ya pasó sin que venga, la oná del kavúa pasa al mes siguiente
      const ref = diff(hd, today()) > 0 ? hd : today();
      for (let g = 0; khd && diff(khd, ref) < 0 && g < 24; g++) {
        let nx = null;
        for (let i = 1; i <= 35; i++) { const d = add(khd, i), h = heb(d); if (h.day === K.value && h.key !== heb(khd).key) { nx = d; break; } }
        if (!nx) break; khd = nx;
      }
      if (!khd) note = 'El mes siguiente no tiene día ' + K.value + '. Consultá con el rav.';
    } else khd = add(hd, K.value);
    const prev = cycles[cycles.length - 2];
    const matches = c.onah === K.onah && (K.type === 'jodesh' ? heb(hd).day === K.value : !!prev && diff(hd, startHd(prev)) === K.value);
    return { o: { kind: 'kavua', kavua: true, label: K.type === 'jodesh' ? 'Veset hajódesh kavúa' : 'Veset haflagá kavúa (' + (K.value + 1) + ' días)', hd: khd, onah: K.onah, note }, matches };
  }

  // Cuántas veces seguidas no vino en la oná del veset kavúa (desde que se estableció). A las 3, se anula.
  function kavuaMisses(cycles, K, t) {
    t = t || today();
    // si ya anotó un período más adelante, esas fechas esperadas también pasaron
    cycles.forEach(c => { const h = startHd(c); if (diff(h, t) > 0) t = h; });
    const last = K.basis[K.basis.length - 1];
    let m = 0;
    if (K.type === 'jodesh') {
      const seen = new Set(cycles.filter(c => c.onah === K.onah).map(startHd));
      let cur = last;
      for (let guard = 0; guard < 60; guard++) {
        let E = null;
        for (let i = 1; i <= 35; i++) { const d = add(cur, i), h = heb(d); if (h.day === K.value && h.key !== heb(cur).key) { E = d; break; } }
        if (!E) { cur = add(cur, 29); continue; }
        if (seen.has(E)) m = 0;              // vino en su fecha: vuelve a cero
        else if (diff(E, t) >= 0) break;     // todavía no pasó
        else m++;
        cur = E;
      }
    } else {
      const after = cycles.filter(c => diff(startHd(c), last) > 0);
      let prev = last;
      after.forEach(c => { const h = startHd(c); if (diff(h, prev) === K.value && c.onah === K.onah) m = 0; else m++; prev = h; });
      if (diff(add(prev, K.value), t) < 0) m++; // pasó la fecha esperada y no vino
    }
    return m;
  }

  function onot(cycles, st) {
    st = Object.assign({}, DEFAULTS, st);
    if (!cycles.length) return [];
    const c = cycles[cycles.length - 1], hd = startHd(c);
    let out = [];
    out.push({ kind: 'beinonit', label: 'Oná benonit (día 30)', hd: add(hd, 29), onah: c.onah });
    if (st.day31) out.push({ kind: 'beinonit31', label: 'Día 31', hd: add(hd, 30), onah: c.onah });
    const ch = sameHebDayNextMonth(hd);
    if (ch.hd) out.push({ kind: 'jodesh', label: 'Veset hajódesh', hd: ch.hd, onah: c.onah });
    else out.push({ kind: 'jodesh', label: 'Veset hajódesh', hd: null, onah: c.onah, note: 'El mes siguiente no tiene día ' + heb(hd).day + '. Consultá con el rav.' });
    if (cycles.length > 1) {
      const p = cycles[cycles.length - 2], gap = diff(hd, startHd(p));
      out.push({ kind: 'haflaga', label: 'Veset haflagá (' + (gap + 1) + ' días)', hd: add(hd, gap), onah: c.onah, interval: gap + 1 });
    } else {
      out.push({ kind: 'haflaga', label: 'Veset haflagá', hd: null, note: 'Se calcula cuando cargues el segundo período.' });
    }
    // Con veset kavúa: si el último período vino según el patrón, sólo se cuida la oná del kavúa.
    // Si vino en otro día, el kavúa sigue y se suman las onot de ese período.
    if (st.kavua && st.kavua.on && kavuaMisses(cycles, st.kavua) < 3) {
      const k = kavuaOna(cycles, st.kavua);
      k.o.misses = kavuaMisses(cycles, st.kavua);
      out = k.matches ? [k.o] : [k.o].concat(out.filter(o => !(o.hd && o.hd === k.o.hd && o.onah === k.o.onah)));
    }
    if (st.orZarua) {
      out.filter(o => o.hd && o.kind !== 'beinonit31').forEach(o => {
        const z = prevOnah(o);
        out.push({ kind: 'zarua', label: 'Or zarúa · ' + o.label, hd: z.hd, onah: z.onah });
      });
    }
    // Rango gregoriano real de cada oná
    out.forEach(o => {
      if (!o.hd) return;
      o.gDate = o.onah === 'night' ? add(o.hd, -1) : o.hd; // fecha en que empieza (noche = desde la shekiá del día anterior)
    });
    return out.sort((a, b) => (a.hd || '9') < (b.hd || '9') ? -1 : 1);
  }

  // ---------- Estado de un ciclo ----------
  function cycleInfo(c, st) {
    st = Object.assign({}, DEFAULTS, st);
    const hd = startHd(c);
    const info = { hd, earliestHefsek: add(hd, st.minDays - 1) };
    if (c.hefsek) {
      info.clean = Array.from({ length: 7 }, (_, i) => add(c.hefsek, i + 1));
      info.mikve = c.mikve || add(c.hefsek, 7); // noche al terminar el 7º día
    }
    return info;
  }

  function status(cycles, st, t) {
    t = t || today();
    if (!cycles.length) return { phase: 'empty' };
    const c = cycles[cycles.length - 1], ci = cycleInfo(c, st);
    if (!c.hefsek) {
      const n = diff(t, ci.hd) + 1;
      return { phase: 'nida', day: Math.max(n, 1), cycle: c, info: ci, canHefsek: diff(t, ci.earliestHefsek) >= 0 };
    }
    if (!c.mikveDone) {
      const k = diff(t, c.hefsek);
      if (k <= 0) return { phase: 'hefsek', cycle: c, info: ci };
      if (k < 7) return { phase: 'shiva', day: k, cycle: c, info: ci };
      if (k === 7) return { phase: 'shiva', day: 7, tonight: true, cycle: c, info: ci };
      return { phase: 'mikvePending', cycle: c, info: ci };
    }
    return { phase: 'tehora', cycle: c, info: ci };
  }

  // Marcas por día para el calendario: { 'YYYY-MM-DD': {nida, clean:n, mikve, onot:[...]} }
  function marks(cycles, st, t) {
    t = t || today();
    const m = {}, at = s => (m[s] = m[s] || { onot: [] });
    cycles.forEach((c, idx) => {
      const ci = cycleInfo(c, st), last = idx === cycles.length - 1;
      // Sin hefsek marcado: la nidá se muestra como mucho hasta el día 16 (muchas no marcan el hefsek ni la mikve)
      let end = c.hefsek || (last ? (diff(t, ci.earliestHefsek) > 0 ? t : ci.earliestHefsek) : add(ci.hd, 6));
      if (!c.hefsek && diff(end, add(ci.hd, 15)) > 0) end = add(ci.hd, 15);
      for (let s = c.onset; diff(end, s) >= 0; s = add(s, 1)) {
        at(s).nida = true;
        if (!c.hefsek && diff(s, t) > 0) at(s).projected = true;
      }
      if (c.onah === 'night') at(c.onset).startNight = true;
      at(c.onset).startCycle = c;
      at(c.onset).start = true;
      if (c.hefsek) {
        at(c.hefsek).hefsek = true;
        ci.clean.forEach((s, i) => { at(s).clean = i + 1; at(s).cycleId = c.id; });
        at(ci.mikve).mikve = true;
      } else if (last) {
        at(ci.earliestHefsek).hefsekFrom = true;
      }
    });
    onot(cycles, st).forEach(o => { if (o.gDate) at(o.gDate).onot.push(o); });
    return m;
  }

  G.TL = { iso, parse, add, diff, today, heb, hebLabel, gematria, sunset, sunrise, DEFAULTS, startHd, onot, detectKavua, kavuaSig, kavuaMisses, cycleInfo, status, marks };
})(typeof window !== 'undefined' ? window : globalThis);
