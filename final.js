// Vuelo 3D de la ruta y aviso a un contacto de seguridad
(() => {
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

  // ---------- Vuelo 3D ----------
  const BASE = 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl';
  let cargando;
  const libreria = () => cargando ||= new Promise((bien, mal) => {
    const css = crear('link');
    css.rel = 'stylesheet';
    css.href = BASE + '.min.css';
    const js = crear('script');
    js.src = BASE + '.min.js';
    js.onload = () => bien(window.maplibregl);
    js.onerror = () => { cargando = null; mal(new Error('sin librería')); };
    document.head.append(css, js);
  });

  async function volar(ruta) {
    const c = ruta.geometry.coordinates.map(p => [p[0], p[1]]);
    const km = [0];
    for (let i = 1; i < c.length; i++) km.push(km[i - 1] + metrosEntre(c[i - 1], c[i]) / 1000);
    const total = km[km.length - 1];
    const punto = d => {
      let i = km.findIndex(x => x >= d);
      if (i <= 0) return i === 0 ? c[0] : c[c.length - 1];
      const t = (d - km[i - 1]) / (km[i] - km[i - 1] || 1);
      return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t];
    };
    const capa = crear('div', '', 'vuelo');
    const lienzo = crear('div', '', 'lienzo');
    const info = crear('p', 'Preparando el vuelo…');
    let mapa, cuadro, parado = false;
    const cerrar = () => { cancelAnimationFrame(cuadro); mapa?.remove(); capa.remove(); };
    const pausa = boton('⏸ Pausa', () => { parado = !parado; pausa.textContent = parado ? '▶ Seguir' : '⏸ Pausa'; });
    const barra = crear('div', '', 'mandos');
    barra.append(info, pausa, boton('✕ Cerrar', cerrar));
    capa.append(lienzo, barra);
    document.body.append(capa);
    try {
      const gl = await libreria();
      if (!capa.isConnected) return;
      mapa = new gl.Map({
        container: lienzo, center: c[0], zoom: 14, pitch: 65, maxPitch: 75,
        attributionControl: { compact: true },
        style: {
          version: 8,
          sources: {
            foto: { type: 'raster', tileSize: 256, maxzoom: 18, attribution: '© IGN PNOA',
              tiles: ['https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'] },
            relieve: { type: 'raster-dem', tileSize: 256, maxzoom: 14, encoding: 'terrarium', attribution: 'Relieve: AWS Terrain Tiles',
              tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] },
            ruta: { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: c } } },
            yo: { type: 'geojson', data: { type: 'Point', coordinates: c[0] } }
          },
          terrain: { source: 'relieve', exaggeration: 1.3 },
          layers: [
            { id: 'foto', type: 'raster', source: 'foto' },
            { id: 'borde', type: 'line', source: 'ruta', paint: { 'line-color': '#fff', 'line-width': 7 } },
            { id: 'ruta', type: 'line', source: 'ruta', paint: { 'line-color': '#d5008f', 'line-width': 4 } },
            { id: 'yo', type: 'circle', source: 'yo', paint: { 'circle-radius': 8, 'circle-color': '#f5c518', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' } }
          ]
        }
      });
      mapa.on('load', () => {
        const segundos = Math.min(90, Math.max(30, total * 5));
        let avance = 0, antes, rumbo;
        const paso = ahora => {
          if (!parado && antes) avance = Math.min(total, avance + (ahora - antes) / 1000 * total / segundos);
          antes = ahora;
          const aqui = punto(avance), delante = punto(Math.min(total, avance + 0.4));
          const giro = Math.atan2((delante[0] - aqui[0]) * Math.cos(aqui[1] * Math.PI / 180), delante[1] - aqui[1]) * 180 / Math.PI;
          // La cámara gira poco a poco para no marear
          if (rumbo === undefined) rumbo = giro;
          else if (!parado && avance < total) rumbo += ((giro - rumbo + 540) % 360 - 180) * 0.02;
          mapa.jumpTo({ center: aqui, bearing: rumbo });
          mapa.getSource('yo').setData({ type: 'Point', coordinates: aqui });
          info.textContent = `Km ${avance.toFixed(1)} de ${total.toFixed(1)}`;
          if (avance < total) cuadro = requestAnimationFrame(paso);
          else info.textContent = `Fin: ${total.toFixed(1)} km`;
        };
        cuadro = requestAnimationFrame(paso);
      });
    } catch {
      info.textContent = 'El vuelo 3D no se puede abrir aquí. Revisa la conexión.';
    }
  }

  window.vueloRuta = volar;

  // ---------- Contacto de seguridad ----------
  const leer = () => { try { return localStorage.getItem('contacto') || ''; } catch { return ''; } };

  function contacto(rutas, titulo) {
    const fecha = valor('fecha'), hora = valor('hora') || '09:00';
    if (!rutas.length) return;
    const travesia = modo === 'travesia';
    const ruta = travesia ? rutas[rutas.length - 1] : rutas[rutas.length > 2 ? rutas.length - 1 : 0];
    let sube = 0;
    try { sube = desniveles(ruta.geometry.coordinates).sube; } catch { /* sin alturas */ }
    const andando = (ruta.distance / 4500 + sube / 600) * ritmo();
    const fin = new Date(`${fecha || new Date().toLocaleDateString('sv-SE')}T${hora}`);
    if (travesia) fin.setDate(fin.getDate() + rutas.length - 1);
    fin.setMinutes(fin.getMinutes() + Math.round((andando + Math.floor(andando) * 10 / 60) * 60));
    const limite = new Date(fin.getTime() + 3600e3);
    const cuando = d => d.toLocaleString('es-ES', { weekday: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const [lon, lat] = rutas[0].geometry.coordinates[0];
    const mensaje = () => `Salgo de ruta: ${titulo}.\n` +
      `Empiezo: ${fecha || 'hoy'} a las ${hora}. Somos ${valor('personas') || 1}.\n` +
      `Vuelta prevista: ${cuando(fin)}.\n` +
      `Salida y coche: https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}\n` +
      `Si el ${cuando(limite)} no sabes nada de mí, llámame y, si no contesto, avisa al 112.`;

    const t = crear('section', '', 'tarjeta');
    t.dataset.tab = 'coche';
    t.hidden = todos('#pestanas button.activo')[0]?.dataset.ver !== 'coche';
    const etiqueta = crear('label', 'Móvil de tu contacto (opcional)');
    const tel = crear('input');
    tel.type = 'tel';
    tel.id = 'contacto';
    etiqueta.htmlFor = 'contacto';
    tel.value = leer();
    tel.onchange = () => { try { localStorage.setItem('contacto', tel.value.trim()); } catch { /* opcional */ } };
    const enviar = texto => {
      let n = tel.value.replace(/\D/g, '');
      if (n.length === 9) n = '34' + n;
      window.open(`https://wa.me/${n}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    };
    t.append(crear('h2', 'Contacto de seguridad'),
      crear('p', `Vuelta prevista: ${cuando(fin)}. La app no avisa sola: manda el plan antes de salir.`),
      etiqueta, tel,
      boton('Enviar mi plan por WhatsApp', () => enviar(mensaje()), ''),
      boton('✅ Ya he vuelto', () => enviar(`Ya he vuelto de la ruta ${titulo}. Todo bien.`)));
    resumen.append(t);
  }

  const anterior = finalizar;
  finalizar = async titulo => {
    const rutas = guardadas.slice();
    const listo = anterior(titulo);
    contacto(rutas, titulo);
    // Un botón de vuelo en cada mapa de ruta
    todos('#resumen .mapaR').forEach((m, i) => {
      const ruta = m.classList.contains('total')
        ? { geometry: { coordinates: rutas.flatMap(r => r.geometry.coordinates) } } : rutas[i];
      if (ruta) m.after(boton('✈️ Vuelo 3D', () => volar(ruta)));
    });
    await listo;
  };
})();
