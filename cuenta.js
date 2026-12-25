// Cuentas opcionales y rutas en la nube (Supabase). Quién ve qué lo decide supabase/cuentas.sql
(() => {
  const URL_BASE = 'https://qsgaglmlimetfwanjdxf.supabase.co';
  const CLAVE = 'sb_publishable_rf1Aw5_cWgNE76g7kRurYg_55-vAnT9';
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
  let sesion = leer('sesion', null), esAdmin = false;
  const guardarSesion = s => {
    sesion = s;
    try { s ? localStorage.setItem('sesion', JSON.stringify(s)) : localStorage.removeItem('sesion'); } catch { /* solo esta visita */ }
  };

  async function llamar(ruta, { metodo = 'GET', cuerpo, prefer } = {}) {
    const cabeceras = { apikey: CLAVE, 'Content-Type': 'application/json' };
    if (sesion) cabeceras.Authorization = `Bearer ${sesion.token}`;
    if (prefer) cabeceras.Prefer = prefer;
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 12000);
    try {
      const r = await fetch(URL_BASE + ruta, { method: metodo, headers: cabeceras, signal: corte.signal,
        body: cuerpo && JSON.stringify(cuerpo) });
      const texto = await r.text();
      let datos = null;
      try { datos = texto && JSON.parse(texto); } catch { /* respuesta que no es JSON */ }
      if (!r.ok) throw Object.assign(new Error(datos?.msg || datos?.message || datos?.error_description || `Error ${r.status}`), { estado: r.status, codigo: datos?.code });
      return datos;
    } finally { clearTimeout(reloj); }
  }

  const aSesion = d => ({ token: d.access_token, refresco: d.refresh_token, id: d.user.id,
    usuario: d.user.email.split('@')[0], caduca: Date.now() + (d.expires_in - 60) * 1000 });
  let renovando;
  async function alDia() {
    if (!sesion) throw new Error('Entra con tu cuenta.');
    if (Date.now() < sesion.caduca) return;
    // Una sola renovación a la vez: cada clave de refresco vale para un solo uso
    renovando ||= (async () => {
      const vieja = sesion;
      try {
        sesion = null;
        const d = await llamar('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', cuerpo: { refresh_token: vieja.refresco } });
        guardarSesion(aSesion(d));
      } catch (e) {
        // Sin cobertura se conserva la sesión; solo se cierra si el servidor la rechaza
        sesion = vieja;
        if (e.estado >= 400 && e.estado < 500) { guardarSesion(null); pintar(); throw new Error('La sesión ha caducado. Vuelve a entrar.'); }
        throw e;
      }
    })().finally(() => { renovando = null; });
    await renovando;
  }

  // ---------- Subir ----------
  async function subir(tipo, nombre, datos) {
    await alDia();
    await llamar('/rest/v1/rutas?on_conflict=user_id,tipo,nombre', { metodo: 'POST',
      prefer: 'resolution=merge-duplicates', cuerpo: { user_id: sesion.id, tipo, nombre: nombre.slice(0, 300), datos } });
  }
  // Las hojas guardadas son HTML: no se suben, para que nadie pueda colar código al admin
  const subirPlan = g => subir('plan', g.titulo, { estado: g.estado, rutas: g.rutas });
  const subirHecha = x => subir('hecha', `${x.fecha} ${x.nombre}`, { fecha: x.fecha, nombre: x.nombre, km: x.km, sube: x.sube });
  const avisar = t => { const n = document.querySelector('.cuenta .nota'); if (n) n.textContent = t; };
  const alGuardar = (tipo, dato) => {
    if (!sesion) return;
    (tipo === 'plan' ? subirPlan : subirHecha)(dato).then(pintar, () => avisar('La última ruta no se ha podido subir. Usa «Subir las de este móvil».'));
  };

  // ---------- Pantalla ----------
  const caja = crear('details', '', 'cuenta');
  function formulario() {
    // No es un <form>: está dentro del de la ruta y al entrar se ponía a calcular
    const form = crear('div', '', 'grupoForm');
    const campo = (texto, tipo, auto) => {
      const l = crear('label', texto), i = crear('input');
      i.type = tipo;
      i.autocomplete = auto;
      i.autocapitalize = 'none';
      l.append(i);
      form.append(l);
      return i;
    };
    const u = campo('Usuario', 'text', 'username'), c = campo('Contraseña', 'password', 'current-password');
    const nota = crear('p', '', 'nota');
    let nuevo = false;
    const entrar = boton('Entrar', () => enviar(), '');
    const cambiar = boton('Crear una cuenta nueva', () => {
      nuevo = !nuevo;
      entrar.textContent = nuevo ? 'Crear cuenta' : 'Entrar';
      cambiar.textContent = nuevo ? 'Ya tengo cuenta' : 'Crear una cuenta nueva';
      c.autocomplete = nuevo ? 'new-password' : 'current-password';
      nota.textContent = nuevo ? 'Usuario de 3 a 20 letras o números y contraseña de 8 o más. Apúntala: no se puede recuperar por correo.' : '';
    });
    form.append(entrar, cambiar, nota, crear('small', 'El administrador de la app puede ver las rutas guardadas en las cuentas.'));
    form.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); enviar(); }
    });
    async function enviar() {
      if (entrar.disabled) return;
      const usuario = u.value.trim().toLowerCase();
      if (!/^[a-z0-9](?:[a-z0-9_-]{1,18})[a-z0-9]$/.test(usuario)) { nota.textContent = 'Usuario: de 3 a 20 letras sin tildes o números.'; return; }
      if (nuevo && c.value.length < 8) { nota.textContent = 'La contraseña necesita 8 caracteres o más.'; return; }
      entrar.disabled = true;
      nota.textContent = 'Un momento…';
      try {
        // Supabase pide un correo: se forma uno a partir del usuario y no se envía nada
        const d = await llamar(nuevo ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password',
          { metodo: 'POST', cuerpo: { email: `${usuario}@domman25.github.io`, password: c.value } });
        if (!d.access_token) throw new Error('Falta desactivar «Confirm email» en Supabase.');
        guardarSesion(aSesion(d));
        pintar();
      } catch (error) {
        const m = error.message;
        nota.textContent = /already registered/i.test(m) ? 'Ese usuario ya existe.'
          : /invalid login/i.test(m) ? 'Usuario o contraseña incorrectos.'
          : /not confirmed/i.test(m) ? 'Falta desactivar «Confirm email» en Supabase.'
          : error.name === 'AbortError' || error.name === 'TypeError' ? 'Sin conexión. Inténtalo otra vez.'
          : `No se ha podido: ${m}`;
        entrar.disabled = false;
      }
    }
    return form;
  }

  function fila(r) {
    const d = crear('details'), x = r.datos || {};
    d.append(crear('summary', r.tipo === 'hecha'
      ? `✓ ${x.fecha}: ${x.nombre} · ${Number(x.km || 0).toFixed(1)} km, +${Number(x.sube) || 0} m`
      : `⭐ ${r.nombre}`));
    if (r.tipo === 'plan') {
      const validas = (Array.isArray(x.rutas) ? x.rutas : []).filter(c => Array.isArray(c) && c.length > 1 &&
        c.every(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])));
      validas.forEach((c, i) => d.append(boton(`🧭 Seguir recorrido ${i + 1}`,
        () => window.seguirRuta({ geometry: { coordinates: c } }, r.nombre))));
      if (x.estado?.valores) d.append(boton('Cambiar datos y recalcular', () => {
        try { window.restaurarPlan(x.estado); } catch { avisar('Ese plan está incompleto.'); }
      }));
    }
    if (r.user_id === sesion.id) d.append(boton('Borrar de mi cuenta', async () => {
      if (!confirm('¿Borrar esta ruta de tu cuenta?')) return;
      try {
        await alDia();
        await llamar(`/rest/v1/rutas?id=eq.${encodeURIComponent(r.id)}`, { metodo: 'DELETE' });
        pintar();
      } catch { avisar('No se ha podido borrar.'); }
    }));
    return d;
  }

  async function subirTodo(b) {
    b.disabled = true;
    try {
      for (const g of leer('misRutas', [])) await subirPlan(g);
      for (const x of leer('diario', [])) await subirHecha(x);
      await pintar();
      avisar('Subidas.');
    } catch { avisar('No se han podido subir todas. Inténtalo otra vez.'); b.disabled = false; }
  }

  let vuelta = 0;
  async function pintar() {
    const esta = ++vuelta;
    caja.textContent = '';
    if (!sesion) {
      caja.append(crear('summary', '👤 Entrar o crear cuenta'), formulario());
      return;
    }
    const titulo = crear('summary', `👤 ${sesion.usuario}`), lista = crear('div'), nota = crear('p', 'Cargando…', 'nota');
    const salir = boton('Cerrar sesión', () => {
      llamar('/auth/v1/logout?scope=local', { metodo: 'POST' }).catch(() => {});
      guardarSesion(null);
      pintar();
    });
    const todo = boton('⬆ Subir las de este móvil', () => subirTodo(todo));
    caja.append(titulo, nota, lista, todo, salir);
    try {
      await alDia();
      const yo = await llamar(`/rest/v1/perfiles?id=eq.${sesion.id}&select=es_admin`);
      esAdmin = Boolean(yo[0]?.es_admin);
      const rutas = await llamar('/rest/v1/rutas?select=id,user_id,tipo,nombre,datos,perfiles(usuario)&order=creada.desc&limit=200');
      if (esta !== vuelta) return;
      nota.textContent = rutas.length ? '' : 'Aún no hay rutas guardadas. Se suben al pulsar «Guardar plan» o «Hecha».';
      if (!esAdmin) { lista.append(...rutas.map(fila)); return; }
      titulo.textContent = `👤 ${sesion.usuario} (admin)`;
      const porUsuario = new Map();
      rutas.forEach(r => {
        const quien = r.perfiles?.usuario || '¿?';
        porUsuario.set(quien, [...(porUsuario.get(quien) || []), r]);
      });
      porUsuario.forEach((suyas, quien) => lista.append(crear('h3', `${quien} (${suyas.length})`), ...suyas.map(fila)));
    } catch (e) {
      if (esta !== vuelta || !sesion) return;
      nota.textContent = e.codigo === 'PGRST205' ? 'Falta ejecutar el texto SQL en Supabase.' : 'No se han podido cargar tus rutas. Revisa la conexión.';
    }
  }

  window.cuenta = { alGuardar };
  document.querySelector('.paso[data-paso="1"] .mias').before(caja);
  pintar();
})();
