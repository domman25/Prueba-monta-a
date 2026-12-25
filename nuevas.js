// Hora límite, el mejor día de la semana y «Sorpréndeme»
(() => {
  const el = id => document.getElementById(id);
  const crear = (etiqueta, texto, clase) => {
    const x = document.createElement(etiqueta);
    if (texto) x.textContent = texto;
    if (clase) x.className = clase;
    return x;
  };
  const boton = (texto, accion, clase = 'suave') => {
    const b = crear('button', texto, clase);
    b.type = 'button';
    b.onclick = accion;
    return b;
  };
  const sumarDias = (fecha, n) => {
    const d = new Date(fecha + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const minutos = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const reloj = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
  const largo = c => c.reduce((s, p, i) => i ? s + metrosEntre(c[i - 1], p) : 0, 0);

  // Horas de marcha con descansos, igual que en la ficha de la ruta
  function horasDe(metros, sube) {
    const andando = (metros / 4500 + sube / 600) * ritmo();
    return andando + Math.floor(andando) * 10 / 60;
  }

  // ---------- Anochecer (se calcula en el móvil, sin internet) ----------
  function anochecer(fecha, lat, lon) {
    const rad = Math.PI / 180;
    const d = Date.parse(fecha + 'T12:00:00Z');
    const n = d / 86400000 - 10957.5 - lon / 360;
    const M = (357.5291 + 0.98560028 * n) * rad;
    const L = M + (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 282.9372) * rad;
    const decl = Math.asin(Math.sin(L) * Math.sin(23.4397 * rad));
    const H = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) /
      (Math.cos(lat * rad) * Math.cos(decl))) / rad;
    const mediodia = 2451545 + n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
    const ms = (mediodia + H / 360 - 2440587.5) * 86400000;
    return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit',
      timeZone: lon < -13 ? 'Atlantic/Canary' : 'Europe/Madrid' }).format(ms);
  }

  // ---------- Hora límite ----------
  function horaLimite(rutas, invierno, caja, travesia) {
    const fecha = valor('fecha'), salida = minutos(valor('hora') || '09:00');
    if (!fecha) { caja.textContent = 'Pon una fecha para calcularla.'; return; }
    const nieve = Boolean(invierno?.nieve);
    const margen = nieve ? 90 : 45;
    caja.textContent = '';
    rutas.forEach((r, i) => {
      const c = r.geometry.coordinates;
      const dia = travesia ? sumarDias(fecha, i) : fecha;
      const ocaso = anochecer(dia, c[0][1], c[0][0]);
      const tope = minutos(ocaso) - margen;
      const total = horasDe(r.distance, desniveles(c).sube) * 60 * (nieve ? 1.3 : 1);
      const vuelta = tope - total;
      const media = salida + (tope - salida) / 2;
      const nombre = travesia ? `Día ${i + 1}` : r.repetido !== undefined ? 'Circular'
        : rutas.length > 1 ? `Ruta ${i + 1}` : 'Tu ruta';
      const b = crear('div', '', 'lote');
      b.append(crear('strong', `${nombre}: anochece a las ${ocaso}`));
      if (salida > vuelta) {
        b.append(crear('p', vuelta >= 360 ? `⚠️ No te da tiempo saliendo a las ${reloj(salida)}. Sal antes de las ${reloj(vuelta)} o acorta.`
          : '⚠️ No cabe en las horas de luz. Acorta o repártela en dos días.'));
      } else {
        b.append(crear('p', `Puedes salir como tarde a las ${reloj(vuelta)}.`));
      }
      if (media > salida) b.append(crear('p', `Si a las ${reloj(media)} no has llegado a la mitad (km ${(r.distance / 2000).toFixed(1)}), date la vuelta.`));
      caja.append(b);
    });
    caja.append(crear('p', `Cuenta con terminar ${margen} minutos antes de anochecer${nieve ? ' y con ir más despacio por la nieve' : ''}.`));
  }

  // ---------- El mejor día ----------
  async function mejorDia(rutas, caja) {
    const c = rutas.flatMap(r => r.geometry.coordinates);
    const alto = c.reduce((a, b) => (b[2] ?? 0) > (a[2] ?? 0) ? b : a);
    const dias = Number(valor('dias')) || 1;
    let d;
    try {
      d = (await pedir('https://api.open-meteo.com/v1/forecast?' +
        `latitude=${alto[1]}&longitude=${alto[0]}&elevation=${Math.round(alto[2] ?? 0)}&timezone=auto&forecast_days=12` +
        '&daily=weather_code,temperature_2m_min,precipitation_sum,precipitation_probability_max,snowfall_sum,wind_gusts_10m_max')).daily;
    } catch {
      caja.textContent = 'No he podido comparar los días ahora.';
      return;
    }
    const ahora = new Date();
    const notas = d.time.map((_, i) => {
      if (d.temperature_2m_min[i] === null) return null;
      return Math.max(0, Math.round(100 - (d.precipitation_probability_max[i] || 0) * 0.4 -
        (d.precipitation_sum[i] || 0) * 4 - (d.snowfall_sum[i] || 0) * 8 -
        Math.max(0, (d.wind_gusts_10m_max[i] || 0) - 30) - Math.max(0, -d.temperature_2m_min[i]) * 2 -
        (d.weather_code[i] >= 95 ? 40 : 0)));
    });
    // Hoy solo cuenta si aún es temprano. En varios días manda el peor
    const primero = ahora.getHours() < 9 ? 0 : 1;
    const lista = [];
    for (let i = primero; i < primero + 7; i++) {
      const tramo = notas.slice(i, i + dias);
      if (tramo.length < dias || tramo.includes(null)) continue;
      lista.push({ i, nota: Math.min(...tramo), fecha: d.time[i] });
    }
    if (!lista.length) { caja.textContent = 'No hay previsión para comparar.'; return; }
    const mejor = lista.reduce((a, b) => b.nota > a.nota ? b : a);
    const nombre = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' });
    caja.textContent = '';
    caja.append(crear('strong', mejor.nota < 50 ? `Ningún día es bueno. El menos malo: ${nombre(mejor.fecha)}.`
      : `El mejor: ${nombre(mejor.fecha)}.`));
    const ul = crear('ul', '', 'semana');
    lista.forEach(x => {
      const i = x.i;
      const icono = x.nota >= 75 ? '🟢' : x.nota >= 50 ? '🟡' : '🔴';
      ul.append(crear('li', `${icono} ${nombre(x.fecha)}: lluvia ${d.precipitation_probability_max[i] ?? 0} %, ` +
        `rachas ${Math.round(d.wind_gusts_10m_max[i] || 0)} km/h, mínima ${Math.round(d.temperature_2m_min[i])} °C` +
        (d.snowfall_sum[i] >= 0.5 ? ', nieva' : '')));
    });
    caja.append(ul);
    if (mejor.fecha !== valor('fecha')) {
      caja.append(boton(`Calcular para el ${nombre(mejor.fecha)}`, () => {
        el('fecha').value = mejor.fecha;
        el('formulario') ? el('formulario').requestSubmit() : document.querySelector('form').requestSubmit();
      }, ''));
    }
  }

  function nuevaTarjeta(titulo, tab) {
    const t = crear('section', '', 'tarjeta');
    t.dataset.tab = tab;
    t.hidden = todos('#pestanas button.activo')[0]?.dataset.ver !== tab;
    const caja = crear('div', 'Calculando…');
    t.append(crear('h2', titulo), caja);
    resumen.append(t);
    return caja;
  }

  const anterior = finalizar;
  finalizar = async titulo => {
    const rutas = guardadas.slice();
    const travesia = modo === 'travesia';
    const listo = anterior(titulo);  // aquí se crea el aviso de nieve
    const limite = nuevaTarjeta('Hora límite', 'ruta');
    const primera = todos('#resumen .tarjeta')[0];
    if (primera) primera.after(limite.parentNode);
    horaLimite(rutas, null, limite, travesia);
    const semana = nuevaTarjeta('El mejor día', 'tiempo');
    await Promise.allSettled([mejorDia(rutas, semana),
      // Si hay nieve, la hora límite se rehace con más margen
      Promise.resolve(window.avisoNieve).then(w => w?.nieve && horaLimite(rutas, w, limite, travesia)),
      listo]);
  };

  // ---------- Sorpréndeme ----------
  function mover([lon, lat], metros, grados) {
    const g = grados * Math.PI / 180;
    return [lon + metros * Math.sin(g) / (111320 * Math.cos(lat * Math.PI / 180)), lat + metros * Math.cos(g) / 111320];
  }

  // Quita los callejones: ir y volver por el mismo sitio
  function sinColas(c) {
    const pila = [], igual = (a, b) => a[0] === b[0] && a[1] === b[1];
    c.forEach(p => {
      if (pila.length && igual(pila[pila.length - 1], p)) return;
      if (pila.length > 1 && igual(pila[pila.length - 2], p)) pila.pop();
      else pila.push(p);
    });
    return pila;
  }

  function repetido(c) {
    const vistos = new Set();
    let total = 0, doble = 0;
    for (let i = 1; i < c.length; i++) {
      const m = metrosEntre(c[i - 1], c[i]);
      const k = [c[i - 1], c[i]].map(p => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).sort().join('|');
      total += m;
      if (vistos.has(k)) doble += m * 2;
      vistos.add(k);
    }
    return total ? Math.round(doble / total * 100) : 100;
  }

  async function bucle(inicio, metros, rumbo) {
    const o = [inicio.lon, inicio.lat], radio = metros / (2 * Math.PI * 1.25);
    const centro = mover(o, radio, rumbo);
    const puntos = [o, ...[-90, 0, 90].map(a => mover(centro, radio, rumbo + a)), o];
    for (const perfil of ['hiking-mountain', 'hiking-beta']) {
      try {
        const d = await pedir('https://brouter.de/brouter?lonlats=' + puntos.map(p => p.map(v => v.toFixed(6)).join(',')).join('%7C') +
          `&profile=${perfil}&alternativeidx=0&format=geojson`, 12000);
        const f = d.features[0];
        const c = sinColas(f.geometry.coordinates);
        if (c.length < 10) return null;
        return { distance: Math.round(largo(c)), geometry: { coordinates: c }, messages: f.properties.messages, repetido: repetido(c) };
      } catch { /* se prueba el otro perfil */ }
    }
    return null;
  }

  async function sorprender(inicio, horas, nivel, avisar) {
    const paso = { facil: 4, media: 3.5, dura: 3 }[nivel];
    let metros = horas * paso * 1000 / ritmo();
    const halladas = [];
    const giro = Math.random() * 60;
    for (let i = 0; i < 6; i++) {
      avisar(`Probando recorridos… ${i + 1} de 6`);
      const r = await bucle(inicio, metros, giro + i * 60);
      if (!r) continue;
      let sube = 0;
      try { sube = desniveles(r.geometry.coordinates).sube; } catch { continue; }
      const h = horasDe(r.distance, sube);
      const porKm = sube / (r.distance / 1000);  // metros de subida por km
      const deseado = { facil: 25, media: 55, dura: 90 }[nivel];
      halladas.push({ r, sube, h, fallo: Math.abs(h - horas) / horas * 100 + Math.abs(porKm - deseado) / 3 + r.repetido });
      metros *= Math.min(1.3, Math.max(0.7, horas / h));  // ajusta el tamaño del siguiente
    }
    return halladas.filter(x => x.r.repetido <= 40 && x.h >= horas * 0.6 && x.h <= horas * 1.4)
      .sort((a, b) => a.fallo - b.fallo).slice(0, 3);
  }

  const dibujo = c => {
    const k = Math.cos(c[0][1] * Math.PI / 180);
    const p = c.map(q => [q[0] * k, -q[1]]);
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    const s = 100 / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0, 1e-6);
    return `<svg viewBox="-4 -4 108 108" aria-hidden="true"><polyline points="${p.map(q => `${((q[0] - x0) * s).toFixed(1)},${((q[1] - y0) * s).toFixed(1)}`).join(' ')}"/></svg>`;
  };

  function elegir(inicio, x) {
    const c = x.r.geometry.coordinates, o = [inicio.lon, inicio.lat];
    const lejos = c.reduce((a, b) => metrosEntre(o, b) > metrosEntre(o, a) ? b : a);
    const destino = { lat: lejos[1], lon: lejos[0], nombre: `Vuelta desde ${inicio.nombre.split(',')[0]}` };
    elegirModo('normal');
    el('salida').value = inicio.nombre;
    el('destino').value = `${lejos[1].toFixed(5)}, ${lejos[0].toFixed(5)}`;
    marcas.salida = inicio;
    marcas.destino = { ...destino, nombre: 'punto más lejano' };
    el('dias').value = '1';
    if (!el('personas').value) el('personas').value = '1';
    if (!el('fecha').value) el('fecha').value = sumarDias(new Date().toLocaleDateString('sv-SE'), 1);
    if (!el('hora').value) el('hora').value = '09:00';
    window.rutaElegida = { ruta: x.r, inicio };
    document.querySelector('form').requestSubmit();
  }

  function panel() {
    const d = crear('details', '', 'sorpresa');
    d.innerHTML = '<summary>✨ Sorpréndeme</summary><p>Dime dónde y cuánto, y te propongo vueltas que salen y terminan ahí.</p>' +
      '<label for="zona">¿Desde dónde?</label><input id="zona" placeholder="Pueblo, refugio…">' +
      '<div class="dos"><div><label for="horas">Horas andando</label><select id="horas">' +
      [2, 3, 4, 5, 6, 8].map(h => `<option${h === 4 ? ' selected' : ''}>${h}</option>`).join('') +
      '</select></div><div><label for="nivel">Nivel</label><select id="nivel"><option value="facil">Suave</option>' +
      '<option value="media" selected>Medio</option><option value="dura">Exigente</option></select></div></div>';
    const salida = crear('div');
    const ir = boton('Proponme rutas', async () => {
      const texto = el('zona').value.trim();
      if (!texto) { salida.textContent = 'Escribe desde dónde.'; return; }
      ir.disabled = true;
      salida.textContent = 'Buscando el sitio…';
      try {
        const inicio = marcas.zona?.nombre === texto ? marcas.zona : await buscarLugar(texto);
        const lista = await sorprender(inicio, Number(el('horas').value), el('nivel').value, t => salida.textContent = t);
        salida.textContent = lista.length ? '' : 'No me salen vueltas buenas desde ahí. Prueba otro punto u otras horas.';
        lista.forEach((x, i) => {
          const b = crear('div', '', 'propuesta');
          b.innerHTML = dibujo(x.r.geometry.coordinates);
          const t = crear('div');
          t.append(crear('strong', `Opción ${i + 1}: ${(x.r.distance / 1000).toFixed(1)} km`),
            crear('p', `+${Math.round(x.sube)} m · ${horas(x.h)}` + (x.r.repetido >= 10 ? ` · repite un ${x.r.repetido} %` : '')),
            boton('Ver esta', () => elegir(inicio, x), ''));
          b.append(t);
          salida.append(b);
        });
      } catch {
        salida.textContent = 'No encuentro ese sitio o el servicio no responde.';
      }
      ir.disabled = false;
    }, '');
    d.append(ir, salida);
    const paso = document.querySelector('.paso[data-paso="1"]');
    paso.insertBefore(d, paso.querySelector('.claves-propias'));
    sugerir('zona');
  }
  panel();
})();
