// Fuentes oficiales y abiertas: montaña y aludes (AEMET), parques (IGN), incendios (NASA) y refugios (Refuges.info)
(() => {
  const crear = (etiqueta, texto, clase) => {
    const x = document.createElement(etiqueta);
    if (texto) x.textContent = texto;
    if (clase) x.className = clase;
    return x;
  };

  // ---------- AEMET: parte de montaña y aludes (los deja GitHub cada pocas horas) ----------
  const PARTE = 'https://raw.githubusercontent.com/domman25/Prueba-monta-a/datos/montana.json';
  // [código, nombre, oeste, sur, este, norte, boletín de aludes]
  const MACIZOS = [
    ['peu1', 'Picos de Europa', -5.2, 43.05, -4.5, 43.35],
    ['nav1', 'Pirineo Navarro', -1.8, 42.75, -0.73, 43.15, '1'],
    ['arn1', 'Pirineo Aragonés', -0.85, 42.45, 0.75, 42.95, '1'],
    ['cat1', 'Pirineo Catalán', 0.68, 42.2, 2.6, 42.9, '0'],
    ['rio1', 'Ibérica Riojana', -3.35, 41.9, -2.4, 42.35],
    ['arn2', 'Ibérica Aragonesa', -2.1, 40.0, -0.4, 41.9],
    ['mad2', 'Guadarrama y Somosierra', -4.45, 40.6, -3.35, 41.25],
    ['gre1', 'Sierra de Gredos', -5.9, 40.15, -4.75, 40.45],
    ['nev1', 'Sierra Nevada', -3.65, 36.9, -2.8, 37.25]];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const diaLocal = f => f.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const sumar = (f, n) => new Date(Date.parse(f) + n * 86400000).toISOString().slice(0, 10);
  const bonita = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

  // AEMET deja publicados boletines viejos: solo vale el de los dos últimos días
  function reciente(texto) {
    const m = String(texto).match(/(\d{1,2}) de (\w+) de (\d{4})/);
    if (!m) return false;
    const fecha = Date.UTC(+m[3], MESES.indexOf(m[2].toLowerCase()), +m[1]);
    const edad = (Date.parse(diaLocal(new Date())) - fecha) / 86400000;
    return edad >= 0 && edad <= 2;
  }

  function diaDeParte(x, fecha) {
    const caja = crear('div');
    caja.append(crear('h3', bonita(fecha)));
    const secciones = (Array.isArray(x) ? x[0] : x)?.seccion || [];
    const de = n => secciones.find(s => s.nombre === n);
    (de('prediccion')?.apartado || []).forEach(a => {
      const p = crear('p');
      p.append(crear('b', a.cabecera + ': '), a.texto);
      caja.append(p);
    });
    const libres = (de('atmosferalibre')?.apartado || []).map(a => `${a.cabecera}: ${a.texto}`);
    const sitios = (de('sensacion_termica')?.lugar || []).map(l =>
      `${l.nombre} (${l.altitud}): ${l.minima} / ${l.maxima} °C, sensación ${l.stminima} / ${l.stmaxima}`);
    if (libres.length + sitios.length) {
      const mas = crear('details'), ul = crear('ul');
      mas.append(crear('summary', 'Cumbres y temperaturas'), ul);
      [...libres, ...sitios].forEach(t => ul.append(crear('li', t)));
      caja.append(mas);
    }
    return caja;
  }

  async function parte(caja, macizos, fecha, dias) {
    let d;
    try { d = await pedir(PARTE, 10000); } catch { /* se avisa abajo */ }
    if (!d || Date.now() - Date.parse(d.actualizado) > 12 * 3600e3) {
      caja.textContent = 'Ahora no tengo el parte de montaña. Míralo en aemet.es antes de salir.';
      return;
    }
    caja.textContent = '';
    const emitido = diaLocal(new Date(d.actualizado)), fin = sumar(fecha, dias - 1);
    macizos.forEach(([codigo, nombre, , , , , alud]) => {
      caja.append(crear('h3', nombre));
      const texto = alud !== undefined && d.aludes?.[alud];
      if (alud !== undefined) {
        // El boletín «navarro y aragonés» a veces solo habla de Navarra
        if (texto && reciente(texto) && (codigo !== 'arn1' || /arag[oó]n|huesca/i.test(texto))) {
          const det = crear('details'), pre = crear('p', texto);
          pre.style.whiteSpace = 'pre-line';
          det.append(crear('summary', '⚠️ Boletín de aludes'), pre);
          caja.append(det);
        } else caja.append(crear('p', 'AEMET no tiene un boletín de aludes reciente para esta zona. Con nieve, eso no significa que no haya peligro.'));
      }
      const validos = Object.entries(d.montana?.[codigo] || {})
        .map(([n, x]) => [sumar(emitido, Number(n)), x]).filter(([f]) => f >= fecha && f <= fin);
      if (!validos.length) caja.append(crear('p', 'El parte solo llega a 4 días: vuelve a mirarlo más cerca de la salida.'));
      validos.forEach(([f, x]) => caja.append(diaDeParte(x, f)));
    });
    caja.append(crear('small', '© AEMET'));
  }

  // ---------- IGN: parques nacionales y naturales ----------
  async function parquesEn(puntos) {
    const geo = JSON.stringify({ points: puntos.map(q => [q[0], q[1]]), spatialReference: { wkid: 4326 } });
    const listas = await Promise.all(['ParquesNacionales', 'ParquesNaturales'].map(tipo =>
      pedir(`https://nco.ign.es/server/rest/services/nco/${tipo}/MapServer/1/query?geometry=${encodeURIComponent(geo)}` +
        '&geometryType=esriGeometryMultipoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=nombre&returnGeometry=false&f=json', 12000)
        .then(d => {
          if (!d.features) throw new Error('sin datos');
          return d.features.map(f => `${tipo === 'ParquesNacionales' ? 'Parque Nacional' : 'Parque Natural'}: ${f.attributes.nombre}`);
        })));
    return [...new Set(listas.flat())];
  }

  async function parques(caja, rutas, travesia) {
    const c = rutas.flatMap(r => r.geometry.coordinates);
    const paso = Math.max(1, Math.floor(c.length / 60));
    const noches = travesia ? rutas.slice(0, -1).map(r => r.geometry.coordinates.at(-1)) : [];
    try {
      const [todos_, ...porNoche] = await Promise.all([
        parquesEn(c.filter((_, i) => i % paso === 0 || i === c.length - 1)), ...noches.map(q => parquesEn([q]))]);
      caja.textContent = '';
      if (todos_.length) {
        const ul = crear('ul');
        todos_.forEach(n => ul.append(crear('li', n.replace(/: (Parque (Nacional|Natural) )/, ': '))));
        caja.append(crear('p', 'La ruta pasa por:'), ul, crear('p', 'Tienen normas propias de acampada, fuego y perros. Consúltalas antes de ir.'));
      } else caja.append(crear('p', 'No pasa por ningún parque nacional ni natural. Puede haber otras zonas protegidas.'));
      porNoche.forEach((l, n) => {
        if (l.length) caja.append(crear('p', `⚠️ La noche ${n + 1} cae dentro de un parque: no des por hecho que se pueda vivaquear.`));
      });
    } catch {
      caja.textContent = 'No he podido consultar los parques. Vuelve a calcular en un minuto.';
    }
  }

  // ---------- NASA FIRMS: focos de calor vistos por satélite ----------
  const FUEGOS = 'https://raw.githubusercontent.com/domman25/Prueba-monta-a/datos/incendios.json';
  const RADIO = 10000;

  async function incendios(caja, rutas, fecha) {
    let d;
    try { d = await pedir(FUEGOS, 10000); } catch { /* se avisa abajo */ }
    if (!d || Date.now() - Date.parse(d.actualizado) > 12 * 3600e3) {
      caja.textContent = 'Ahora no tengo datos de incendios. Si es época de riesgo, consulta el 112 de la comunidad.';
      return;
    }
    const c = rutas.flatMap(r => r.geometry.coordinates);
    const paso = Math.max(1, Math.floor(c.length / 400));
    const muestra = c.filter((_, i) => i % paso === 0 || i === c.length - 1);
    const cerca = d.focos.map(([lat, lon, hora]) => ({ lat, lon, hora,
      m: muestra.reduce((min, q) => Math.min(min, metrosEntre(q, [lon, lat])), Infinity) }))
      .filter(f => f.m <= RADIO).sort((a, b) => a.m - b.m);
    caja.textContent = '';
    if (cerca.length) {
      const f = cerca[0];
      const cuando = new Date(f.hora).toLocaleString('es-ES', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
      const aviso = crear('p'), mapa = crear('a', 'Verlo en el mapa de la NASA');
      aviso.append(crear('strong', `🔥 Hay ${cerca.length} ${cerca.length === 1 ? 'foco' : 'focos'} de calor a menos de 10 km. ` +
        `El más cercano, a ${(f.m / 1000).toFixed(1)} km (${cuando}).`));
      mapa.href = `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${f.lon},${f.lat},12z`;
      mapa.target = '_blank';
      mapa.rel = 'noopener';
      caja.append(aviso, crear('p', 'Puede ser un incendio, una quema o una industria. Compruébalo antes de salir y, si ves humo, llama al 112.'), mapa);
      const primera = todos('#resumen .tarjeta')[0];
      if (primera) {
        const b = crear('button', '🔥 Focos de calor cerca: ver aviso', 'alerta');
        b.type = 'button';
        b.onclick = () => ver('ruta');
        primera.append(b);
      }
    } else caja.append(crear('p', 'El satélite no ha visto focos a menos de 10 km en las últimas 48 horas. Puede no ver fuegos pequeños o tapados por nubes.'));
    if (fecha && Date.parse(fecha) - Date.now() > 2 * 86400000)
      caja.append(crear('p', 'Es la situación de ahora: vuelve a mirarlo el día antes.'));
    caja.append(crear('small', 'NASA FIRMS'));
  }

  function anadirTarjeta(titulo, pestana) {
    const t = crear('section', '', 'tarjeta'), caja = crear('div', 'Consultando…');
    t.dataset.tab = pestana;
    t.hidden = todos('#pestanas button.activo')[0]?.dataset.ver !== pestana;
    t.append(crear('h2', titulo), caja);
    const antes = [...document.querySelectorAll('#resumen > .tarjeta')].find(x =>
      /^(Parte del tiempo|Referencias)/.test(x.querySelector('h2')?.textContent) && x.dataset.tab === pestana);
    antes ? antes.before(t) : resumen.append(t);
    return caja;
  }

  const anterior = finalizar;
  finalizar = async titulo => {
    const rutas = guardadas.slice(), travesia = modo === 'travesia';
    const listo = anterior(titulo);
    if (rutas.length) {
      const c = rutas.flatMap(r => r.geometry.coordinates);
      const macizos = MACIZOS.filter(([, , o, s, e, n]) => c.some(q => q[0] >= o && q[0] <= e && q[1] >= s && q[1] <= n));
      const fecha = valor('fecha');
      if (macizos.length && fecha)
        parte(anadirTarjeta('Parte de montaña (AEMET)', 'tiempo'), macizos, fecha, Number(valor('dias')) || 1);
      parques(anadirTarjeta('Parques protegidos', 'ruta'), rutas, travesia);
      incendios(anadirTarjeta('Incendios activos', 'ruta'), rutas, fecha);
    }
    await listo;
  };

  // ---------- Refuges.info: refugios y cabañas, sobre todo en los Pirineos ----------
  async function refugiosAbiertos(sur, oeste, norte, este) {
    if (norte < 41.8 || este < -2.2) return [];  // fuera de su zona apenas tiene datos
    try {
      const d = await pedir(`https://www.refuges.info/api/bbox?bbox=${oeste},${sur},${este},${norte}` +
        '&type_points=7,10,9&format=geojson&detail=simple&nb_points=200', 8000);
      return d.features.filter(f => !/détrui|fermé/i.test(f.properties.etat?.valeur || '')).map(f => {
        const p = f.properties, [lon, lat] = f.geometry.coordinates, grande = p.type.id !== 7;
        return { clase: 'refugio', lon, lat, nombre: p.nom, grande, dormir: grande || Number(p.places?.valeur) > 0,
          tipo: `${p.type.id === 10 ? 'Refugio gestionado' : p.type.id === 9 ? 'Albergue' : 'Cabaña libre'} (Refuges.info)`,
          gestor: '', telefono: '' };
      });
    } catch {
      return [];
    }
  }
  // Se añaden los que no estén ya en OpenStreetMap
  const juntar = (lista, extra) => lista.concat(extra.filter(x =>
    !lista.some(y => y.clase !== 'pueblo' && metrosEntre([x.lon, x.lat], [y.lon, y.lat]) < 150)));

  const refugiosBase = buscarRefugios;
  buscarRefugios = async rutas => {
    const c = rutas.flatMap(r => r.geometry.coordinates);
    const lats = c.map(x => x[1]), lons = c.map(x => x[0]);
    const [base, extra] = await Promise.all([refugiosBase(rutas),
      refugiosAbiertos(Math.min(...lats) - 0.03, Math.min(...lons) - 0.03, Math.max(...lats) + 0.03, Math.max(...lons) + 0.03)]);
    return base === null && !extra.length ? null : juntar(base || [], extra);
  };
  const zonaBase = lugaresZona;
  lugaresZona = async (centro, radio) => {
    const dLat = radio / 111000, dLon = dLat / Math.cos(centro.lat * Math.PI / 180);
    const [base, extra] = await Promise.all([zonaBase(centro, radio),
      refugiosAbiertos(centro.lat - dLat, centro.lon - dLon, centro.lat + dLat, centro.lon + dLon)]);
    return base === null ? null : juntar(base, extra);
  };
})();
