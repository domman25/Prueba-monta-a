// Orden de la web: inicio en dos pestañas y resultados con lo secundario plegado
(() => {
  const crear = (etiqueta, texto, clase) => {
    const x = document.createElement(etiqueta);
    if (texto) x.textContent = texto;
    if (clase) x.className = clase;
    return x;
  };

  // ---------- Inicio ----------
  const paso1 = document.querySelector('.paso[data-paso="1"]');
  const paso2 = document.querySelector('.paso[data-paso="2"]');
  const sorpresa = paso1.querySelector('.sorpresa');
  const planear = crear('div', '', 'panel-planear');
  planear.append(paso1.querySelector('.modos'), paso1.querySelector('.grupo'), document.getElementById('siguiente'));

  const pestanas = crear('div', '', 'inicio-pestanas');
  const botones = ['Planear ruta', 'Sorpréndeme'].map((texto, i) => {
    const b = crear('button', texto);
    b.type = 'button';
    b.onclick = () => mostrar(i);
    pestanas.append(b);
    return b;
  });
  function mostrar(i) {
    planear.hidden = i !== 0;
    sorpresa.hidden = i !== 1;
    botones.forEach((b, n) => { b.classList.toggle('activo', n === i); b.setAttribute('aria-pressed', n === i); });
  }

  const mias = crear('details', '', 'mias');
  const rutas = document.getElementById('misRutas');
  const gpx = [...paso1.querySelectorAll(':scope > button')].find(b => b.textContent.includes('GPX'));
  mias.append(crear('summary', 'Mis rutas y GPX'), rutas, gpx);

  paso1.querySelector(':scope > h2')?.remove();
  paso1.prepend(pestanas, planear, sorpresa, mias);
  sorpresa.open = true;
  mostrar(0);

  // Quién va se pregunta junto al resto del grupo
  paso2.querySelector('h2').after(paso1.querySelector('.quien') || document.querySelector('.quien'));

  // ---------- Resultados ----------
  const PLEGADAS = ['Tu horario', 'Referencias', 'Senderos', 'Reparto', 'Si hay que abandonar', 'El mejor día'];
  const ORDEN = ['Tu recorrido', 'Ruta importada', '', '●', 'Hora límite', 'Tu horario', 'Senderos', 'Referencias',
    'Avisos de AEMET', 'Nieve', 'Parte', 'El mejor día', 'Mochila', 'Reparto',
    'Dónde dejar', 'Contacto', 'Si hay que abandonar', 'Seguridad', 'Dossier'];
  const titulo = t => t.querySelector('h2')?.textContent.trim() || '';
  // Las tarjetas de ruta y de día empiezan por el punto de color
  const puesto = t => {
    if (t.classList.contains('elegir')) return ORDEN.indexOf('');
    if (t.querySelector('[data-gpx], .mapaR')) return ORDEN.indexOf('●');
    const i = ORDEN.findIndex(x => x && titulo(t).startsWith(x));
    return i < 0 ? ORDEN.indexOf('●') : i;
  };

  function ordenar() {
    const tarjetas = [...document.querySelectorAll('#resumen > .tarjeta')];
    tarjetas.map((t, i) => ({ t, i, p: puesto(t) })).sort((a, b) => a.p - b.p || a.i - b.i)
      .forEach(x => resumen.append(x.t));
    tarjetas.forEach(t => {
      if (PLEGADAS.some(x => titulo(t).startsWith(x))) {
        t.classList.add('plegable', 'cerrada');
        const h = t.querySelector('h2');
        h.tabIndex = 0;
        h.setAttribute('role', 'button');
        h.setAttribute('aria-expanded', 'false');
      }
      const cifras = t.querySelector('.cifras.claves'), vuelo = t.querySelector('.mapaR + button');
      if (cifras && vuelo) cifras.after(vuelo);
      // Lo mismo, y mejor, está en «Contacto de seguridad»
      if (titulo(t) === 'Seguridad') t.classList.add('sobra');
    });
  }

  function abrir(e) {
    const h = e.target.closest('.plegable > h2');
    if (!h) return;
    const cerrada = h.parentElement.classList.toggle('cerrada');
    h.setAttribute('aria-expanded', String(!cerrada));
  }
  resumen.addEventListener('click', abrir);
  resumen.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('.plegable > h2')) { e.preventDefault(); abrir(e); }
  });

  // La hora límite enseña solo la ruta elegida arriba
  function soloElegida() {
    const activa = document.querySelector('#resumen .elegir button.activo')?.textContent;
    const limite = [...document.querySelectorAll('#resumen > .tarjeta')].find(t => titulo(t) === 'Hora límite');
    const lotes = [...(limite?.querySelectorAll('.lote') || [])];
    const hay = lotes.some(l => l.firstChild.textContent.startsWith(activa + ':'));
    lotes.forEach(l => l.hidden = hay && !l.firstChild.textContent.startsWith(activa + ':'));
  }
  resumen.addEventListener('click', e => { if (e.target.closest('.elegir button')) soloElegida(); });
  new MutationObserver(soloElegida).observe(resumen, { childList: true, subtree: true });

  const anterior = finalizar;
  finalizar = async t => {
    const listo = anterior(t);  // todas las tarjetas se crean antes de la primera espera
    ordenar();
    await listo;
  };
})();
