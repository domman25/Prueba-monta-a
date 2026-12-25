// Diario de rutas, mi material, calendario y ficha de bolsillo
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
  const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const hoy = () => new Date().toLocaleDateString('sv-SE');
  const fechaLarga = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const bajar = (nombre, tipo, texto) => {
    const a = crear('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
    a.download = nombre;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // ---------- C. Diario ----------
  const diario = crear('details', '', 'diario');
  function pintarDiario() {
    const lista = leer('diario', []);
    diario.textContent = '';
    diario.append(crear('summary', `Mi diario (${lista.length})`));
    if (!lista.length) {
      diario.append(crear('p', 'Cuando termines una ruta, pulsa «Hecha» o guárdala desde la grabación.'));
      return;
    }
    const suma = (l, k) => l.reduce((s, x) => s + x[k], 0);
    const anio = hoy().slice(0, 4), deEste = lista.filter(x => x.fecha.startsWith(anio));
    diario.append(crear('p', `En ${anio}: ${deEste.length} ${deEste.length === 1 ? 'ruta' : 'rutas'}, ${suma(deEste, 'km').toFixed(1)} km y ${suma(deEste, 'sube')} m de subida.`),
      crear('p', `En total: ${lista.length} ${lista.length === 1 ? 'ruta' : 'rutas'}, ${suma(lista, 'km').toFixed(1)} km y ${suma(lista, 'sube')} m.`));
    const ul = crear('ul');
    lista.forEach((x, n) => {
      const li = crear('li', `${fechaLarga(x.fecha)}: ${x.nombre} · ${x.km.toFixed(1)} km, +${x.sube} m `);
      li.append(boton('Quitar', () => {
        if (!confirm(`¿Quitar «${x.nombre}» del diario?`)) return;
        lista.splice(n, 1);
        escribir('diario', lista);
        pintarDiario();
        diario.open = true;
      }));
      ul.append(li);
    });
    diario.append(ul);
  }
  window.diario = {
    anadir(entrada) {
      const lista = leer('diario', []);
      // La misma ruta el mismo día no se apunta dos veces
      const igual = lista.findIndex(x => x.fecha === entrada.fecha && x.nombre === entrada.nombre);
      if (igual >= 0) lista.splice(igual, 1);
      lista.unshift(entrada);
      lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
      const bien = escribir('diario', lista);
      window.cuenta?.alGuardar('hecha', entrada);
      pintarDiario();
      return bien;
    }
  };

  // ---------- E. Mi material ----------
  const HABITUAL = ['Mochila', 'Chubasquero cortavientos', 'Ropa de abrigo', 'Frontal', 'Móvil', 'Botiquín',
    'Gorro y guantes', 'Manta térmica', 'Bastones', 'Botas impermeables de suela rígida',
    'Crampones (o microcrampones en terreno suave)', 'Guantes impermeables y un par de repuesto', 'Gorro y braga de cuello',
    'Polainas', 'Gafas de sol y crema (la nieve refleja mucho)', 'Plumífero y manta térmica', 'Termo con bebida caliente'];
  const material = crear('details', '', 'material');
  const tengo = () => new Set(leer('tengo', []));
  const marcar = (nombre, si) => {
    const s = tengo();
    si ? s.add(nombre) : s.delete(nombre);
    escribir('tengo', [...s]);
  };
  function pintarMaterial() {
    const s = tengo(), propios = leer('propios', []);
    const todo = [...new Set([...HABITUAL, ...propios, ...s])];
    const abierto = material.open;
    material.textContent = '';
    material.append(crear('summary', `Mi material (tengo ${s.size})`), crear('p', 'Marca lo que ya tienes.'));
    const ul = crear('ul', '', 'lista');
    todo.forEach(x => {
      const li = crear('li'), et = crear('label'), c = crear('input');
      c.type = 'checkbox';
      c.checked = s.has(x);
      c.onchange = () => {
        marcar(x, c.checked);
        material.querySelector('summary').textContent = `Mi material (tengo ${tengo().size})`;
        const caja = material.parentElement?.querySelector('.faltan');
        if (caja) teFalta(caja);
      };
      et.append(c, crear('span', x));
      li.append(et);
      ul.append(li);
    });
    const nuevo = crear('input');
    nuevo.placeholder = 'Añadir otra cosa';
    nuevo.setAttribute('aria-label', 'Añadir material');
    material.append(ul, nuevo, boton('Añadir', () => {
      const v = nuevo.value.trim().slice(0, 60);
      if (!v) return;
      escribir('propios', [...new Set([...propios, v])]);
      marcar(v, true);
      pintarMaterial();
    }));
    material.open = abierto;
  }
  function teFalta(caja) {
    const listas = [...document.querySelectorAll('#resumen > .tarjeta h3')]
      .filter(h => h.textContent === 'Equipo' || h.textContent.startsWith('Equipo de invierno'))
      .flatMap(h => [...h.nextElementSibling.querySelectorAll('span')].map(x => x.textContent));
    const s = tengo(), faltan = [...new Set(listas)].filter(x => !s.has(x));
    caja.textContent = '';
    const h2 = caja.parentElement?.querySelector('h2');
    if (h2) h2.textContent = `Te falta (${faltan.length})`;
    if (!faltan.length) { caja.append(crear('p', '✅ Tienes todo el equipo de la lista.')); return; }
    faltan.forEach(x => {
      const fila = crear('div', '', 'falta');
      fila.append(crear('span', x), boton('Lo tengo', () => { marcar(x, true); pintarMaterial(); teFalta(caja); }));
      caja.append(fila);
    });
  }

  // ---------- Datos de la ruta elegida ----------
  function elegida(rutas) {
    const n = Number(document.querySelector('#resumen .tarjeta:not(.aparte) [data-gpx]')?.dataset.gpx || 0);
    const travesia = modo === 'travesia';
    const usadas = travesia ? rutas : [rutas[n] || rutas[0]];
    let sube = 0, horasRuta = 0;
    usadas.forEach(r => {
      let s = 0;
      try { s = desniveles(r.geometry.coordinates).sube; } catch { /* sin alturas */ }
      const andando = (r.distance / 4500 + s / 600) * ritmo();
      sube += s;
      horasRuta += andando + Math.floor(andando) * 10 / 60;
    });
    return { usadas, sube: Math.round(sube), horas: horasRuta, travesia,
      km: usadas.reduce((s, r) => s + r.distance, 0) / 1000 };
  }

  // ---------- G. Calendario ----------
  function calendario(rutas, titulo) {
    const d = elegida(rutas), fecha = valor('fecha') || hoy(), hora = valor('hora') || '09:00';
    const ini = new Date(`${fecha}T${hora}`);
    const fin = new Date(ini);
    if (d.travesia) fin.setDate(fin.getDate() + d.usadas.length - 1);
    fin.setMinutes(fin.getMinutes() + Math.round((d.travesia ? d.horas / d.usadas.length : d.horas) * 60));
    const sello = x => `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, '0')}${String(x.getDate()).padStart(2, '0')}T` +
      `${String(x.getHours()).padStart(2, '0')}${String(x.getMinutes()).padStart(2, '0')}00`;
    const limpia = t => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    const [lon, lat] = d.usadas[0].geometry.coordinates[0];
    bajar('salida.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rutas//ES', 'BEGIN:VEVENT',
      `UID:${Date.now()}@rutas`, `DTSTAMP:${sello(new Date())}`, `DTSTART:${sello(ini)}`, `DTEND:${sello(fin)}`,
      `SUMMARY:${limpia('Ruta: ' + titulo)}`, `LOCATION:${limpia(lat.toFixed(5) + ', ' + lon.toFixed(5))}`,
      `DESCRIPTION:${limpia(`${d.km.toFixed(1)} km, +${d.sube} m.\nSalida: https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`)}`,
      'BEGIN:VALARM', 'TRIGGER:-PT12H', 'ACTION:DISPLAY', 'DESCRIPTION:Prepara la mochila', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
  }

  // ---------- H. Ficha de bolsillo ----------
  function ficha(rutas, titulo) {
    const d = elegida(rutas), capa = crear('div', '', 'ficha');
    const hoja = crear('div', '', 'hoja');
    const fecha = valor('fecha'), coords = ([lon, lat]) => `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    const linea = (nombre, texto) => { const p = crear('p'); p.append(crear('strong', nombre + ': '), texto); hoja.append(p); };
    hoja.append(crear('h2', titulo));
    linea('Día', `${fecha ? fechaLarga(fecha) : 'sin fecha'}, salida ${valor('hora') || '09:00'}, ${valor('personas') || 1} personas`);
    linea('Ruta', `${d.km.toFixed(1)} km, +${d.sube} m, unas ${horas(d.horas)}`);
    linea('Salida', coords(d.usadas[0].geometry.coordinates[0]));
    const contacto = leer_texto('contacto');
    linea('Emergencias', '112' + (contacto ? ` · Contacto: ${contacto}` : ''));
    const visible = l => !l.hidden;
    const tarjetaDe = t => [...document.querySelectorAll('#resumen > .tarjeta')].find(x => x.querySelector('h2')?.textContent.startsWith(t));
    const seccion = (nombre, elementos) => {
      if (!elementos.length) return;
      hoja.append(crear('h3', nombre));
      const ul = crear('ul');
      elementos.forEach(t => ul.append(crear('li', t)));
      hoja.append(ul);
    };
    seccion('Hora límite', [...(tarjetaDe('Hora límite')?.querySelectorAll('.lote') || [])].filter(visible)
      .map(l => [...l.children].map(x => x.textContent).join('. ').replace(/\.\./g, '.')));
    seccion('Para abandonar', [...(tarjetaDe('Si hay que abandonar')?.querySelectorAll('li') || [])]
      .map(li => li.textContent.replace('Ver en el mapa', '').trim()));
    const puntos = d.usadas.flatMap(r => r.geometry.coordinates);
    const k = Math.cos(puntos[0][1] * Math.PI / 180);
    const p = puntos.map(q => [q[0] * k, -q[1]]);
    const x0 = Math.min(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1]));
    const s = 100 / Math.max(Math.max(...p.map(q => q[0])) - x0, Math.max(...p.map(q => q[1])) - y0, 1e-6);
    const forma = crear('div');
    forma.innerHTML = `<svg viewBox="-5 -5 110 110"><polyline points="${p.map(q => `${((q[0] - x0) * s).toFixed(1)},${((q[1] - y0) * s).toFixed(1)}`).join(' ')}"/>` +
      `<circle cx="${((p[0][0] - x0) * s).toFixed(1)}" cy="${((p[0][1] - y0) * s).toFixed(1)}" r="3"/></svg>`;
    hoja.append(forma, crear('h3', 'Puntos del camino'));
    // Como mucho veinte filas para que quepa en una hoja
    const cada = Math.max(1, Math.ceil(d.km / 20));
    const tabla = crear('table');
    let hecho = 0, toca = 0;
    puntos.forEach((q, i) => {
      if (i) hecho += metrosEntre(puntos[i - 1], q) / 1000;
      if (hecho >= toca || i === puntos.length - 1) {
        const tr = crear('tr');
        [`km ${hecho.toFixed(1)}`, coords(q), q[2] ? `${Math.round(q[2])} m` : ''].forEach(t => tr.append(crear('td', t)));
        tabla.append(tr);
        toca += cada;
      }
    });
    hoja.append(tabla);
    const mandos = crear('div', '', 'mandos');
    mandos.append(boton('🖨️ Imprimir o guardar PDF', () => {
      document.body.classList.add('imprimiendo-ficha');
      window.print();
    }, ''), boton('✕ Cerrar', () => { capa.remove(); document.body.classList.remove('imprimiendo-ficha'); }));
    capa.append(mandos, hoja);
    document.body.append(capa);
  }
  const leer_texto = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  addEventListener('afterprint', () => document.body.classList.remove('imprimiendo-ficha'));

  // ---------- En la pantalla ----------
  const paso1 = document.querySelector('.paso[data-paso="1"]');
  paso1.append(diario);
  pintarDiario();
  pintarMaterial();

  const anterior = finalizar;
  finalizar = async titulo => {
    const rutas = guardadas.slice();
    const listo = anterior(titulo);
    const acciones = document.querySelector('#resumen .acciones-plan');
    if (acciones && rutas.length) {
      const hecha = boton('✓ Hecha', () => {
        const d = elegida(rutas);
        const bien = window.diario.anadir({ fecha: valor('fecha') && valor('fecha') <= hoy() ? valor('fecha') : hoy(),
          nombre: titulo, km: d.km, sube: d.sube });
        hecha.textContent = bien ? '✓ En el diario' : 'No hay espacio';
      });
      acciones.append(hecha, boton('📅 Calendario', () => calendario(rutas, titulo)), boton('🧾 Ficha', () => ficha(rutas, titulo)));
    }
    const t = crear('section', '', 'tarjeta');
    t.className = 'tarjeta plegable cerrada';
    t.dataset.tab = 'mochila';
    t.hidden = todos('#pestanas button.activo')[0]?.dataset.ver !== 'mochila';
    const caja = crear('div', '', 'faltan');
    const h2 = crear('h2', 'Te falta');
    h2.tabIndex = 0;
    h2.setAttribute('role', 'button');
    h2.setAttribute('aria-expanded', 'false');
    t.append(h2, caja, material);
    const mochila = [...document.querySelectorAll('#resumen > .tarjeta')].find(x => x.querySelector('h2')?.textContent.startsWith('Mochila'));
    if (mochila) {
      mochila.after(t);
      teFalta(caja);
      // El equipo de invierno llega después
      Promise.resolve(window.avisoNieve).then(() => teFalta(caja));
    }
    await listo;
  };
})();
