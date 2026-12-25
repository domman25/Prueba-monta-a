// Funciones extra. Van aparte para poder quitarlas sin tocar la app.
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
  const leer = () => { try { return JSON.parse(localStorage.getItem('misRutas')) || []; } catch { return []; } };
  const escribir = l => { try { localStorage.setItem('misRutas', JSON.stringify(l)); return true; } catch { return false; } };

  // ---------- Recorrido: distancias acumuladas ----------
  function medidas(coords) {
    const km = [0];
    for (let i = 1; i < coords.length; i++) km.push(km[i - 1] + metrosEntre(coords[i - 1], coords[i]) / 1000);
    return km;
  }

  // ---------- Tipo de terreno (etiquetas de OpenStreetMap que da BRouter) ----------
  function terreno(ruta) {
    const m = ruta.messages;
    if (!m || m.length < 2) return null;
    const iD = m[0].indexOf('Distance'), iT = m[0].indexOf('WayTags');
    if (iD < 0 || iT < 0) return null;
    const suma = { Sendero: 0, 'Pista o camino': 0, 'Calle o carretera': 0 };
    let total = 0, sac = 0;
    const escala = ['hiking', 'mountain_hiking', 'demanding_mountain_hiking', 'alpine_hiking',
      'demanding_alpine_hiking', 'difficult_alpine_hiking'];
    for (const fila of m.slice(1)) {
      if (fila[0] === 'Longitude') continue;
      const metros = Number(fila[iD]) || 0, t = fila[iT] || '';
      const via = (t.match(/highway=(\w+)/) || [])[1];
      const tipo = /^(path|footway|steps|via_ferrata)$/.test(via) ? 'Sendero'
        : /^(track|bridleway|cycleway)$/.test(via) ? 'Pista o camino' : 'Calle o carretera';
      suma[tipo] += metros;
      total += metros;
      const s = escala.indexOf((t.match(/sac_scale=(\w+)/) || [])[1]);
      if (s >= 0) sac = Math.max(sac, s + 1);
    }
    return total ? { partes: Object.entries(suma).map(([n, v]) => [n, Math.round(v / total * 100)]), sac } : null;
  }

  function bloqueTerreno(ruta) {
    const t = terreno(ruta);
    if (!t) return null;
    const caja = crear('div');
    caja.append(crear('h3', 'Tipo de terreno'));
    const colores = ['#2e9e5b', '#f5b301', '#8a8a99'];
    const barras = crear('div', '', 'barras noimp'), leyenda = crear('p', '', 'leyenda');
    t.partes.forEach(([nombre, v], i) => {
      if (!v) return;
      const trozo = crear('i');
      trozo.style.cssText = `flex:${v};background:${colores[i]}`;
      barras.append(trozo);
      const punto = crear('i');
      punto.style.background = colores[i];
      const texto = crear('span');
      texto.append(punto, `${nombre} ${v} %`, ' ');
      leyenda.append(texto);
    });
    caja.append(barras, leyenda);
    if (t.sac) {
      const nombres = ['senderismo', 'montaña', 'montaña exigente', 'alpino', 'alpino exigente', 'alpino difícil'];
      caja.append(crear(t.sac >= 3 ? 'strong' : 'p',
        `${t.sac >= 3 ? '⚠️ ' : ''}Algún tramo marcado como T${t.sac} (${nombres[t.sac - 1]}).`));
    }
    return caja;
  }

  // ---------- Perfil que se puede tocar, coloreado por pendiente ----------
  function perfilTactil(ruta, n) {
    const c = ruta.geometry.coordinates, km = medidas(c), total = km[km.length - 1];
    const alt = c.map(q => q[2] ?? 0), min = Math.min(...alt), rango = Math.max(...alt) - min || 1;
    if (!total) return null;
    const N = Math.min(80, c.length - 1);
    const indice = d => { let i = 0; while (i < km.length - 1 && km[i] < d) i++; return i; };
    const trozos = Array.from({ length: N }, (_, n) => {
      const a = indice(total * n / N), b = indice(total * (n + 1) / N);
      const pend = km[b] > km[a] ? (alt[b] - alt[a]) / ((km[b] - km[a]) * 1000) * 100 : 0;
      const p = Math.abs(pend), color = p < 5 ? '#2e9e5b' : p < 10 ? '#f5b301' : p < 15 ? '#fc4c02' : '#c1121f';
      const x1 = n / N * 300, x2 = (n + 1) / N * 300;
      const y = i => 75 - (alt[i] - min) / rango * 68;
      return `<polygon points="${x1},80 ${x1},${y(a)} ${x2 + 0.3},${y(b)} ${x2 + 0.3},80" fill="${color}"/>`;
    }).join('');
    const caja = crear('div', '', 'noimp');
    const clave = [['#2e9e5b', '<5 %'], ['#f5b301', '5–10 %'], ['#fc4c02', '10–15 %'], ['#c1121f', '>15 %']]
      .map(([col, t]) => `<span><i style="background:${col}"></i>${t}</span>`).join('');
    caja.innerHTML = `<h3>Perfil de altitud</h3><div class="leyenda">${clave}</div><svg class="perfil2" viewBox="0 0 300 80" preserveAspectRatio="none">${trozos}` +
      '<line x1="0" x2="0" y1="0" y2="80" stroke="currentColor" stroke-width="1" visibility="hidden"/></svg>' +
      `<p class="leyenda">De ${Math.round(min)} m a ${Math.round(min + rango)} m · ${total.toFixed(1)} km</p>` +
      '<p><small>Toca el perfil para ver cada punto.</small></p>';
    const svg = caja.querySelector('svg'), raya = svg.querySelector('line'), texto = caja.querySelector('small');
    let punto;
    const mover = e => {
      const r = svg.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const i = indice(total * f), j = indice(Math.max(0, total * f - 0.1));
      const pend = km[i] > km[j] ? (alt[i] - alt[j]) / ((km[i] - km[j]) * 1000) * 100 : 0;
      raya.setAttribute('x1', f * 300);
      raya.setAttribute('x2', f * 300);
      raya.setAttribute('visibility', 'visible');
      texto.textContent = `Km ${km[i].toFixed(1)} · ${Math.round(alt[i])} m de altura · pendiente ${Math.round(pend)} %`;
      const mapa = mapas[n];
      if (!mapa) return;
      if (!punto) punto = L.circleMarker([0, 0], { radius: 8, color: '#111', fillColor: '#ffd400', fillOpacity: 1 });
      punto.setLatLng([c[i][1], c[i][0]]).addTo(mapa);
    };
    svg.addEventListener('pointerdown', mover);
    svg.addEventListener('pointermove', mover);
    return caja;
  }

  // ---------- Seguir la ruta con el GPS ----------
  function aRuta(pos, c, km) {
    const kx = 111320 * Math.cos(pos[1] * Math.PI / 180), ky = 111320;
    let mejor = { m: Infinity, km: 0 };
    for (let i = 1; i < c.length; i++) {
      const ax = (c[i - 1][0] - pos[0]) * kx, ay = (c[i - 1][1] - pos[1]) * ky;
      const bx = (c[i][0] - pos[0]) * kx, by = (c[i][1] - pos[1]) * ky;
      const dx = bx - ax, dy = by - ay, largo = dx * dx + dy * dy;
      const t = largo ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / largo)) : 0;
      const m = Math.hypot(ax + t * dx, ay + t * dy);
      if (m < mejor.m) mejor = { m, km: km[i - 1] + t * (km[i] - km[i - 1]) };
    }
    return mejor;
  }

  async function guardarTeselas(c, aviso) {
    if (!navigator.serviceWorker?.controller) {
      aviso.textContent = 'Recarga la página una vez y vuelve a intentarlo.';
      return;
    }
    const urls = new Set();
    for (const z of [13, 14, 15]) {
      const n = 2 ** z;
      c.forEach(([lon, lat]) => {
        const r = lat * Math.PI / 180;
        const x = Math.floor((lon + 180) / 360 * n);
        const y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
        const base = IGN('mapa-raster', 'MTN').replace('{z}', z);
        // La casilla del camino y las de alrededor
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) urls.add(base.replace('{y}', y + j).replace('{x}', x + i));
      });
    }
    const lista = [...urls].slice(0, 900);
    let hechas = 0, fallos = 0;
    for (let i = 0; i < lista.length; i += 6) {
      await Promise.all(lista.slice(i, i + 6).map(u => fetch(u, { mode: 'cors' })
        .then(r => r.ok ? hechas++ : fallos++).catch(() => fallos++)));
      aviso.textContent = `Guardando mapa… ${hechas + fallos} de ${lista.length}`;
    }
    aviso.textContent = fallos || urls.size > lista.length ? 'Mapa guardado solo en parte.'
      : 'Mapa del camino guardado. Compruébalo en modo avión antes de salir.';
  }

  function seguir(ruta, titulo) {
    const c = ruta.geometry.coordinates, km = medidas(c), total = km[km.length - 1];
    const capa = crear('div', '', 'seguir');
    const barra = crear('div', '', 'barraSeguir');
    const info = crear('p', 'Pulsa «Empezar» para ver dónde estás.');
    const caja = crear('div', '', 'mapaSeguir');
    let mapa, yo, vigia, despierta, hecho = 0, fuera = false, ultimoAviso = 0, hito = 0, voz = true;
    // En iPhone no hay vibración en la web: la voz es lo que avisa
    const decir = t => {
      if (!voz || !window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t);
      u.lang = 'es-ES';
      speechSynthesis.speak(u);
    };
    // En circulares el principio y el final se juntan: manda el punto más próximo a lo ya andado
    const situar = (pos, margen) => {
      let cerca = { m: Infinity, i: 0 }, sigue = null;
      c.forEach((q, i) => {
        const m = metrosEntre(pos, q);
        if (m < cerca.m) cerca = { m, i };
        if (m <= margen && (!sigue || Math.abs(km[i] - hecho) < Math.abs(km[sigue.i] - hecho))) sigue = { m, i };
      });
      return sigue || { m: Math.min(cerca.m, aRuta(pos, c, km).m), i: cerca.i };
    };
    let monte;
    const cerrar = () => {
      monte?.fin();
      if (vigia !== undefined) navigator.geolocation.clearWatch(vigia);
      despierta?.release().catch(() => {});
      window.speechSynthesis?.cancel();
      mapa?.remove();
      capa.remove();
    };
    const empezar = async () => {
      if (!navigator.geolocation) { info.textContent = 'Este navegador no da la posición.'; return; }
      if (vigia !== undefined) return;
      info.textContent = 'Buscando señal GPS…';
      decir('Empezamos la ruta');
      try { despierta = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
      vigia = navigator.geolocation.watchPosition(p => {
        monte?.posicion(p);
        const pos = [p.coords.longitude, p.coords.latitude];
        const margen = Math.max(60, p.coords.accuracy);
        const d = situar(pos, margen), ahora = Date.now();
        if (d.m > margen) {
          info.textContent = `⚠️ Estás a ${Math.round(d.m)} m de la ruta`;
          if (!fuera || ahora - ultimoAviso > 60000) {
            navigator.vibrate?.([400, 150, 400]);
            decir(`Atención, te has salido de la ruta. Estás a ${Math.round(d.m)} metros`);
            ultimoAviso = ahora;
          }
        } else {
          hecho = km[d.i];
          const quedan = total - hecho;
          let sube = 0;
          try { sube = desniveles(c.slice(d.i)).sube; } catch { /* sin alturas */ }
          const min = Math.round((quedan / 4.5 + sube / 600) * ritmo() * 60);
          info.textContent = `Hechos ${hecho.toFixed(1)} km · quedan ${quedan.toFixed(1)} km, +${Math.round(sube)} m, unos ${Math.floor(min / 60)} h ${min % 60} min`;
          if (fuera) decir('Ya estás otra vez en la ruta');
          else if (Math.floor(hecho) > hito) {
            hito = Math.floor(hecho);
            decir(`Llevas ${hito} kilómetros. Quedan ${quedan.toFixed(1).replace('.', ',')}`);
          }
        }
        fuera = d.m > margen;
        capa.classList.toggle('fuera', fuera);
        if (!mapa) return;
        if (!yo) yo = L.circleMarker([0, 0], { radius: 9, color: '#fff', fillColor: '#1c6dd0', fillOpacity: 1 }).addTo(mapa);
        yo.setLatLng([pos[1], pos[0]]);
        mapa.panTo([pos[1], pos[0]]);
      }, () => { info.textContent = 'No puedo ubicarte. Revisa el permiso de ubicación.'; },
      { enableHighAccuracy: true, maximumAge: 5000 });
    };
    const aviso = crear('small', 'Mantén la pantalla encendida: con ella apagada el móvil no sigue la ruta.');
    const sonido = boton('🔊 Voz activada', () => {
      voz = !voz;
      if (!voz) window.speechSynthesis?.cancel();
      sonido.textContent = voz ? '🔊 Voz activada' : '🔇 Voz apagada';
    });
    barra.append(crear('b', titulo), info, boton('▶ Empezar', empezar, ''), sonido,
      boton('⬇ Guardar mapa sin cobertura', () => guardarTeselas(c, aviso)), boton('✕ Cerrar', cerrar), aviso);
    monte = window.monte?.enSeguir(barra, c, decir);
    capa.append(barra, caja);
    document.body.append(capa);
    if (!window.L) { info.textContent = 'Mapa no disponible. El seguimiento de distancia sí funciona.'; return; }
    mapa = L.map(caja);
    capas(mapa);
    const puntos = c.map(q => [q[1], q[0]]);
    L.polyline(puntos, { color: '#fff', weight: 9 }).addTo(mapa);
    mapa.fitBounds(L.polyline(puntos, { color: '#d5008f', weight: 5 }).addTo(mapa).getBounds());
  }

  // ---------- Guardar y compartir planes ----------
  const CAMPOS = ['salida', 'destino', 'personas', 'peso', 'hora', 'dias', 'noche', 'ritmo', 'kmtotal', 'maxsube', 'rumbo'];

  function estado() {
    const valores = {};
    CAMPOS.forEach(id => valores[id] = el(id).value);
    todos('#puntosDia input').forEach(x => valores[x.id] = x.value);
    return { modo, quien: esMonitor() ? 'monitor' : 'casual', circular: el('circular').checked, valores, marcas };
  }

  function restaurar(e) {
    const radio = document.querySelector(`input[name=quien][value="${e.quien === 'monitor' ? 'monitor' : 'casual'}"]`);
    radio.checked = true;
    el('dias').value = e.valores.dias;
    elegirModo(e.modo === 'travesia' ? 'travesia' : 'normal');
    el('circular').checked = Boolean(e.circular);
    Object.entries(e.valores).forEach(([id, v]) => {
      if ((CAMPOS.includes(id) || /^(via|fin)\d$/.test(id)) && el(id)) el(id).value = String(v).slice(0, 200);
    });
    delete marcas.salida;
    delete marcas.destino;
    Object.entries(e.marcas || {}).forEach(([k, m]) => {
      if (/^(salida|destino|via\d|fin\d)$/.test(k) && Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lon))) {
        marcas[k] = { lat: Number(m.lat), lon: Number(m.lon), nombre: String(m.nombre).slice(0, 200) };
      }
    });
    irAPaso(2);
  }

  const codificar = o => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  const descodificar = t => JSON.parse(decodeURIComponent(escape(atob(t))));

  async function compartirEnlace(b) {
    const url = `${location.origin}${location.pathname}#plan=${codificar(estado())}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Plan de ruta', url });
      else { await navigator.clipboard.writeText(url); b.textContent = 'Enlace copiado'; }
    } catch { /* cancelado */ }
  }

  function pintarGuardadas() {
    const caja = el('misRutas'), lista = leer();
    caja.textContent = '';
    if (!lista.length) return;
    caja.append(crear('h3', 'Mis rutas guardadas'));
    lista.forEach((g, n) => {
      const d = crear('details');
      d.append(crear('summary', g.titulo));
      if (g.hojas?.length) d.append(boton('📄 Ver el plan sin cobertura', () => window.planSinCobertura.verPlan(g), ''));
      d.append(boton('Cambiar datos y recalcular', () => restaurar(g.estado)));
      g.rutas.forEach((r, i) => d.append(boton(`🧭 Seguir recorrido ${i + 1} (sin recalcular)`,
        () => seguir({ geometry: { coordinates: r } }, g.titulo))));
      d.append(boton('Borrar de la lista', () => {
        if (!confirm(`¿Borrar «${g.titulo}»?`)) return;
        lista.splice(n, 1);
        escribir(lista);
        pintarGuardadas();
      }));
      caja.append(d);
    });
  }

  // ---------- Abrir un GPX ----------
  async function abrirGpx(archivo) {
    try {
      if (archivo.size > 8e6) throw new Error('El archivo es demasiado grande.');
      const xml = new DOMParser().parseFromString(await archivo.text(), 'text/xml');
      let puntos = [...xml.querySelectorAll('trkpt')];
      if (!puntos.length) puntos = [...xml.querySelectorAll('rtept')];
      let coords = puntos.map(p => [Number(p.getAttribute('lon')), Number(p.getAttribute('lat')),
        Number(p.querySelector('ele')?.textContent || NaN)])
        .filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1]));
      if (coords.length < 2) throw new Error('No encuentro un recorrido en ese archivo.');
      const sinAltura = !coords.some(q => Number.isFinite(q[2]));
      coords = coords.map((q, i) => [q[0], q[1], Number.isFinite(q[2]) ? q[2] : (coords[i - 1]?.[2] || 0)]);
      const paso = Math.ceil(coords.length / 3000);
      coords = coords.filter((_, i) => i % paso === 0 || i === coords.length - 1);
      const km = medidas(coords);
      const ruta = { distance: km[km.length - 1] * 1000, geometry: { coordinates: coords } };
      const alt = desniveles(coords);
      const nombre = (xml.querySelector('trk > name')?.textContent || archivo.name.replace(/\.gpx$/i, '')).slice(0, 80);
      guardadas.length = 0;
      plan = `Ruta: ${nombre}`;
      mapas.forEach(m => m.remove());
      mapas = [];
      const horasAndando = (ruta.distance / 4500 + alt.sube / 600) * ritmo();
      resumen.innerHTML = tarjeta('Ruta importada', `<p><b>${limpio(nombre)}</b></p>` +
          (sinAltura ? '<p><strong>⚠️ El archivo no trae alturas: desniveles y tiempos no son fiables.</strong></p>' : '')) +
        ficha(ruta, alt, 1) +
        tarjeta('Mochila por persona', mochila(horasAndando, alt.alta > 1500, false, ruta.distance / 1000, alt.sube, 1, 1) + extraMonitor());
      irAPaso(3);
      repartir();
      const mapa = L.map(todos('.mapaR')[0]);
      mapas.push(mapa);
      capas(mapa);
      const linea = coords.map(q => [q[1], q[0]]);
      L.polyline(linea, { color: '#fff', weight: 9 }).addTo(mapa);
      mapa.fitBounds(L.polyline(linea, { color: '#d5008f', weight: 5 }).addTo(mapa).getBounds());
      finalizar(nombre);
    } catch (error) {
      resumen.textContent = error.message;
    }
  }

  // ---------- Añadidos tras calcular ----------
  function completarTarjetas(titulo) {
    todos('#resumen [data-gpx]').forEach(g => {
      const n = Number(g.dataset.gpx), ruta = guardadas[n];
      if (!ruta) return;
      const tarjetaRuta = g.closest('.tarjeta');
      const t = bloqueTerreno(ruta), p = perfilTactil(ruta, n);
      tarjetaRuta.querySelector('svg.perfil')?.remove();
      if (p) g.before(p);
      if (t) g.before(t);
      g.before(boton('Seguir esta ruta', () => seguir(ruta, titulo), 'principal'));
    });
    elegirRuta();
    const primera = todos('#resumen .tarjeta')[0];
    if (!primera) return;
    const guardar = boton('⭐ Guardar plan', () => {
      const lista = leer();
      lista.unshift({ titulo: `${titulo} (${new Date().toLocaleDateString('es-ES')})`, estado: estado(),
        fecha: new Date().toLocaleString('es-ES'), hojas: window.planSinCobertura?.hojas() || [],
        rutas: guardadas.map(r => r.geometry.coordinates.map(q =>
          [+q[0].toFixed(5), +q[1].toFixed(5), Math.round(q[2] ?? 0)])) });
      const bien = escribir(lista.slice(0, 8));
      window.cuenta?.alGuardar('plan', lista[0]);
      guardar.textContent = bien ? '⭐ Guardado' : 'No hay espacio para guardar';
      // Con el plan se guarda también el mapa del camino
      if (bien) {
        const nota = crear('small');
        guardar.after(nota);
        guardarTeselas(guardadas.flatMap(r => r.geometry.coordinates), nota);
      }
      pintarGuardadas();
    });
    const sitio = crear('div', '', 'acciones-plan');
    primera.append(sitio);
    sitio.append(guardar);
    if (primera.querySelector('h2')?.textContent !== 'Ruta importada') {
      const enlace = boton('🔗 Compartir', () => compartirEnlace(enlace));
      sitio.append(enlace);
    }
  }

  // Si hay varias rutas o días, se ven de una en una
  function elegirRuta() {
    const tarjetas = todos('#resumen [data-gpx]').map(g => g.closest('.tarjeta'));
    if (tarjetas.length < 2) return;
    const barra = crear('section', '', 'tarjeta elegir');
    barra.dataset.tab = 'ruta';
    const ver = n => {
      tarjetas.forEach((t, i) => t.classList.toggle('aparte', i !== n));
      [...barra.children].forEach((b, i) => {
        b.classList.toggle('activo', i === n);
        b.setAttribute('aria-pressed', i === n);
      });
      const mapa = mapas[Number(tarjetas[n].querySelector('[data-gpx]').dataset.gpx)];
      mapa?.invalidateSize();
    };
    tarjetas.forEach((t, i) => {
      const titulo = t.querySelector('h2').textContent.replace('●', '').split('·')[0].trim();
      barra.append(boton(titulo, () => ver(i), ''));
    });
    tarjetas[0].before(barra);
    ver(0);
  }

  window.seguirRuta = seguir;
  window.restaurarPlan = restaurar;

  const finalizarBase = finalizar;
  finalizar = titulo => {
    finalizarBase(titulo);
    completarTarjetas(titulo);
  };

  // ---------- Inicio ----------
  const paso1 = document.querySelector('.paso[data-paso="1"]');
  const entrada = crear('input');
  entrada.type = 'file';
  entrada.accept = '.gpx,application/gpx+xml';
  entrada.hidden = true;
  entrada.onchange = () => { if (entrada.files[0]) abrirGpx(entrada.files[0]); entrada.value = ''; };
  const mias = crear('div');
  mias.id = 'misRutas';
  paso1.append(boton('Abrir un GPX que me han pasado', () => entrada.click()), entrada, mias);
  pintarGuardadas();
  el('otra').addEventListener('click', pintarGuardadas);

  if (location.hash.startsWith('#plan=')) {
    try { restaurar(descodificar(location.hash.slice(6))); } catch { /* enlace incompleto */ }
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
