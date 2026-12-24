// Avisos de invierno, senderos oficiales, puntos de abandono, reparto, plan sin cobertura y claves propias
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
  const casillas = l => '<ul class="lista">' + l.map(x =>
    `<li><label><input type="checkbox"><span>${x}</span></label></li>`).join('') + '</ul>';
  const tarjetaDe = titulo => todos('#resumen .tarjeta')
    .find(t => t.querySelector('h2')?.textContent.startsWith(titulo));

  function nuevaTarjeta(titulo, tab) {
    const t = crear('section', '', 'tarjeta');
    t.dataset.tab = tab;
    t.hidden = todos('#pestanas button.activo')[0]?.dataset.ver !== tab;
    t.append(crear('h2', titulo));
    resumen.append(t);
    return t;
  }

  function medidas(c) {
    const km = [0];
    for (let i = 1; i < c.length; i++) km.push(km[i - 1] + metrosEntre(c[i - 1], c[i]) / 1000);
    return km;
  }

  // ---------- Nieve, hielo y viento ----------
  const sumar = (fecha, n) => {
    const d = new Date(fecha + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };

  async function invierno(rutas, fecha, dias) {
    const todos3 = rutas.flatMap(r => r.geometry.coordinates);
    const alto = todos3.reduce((a, b) => (b[2] ?? 0) > (a[2] ?? 0) ? b : a);
    const altura = Math.round(alto[2] ?? 0);
    const d = await pedir('https://api.open-meteo.com/v1/forecast?' +
      `latitude=${alto[1]}&longitude=${alto[0]}&elevation=${altura}&timezone=auto` +
      '&hourly=snowfall,snow_depth,freezing_level_height,temperature_2m,apparent_temperature,wind_gusts_10m,weather_code' +
      `&start_date=${fecha}&end_date=${sumar(fecha, dias - 1)}`);
    const h = d.hourly;
    // Solo las horas en las que se suele estar andando
    const horas = h.time.map((t, i) => ({ t, i })).filter(x => dias > 1 || (x.t.slice(11, 13) >= '07' && x.t.slice(11, 13) <= '20'));
    const valores = k => horas.map(x => h[k][x.i]).filter(v => v !== null && v !== undefined);
    const max = k => Math.max(...valores(k)), min = k => Math.min(...valores(k));
    if (!valores('temperature_2m').length) throw new Error('sin datos');
    const suelo = valores('snow_depth').length ? max('snow_depth') : 0;
    const cae = valores('snowfall').reduce((a, b) => a + b, 0);
    const isoterma = valores('freezing_level_height').length ? min('freezing_level_height') : null;
    // La nieve suele cuajar unos 300 m por debajo de la altura donde hace 0 grados
    const cota = isoterma === null ? null : Math.max(0, Math.round((isoterma - 300) / 100) * 100);
    const humedo = valores('weather_code').some(c => c >= 51);
    const nieve = suelo >= 0.02 || cae >= 1 || (cota !== null && altura >= cota && (humedo || min('temperature_2m') <= 0));
    const hielo = min('temperature_2m') <= 0;
    const mucha = suelo >= 0.3 || cae >= 20;
    return { altura, cota, suelo, cae, nieve, hielo, mucha, temp: Math.round(min('temperature_2m')),
      sensacion: Math.round(min('apparent_temperature')), racha: Math.round(max('wind_gusts_10m')),
      tormenta: valores('weather_code').some(c => c >= 95) };
  }

  function material(w) {
    const l = [];
    if (w.nieve || w.hielo) l.push('Crampones (o microcrampones en terreno suave)', 'Bastones',
      'Botas impermeables de suela rígida', 'Guantes impermeables y un par de repuesto', 'Gorro y braga de cuello');
    if (w.nieve) l.push('Polainas', 'Gafas de sol y crema (la nieve refleja mucho)');
    if (w.mucha) l.push('Piolet y casco, sabiendo usarlos', 'Raquetas si la nieve está blanda',
      'DVA, pala y sonda (riesgo de aludes)');
    if (w.sensacion <= -8) l.push('Plumífero y manta térmica', 'Termo con bebida caliente');
    return l;
  }

  async function avisosInvierno(rutas) {
    const fecha = valor('fecha'), dias = Number(valor('dias')) || 1;
    const caja = nuevaTarjeta('Nieve, hielo y viento', 'tiempo');
    const texto = crear('div', '');
    texto.innerHTML = '<p>Comprobando la nieve en el punto más alto…</p>';
    caja.append(texto);
    let w;
    try {
      if (!fecha) throw new Error('sin fecha');
      w = await invierno(rutas, fecha, dias);
    } catch {
      texto.innerHTML = '<p><strong>No he podido comprobar la nieve ni el hielo.</strong> Míralo en AEMET antes de salir.</p>';
      return;
    }
    if (!caja.isConnected) return;
    const avisos = [];
    if (w.mucha) avisos.push('Nieve abundante: ruta de invierno, con riesgo de aludes en laderas. Sin formación, mejor cambiar de plan.');
    else if (w.nieve) avisos.push(`La ruta llega a ${w.altura} m y puede haber nieve${w.cota !== null ? ` (cota aproximada ${w.cota} m)` : ''}.`);
    if (w.hielo) avisos.push(`Hasta ${w.temp} °C arriba: posible hielo.`);
    if (w.racha >= 60) avisos.push(`Rachas de viento de hasta ${w.racha} km/h: evita cuerdas y cumbres.`);
    if (w.tormenta) avisos.push('Riesgo de tormenta.');
    const lista = material(w);
    texto.innerHTML = (avisos.length ? avisos.map(a => `<p><strong>⚠️ ${a}</strong></p>`).join('')
      : '<p>No se prevé nieve, hielo ni viento fuerte.</p>') +
      `<p>Punto más alto: ${w.altura} m. Mínima ${w.temp} °C (sensación ${w.sensacion} °C), rachas de ${w.racha} km/h.</p>` +
      (lista.length ? '<h3>Equipo de invierno por persona</h3>' + casillas(lista) : '') +
      '<p><small>Previsión de Open-Meteo: es un modelo, no un parte de aludes. Vuelve a mirarlo el mismo día.</small></p>';
    const primera = todos('#resumen .tarjeta')[0];
    if (avisos.length && primera) {
      const b = boton(`⚠️ ${w.mucha ? 'Nieve abundante' : w.nieve ? 'Posible nieve' : w.hielo ? 'Posible hielo' : 'Mal tiempo arriba'}: ver aviso`,
        () => ver('tiempo'), 'alerta');
      primera.append(b);
    }
  }

  // ---------- Senderos oficiales (IGN / FEDME) ----------
  async function senderosOficiales(rutas) {
    const c = rutas.flatMap(r => r.geometry.coordinates);
    const lats = c.map(x => x[1]), lons = c.map(x => x[0]);
    const caja = [Math.min(...lons) - 0.003, Math.min(...lats) - 0.003, Math.max(...lons) + 0.003, Math.max(...lats) + 0.003];
    const t = nuevaTarjeta('Senderos oficiales', 'ruta');
    const texto = crear('div');
    texto.innerHTML = '<p>Buscando senderos GR, PR y SL…</p>';
    t.append(texto);
    const listas = await Promise.all(['GR', 'PR', 'SL'].map(tipo =>
      pedir(`https://nco.ign.es/server/rest/services/nco/${tipo}/MapServer/1/query?where=1%3D1&geometry=${caja.join(',')}` +
        '&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects' +
        '&outFields=nombre,url_info&returnGeometry=true&maxAllowableOffset=0.0001&geometryPrecision=5&f=json')
        .then(d => d.features ? d.features : null).catch(() => null)));
    if (!t.isConnected) return;
    const fallo = listas.some(l => l === null);
    const km = medidas(c);
    const senderos = listas.flatMap(l => l || []).map(f => {
      let comunes = 0;  // el tramo común más largo entre las rutas, sin sumarlas
      const trozos = (f.geometry?.paths || []).flatMap(p => p.slice(1).map((q, i) => [p[i], q]));
      rutas.forEach(r => {
        const pts = r.geometry.coordinates;
        let esta = 0;
        for (let i = 1; i < pts.length; i++) {
          const m = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2];
          if (trozos.some(([a, b]) => aTramo(m, a, b) < 50)) esta += metrosEntre(pts[i - 1], pts[i]) / 1000;
        }
        comunes = Math.max(comunes, esta);
      });
      return { nombre: f.attributes.nombre, url: String(f.attributes.url_info || '').trim().replace(/^http:/, 'https:'), comunes };
    });
    const fila = s => `<li>${/^https:\/\/misendafedme\.es\//.test(s.url)
      ? `<a target="_blank" rel="noopener" href="${limpio(s.url)}">${limpio(s.nombre)}</a>` : limpio(s.nombre)}` +
      (s.comunes >= 0.3 ? ` (${s.comunes.toFixed(1)} km en común)` : '') + '</li>';
    const siguen = senderos.filter(s => s.comunes >= 0.3).sort((a, b) => b.comunes - a.comunes).slice(0, 5);
    const cerca5 = senderos.filter(s => s.comunes < 0.3).slice(0, 4);
    texto.innerHTML = (siguen.length ? '<p>Tu recorrido coincide con:</p><ul>' + siguen.map(fila).join('') + '</ul>'
      : fallo ? '' : '<p>No coincide con ningún sendero homologado.</p>') +
      (cerca5.length ? '<h3>Otros en la zona</h3><ul>' + cerca5.map(fila).join('') + '</ul>' : '') +
      (fallo ? '<p>El servicio del IGN no ha respondido del todo: puede faltar alguno.</p>' : '') +
      '<p><small>Fuente: IGN y FEDME. Consulta en la ficha si está abierto.</small></p>';
  }

  function aTramo(p, a, b) {
    const kx = 111320 * Math.cos(p[1] * Math.PI / 180), ky = 111320;
    const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky;
    const largo = dx * dx + dy * dy;
    const t = largo ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / largo)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  }

  // ---------- Puntos para abandonar ----------
  async function abandonos(rutas) {
    const c = rutas.flatMap(r => r.geometry.coordinates);
    const lats = c.map(x => x[1]), lons = c.map(x => x[0]);
    const caja = [Math.min(...lats) - 0.015, Math.min(...lons) - 0.02, Math.max(...lats) + 0.015, Math.max(...lons) + 0.02].join(',');
    const t = nuevaTarjeta('Si hay que abandonar', 'coche');
    const texto = crear('div');
    texto.innerHTML = '<p>Buscando pueblos y carreteras cerca del camino…</p>';
    t.append(texto);
    let d;
    try {
      d = await overpass(`[out:json][timeout:25];(node[place~"^(town|village|hamlet)$"][name](${caja});` +
        `way[highway~"^(primary|secondary|tertiary)$"](${caja}););out geom 300;`);
    } catch {
      // Si el servidor principal está saturado, se buscan solo pueblos con Photon
      const sitiosPhoton = [];
      for (const i of [c.length >> 2, c.length >> 1, (c.length * 3) >> 2]) {
        for (const tipo of ['village', 'town']) {
          try {
            (await cercanos({ lon: c[i][0], lat: c[i][1] }, 'place:' + tipo, 3))
              .filter(p => p.nombre).forEach(p => sitiosPhoton.push(p));
          } catch { /* se sigue con los demás */ }
        }
      }
      if (!sitiosPhoton.length) {
        texto.innerHTML = '<p>No he podido buscarlos ahora. Vuelve a calcular en un minuto.</p>';
        return;
      }
      d = { elements: sitiosPhoton.map(p => ({ type: 'node', lon: p.lon, lat: p.lat, tags: { name: p.nombre } })) };
    }
    if (!t.isConnected) return;
    const sitios = d.elements.flatMap(e => e.type === 'node'
      ? [{ lon: e.lon, lat: e.lat, nombre: e.tags.name, pueblo: true }]
      : (e.geometry || []).map(q => ({ lon: q.lon, lat: q.lat, nombre: `Carretera ${e.tags.ref || e.tags.name || ''}`.trim() })));
    texto.textContent = '';
    const plegado = crear('details');
    plegado.append(crear('summary', 'Ver puntos para cortar la ruta'));
    texto.append(plegado);
    rutas.forEach((r, n) => {
      const pts = r.geometry.coordinates, km = medidas(pts), total = km[km.length - 1];
      const paso = Math.max(1, Math.floor(pts.length / 300));
      const posibles = sitios.map(s => {
        let m = Infinity, donde = 0;
        for (let i = 0; i < pts.length; i += paso) {
          const x = metrosEntre(pts[i], [s.lon, s.lat]);
          if (x < m) { m = x; donde = km[i]; }
        }
        return { ...s, metros: m, km: donde };
      }).filter(s => s.metros < (s.pueblo ? 2000 : 500));
      // Como mucho tres, repartidos a lo largo del camino
      const elegidos = [1, 2, 3].map(k => {
        const meta = total * k / 4;
        return posibles.filter(s => Math.abs(s.km - meta) <= total / 8)
          .sort((a, b) => (b.pueblo ? 1 : 0) - (a.pueblo ? 1 : 0) || a.metros - b.metros)[0];
      }).filter(Boolean);
      const bloque = crear('div');
      bloque.innerHTML = (rutas.length > 1 ? `<h3>Recorrido ${n + 1}</h3>` : '') +
        (elegidos.length ? '<ul>' + elegidos.map(s => `<li>Km ${s.km.toFixed(1)}: ${limpio(s.nombre)}, ${s.metros < 50 ? 'en el propio camino' : `a ${Math.round(s.metros / 50) * 50} m`}. ` +
          `<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}">Ver en el mapa</a></li>`).join('') + '</ul>'
          : '<p>No hay pueblo ni carretera a mano: en caso de problema, toca volver por donde has venido.</p>');
      plegado.append(bloque);
    });
    const nota = crear('p');
    nota.innerHTML = '<small>Distancias en línea recta. Comprueba en el mapa que haya camino hasta allí.</small>';
    plegado.append(nota);
  }

  // ---------- Reparto del grupo ----------
  function reparto() {
    const mochila = tarjetaDe('Mochila');
    const personas = Math.min(30, Number(valor('personas')) || 0);
    if (!mochila || personas < 2) return;
    const h3 = [...mochila.querySelectorAll('h3')].find(x => x.textContent.startsWith('Qué comprar'));
    const compra = h3 ? [...h3.nextElementSibling.querySelectorAll('span')].map(x => x.textContent) : [];
    const comun = ['Botiquín', 'Mapa y GPS', 'Batería externa'];
    if (Number(valor('dias')) > 1) comun.push('Hornillo y gas', 'Cazo');
    if (Number(valor('dias')) > 1 && valor('noche') !== 'refugio') comun.push('Tienda o lona');
    const t = nuevaTarjeta('Reparto del grupo', 'mochila');
    const nombres = crear('textarea');
    nombres.rows = Math.min(8, personas);
    nombres.value = Array.from({ length: personas }, (_, i) => `Persona ${i + 1}`).join('\n');
    const salida = crear('div');
    const repartir2 = () => {
      const quien = nombres.value.split('\n').map(x => x.trim()).filter(Boolean);
      if (!quien.length) return;
      const lotes = quien.map(n => ({ n, compra: [], lleva: [] }));
      compra.forEach((x, i) => lotes[i % lotes.length].compra.push(x));
      comun.forEach((x, i) => lotes[(i + compra.length) % lotes.length].lleva.push(x));
      const texto = lotes.map(l => `${l.n}\n` + (l.compra.length ? `  Compra: ${l.compra.join(', ')}\n` : '') +
        (l.lleva.length ? `  Lleva: ${l.lleva.join(', ')}` : '')).join('\n');
      salida.textContent = '';
      lotes.forEach(l => {
        const d = crear('div', '', 'lote');
        d.append(crear('strong', l.n));
        if (l.compra.length) d.append(crear('p', `Compra: ${l.compra.join(', ')}`));
        if (l.lleva.length) d.append(crear('p', `Lleva: ${l.lleva.join(', ')}`));
        salida.append(d);
      });
      salida.append(boton('Enviar por WhatsApp', () =>
        window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener'), ''));
    };
    t.append(crear('p', 'Un nombre en cada línea:', 'noimp'), nombres, boton('Repartir', repartir2), salida);
  }

  // ---------- Plan completo sin cobertura ----------
  function hojas() {
    return todos('#resumen .tarjeta').filter(t => !t.classList.contains('elegir') &&
      !['dossier'].includes(t.dataset.tab)).map(t => {
      const copia = t.cloneNode(true);
      copia.querySelectorAll('button, .mapaR, .mapa, #mapaRuta, .noimp, textarea, script').forEach(x => x.remove());
      return copia.innerHTML;
    }).slice(0, 14);
  }

  function verPlan(g) {
    const capa = crear('div', '', 'seguir plan');
    const cuerpo = crear('div', '', 'hojas');
    cuerpo.append(crear('p', `Guardado el ${g.fecha}. El tiempo y los avisos son los de ese momento.`));
    g.hojas.forEach(h => {
      const s = crear('section', '', 'tarjeta');
      s.innerHTML = h;
      cuerpo.append(s);
    });
    capa.append(boton('✕ Cerrar', () => capa.remove()), cuerpo);
    document.body.append(capa);
  }

  window.planSinCobertura = { hojas, verPlan };

  // ---------- AEMET: avisos oficiales (con la clave del usuario) ----------
  const clave = n => { try { return localStorage.getItem(n) || ''; } catch { return ''; } };

  function ficheros(bytes) {
    const lista = [], texto = new TextDecoder();
    for (let i = 0; i + 512 <= bytes.length;) {
      const tam = parseInt(texto.decode(bytes.subarray(i + 124, i + 136)).replace(/\0/g, '').trim(), 8);
      if (!bytes[i] || !Number.isFinite(tam)) break;
      lista.push(texto.decode(bytes.subarray(i + 512, i + 512 + tam)));
      i += 512 + Math.ceil(tam / 512) * 512;
    }
    return lista;
  }

  function dentro(p, poligono) {
    let si = false;
    for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
      const [xi, yi] = poligono[i], [xj, yj] = poligono[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) si = !si;
    }
    return si;
  }

  const PUBLICADOS = 'https://raw.githubusercontent.com/domman25/Prueba-monta-a/datos/avisos.json';

  // Avisos que deja GitHub cada pocas horas; así nadie necesita clave
  async function publicados() {
    try {
      const d = await pedir(PUBLICADOS);
      return Date.now() - Date.parse(d.actualizado) < 12 * 3600e3 ? d : null;
    } catch {
      return null;
    }
  }

  // Con la clave propia, directamente desde AEMET
  async function conClave(k) {
    const d = await pedir('https://opendata.aemet.es/opendata/api/avisos_cap/ultimoelaborado/area/esp?api_key=' + encodeURIComponent(k));
    if (!d.datos) throw new Error(d.descripcion || 'sin datos');
    const r = await fetch(d.datos);
    let bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = new Uint8Array(await new Response(flujo).arrayBuffer());
    }
    const xmls = ficheros(bytes);
    if (!xmls.length) throw new Error('formato');
    const avisos = [];
    xmls.forEach(x => {
      new DOMParser().parseFromString(x, 'text/xml').querySelectorAll('info').forEach(info => {
        const dato = n => info.querySelector(n)?.textContent || '';
        if (!dato('language').startsWith('es') || dato('severity') === 'Minor') return;
        avisos.push({ titulo: dato('headline'), desde: (dato('onset') || dato('effective')).slice(0, 10),
          hasta: dato('expires').slice(0, 10), poligonos: [...info.querySelectorAll('area polygon')]
            .map(p => p.textContent.trim().split(/\s+/).map(q => q.split(',').map(Number).reverse())) });
      });
    });
    return { actualizado: new Date().toISOString(), avisos };
  }

  async function aemet(rutas) {
    const k = clave('claveAemet'), fecha = valor('fecha');
    if (!fecha) return;
    const fin = sumar(fecha, (Number(valor('dias')) || 1) - 1);
    const t = nuevaTarjeta('Avisos de AEMET', 'tiempo');
    const texto = crear('div');
    texto.innerHTML = '<p>Consultando avisos oficiales…</p>';
    t.append(texto);
    try {
      const d = await publicados() || (k ? await conClave(k) : null);
      if (!d) throw new Error('sin avisos');
      const c = rutas.flatMap(x => x.geometry.coordinates);
      const muestra = c.filter((_, i) => i % Math.max(1, Math.floor(c.length / 25)) === 0);
      const avisos = new Set(d.avisos
        .filter(a => a.desde <= fin && a.hasta >= fecha && a.poligonos.some(pol => muestra.some(m => dentro(m, pol))))
        .map(a => `${a.titulo} (${a.desde})`));
      texto.innerHTML = (avisos.size ? '<ul>' + [...avisos].slice(0, 10).map(a => `<li><strong>${limpio(a)}</strong></li>`).join('') + '</ul>'
        : '<p>AEMET no tiene ahora avisos para la zona en esas fechas.</p>') +
        `<p><small>Fuente: AEMET. Consultado el ${limpio(new Date(d.actualizado).toLocaleString('es-ES'))}.</small></p>`;
    } catch {
      texto.innerHTML = '<p><strong>No he podido leer los avisos de AEMET.</strong> Míralos en aemet.es.</p>';
    }
  }

  // ---------- Panel de claves ----------
  function panel() {
    const d = crear('details', '', 'claves-propias');
    d.append(crear('summary', 'Conectar AEMET y Mapbox (opcional)'),
      crear('p', 'Las claves se guardan solo en este móvil, no se publican ni van en los enlaces.'));
    [['claveAemet', 'Clave de AEMET OpenData', 'https://opendata.aemet.es/centrodedescargas/altaUsuario', 'Pedir clave (llega al correo)'],
     ['claveMapbox', 'Token público de Mapbox (empieza por pk.)', 'https://console.mapbox.com/account/access-tokens/', 'Crear token']]
      .forEach(([id, nombre, url, enlace]) => {
        const et = crear('label', nombre);
        et.htmlFor = id;
        const i = crear('input');
        i.id = id;
        i.type = 'password';
        i.autocomplete = 'off';
        i.value = clave(id);
        i.onchange = () => {
          const v = i.value.trim();
          const vale = id !== 'claveMapbox' || !v || v.startsWith('pk.');
          aviso.textContent = vale ? 'Guardado en este móvil.' : 'Ese no vale: tiene que empezar por pk.';
          if (vale) try { v ? localStorage.setItem(id, v) : localStorage.removeItem(id); } catch { aviso.textContent = 'No se puede guardar.'; }
        };
        const a = crear('a', enlace);
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        d.append(et, i, a);
      });
    const aviso = crear('small');
    d.append(crear('br'), aviso);
    document.querySelector('.paso[data-paso="1"]').append(d);
  }

  const anterior = finalizar;
  finalizar = async titulo => {
    const rutas = guardadas.slice();
    const listo = anterior(titulo);
    reparto();
    // Si uno falla, los demás siguen
    const tareas = [avisosInvierno(rutas), aemet(rutas), senderosOficiales(rutas), abandonos(rutas)];
    await Promise.allSettled([listo, ...tareas]);
  };
  panel();
})();
