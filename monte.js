// En el monte: SOS, grabar la ruta hecha, brújula y avisos de beber y comer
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
  const leer = (k, si) => { try { return JSON.parse(localStorage.getItem(k)) ?? si; } catch { return si; } };
  const escribir = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const contacto = () => { try { return (localStorage.getItem('contacto') || '').replace(/[^\d+]/g, ''); } catch { return ''; } };
  const GPS = { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 };
  let pantalla;
  const encendida = async () => { try { pantalla = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ } };

  // ---------- A. SOS ----------
  function sos() {
    const capa = crear('div', '', 'sos');
    const coords = crear('p', 'Buscando tu posición…', 'coords');
    const detalle = crear('p');
    const acciones = crear('div', '', 'sosBotones');
    let vigia, donde;
    const texto = () => `Necesito ayuda. Estoy en ${donde.lat.toFixed(5)}, ${donde.lon.toFixed(5)} ` +
      `(precisión ${donde.precision} m${donde.alto !== null ? `, altitud ${donde.alto} m` : ''}). ` +
      `https://maps.google.com/?q=${donde.lat.toFixed(5)},${donde.lon.toFixed(5)}`;
    const conPosicion = hacer => () => donde ? hacer() : (detalle.textContent = 'Aún no tengo tu posición.');
    const llamar = crear('a', '📞 Llamar al 112', 'llamar');
    llamar.href = 'tel:112';
    // El SMS sale sin datos, solo con un poco de cobertura
    acciones.append(llamar,
      boton('Enviar por SMS', conPosicion(() => {
        const separa = /iPhone|iPad/.test(navigator.userAgent) ? '&' : '?';
        location.href = `sms:${contacto()}${separa}body=${encodeURIComponent(texto())}`;
      }), ''),
      boton('Enviar por WhatsApp', conPosicion(() => {
        let n = contacto().replace('+', '');
        if (n.length === 9) n = '34' + n;
        window.open(`https://wa.me/${n}?text=${encodeURIComponent(texto())}`, '_blank', 'noopener');
      })),
      boton('Copiar', conPosicion(() => navigator.clipboard?.writeText(texto())
        .then(() => { detalle.textContent = 'Copiado.'; }, () => { detalle.textContent = 'No se ha podido copiar.'; }))),
      boton('✕ Cerrar', () => { if (vigia !== undefined) navigator.geolocation.clearWatch(vigia); capa.remove(); }));
    capa.append(crear('h2', 'SOS: tu posición'), coords, detalle, acciones);
    document.body.append(capa);
    if (!navigator.geolocation) { coords.textContent = 'Este navegador no da la posición.'; return; }
    vigia = navigator.geolocation.watchPosition(p => {
      donde = { lat: p.coords.latitude, lon: p.coords.longitude, precision: Math.round(p.coords.accuracy),
        alto: p.coords.altitude === null ? null : Math.round(p.coords.altitude) };
      coords.textContent = `${donde.lat.toFixed(5)}, ${donde.lon.toFixed(5)}`;
      detalle.textContent = `Precisión: ${donde.precision} m` + (donde.alto !== null ? ` · Altitud: ${donde.alto} m` : '');
    }, () => { if (!donde) coords.textContent = 'Sin posición. Revisa el permiso de ubicación.'; }, GPS);
  }

  // ---------- B. Grabación ----------
  // Se guarda en el móvil mientras se anda: si se cierra la web, se puede seguir
  let grabacion = leer('grabacion', null), grabando = false, sinGuardar = 0;
  const distancia = () => grabacion.puntos.reduce((s, p, i, l) => i && !p.corte ? s + metrosEntre([l[i - 1].lon, l[i - 1].lat], [p.lon, p.lat]) : s, 0);
  function subida() {
    let sube = 0, base = null;
    grabacion.puntos.forEach(p => {
      if (p.ele === null) return;
      if (base === null) base = p.ele;
      else if (Math.abs(p.ele - base) >= 10) { if (p.ele > base) sube += p.ele - base; base = p.ele; }
    });
    return Math.round(sube);
  }
  const resumenGrabacion = () => {
    if (!grabacion?.puntos.length) return 'Grabación: esperando al GPS…';
    const min = Math.round((grabacion.puntos.at(-1).t - grabacion.puntos[0].t) / 60000);
    return `Grabado: ${(distancia() / 1000).toFixed(2)} km, +${subida()} m, ${Math.floor(min / 60)} h ${min % 60} min`;
  };
  function apuntar(p) {
    if (!grabando || p.coords.accuracy > 40) return;
    const nuevo = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6),
      ele: p.coords.altitude === null ? null : Math.round(p.coords.altitude), t: Date.now() };
    const ultimo = grabacion.puntos.at(-1);
    if (ultimo && !grabacion.pausa && metrosEntre([ultimo.lon, ultimo.lat], [nuevo.lon, nuevo.lat]) < 8) return;
    if (grabacion.pausa && ultimo) nuevo.corte = true;  // no se cuenta el salto de la pausa
    grabacion.pausa = false;
    grabacion.puntos.push(nuevo);
    if (++sinGuardar >= 5) { sinGuardar = 0; escribir('grabacion', grabacion); }
  }
  function bajarGpx() {
    if (!grabacion?.puntos.length) return;
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Rutas" xmlns="http://www.topografix.com/GPX/1/1">' +
      '<trk><name>Ruta grabada</name><trkseg>' + grabacion.puntos.map(p => (p.corte ? '</trkseg><trkseg>' : '') +
        `<trkpt lat="${p.lat}" lon="${p.lon}">${p.ele === null ? '' : `<ele>${p.ele}</ele>`}<time>${new Date(p.t).toISOString()}</time></trkpt>`).join('') +
      '</trkseg></trk></gpx>';
    const a = crear('a');
    a.href = URL.createObjectURL(new Blob([xml], { type: 'application/gpx+xml' }));
    a.download = `ruta-${new Date(grabacion.puntos[0].t).toLocaleDateString('sv-SE')}.gpx`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function mandos(caja, alEmpezar) {
    const estado = crear('p', grabacion?.puntos.length ? resumenGrabacion() : '', 'estado');
    const grabar = boton('', () => {
      if (grabando) { grabando = false; grabacion.pausa = true; escribir('grabacion', grabacion); }
      else { grabacion ||= { puntos: [] }; grabacion.pausa = true; grabando = true; encendida(); alEmpezar?.(); }
      pintar();
    }, '');
    const gpx = boton('⬇ GPX de lo grabado', bajarGpx);
    const borrar = boton('Borrar grabación', () => {
      if (!confirm('¿Borrar la grabación? Descarga antes el GPX si la quieres.')) return;
      grabando = false;
      grabacion = null;
      escribir('grabacion', null);
      estado.textContent = '';
      pintar();
    });
    const alDiario = boton('✓ Guardar en el diario', () => {
      if (!grabacion?.puntos.length) return;
      const fecha = new Date(grabacion.puntos[0].t).toLocaleDateString('sv-SE');
      alDiario.textContent = window.diario?.anadir({ fecha, nombre: 'Ruta grabada', km: distancia() / 1000, sube: subida() })
        ? '✓ En el diario' : 'No se ha podido';
    });
    function pintar() {
      grabar.textContent = grabando ? '⏸ Pausar grabación' : grabacion?.puntos.length ? '⏺ Seguir grabando' : '⏺ Grabar';
      gpx.hidden = borrar.hidden = alDiario.hidden = !grabacion?.puntos.length;
      if (grabacion) estado.textContent = resumenGrabacion();
    }
    pintar();
    caja.append(estado, grabar, gpx, alDiario, borrar);
    return pintar;
  }

  // ---------- D. Brújula ----------
  const rumbo = ([lon1, lat1], [lon2, lat2]) => {
    const r = Math.PI / 180;
    const y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r);
    const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r);
    return (Math.atan2(y, x) / r + 360) % 360;
  };
  const PUNTOS = ['el norte', 'el noreste', 'el este', 'el sureste', 'el sur', 'el suroeste', 'el oeste', 'el noroeste'];

  function brujula(caja, objetivo) {
    const panel = crear('div', '', 'brujula');
    const flecha = crear('div', '➤', 'flecha');
    const texto = crear('p', 'Buscando…');
    let modo = 0, pos = null, cabeza = null, activa = false;
    const metas = objetivo.ruta ? ['al siguiente punto', 'al coche'] : ['al coche'];
    const cambiar = boton('', () => { modo = (modo + 1) % metas.length; pintar(); });
    const aparcado = boton('📍 He aparcado aquí', () => {
      if (!pos) { texto.textContent = 'Aún no tengo tu posición.'; return; }
      escribir('coche', pos);
      texto.textContent = 'Coche guardado.';
    });
    function pintar() {
      cambiar.textContent = `Apunta ${metas[modo]}`;
      cambiar.disabled = metas.length < 2;
      if (!pos) return;
      const meta = metas[modo] === 'al coche' ? objetivo.coche() : objetivo.ruta(pos);
      if (!meta) { texto.textContent = 'Pulsa «He aparcado aquí» o empieza a grabar.'; flecha.hidden = true; return; }
      const g = rumbo(pos, meta), m = metrosEntre(pos, meta);
      // La flecha gira con el móvil; sin sensor, el norte queda arriba
      flecha.hidden = false;
      flecha.style.transform = `rotate(${g - (cabeza ?? 0) - 90}deg)`;
      texto.textContent = `${m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km'} hacia ${PUNTOS[Math.round(g / 45) % 8]}` +
        (cabeza === null ? ' (arriba es el norte)' : '');
    }
    const girar = e => {
      const c = e.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null);
      if (c === null) return;
      cabeza = c;
      pintar();
    };
    const abrir = boton('🧭 Brújula', async () => {
      activa = !activa;
      panel.hidden = !activa;
      if (!activa) return;
      try {
        // En iPhone hay que pedir permiso al tocar el botón
        if (window.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission();
      } catch { /* sin sensor, se indica el punto cardinal */ }
      addEventListener('deviceorientationabsolute', girar);
      addEventListener('deviceorientation', girar);
      pintar();
    });
    panel.hidden = true;
    panel.append(flecha, texto, cambiar, aparcado);
    caja.append(abrir, panel);
    return {
      mover: p => { pos = p; if (activa) pintar(); },
      fin: () => { removeEventListener('deviceorientationabsolute', girar); removeEventListener('deviceorientation', girar); }
    };
  }

  // ---------- F. Beber y comer ----------
  function avisos(caja, decir) {
    let activo = leer('avisosComida', true), inicio = null, bebidos = 0, comidos = 0, reloj;
    const nota = crear('p', '', 'recordatorio');
    const b = boton('', () => { activo = !activo; escribir('avisosComida', activo); nota.textContent = ''; pintar(); });
    const pintar = () => { b.textContent = activo ? '💧 Avisos de beber y comer: sí' : '💧 Avisos de beber y comer: no'; };
    const avisar = t => { nota.textContent = `${t} (${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })})`; navigator.vibrate?.([200, 100, 200]); decir(t); };
    const mirar = () => {
      if (!activo || inicio === null) return;
      const min = (Date.now() - inicio) / 60000;
      const comer = Math.floor(min / 60), beber = Math.floor(min / 20);
      if (comer > comidos) { comidos = comer; bebidos = beber; avisar('Toca comer algo y beber agua'); }
      else if (beber > bebidos) { bebidos = beber; avisar('Bebe un poco de agua'); }
    };
    pintar();
    caja.append(b, nota);
    return {
      empezar: () => { if (inicio === null) { inicio = Date.now(); reloj = setInterval(mirar, 30000); } },
      fin: () => clearInterval(reloj)
    };
  }

  const voz = t => {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'es-ES';
    speechSynthesis.speak(u);
  };

  // Herramientas dentro de «Seguir esta ruta»
  function enSeguir(barra, c, decir) {
    const caja = crear('div', '', 'monte');
    let hecho = 0;
    const siguiente = pos => {
      let mejor = 0, dist = Infinity;
      c.forEach((q, i) => {
        // Ante dos pasos por el mismo sitio, manda el más cercano a lo ya andado
        const m = metrosEntre(pos, q) + Math.abs(i - hecho) * 0.05;
        if (m < dist) { dist = m; mejor = i; }
      });
      hecho = mejor;
      let i = mejor;
      while (i < c.length - 1 && metrosEntre(pos, c[i]) < 60) i++;
      return c[i];
    };
    const comida = avisos(caja, decir);
    const aguja = brujula(caja, { ruta: siguiente, coche: () => leer('coche', null) || c[0] });
    const pintar = mandos(caja);
    caja.append(boton('🆘 SOS', sos, 'rojo'));
    barra.append(caja);
    return {
      posicion: p => { comida.empezar(); apuntar(p); if (grabando) pintar(); aguja.mover([p.coords.longitude, p.coords.latitude]); },
      fin: () => { comida.fin(); aguja.fin(); grabando = false; if (grabacion) { grabacion.pausa = true; escribir('grabacion', grabacion); } }
    };
  }

  // Grabar sin ninguna ruta calculada
  function libre() {
    const capa = crear('div', '', 'seguir');
    const barra = crear('div', '', 'barraSeguir');
    const info = crear('p', 'Pulsa «Grabar» y echa a andar.');
    const lienzo = crear('div', '', 'mapaSeguir');
    const caja = crear('div', '', 'monte');
    let mapa, yo, linea, vigia;
    const comida = avisos(caja, voz);
    const aguja = brujula(caja, { coche: () => leer('coche', null) || (grabacion?.puntos.length ? [grabacion.puntos[0].lon, grabacion.puntos[0].lat] : null) });
    const situar = () => {
      if (vigia !== undefined || !navigator.geolocation) return;
      vigia = navigator.geolocation.watchPosition(p => {
        if (grabando) comida.empezar();
        apuntar(p);
        pintar();
        const pos = [p.coords.latitude, p.coords.longitude];
        aguja.mover([pos[1], pos[0]]);
        info.textContent = grabando ? resumenGrabacion() : 'Con señal GPS';
        if (!mapa) return;
        yo ||= L.circleMarker(pos, { radius: 9, color: '#fff', fillColor: '#1c6dd0', fillOpacity: 1 }).addTo(mapa);
        yo.setLatLng(pos);
        linea.setLatLngs((grabacion?.puntos || []).map(q => [q.lat, q.lon]));
        mapa.setView(pos, Math.max(mapa.getZoom(), 15));
      }, () => { info.textContent = 'No puedo ubicarte. Revisa el permiso de ubicación.'; }, GPS);
    };
    const pintar = mandos(caja, () => { decirListo(); situar(); });
    const decirListo = () => voz('Grabando');
    caja.append(boton('🆘 SOS', sos, 'rojo'), boton('✕ Cerrar', () => {
      if (vigia !== undefined) navigator.geolocation.clearWatch(vigia);
      comida.fin();
      aguja.fin();
      grabando = false;
      if (grabacion) { grabacion.pausa = true; escribir('grabacion', grabacion); }
      pantalla?.release().catch(() => {});
      mapa?.remove();
      capa.remove();
    }));
    barra.append(crear('b', 'Mi grabación'), info, caja, crear('small', 'Mantén la pantalla encendida: con ella apagada no graba.'));
    capa.append(barra, lienzo);
    document.body.append(capa);
    situar();
    if (!window.L) return;
    mapa = L.map(lienzo).setView([40.2, -3.7], 6);
    capas(mapa);
    linea = L.polyline((grabacion?.puntos || []).map(q => [q.lat, q.lon]), { color: '#d5008f', weight: 5 }).addTo(mapa);
  }

  window.monte = { enSeguir, sos, libre };
  addEventListener('pagehide', () => { if (grabacion) escribir('grabacion', grabacion); });

  // Accesos: SOS siempre a mano y grabar desde el inicio
  document.body.append(boton('SOS', sos, 'botonSos'));
  const paso1 = document.querySelector('.paso[data-paso="1"]');
  const acceso = boton('⏺ Grabar mi ruta', libre);
  paso1.querySelector('.mias').before(acceso);
})();
