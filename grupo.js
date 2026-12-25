// Mapa del grupo en vivo. Las posiciones pasan por Supabase Realtime y no se guardan en ningún sitio
(() => {
  const SERVIDOR = 'wss://qsgaglmlimetfwanjdxf.supabase.co/realtime/v1/websocket';
  // Clave publicable: está pensada para ir dentro de la web
  const CLAVE = 'sb_publishable_rf1Aw5_cWgNE76g7kRurYg_55-vAnT9';
  const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const COLORES = ['#d5008f', '#e8590c', '#6741d9', '#0b7285', '#2b8a3e', '#a61e4d', '#5c3d0e'];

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
  const leer = () => { try { return JSON.parse(localStorage.getItem('grupo')) || {}; } catch { return {}; } };
  const escribir = v => { try { localStorage.setItem('grupo', JSON.stringify(v)); } catch { /* opcional */ } };
  const azar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => LETRAS[x % LETRAS.length]).join('');
  const limpiar = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

  function abrir(invitado) {
    if (document.querySelector('.grupoVivo')) return;
    const guardado = leer(), yo = azar(10), gente = new Map();
    let socket, latido, reenvio, repintar, reintento, vigia, pantalla, mapa;
    let dentro = false, unido = false, mia = null, enviada = 0, ref = 0, codigo, nombre, centrado = false;

    const capa = crear('div', '', 'seguir grupoVivo');
    const barra = crear('div', '', 'barraSeguir');
    const estado = crear('p', invitado ? 'Te han invitado a un grupo. Pon tu nombre y entra.' : 'Cada uno ve dónde están los demás.');
    const form = crear('form', '', 'grupoForm');
    const campo = (texto, valor, max) => {
      const l = crear('label', texto), i = crear('input');
      i.value = valor || '';
      i.maxLength = max;
      i.autocomplete = 'off';
      l.append(i);
      form.append(l);
      return i;
    };
    const cNombre = campo('Tu nombre', guardado.nombre, 20);
    const cCodigo = campo('Código del grupo (vacío para crear uno)', invitado || guardado.codigo, 12);
    cNombre.required = true;
    form.append(crear('button', 'Entrar y compartir mi posición'));
    const lista = crear('div', '', 'grupoLista');
    const acciones = crear('div', '', 'grupoBotones');
    const lienzo = crear('div', '', 'mapaSeguir');

    const enviar = (topic, event, payload) => {
      if (socket?.readyState === 1) socket.send(JSON.stringify({ topic, event, payload, ref: String(++ref) }));
    };
    const difundir = (event, payload) => {
      if (unido) enviar(`realtime:grupo-${codigo}`, 'broadcast', { type: 'broadcast', event, payload });
    };
    function miPosicion(forzar) {
      if (!mia || !unido || (!forzar && Date.now() - enviada < 8000)) return;
      enviada = Date.now();
      difundir('pos', { id: yo, nombre, lat: mia.lat, lon: mia.lon });
    }

    function marcar(id, quien, lat, lon) {
      let p = gente.get(id);
      if (!p) {
        if (gente.size >= 60) return;
        p = { color: id === yo ? '#1c6dd0' : COLORES[gente.size % COLORES.length] };
        gente.set(id, p);
      }
      Object.assign(p, { nombre: quien, lat, lon, visto: Date.now() });
      if (!mapa) return;
      if (!p.punto) {
        p.punto = L.circleMarker([lat, lon], { radius: 9, color: '#fff', weight: 3, fillColor: p.color, fillOpacity: 1 }).addTo(mapa);
        const rotulo = crear('span', id === yo ? 'Tú' : quien);  // como texto, nunca como HTML
        p.punto.bindTooltip(rotulo, { permanent: true, direction: 'top', offset: [0, -8] });
      }
      p.punto.setLatLng([lat, lon]);
    }
    function quitar(id) {
      gente.get(id)?.punto?.remove();
      gente.delete(id);
      pintar();
    }
    function pintar() {
      if (!dentro) return;
      const filas = [...gente].filter(([id]) => id !== yo).map(([, p]) => {
        const seg = Math.round((Date.now() - p.visto) / 1000);
        p.punto?.setStyle({ fillOpacity: seg > 90 ? 0.35 : 1 });
        const m = mia ? metrosEntre([mia.lon, mia.lat], [p.lon, p.lat]) : null;
        const lejos = m === null ? '' : m < 1000 ? ` a ${Math.round(m)} m` : ` a ${(m / 1000).toFixed(1)} km`;
        const hace = seg > 90 ? `, sin señal desde hace ${Math.round(seg / 60)} min` : '';
        const fila = boton(`${p.nombre}${lejos}${hace}`, () => mapa?.setView([p.lat, p.lon], 16));
        fila.style.borderLeft = `8px solid ${p.color}`;
        return fila;
      });
      lista.replaceChildren(...filas);
      estado.textContent = !unido ? 'Sin conexión con el grupo, reintentando…'
        : !mia ? 'Conectado. Buscando tu posición…'
        : filas.length ? `Grupo ${codigo}: contigo sois ${filas.length + 1}.`
        : `Grupo ${codigo}: aún no hay nadie más. Pulsa «Invitar».`;
    }

    function recibir(texto) {
      let m;
      try { m = JSON.parse(texto); } catch { return; }
      if (m.topic !== `realtime:grupo-${codigo}`) return;
      if (m.event === 'phx_reply' && !unido && m.payload?.status === 'ok') {
        unido = true;
        difundir('hola', { id: yo });
        miPosicion(true);
        pintar();
        return;
      }
      if (m.event === 'phx_error' || m.event === 'phx_close') { socket.close(); return; }
      if (m.event !== 'broadcast') return;
      const { event, payload: d } = m.payload || {};
      if (!d || typeof d.id !== 'string' || d.id === yo) return;
      if (event === 'hola') miPosicion(true);
      else if (event === 'adios') quitar(d.id);
      else if (event === 'pos' && Number.isFinite(d.lat) && Number.isFinite(d.lon)) {
        marcar(d.id, String(d.nombre || 'Sin nombre').slice(0, 20), d.lat, d.lon);
        pintar();
      }
    }
    function conectar() {
      socket = new WebSocket(`${SERVIDOR}?apikey=${CLAVE}&vsn=1.0.0`);
      socket.onopen = () => enviar(`realtime:grupo-${codigo}`, 'phx_join',
        { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } });
      socket.onmessage = e => recibir(e.data);
      socket.onclose = () => {
        unido = false;
        if (!dentro) return;
        pintar();
        clearTimeout(reintento);
        reintento = setTimeout(conectar, 4000);
      };
    }

    const encendida = async () => { try { pantalla = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ } };
    // Al volver a la web, el móvil habrá soltado la pantalla encendida
    const alVolver = () => { if (dentro && document.visibilityState === 'visible') { encendida(); miPosicion(true); } };

    function invitar() {
      const enlace = `${location.origin}${location.pathname}?grupo=${codigo}`;
      const texto = `Entra en mi grupo de ruta (código ${codigo}): ${enlace}`;
      if (navigator.share) navigator.share({ text: texto }).catch(() => {});
      else navigator.clipboard?.writeText(texto).then(() => { estado.textContent = 'Invitación copiada.'; });
    }

    form.onsubmit = e => {
      e.preventDefault();
      nombre = cNombre.value.trim();
      codigo = limpiar(cCodigo.value) || azar(8);
      if (!nombre) { cNombre.focus(); return; }
      if (codigo.length < 6) { estado.textContent = 'El código tiene al menos 6 letras o números.'; return; }
      if (!navigator.geolocation) { estado.textContent = 'Este navegador no da la posición.'; return; }
      escribir({ nombre, codigo });
      dentro = true;
      form.hidden = true;
      acciones.prepend(boton('📨 Invitar', invitar, ''));
      estado.textContent = 'Conectando…';
      conectar();
      encendida();
      vigia = navigator.geolocation.watchPosition(p => {
        mia = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) };
        marcar(yo, nombre, mia.lat, mia.lon);
        miPosicion();
        if (mapa && !centrado) { centrado = true; mapa.setView([mia.lat, mia.lon], 15); }
        pintar();
      }, () => { estado.textContent = 'No puedo ubicarte. Revisa el permiso de ubicación.'; },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
      latido = setInterval(() => enviar('phoenix', 'heartbeat', {}), 25000);
      reenvio = setInterval(() => miPosicion(true), 20000);  // quien está parado sigue saliendo
      repintar = setInterval(pintar, 10000);
      document.addEventListener('visibilitychange', alVolver);
    };

    function salir() {
      difundir('adios', { id: yo });
      dentro = false;
      clearInterval(latido);
      clearInterval(reenvio);
      clearInterval(repintar);
      clearTimeout(reintento);
      socket?.close();
      if (vigia !== undefined) navigator.geolocation.clearWatch(vigia);
      document.removeEventListener('visibilitychange', alVolver);
      pantalla?.release().catch(() => {});
      mapa?.remove();
      capa.remove();
    }

    acciones.append(boton('🆘 SOS', () => window.monte?.sos(), 'rojo'), boton('✕ Salir del grupo', salir));
    barra.append(crear('b', 'Mapa del grupo'), estado, form, lista, acciones,
      crear('small', 'Solo se comparte con la pantalla encendida y con cobertura. Quien tenga el código puede veros.'));
    capa.append(barra, lienzo);
    document.body.append(capa);
    if (!window.L) return;
    mapa = L.map(lienzo).setView([40.2, -3.7], 6);
    capas(mapa);
  }

  const acceso = boton('👥 Mapa del grupo en vivo', () => abrir());
  document.querySelector('.paso[data-paso="1"] .mias').before(acceso);

  // Quien llega desde una invitación ve el formulario ya con el código
  const invitado = limpiar(new URLSearchParams(location.search).get('grupo') || '');
  if (invitado) abrir(invitado);
})();
