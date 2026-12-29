import { DURACION, puntos, nivel, reloj, vecinos, creaTablero, precarga, existe, masLarga } from './comun/reglas.js';
import { resumen } from './comun/estadisticas.js';
import * as yo from './cuenta.js';
import { AVATARES, avatar } from './avatares.js';
import { api, cuandoCierren, sal as salDeSala } from './red.js';
import { suena, activa } from './comun/sonido.js';
import * as E from './escena.js';

const $ = id => document.getElementById(id), espera = ms => new Promise(r => setTimeout(r, ms));
const vibra = p => navigator.vibrate?.(p), quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
/** Crea un elemento. El texto entra siempre como texto: los nombres de otros jugadores no pueden colar HTML. */
function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag), { data, attr, ...resto } = props;
  Object.assign(e, resto); Object.assign(e.dataset, data || {}); for (const k in attr) e.setAttribute(k, attr[k]);
  e.append(...hijos.filter(Boolean)); return e;
}
const icono = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#i-${n}`); s.append(u); return s; };
const boton = (texto, clase, onclick) => el('button', { type: 'button', className: `boton ${clase}`, onclick: () => { suena('boton'); onclick(); } }, texto);

const J = { modo: 'solo', tam: Number(localStorage.getItem('boggle_tam')) || 4, letras: [], ruta: [], halladas: [], puntos: 0, visto: 0, listo: false, jugando: false, finEn: 0, reloj: null, ronda: 0, arrastre: null, avisoT: null, tic: 0, sala: null };
if (![4, 5, 6].includes(J.tam)) J.tam = 4;

// ================= Vistas y hueco que deja cada una para el tablero =================
const L = $('lienzo'), depie = () => L.clientHeight > L.clientWidth;
function hueco(v) {
  const w = L.clientWidth, h = L.clientHeight;
  if (v === 'menu' && !depie() && h <= 480) return { x: w * .05, y: 74, w: w * .48, h: h - 104 }; // móvil tumbado: rótulo a la izquierda, menú a la derecha
  if (v === 'menu') { const m = $('menu').offsetHeight + 40; return depie() ? { x: w * .12, y: 84, w: w * .76, h: Math.max(120, h - m - 130) } : { x: w * .14, y: h * .12, w: w * .72, h: Math.max(90, h - m - h * .12 - 40) }; }
  if (v === 'panel') return depie() ? (document.body.dataset.podio ? { x: 24, y: 66, w: w - 48, h: h * .3 - 78 } : { x: 24, y: 76, w: w - 48, h: h * .46 - 92 }) : { x: 40, y: 78, w: w - Math.min(430, w * .38) - Math.max(26, w * .04) - 80, h: h - 110 };
  return depie() ? { x: 10, y: 178, w: w - 20, h: h - 178 - 104 } : { x: w * .24, y: h * .135, w: w * .52, h: h * .835 };
}
function vista(v, ms) { document.body.dataset.vista = v; E.mira(v, hueco, ms); }

// ================= Tablero =================
function ponTablero(letras, tam) {
  clearInterval(J.reloj); J.ronda++;
  Object.assign(J, { letras, tam, ruta: [], halladas: [], puntos: 0, visto: 0, listo: false, jugando: false, arrastre: null, tic: 0 });
  $('vuelos').replaceChildren(); E.limpia();
  const r = J.ronda; E.tablero(letras, tam, () => { if (r === J.ronda) J.listo = true; });
  pintaPuntos(); pintaLista(); pintaTiempo(DURACION); pista(); pintaRecord(); precarga(letras);
}
function pintaRecord(batido) { const m = yo.stats().best[J.tam], n = $('record'); n.className = batido ? 'batido' : ''; n.textContent = batido ? '¡Récord!' : m ? `Récord ${m}` : ''; }
const texto = r => r.map(i => J.letras[i]).join('');

// ================= Palabra =================
function rotulo(clase, color, ...h) { clearTimeout(J.avisoT); const p = $('palabra'); p.className = `en-juego ${clase}`; p.style.setProperty('--c', color || '#fff'); p.style.scale = ''; p.replaceChildren(...h.filter(Boolean)); const ancho = p.scrollWidth, cabe = L.clientWidth * (depie() ? .92 : .56); if (ancho > cabe) p.style.scale = cabe / ancho; }
const pista = () => (J.jugando || J.modo === 'online' ? rotulo('') : rotulo('pista', null, 'El tiempo empieza con tu primera letra'));
function aviso(clase, color, ms, ...h) { rotulo(clase, color, ...h); J.avisoT = setTimeout(pista, ms); }
function pintaRuta() { const n = nivel(J.ruta.length); E.selecciona(J.ruta, n); E.enlaza(J.ruta, n, J.arrastre?.p); }

// ================= Arrastre (en coordenadas de la mesa) =================
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function aSegmento(p, a, b) { const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz, t = q ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / q)) : 0; return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); }
function toca(i) {
  const r = J.ruta;
  if (r.length >= 2 && i === r.at(-2)) r.pop();
  else if (!r.length || (!r.includes(i) && vecinos(r.at(-1), J.tam).includes(i))) r.push(i);
  else return;
  vibra(6); suena('letra', r.length);
  const t = texto(r); rotulo('', E.COLOR[nivel(r.length)], el('span', {}, t.slice(0, -1), el('i', {}, t.at(-1))));
}
L.addEventListener('pointerdown', e => {
  if (document.body.dataset.vista === 'menu') return E.saludaLogo();
  if (document.body.dataset.vista !== 'juego' || (e.pointerType === 'mouse' && e.button) || J.arrastre || !J.listo || (J.modo === 'online' && !J.jugando)) return;
  const p = E.aMesa(e.clientX, e.clientY), i = p ? J.letras.findIndex((_, k) => dist(p, E.posicion(k)) < .54) : -1;
  if (i < 0) return;
  if (!J.jugando) arranca(Date.now() + DURACION * 1000);
  J.arrastre = { id: e.pointerId, p }; J.ruta = [];
  try { L.setPointerCapture(e.pointerId); } catch { /* puntero ya soltado */ }
  toca(i); pintaRuta();
});
L.addEventListener('pointermove', e => {
  if (e.pointerId !== J.arrastre?.id) return;
  const a = J.arrastre.p, p = E.aMesa(e.clientX, e.clientY); if (!p) return; J.arrastre.p = p;
  J.letras.map((_, i) => ({ i, c: E.posicion(i) })).filter(({ c }) => aSegmento(c, a, p) <= .4).sort((u, v) => dist(a, u.c) - dist(a, v.c)).forEach(({ i }) => { if (i !== J.ruta.at(-1)) toca(i); });
  pintaRuta();
});
const suelta = envia => e => {
  if (e.pointerId !== J.arrastre?.id) return;
  const r = J.ruta; J.arrastre = null; J.ruta = [];
  if (!envia || r.length === 1) { pintaRuta(); return pista(); }
  E.enlaza(r, nivel(r.length)); comprueba(r);
};
L.addEventListener('pointerup', suelta(true)); L.addEventListener('pointercancel', suelta(false));

async function comprueba(ruta) {
  const p = texto(ruta).toLowerCase(), P = p.toUpperCase(), ronda = J.ronda, n = nivel(p.length);
  const apaga = () => { if (J.arrastre) pintaRuta(); else { E.selecciona([], n); E.enlaza([], n); } };
  const mal = (tipo, msg) => { vibra([18, 35, 18]); suena(tipo === 'ya' ? 'repetida' : 'fallo'); if (!J.arrastre) { E.falla(ruta, tipo); aviso('', E.COLOR[tipo], 1100, P, el('small', {}, msg)); } apaga(); };
  if (p.length < 3) return mal('mal', 'mínimo 3 letras');
  if (J.halladas.includes(p)) { mal('ya', 'ya la tienes'); const li = $('lista').querySelector(`[data-p="${p}"]`); li?.scrollIntoView({ block: 'nearest', inline: 'center' }); if (!quieto) li?.animate([{ transform: 'none' }, { transform: 'scale(1.2)', color: E.COLOR.ya }, { transform: 'none' }], { duration: 420 }); return; }
  const vale = await existe(p);
  if (ronda !== J.ronda || !J.jugando || J.halladas.includes(p)) return apaga();
  if (!vale) return mal('mal', 'no existe');

  const mas = puntos(p.length), antes = J.puntos, marca = yo.stats().best[J.tam];
  J.halladas.push(p); J.puntos += mas;
  vibra(n >= 8 ? [18, 35, 28, 35, 45] : n >= 6 ? [15, 28, 30] : 18); suena('acierto', p.length);
  if (!J.arrastre) aviso('bien', E.COLOR[n], n >= 6 ? 1700 : 1100, P);
  apaga(); E.salta(ruta, n); pintaLista(p);
  vuela(mas, n, ruta.at(-1), () => { if (ronda !== J.ronda || !J.jugando) return; J.visto += mas; suena('llegada', n); cuenta(); if (J.modo === 'solo' && marca && antes <= marca && J.puntos > marca) { pintaRecord(true); suena('fin'); } });
  if (J.modo === 'online') enviaPuntos();
}
function vuela(mas, n, i, llega) {
  if (quieto) return llega();
  const b = el('b', {}, `+${mas}`); b.style.setProperty('--c', E.COLOR[n]); $('vuelos').append(b);
  const d = E.aPantalla(i), m = $('puntos').getBoundingClientRect(), w = b.offsetWidth / 2, h = b.offsetHeight / 2, k = .8 + (n - 3) * .16, pasos = [{ transform: `translate(${d.x - w}px,${d.y - h}px) scale(.2)`, opacity: 0, offset: 0 }, { transform: `translate(${d.x - w}px,${d.y - h - 40}px) scale(${k * 1.2})`, opacity: 1, offset: .2 }];
  for (let j = 0; j <= 12; j++) { const u = j / 12, a = u * u, v = 1 - a, x = d.x * v + (m.left + m.width / 2) * a, y = (d.y - 40) * v + (m.top + m.height / 2) * a - Math.sin(a * Math.PI) * 60; pasos.push({ transform: `translate(${x - w}px,${y - h}px) scale(${k * (1 - a * .4)})`, opacity: 1, offset: .34 + u * .66 }); }
  const fin = () => { b.remove(); llega(); }; b.animate(pasos, 700).finished.then(fin, fin);
}

// ================= Marcador =================
let contando = 0;
function cuenta() {
  cancelAnimationFrame(contando); const de = Number($('puntos').textContent), t0 = performance.now();
  const paso = t => { const u = Math.max(0, Math.min(1, (t - t0) / 260)); $('puntos').textContent = Math.round(de + (J.visto - de) * u); if (u < 1) contando = requestAnimationFrame(paso); };
  contando = requestAnimationFrame(paso);
  if (!quieto) $('puntos').animate([{ transform: 'none' }, { transform: 'scale(1.22)', color: '#ffc83d' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
}
function pintaPuntos() { cancelAnimationFrame(contando); J.visto = J.puntos; $('puntos').textContent = J.puntos; }
function pintaLista(nueva) {
  $('lista').replaceChildren(...[...J.halladas].sort((a, b) => b.length - a.length).map(p => { const li = el('li', { className: p === nueva ? 'nueva' : '', data: { p } }, p.toUpperCase(), el('span', {}, String(puntos(p.length)))); li.style.setProperty('--c', E.COLOR[nivel(p.length)]); return li; }));
  const n = J.halladas.length; $('cuantas').textContent = n ? `${n} ${n === 1 ? 'palabra' : 'palabras'}` : '';
}
function pintaTiempo(s) { $('tiempo').textContent = reloj(Math.ceil(s)); $('arco').style.strokeDashoffset = 100 * (1 - Math.min(1, s / DURACION)); $('caja-tiempo').className = `reloj${s <= 20 ? ' apura' : ''}${s <= 10 && s > 0 ? ' ya' : ''}`; }
function arranca(finEn) {
  J.jugando = true; J.finEn = finEn; clearInterval(J.reloj);
  const paso = () => { const q = Math.max(0, (J.finEn - Date.now()) / 1000), s = Math.ceil(q); pintaTiempo(q); if (s > 0 && s <= 5 && s !== J.tic) { J.tic = s; suena('tic'); } if (q <= 0) seAcabo(); };
  J.reloj = setInterval(paso, 100); paso();
}
function para() { clearInterval(J.reloj); J.jugando = false; J.listo = false; J.arrastre = null; J.ruta = []; pintaPuntos(); E.limpia(); }
function seAcabo() { para(); if (J.modo === 'solo') terminar(); else { enviaPuntos(); rotulo('', null, '¡Tiempo!'); } }

// ================= Final =================
async function terminar(jugadores) {
  const online = !!jugadores, js = (jugadores || []).filter(j => j.connected).sort((a, b) => b.score - a.score), ronda = J.ronda, marca = yo.stats().best[J.tam];
  if (online) J.puntos = jugadores.find(j => j.id === J.sala.sesion.playerId)?.score ?? J.puntos;
  pintaPuntos(); suena('fin'); rotulo('bien', null, '¡Tiempo!');
  yo.apunta({ palabras: J.halladas, puntos: J.puntos, tam: J.tam, online, segundos: DURACION, gano: js.length > 1 && J.puntos === js[0].score });
  const oculta = el('div', { className: 'oculta' }, el('p', {}, 'Buscando la palabra más larga…')), n = J.halladas.length, larga = [...J.halladas].sort((a, b) => b.length - a.length)[0];
  const { letras, tam } = J, busca = masLarga(letras, tam);
  await espera(900); if (ronda !== J.ronda) return;
  const cifra = el('div', { className: 'enorme' }, online ? '' : '0'), rec = online && recuento(js, jugadores);
  $('panel').replaceChildren(el('div', { className: 'pila' },
    online ? rec.caja : el('div', {}, el('h2', {}, J.puntos > marca && J.puntos ? '¡Nuevo récord!' : 'Tu puntuación'), cifra, el('p', {}, n ? `${n} ${n === 1 ? 'palabra' : 'palabras'}. La mejor, ${larga}.` : 'Esta vez no ha caído ninguna.')),
    oculta, el('div', { className: 'fila' }, boton('Menú', 'noche', alMenu), online ? boton('Sala', 'oro', () => pintaSala(true)) : boton('Otra', 'oro', nuevo))));
  document.body.dataset.podio = online ? 'si' : ''; $('panel').scrollTop = 0; vista('panel'); if (online) { oculta.hidden = true; await rec.corre(); if (ronda !== J.ronda || !oculta.isConnected) return; oculta.hidden = false; }
  if (!online && J.puntos) { const t0 = performance.now(), dura = Math.min(1500, 300 + J.puntos * 22); let dicho = 0; const paso = t => { if (ronda !== J.ronda) return; const u = Math.min(1, Math.max(0, t - t0) / dura), v = Math.round(J.puntos * (1 - (1 - u) ** 2)); cifra.textContent = v; if (v !== dicho && t - (paso.u || 0) > 70) { paso.u = t; dicho = v; suena('letra', 1 + Math.floor(u * 9)); } if (u < 1) requestAnimationFrame(paso); else if (J.puntos > marca) suena('victoria'); }; requestAnimationFrame(paso); }
  const m = await busca; await espera(online ? 0 : 1900); if (ronda !== J.ronda || !oculta.isConnected) return;
  if (!m) return oculta.remove();
  oculta.replaceChildren(el('p', {}, J.halladas.includes(m.palabra) ? 'La más larga era tuya' : 'La más larga era'), el('b', {}, m.palabra.toUpperCase()));
  oculta.querySelector('b').style.color = E.COLOR[nivel(m.palabra.length)];
  E.muestra(m.ruta, nivel(m.palabra.length)); // se dibuja sobre los propios dados
}
/** Primero el recuento, con los jugadores en cualquier orden y guardando las mejores palabras de cada uno; luego el podio, del último al primero. */
function recuento(js, todos) {
  const de = new Map(); for (const j of todos) for (const p of j.foundWords || []) de.set(p, [...(de.get(p) || []), j]);
  const varios = todos.filter(j => j.connected || j.foundWords?.length).length > 1, vale = p => puntos(p.length) * (varios && de.get(p).length === 1 ? 2 : 1), ronda = J.ronda, yoSoy = J.sala?.sesion.playerId;
  const datos = js.map(j => { const ps = [...(j.foundWords || [])], larga = [...ps].sort((a, b) => b.length - a.length || vale(b) - vale(a))[0]; return { j, puesto: js.findIndex(o => o.score === j.score) + 1, larga, otras: ps.filter(p => p !== larga).sort((a, b) => vale(b) - vale(a) || b.length - a.length).slice(0, 3) }; });
  const guardadas = new Set(datos.flatMap(d => [d.larga, ...d.otras.slice(0, 2)])), ps = [...de.keys()].filter(p => !guardadas.has(p) && de.get(p).some(j => js.includes(j))).sort((a, b) => (de.get(a).length === 1) - (de.get(b).length === 1));
  const mezcla = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), total = new Map(js.map(j => [j.id, 0]));
  const titulo = el('h2', { role: 'status' }, 'Recuento'), canta = el('div', { className: 'canta' }), zona = el('div', { className: 'pila' }), caja = el('div', { className: 'pila' }, titulo, canta, zona);
  const vivo = () => ronda === J.ronda && caja.isConnected, dice = (a, b) => canta.replaceChildren(el('div', {}, el('small', {}, a), el('b', {}, b)));

  const barras = mezcla(js).map(j => { const num = el('span', {}, '0'), hr = el('hr'); return { j, num, hr, caja: el('div', { className: 'barra' }, el('div', {}, el('span', {}, avatar(j.avatar), j.name), num), hr) }; });
  const pinta = () => { const max = Math.max(1, ...total.values()); for (const b of barras) { b.num.textContent = total.get(b.j.id); b.hr.style.width = `${total.get(b.j.id) / max * 100}%`; } };
  const chapa = d => el('div', { className: `carta p${d.puesto}` },
    el('div', { className: 'carta-quien' }, el('em', {}, `${d.puesto}.º`), avatar(d.j.avatar), el('span', {}, d.j.name), el('b', {}, String(d.j.score))),
    d.larga ? el('small', {}, `Su palabra más larga, +${vale(d.larga)}`) : el('small', {}, 'Esta vez no ha encontrado ninguna.'),
    d.larga && fichas(d.larga), d.otras.length && el('small', {}, 'Otras de sus mejores'),
    d.otras.length && el('div', { className: 'mejores' }, ...d.otras.map(p => { const s = el('span', {}, p.toUpperCase(), el('b', {}, `+${vale(p)}`)); s.style.setProperty('--c', E.COLOR[nivel(p.length)]); return s; })));

  const corre = async () => {
    if (ps.length) { zona.replaceChildren(...barras.map(b => b.caja)); await espera(900); }
    const cada = Math.max(110, Math.min(420, 7000 / (ps.length || 1)));
    for (const [k, p] of ps.entries()) {
      if (!vivo()) return; const q = de.get(p), v = vale(p), unica = varios && q.length === 1 ? 'unica' : '';
      for (const j of q) if (total.has(j.id)) total.set(j.id, total.get(j.id) + v);
      canta.replaceChildren(el('div', {}, el('small', {}, unica ? `Solo ${q[0].name}, vale doble` : q.map(j => j.name).join(' y ')), el('b', { className: unica }, p.toUpperCase())), el('b', { className: unica }, `+${v}`));
      pinta(); suena('letra', unica ? 8 : 1 + k % 5); await espera(cada);
    }
    if (!vivo()) return;
    if (js.length > 1) { dice('Aún no se han contado', 'Las mejores palabras'); suena('fin'); await espera(2100); if (!vivo()) return; }

    // Podio: columnas tapadas; el orden visual es 2.º, 1.º, 3.º
    const cols = datos.slice(0, 3).map(d => { const c = el('div', { className: `puesto p${d.puesto} tapado` }, el('div', { className: 'puesto-quien' }, el('i', {}, '?')), el('div', { className: 'escalon' }, String(d.puesto))); return { d, c }; });
    const cartas = el('div', { className: 'pila cartas' }), podio = el('div', { className: 'podio' }, ...[1, 0, 2].filter(i => cols[i]).map(i => cols[i].c));
    const destapa = d => {
      const c = cols.find(x => x.d === d)?.c;
      if (c) { c.classList.remove('tapado', 'foco'); c.firstChild.replaceChildren(cara(d.j.avatar), el('span', {}, d.j.name), el('b', {}, String(d.j.score))); }
      cartas.prepend(chapa(d));
    };
    titulo.textContent = 'El podio'; canta.hidden = true; zona.replaceChildren(podio, cartas); $('panel').scrollTop = 0;
    for (const d of datos.slice(2).reverse()) { // los dos últimos en juego se destapan a la vez: al saber uno se sabe el otro
      if (d.puesto === 1) break; // empate en cabeza
      await espera(700); if (!vivo()) return;
      titulo.textContent = `${d.puesto}.º, ${d.j.name}`; destapa(d); suena('acierto', d.puesto === 3 ? 6 : 4); vibra(18); await espera(d.puesto === 3 ? 2600 : 1300); if (!vivo()) return;
    }
    const quedan = datos.filter(d => d.puesto === 1 || datos.indexOf(d) < 2);
    if (js.length > 1) {
      titulo.textContent = '¿Quién gana?'; suena('redoble');
      const tapadas = cols.filter(x => quedan.includes(x.d)).map(x => x.c);
      for (let k = 0; k < 14; k++) { tapadas.forEach((c, i) => c.classList.toggle('foco', i === k % tapadas.length)); await espera(190); if (!vivo()) return; }
    }
    [...quedan].reverse().forEach(destapa);
    const ganan = datos.filter(d => d.puesto === 1);
    titulo.textContent = ganan.length > 1 ? '¡Empate!' : ganan[0]?.j.id === yoSoy ? '¡Has ganado!' : `Gana ${ganan[0]?.j.name || ''}`;
    if (js.length > 1) zona.append(el('p', { className: 'nota' }, 'Las palabras que solo encuentra un jugador valen el doble.'));
    suena('victoria'); vibra([45, 35, 65]); await espera(1600);
  };
  return { caja, corre };
}
/** Una palabra en dados pequeños. */
function fichas(p) { const f = el('div', { className: 'fichas', attr: { role: 'img', 'aria-label': p } }, ...[...p.toUpperCase()].map((l, i) => { const u = el('u', {}, l); u.style.setProperty('--i', i); return u; })); f.style.setProperty('--n', p.length); return f; }

// ================= Salas =================
const cred = () => ({ roomId: J.sala.id, playerId: J.sala.sesion.playerId, token: J.sala.sesion.token });
function ventanaAmigos(sala = '') {
  const c = yo.actual(), nombre = el('input', { value: yo.nombre(), maxLength: 18, ariaLabel: 'Tu nombre', autocomplete: 'nickname' }), codigo = el('input', { className: 'codigo', maxLength: 6, placeholder: 'Código', ariaLabel: 'Código de sala', value: sala, autocomplete: 'off' }), avisa = el('p', { className: 'aviso', role: 'status' });
  const entra = async pide => {
    const bs = [...$('ventana').querySelectorAll('.boton')], tarda = setTimeout(() => { avisa.textContent = 'Sigo buscando la sala. Quien la creó tiene que tener el juego abierto.'; }, 7000); bs.forEach(b => { b.disabled = true; }); avisa.className = 'aviso'; avisa.textContent = 'Conectando…';
    try { const { room, session } = await pide(); cierra(); guardaSala({ id: room.id, sesion: session }); J.modo = 'online'; document.body.dataset.modo = 'online'; J.sala = { id: room.id, sesion: session, anfitrion: !!room.players.find(p => p.id === session.playerId)?.isHost, tam: J.tam, finEn: 0, fin: 0 }; ponTablero(creaTablero(J.tam), J.tam); J.letras = []; pintaSala(true); recibe(room); sondea(J.sala); }
    catch (e) { avisa.className = 'aviso mal'; avisa.textContent = e.message; salDeSala(); bs.forEach(b => { b.disabled = false; }); } finally { clearTimeout(tarda); }
  };
  const unirse = () => { const roomId = codigo.value.trim().toUpperCase(); if (!roomId) { avisa.className = 'aviso mal'; avisa.textContent = 'Escribe el código que te hayan pasado.'; return codigo.focus(); } entra(() => api('PUT', { action: 'join', roomId, name: c?.usuario || nombre.value, avatar: c?.avatar }, '', () => avisa.isConnected && $('velo').classList.contains('abre'))); };
  codigo.onkeydown = e => { if (e.key === 'Enter') unirse(); };
  const b = boton('Entrar', 'noche', unirse); b.style.flex = '0 0 118px';
  abre(sala ? 'Te han invitado' : 'Con amigos', el('p', {}, 'Todos con el mismo tablero, dos minutos.'), c ? el('div', { className: 'quien-soy' }, cara(c.avatar), c.usuario) : nombre, ...(sala ? [boton('Entrar', 'oro grande', unirse), avisa] : [boton('Crear sala', 'oro', () => entra(() => api('POST', { name: c?.usuario || nombre.value, avatar: c?.avatar }))), el('div', { className: 'fila' }, codigo, b), avisa]));
}
const guardaSala = s => { try { if (s) sessionStorage.setItem('boggle_sala', JSON.stringify(s)); else sessionStorage.removeItem('boggle_sala'); } catch { /* sin almacenamiento: solo se pierde al recargar */ } };
async function copiaTexto(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* por wifi, sin https, el navegador no da portapapeles: se copia a la antigua */ }
  const a = el('textarea', { value: t, readOnly: true }); a.style.cssText = 'position:fixed;opacity:0;font-size:16px'; document.body.append(a); a.select(); a.setSelectionRange(0, t.length);
  try { return document.execCommand('copy'); } catch { return false; } finally { a.remove(); }
}
function pintaSala(muestra) {
  const s = J.sala; if (!s) return;
  s.quienes = el('div', { className: 'jugadores' }); s.estado = el('p', { className: 'aviso', role: 'status' });
  const url = `${location.hostname === 'localhost' ? 'https://dglopez23.github.io/boggle/' : location.origin + location.pathname}?sala=${s.id}`, copia = boton('Invitar', 'noche', async () => {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { return await navigator.share({ title: 'Boggle', text: '¿Una partida de Boggle?', url }); } catch (e) { if (e.name === 'AbortError') return; } }
    const bien = await copiaTexto(url); s.estado.textContent = bien ? 'Enlace copiado. Pégalo donde quieras: al abrirlo entran en esta sala.' : `Pásales este enlace: ${url}`;
    copia.textContent = bien ? 'Copiado' : 'Invitar'; setTimeout(() => { copia.textContent = 'Invitar'; }, 1800);
  });
  const tams = el('div', { className: 'tamanos', attr: { role: 'radiogroup', 'aria-label': 'Tamaño' } }), pt = () => tams.replaceChildren(...[4, 5, 6].map(n => el('button', { type: 'button', attr: { role: 'radio', 'aria-checked': n === s.tam }, onclick: () => { s.tam = n; suena('boton'); pt(); } }, `${n}×${n}`))); pt();
  $('panel').replaceChildren(el('div', { className: 'pila' }, el('div', { className: 'codigo-sala' }, el('div', {}, el('p', {}, 'Código de la sala'), el('div', { className: 'clave' }, s.id)), copia), s.quienes, s.anfitrion && tams, s.anfitrion && boton('Empezar', 'oro grande', async () => { try { recibe((await api('PUT', { action: 'start', ...cred(), size: s.tam, board: creaTablero(s.tam) })).room); } catch (e) { s.estado.textContent = e.message; } }), s.estado));
  document.body.dataset.podio = ''; s.dicho = ''; if (s.room) pintaJugadores(s.room); if (muestra) vista('panel');
}
function pintaJugadores(room) {
  const s = J.sala, d = room.players.filter(p => p.connected);
  s.quienes?.replaceChildren(...d.map(p => el('span', { className: p.id === s.sesion.playerId ? 'yo' : '' }, avatar(p.avatar), p.name)));
  const clave = `${d.length} ${room.phase}`; if (s.estado && s.dicho !== clave) { s.dicho = clave; s.estado.textContent = s.anfitrion ? (d.length < 2 ? 'Invita con el enlace o di el código.' : '') : 'Empieza quien creó la sala.'; }
}
async function sondea(s) {
  if (J.sala !== s) return;
  try { const { room } = await api('GET', null, `?${new URLSearchParams({ id: s.id, playerId: s.sesion.playerId, token: s.sesion.token })}`); if (J.sala === s) recibe(room); } catch (e) { if (J.sala === s && /ya no existe|no válida/.test(e.message)) { guardaSala(null); alMenu(); return abre('Con amigos', el('p', {}, 'Esa sala se ha cerrado.'), boton('Crear otra', 'oro', () => ventanaAmigos())); } if (J.sala === s && s.estado) { s.estado.textContent = s.anfitrion ? 'Reconectando…' : 'Esperando a quien creó la sala…'; s.dicho = ''; } }
  if (J.sala === s) setTimeout(sondea, J.jugando ? 2500 : 1300, s); // en plena partida basta con saber que sigues ahí
}
function recibe(room) {
  const s = J.sala; s.room = room; pintaJugadores(room);
  if (room.phase === 'playing' && s.finEn !== room.endAt) { s.finEn = room.endAt; cierra(); ponTablero(room.board, room.size); vista('juego', 700); if (room.mias?.length) { J.halladas = [...room.mias]; J.puntos = J.halladas.reduce((t, p) => t + puntos(p.length), 0); pintaPuntos(); pintaLista(); } arranca(room.endAt + Date.now() - room.now); pista(); }
  else if (room.phase === 'finished' && s.finEn === room.endAt && s.fin !== room.endAt) { s.fin = room.endAt; if (J.jugando) para(); terminar(room.players); }
}
async function enviaPuntos() { try { await api('PUT', { action: 'score', ...cred(), foundWords: J.halladas }); } catch { /* el siguiente envío lleva todas las palabras */ } }

// ================= Ventanas y menú =================
function abre(titulo, ...h) { $('ventana').replaceChildren(el('div', { className: 'pila' }, el('div', { className: 'cabeza' }, el('h2', {}, titulo), el('button', { type: 'button', className: 'redondo', ariaLabel: 'Cerrar', onclick: () => { suena('boton'); cierra(); } }, icono('x'))), ...h)); $('ventana').scrollTop = 0; $('velo').classList.add('abre'); }
const cierra = () => $('velo').classList.remove('abre');
$('velo').onpointerdown = e => { if (e.target === e.currentTarget) cierra(); };
addEventListener('keydown', e => { if (e.key === 'Escape') cierra(); });
const cara = (id, clase = '') => { const a = avatar(id) || icono('yo'); a.setAttribute('class', `avatar ${clase}`); return a; };
const marcas = p => el('div', { className: 'marcas' }, ...[4, 5, 6].map(n => el('div', {}, el('b', {}, String(p.best[n] || '—')), el('small', {}, `Récord ${n}×${n}`))));
const cifras = p => el('dl', {}, ...resumen(p).filter(([t]) => t !== 'Mejor partida').sort((a, b) => (b[2] === 'longest') - (a[2] === 'longest')).map(([t, v, c]) => el('div', { className: c || '' }, el('dt', {}, t), el('dd', {}, String(v)))));
const cuando = f => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(f).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? 'Hoy' : d === 1 ? 'Ayer' : new Date(f).toLocaleDateString('es', { day: 'numeric', month: 'short' }); };
const recientes = h => h.length && el('div', { className: 'recientes' }, el('h3', {}, 'Últimas partidas'), ...h.map(p => el('div', {}, el('span', {}, `${cuando(p.fecha)}, ${p.tam}×${p.tam}${p.online ? (p.gano ? ', ganada' : ', con amigos') : ''}`), el('i', {}, p.larga.toUpperCase()), el('b', {}, String(p.puntos)))));
const ficha = (c, ...extra) => el('div', { className: 'ficha' }, cara(c.avatar, 'enorme-avatar'), el('div', {}, el('h2', {}, c.usuario), el('p', {}, `Juega desde el ${new Date(c.desde).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}`), ...extra));

/** Formulario de verdad, para que el móvil ofrezca guardar la contraseña. */
function formulario(texto, manda, ...h) {
  const avisa = el('p', { className: 'aviso mal', role: 'alert' }), b = el('button', { type: 'submit', className: 'boton oro' }, texto), f = el('form', { className: 'pila', noValidate: true }, ...h, avisa, b);
  f.onsubmit = async ev => {
    ev.preventDefault(); if (b.disabled) return; suena('boton'); b.disabled = true; avisa.textContent = '';
    try { await manda(); } catch (e) { suena('fallo'); avisa.textContent = e.status ? e.message : 'Algo ha fallado. Prueba otra vez.'; } finally { b.disabled = false; }
  };
  return f;
}
const campo = (rotulo, props) => { const i = el('input', props); return [i, el('label', { className: 'campo' }, el('span', {}, rotulo), i)]; };
function campoClave(rotulo, uso) {
  const [i, caja] = campo(rotulo, { type: 'password', autocomplete: uso, maxLength: 100, name: 'password' }), v = el('button', { type: 'button', className: 'ver', onclick: () => { i.type = i.type === 'password' ? 'text' : 'password'; v.textContent = i.type === 'password' ? 'Ver' : 'Ocultar'; } }, 'Ver');
  caja.append(v); return [i, caja];
}
function eligeAvatar(elegido, alElegir) {
  const g = el('div', { className: 'avatares', attr: { role: 'radiogroup', 'aria-label': 'Avatar' } }, ...AVATARES.map(a => el('button', { type: 'button', data: { a }, attr: { role: 'radio', 'aria-checked': a === elegido, 'aria-label': a }, onclick: () => { suena('letra', 1 + AVATARES.indexOf(a) % 8); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', b.dataset.a === a)); alElegir(a); } }, cara(a))));
  return g;
}
const pestanas = (cual, ...ps) => el('div', { className: 'tamanos', attr: { role: 'tablist' } }, ...ps.map(([t, f], i) => el('button', { type: 'button', attr: { role: 'tab', 'aria-checked': i === cual }, onclick: () => { suena('boton'); f(); } }, t)));
const pie = (...bs) => el('div', { className: 'pie' }, ...bs.filter(Boolean).map(([t, f]) => el('button', { type: 'button', onclick: () => { suena('boton'); f(); } }, t)));

function ventanaPerfiles() {
  const c = yo.actual(); if (!c) return ventanaEntrar();
  abre('Tu perfil', ficha(c, el('button', { type: 'button', className: 'enlace', onclick: () => { suena('boton'); ventanaAvatar(); } }, 'Cambiar avatar')), marcas(c.stats), recientes(c.historial), el('h3', {}, 'Estadísticas'), cifras(c.stats),
    pie(['Cambiar de usuario', () => { yo.sal(); pintaMenu(); ventanaEntrar(); }], ['Borrar usuario', ventanaBorrar]));
}
function ventanaEntrar(crear = false) {
  const [u, cu] = campo('Usuario', { maxLength: 16, name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: false }), [k, ck] = campoClave('Contraseña', crear ? 'new-password' : 'current-password');
  const libres = yo.locales(), fin = pintaMenu;
  const cab = pestanas(crear ? 1 : 0, ['Entrar', () => ventanaEntrar()], ['Crear', () => ventanaEntrar(true)]);
  const abajo = pie(!crear && libres.length && ['Estadísticas sin usuario', () => abre(yo.nombre(), marcas(yo.stats()), cifras(yo.stats()))]);
  if (!crear) return abre('Tu usuario', cab, el('p', {}, 'Con tu usuario recuperas tus récords y estadísticas también en otro aparato.'), formulario('Entrar', async () => { await yo.entra(u.value, k.value); fin(); cierra(); }, cu, ck), abajo);
  let cual = AVATARES[Math.floor(Math.random() * AVATARES.length)], trae = null;
  const mia = el('div', { className: 'elegido' }, cara(cual, 'enorme-avatar')), chips = libres.length && el('div', { className: 'chips', attr: { role: 'radiogroup', 'aria-label': 'Partidas de este navegador' } });
  const pinta = () => chips.replaceChildren(...[[null, 'Empezar de cero'], ...libres].map(([n, p]) => el('button', { type: 'button', attr: { role: 'radio', 'aria-checked': trae === n }, onclick: () => { trae = n; suena('boton'); pinta(); } }, n === null ? p : `${n}, ${p.games} ${p.games === 1 ? 'partida' : 'partidas'}`)));
  if (chips) pinta();
  abre('Tu usuario', cab, formulario('Crear usuario', async () => { await yo.crea(u.value, k.value, cual, trae === null ? null : libres.find(([n]) => n === trae)[1]); if (trae !== null) yo.traido(trae); suena('acierto', 7); fin(); ventanaPerfiles(); },
    el('div', { className: 'elige' }, mia, eligeAvatar(cual, a => { cual = a; mia.replaceChildren(cara(a, 'enorme-avatar')); })), cu, ck, el('p', { className: 'invita' }, 'Pon una sencilla que no uses en otro sitio. Si la olvidas, no se puede recuperar.'), chips && el('div', { className: 'pila junta' }, el('p', {}, '¿Traer lo jugado aquí sin usuario?'), chips)));
}
function ventanaAvatar() {
  let cual = yo.actual().avatar;
  abre('Tu avatar', formulario('Guardar', async () => { yo.ponAvatar(cual); pintaMenu(); ventanaPerfiles(); }, eligeAvatar(cual, a => { cual = a; })));
}
function ventanaBorrar() {
  abre('Borrar usuario', el('p', {}, 'Se borran tus récords y tus estadísticas, aquí y en la copia de internet. No se pueden recuperar.'), boton('Borrar para siempre', 'oro', () => { yo.borra(); pintaMenu(); cierra(); }), pie(['Mejor no', ventanaPerfiles]));
}
const ventanaAyuda = () => abre('Cómo se juega', el('p', {}, 'Une letras que se toquen, también en diagonal, y suelta para enviar la palabra. No puedes usar el mismo dado dos veces.'), el('p', {}, 'Tienes dos minutos. Cuanto más larga, más vale:'), el('dl', {}, ...[['3 y 4 letras', 1, 4], ['5 letras', 2, 5], ['6 letras', 3, 6], ['7 letras', 5, 7], ['8 o más', 11, 8]].map(([t, v, n]) => { const d = el('dd', {}, String(v)); d.style.color = E.COLOR[n]; return el('div', {}, el('dt', {}, t), d); })), el('p', {}, 'Con amigos, las palabras que solo encuentres tú valen el doble. Quien crea la sala tiene que dejar el juego abierto mientras jugáis.'), el('p', {}, 'Letras: Lilita One y Nunito (OFL). Motor: Three.js (MIT). Conexión: PeerJS (MIT).'));
function pintaMenu() {
  const c = yo.actual(); $('quien').textContent = c ? c.usuario : 'Entrar'; document.querySelector('.ficha-perfil').firstElementChild.replaceWith(c ? cara(c.avatar) : icono('yo')); const best = yo.stats().best;
  $('bandejas').replaceChildren(...[4, 5, 6].map(n => { const i = el('i', {}, ...Array.from({ length: n * n }, () => el('u'))); i.style.setProperty('--n', n); return el('button', { type: 'button', className: 'bandeja', attr: { role: 'radio', 'aria-checked': n === J.tam }, onclick: () => { J.tam = n; localStorage.setItem('boggle_tam', n); suena('boton'); pintaMenu(); } }, i, el('b', {}, `${n}×${n}`), el('small', {}, best[n] ? `Récord ${best[n]}` : 'Sin récord')); }));
}
function nuevo() { ponTablero(creaTablero(J.tam), J.tam); vista('juego'); }
function alMenu() {
  if (J.sala && J.jugando) enviaPuntos();
  clearInterval(J.reloj); J.ronda++; J.jugando = J.listo = false; J.arrastre = null; if (J.sala) salDeSala(); J.sala = null; guardaSala(null); J.modo = 'solo'; document.body.dataset.modo = 'solo';
  J.tam = Number(localStorage.getItem('boggle_tam')) || 4; E.limpia(); $('vuelos').replaceChildren(); clearTimeout(J.avisoT); pintaMenu(); vista('menu');
}
let sonido = localStorage.getItem('boggle_sound') !== 'off';
function pintaSonido() { activa(sonido); $('sonido').querySelector('use').setAttribute('href', sonido ? '#i-son' : '#i-mudo'); $('sonido').ariaLabel = sonido ? 'Quitar sonido' : 'Poner sonido'; }
const ACCIONES = { solo: () => { J.modo = 'solo'; document.body.dataset.modo = 'solo'; nuevo(); }, otra: nuevo, menu: alMenu, amigos: () => ventanaAmigos(), perfiles: ventanaPerfiles, ayuda: ventanaAyuda, sonido: () => { sonido = !sonido; localStorage.setItem('boggle_sound', sonido ? 'on' : 'off'); pintaSonido(); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-accion]'); if (b) { suena('boton'); ACCIONES[b.dataset.accion](); } });

// ================= Móvil =================
L.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // que deslizar por el tablero no mueva la página ni vuelva atrás
document.addEventListener('gesturestart', e => e.preventDefault());
const vv = window.visualViewport, teclado = () => { $('velo').style.top = `${vv.offsetTop}px`; $('velo').style.height = `${vv.height}px`; }; // la ventana se aparta del teclado
if (vv) { vv.addEventListener('resize', teclado); vv.addEventListener('scroll', teclado); }
document.addEventListener('focusin', e => { if (e.target.matches('#ventana input')) setTimeout(() => e.target.scrollIntoView({ block: 'center' }), 350); });

/** Al abrir: seguir en la sala de antes (el móvil recarga al volver de WhatsApp) o entrar en la del enlace. */
async function vuelve() {
  const sala = (new URLSearchParams(location.search).get('sala') || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6); if (sala) history.replaceState(null, '', location.pathname);
  let g = null; try { g = JSON.parse(sessionStorage.getItem('boggle_sala')); } catch { /* nada guardado */ }
  if (g?.id && (!sala || sala === g.id)) {
    try {
      const { room } = await api('GET', null, `?${new URLSearchParams({ id: g.id, playerId: g.sesion.playerId, token: g.sesion.token })}`);
      J.modo = document.body.dataset.modo = 'online'; J.sala = { id: g.id, sesion: g.sesion, anfitrion: !!room.players.find(p => p.id === g.sesion.playerId)?.isHost, tam: J.tam, finEn: 0, fin: 0 };
      ponTablero(creaTablero(J.tam), J.tam); J.letras = []; pintaSala(true); recibe(room); return sondea(J.sala);
    } catch (e) { guardaSala(null); if (!e.status) return ventanaAmigos(g.id); } // quien la creó no está: se puede volver a llamar
  }
  if (sala) ventanaAmigos(sala);
}
cuandoCierren(() => { alMenu(); abre('Con amigos', el('p', {}, 'Quien creó la sala la ha cerrado.'), boton('Crear otra', 'oro', () => ventanaAmigos())); });
pintaSonido(); pintaMenu(); yo.sincroniza().then(nuevo => { if (nuevo) pintaMenu(); }).catch(() => {});
let ultimoGolpe = 0, tocado = false; addEventListener('pointerdown', () => { tocado = true; }, { once: true, capture: true });
const aterriza = f => { const t = performance.now(); if (tocado && t - ultimoGolpe > 22) { ultimoGolpe = t; suena('dado', f); } }; // sin gesto previo el navegador no deja sonar
try { await E.monta(L, { aterriza }); vista('menu', 0); vuelve(); }
catch (e) { console.error(e); location.replace('./comun/'); } // sin WebGL, la versión anterior
