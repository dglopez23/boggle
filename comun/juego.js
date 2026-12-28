import { DURACION, puntos, nivel, reloj, vecinos, creaTablero, precarga, existe, masLarga } from './reglas.js';
import * as perfiles from './perfiles.js';
import * as fx from './efectos.js';
import { suena, activa } from './sonido.js';

const $ = id => document.getElementById(id);
const vibra = p => navigator.vibrate?.(p);
/** Crea un elemento; el texto va siempre como texto (los nombres de otros jugadores no pueden colar HTML). */
function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag), { data, ...resto } = props;
  Object.assign(e, resto); if (data) Object.assign(e.dataset, data);
  e.append(...hijos.filter(h => h !== null && h !== undefined && h !== false));
  return e;
}

const J = {
  modo: 'solo', tam: 4, letras: [], centros: [], ruta: [], halladas: [], puntos: 0, visto: 0,
  jugando: false, finEn: 0, reloj: null, ronda: 0, arrastre: null, avisoT: null, ultimoTic: 0,
  sala: null, // { id, sesion, anfitrion, finEn, terminada, sondeo }
};

// ================= Tablero =================
function ponTablero(letras, tam) {
  pararReloj();
  Object.assign(J, { letras, tam, ruta: [], halladas: [], puntos: 0, visto: 0, jugando: false, arrastre: null, ultimoTic: 0 });
  J.ronda++;
  fx.para(); $('restos').replaceChildren(); $('vuelos').replaceChildren();
  const t = $('tablero');
  t.dataset.tam = tam; t.style.setProperty('--tam', tam); t.setAttribute('aria-label', `Tablero ${tam} por ${tam}`);
  $('fichas').replaceChildren(...letras.map(() => el('div', { className: 'ficha' })));
  $('letras').replaceChildren(...letras.map(l => el('div', { className: 'letra' }, l)));
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) for (const capa of ['fichas', 'letras']) [...$(capa).children].forEach((f, i) =>
    f.animate([{ transform: 'translateY(14px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: (i % tam + Math.floor(i / tam)) * 28, easing: 'cubic-bezier(.2,1.5,.4,1)', fill: 'backwards' }));
  mide(); pintaRuta(); pintaPuntos(); pintaLista(); pintaTiempo(DURACION); avisoVacio();
  $('record').textContent = perfiles.perfil().best[tam];
  $('tamano').value = tam;
  t.classList.toggle('parado', J.modo === 'online');
  precarga(letras); // el diccionario llega antes que la primera palabra
}
function mide() {
  // offset* no cambia con las animaciones, así que los centros son siempre exactos.
  J.centros = [...$('fichas').children].map(f => ({ x: f.offsetLeft + f.offsetWidth / 2, y: f.offsetTop + f.offsetHeight / 2, lado: f.offsetWidth }));
  $('trazo').style.setProperty('--px', `${J.centros[0]?.lado || 60}px`);
}
new ResizeObserver(() => { mide(); pintaRuta(); }).observe($('tablero'));

const texto = ruta => ruta.map(i => J.letras[i]).join('');
function pintaRuta() {
  const n = nivel(J.ruta.length), ultima = J.ruta.at(-1);
  $('tablero').dataset.n = n;
  for (const capa of ['fichas', 'letras']) [...$(capa).children].forEach((f, i) => { f.classList.toggle('sel', J.ruta.includes(i)); f.classList.toggle('ultima', i === ultima); });
  const pts = J.ruta.map(i => J.centros[i]);
  if (J.arrastre && pts.length) pts.push(J.arrastre.punto);
  const s = pts.map(p => `${p.x},${p.y}`).join(' ');
  document.querySelectorAll('#trazo polyline').forEach(l => l.setAttribute('points', s));
}

// ================= Caja de la palabra =================
function caja(clases, n, ...hijos) {
  clearTimeout(J.avisoT);
  const c = $('palabra'); c.className = `palabra ${clases}`;
  if (n) c.dataset.n = n; else delete c.dataset.n;
  c.replaceChildren(...hijos.filter(Boolean));
}
function avisoVacio() {
  caja('vacia', null, J.modo === 'online' && !J.jugando ? 'La partida empezará en cuanto arranque el anfitrión' : 'Arrastra por las letras para formar palabras');
}
function aviso(clases, n, ms, ...hijos) { caja(clases, n, ...hijos); J.avisoT = setTimeout(avisoVacio, ms); }
function pintaPalabra() {
  if (!J.ruta.length) return avisoVacio();
  const t = texto(J.ruta);
  caja(t.length > 11 ? 'larga' : '', nivel(t.length), el('span', {}, t.slice(0, -1), el('i', { style: 'display:inline-block' }, t.at(-1))));
}

// ================= Arrastre =================
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function distSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy;
  const t = q ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / q)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
const punto = e => { const r = $('tablero').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const radio = () => (J.centros[0]?.lado || 60) * .38;

function toca(i) {
  const r = J.ruta;
  if (r.length >= 2 && i === r.at(-2)) r.pop();
  else if (!r.length || (!r.includes(i) && vecinos(r.at(-1), J.tam).includes(i))) r.push(i);
  else return;
  vibra(6); suena('letra', r.length); pintaPalabra();
}
$('tablero').addEventListener('pointerdown', e => {
  if ((e.pointerType === 'mouse' && e.button) || J.arrastre || (J.modo === 'online' && !J.jugando)) return;
  e.preventDefault();
  const p = punto(e), i = J.centros.findIndex(c => dist(p, c) <= c.lado * .5);
  if (i < 0) return;
  if (J.modo === 'solo' && !J.jugando) arrancar(Date.now() + DURACION * 1000);
  fx.para();
  J.arrastre = { id: e.pointerId, punto: p }; J.ruta = [];
  try { $('tablero').setPointerCapture(e.pointerId); } catch { /* puntero ya soltado */ }
  toca(i); pintaRuta();
});
$('tablero').addEventListener('pointermove', e => {
  if (e.pointerId !== J.arrastre?.id) return;
  const antes = J.arrastre.punto, p = punto(e); J.arrastre.punto = p;
  J.centros.map((c, i) => ({ i, c })).filter(({ c }) => distSegmento(c, antes, p) <= radio())
    .sort((a, b) => dist(antes, a.c) - dist(antes, b.c)).forEach(({ i }) => { if (i !== J.ruta.at(-1)) toca(i); });
  pintaRuta();
});
const suelta = envia => e => {
  if (e.pointerId !== J.arrastre?.id) return;
  const ruta = J.ruta; J.arrastre = null; J.ruta = []; pintaRuta();
  if (envia) comprueba(ruta); else avisoVacio();
};
$('tablero').addEventListener('pointerup', suelta(true));
$('tablero').addEventListener('pointercancel', suelta(false));

async function comprueba(ruta) {
  const p = texto(ruta).toLowerCase(), P = p.toUpperCase(), ronda = J.ronda;
  if (ruta.length === 1) return avisoVacio(); // un toque suelto no es un fallo
  const mal = (tipo, msg) => { vibra([18, 35, 18]); suena(tipo === 'ya' ? 'repetida' : 'fallo'); fx.rompe(ruta, J.centros, tipo); aviso('', tipo, 1100, P, el('small', {}, msg)); };
  if (p.length < 3) return mal('mal', 'Mínimo 3 letras');
  if (J.halladas.includes(p)) { mal('ya', 'Ya la tienes'); return fx.parpadea($('lista').querySelector(`[data-p="${p}"]`)); }
  const vale = await existe(p);
  if (ronda !== J.ronda || !J.jugando || J.halladas.includes(p)) return;
  const libre = !J.arrastre; // si ya está trazando otra, no se le pisa la caja
  if (!vale) { if (libre) return mal('mal', 'No está en el diccionario'); vibra([18, 35, 18]); suena('fallo'); return fx.rompe(ruta, J.centros, 'mal'); }

  const n = nivel(p.length), mas = puntos(p.length);
  J.halladas.push(p); J.puntos += mas;
  vibra(n >= 8 ? [18, 35, 28, 35, 45] : n >= 6 ? [15, 28, 30] : 18);
  suena('acierto', p.length);
  if (libre) aviso(`bien${p.length > 11 ? ' larga' : ''}`, n, n >= 6 ? 1900 : 1300, n >= 6 && el('small', {}, n >= 8 ? 'ÉPICA' : 'LARGA'), P, el('em', {}, `+${mas}`));
  fx.onda(ruta, J.centros, n);
  fx.vuela(mas, n, J.centros[ruta.at(-1)], () => { if (ronda !== J.ronda) return; J.visto += mas; suena('llegada', n); cuenta(); fx.golpe($('caja-puntos'), n); });
  pintaLista();
  if (J.modo === 'online') enviaPuntos();
}

// ================= Marcador, lista y reloj =================
let contando = 0;
function cuenta() {
  cancelAnimationFrame(contando);
  const de = Number($('puntos').textContent), a = J.visto, t0 = performance.now(), dura = Math.min(420, 90 + (a - de) * 40);
  const paso = t => { const u = Math.min(1, (t - t0) / dura); $('puntos').textContent = Math.round(de + (a - de) * u); if (u < 1) contando = requestAnimationFrame(paso); };
  contando = requestAnimationFrame(paso);
}
function pintaPuntos() { cancelAnimationFrame(contando); J.visto = J.puntos; $('puntos').textContent = J.puntos; }
function pintaLista() {
  const orden = [...J.halladas].sort((a, b) => puntos(b.length) - puntos(a.length) || b.length - a.length);
  const ya = new Map([...$('lista').children].map(c => [c.dataset.p, c])); // se reutilizan: solo se anima la nueva
  const chips = orden.map(p => ya.get(p) || el('span', { className: `word tier-${nivel(p.length)}`, data: { p } }, `${p.toUpperCase()} `, el('strong', {}, `+${puntos(p.length)}`)));
  $('lista').replaceChildren(...(chips.length ? chips : [el('span', { className: 'tiny' }, 'Todavía ninguna.')]));
  $('cuantas').textContent = `${orden.length} ${orden.length === 1 ? 'palabra' : 'palabras'}`;
}
function pintaTiempo(s) { $('tiempo').textContent = reloj(s); $('tiempo').className = s <= 20 ? 'danger' : ''; }
function pararReloj() { clearInterval(J.reloj); J.reloj = null; }
function arrancar(finEn) {
  J.jugando = true; J.finEn = finEn; $('tablero').classList.remove('parado');
  const paso = () => {
    const s = Math.max(0, Math.ceil((J.finEn - Date.now()) / 1000));
    pintaTiempo(s);
    if (s > 0 && s <= 5 && s !== J.ultimoTic) { J.ultimoTic = s; suena('tic'); }
    if (s <= 0) seAcabo();
  };
  pararReloj(); J.reloj = setInterval(paso, 200); paso();
}
function seAcabo() {
  pararReloj(); J.jugando = false; J.arrastre = null; J.ruta = []; pintaRuta(); pintaPuntos();
  $('tablero').classList.add('parado');
  if (J.modo === 'solo') return terminar();
  enviaPuntos(); caja('vacia', null, 'Contando puntos…'); // el resultado lo da el servidor
}

// ================= Resultados =================
function terminar(jugadores) {
  const online = !!jugadores, conectados = (jugadores || []).filter(j => j.connected).sort((a, b) => b.score - a.score);
  if (online) J.puntos = jugadores.find(j => j.id === J.sala.sesion.playerId)?.score ?? J.puntos;
  pintaPuntos();
  perfiles.apunta({ palabras: J.halladas, puntos: J.puntos, tam: J.tam, online, segundos: DURACION, gano: conectados.length > 1 && J.puntos === conectados[0].score });
  $('record').textContent = perfiles.perfil().best[J.tam];
  suena('fin');
  const oculta = el('div', { className: 'hidden-word-card' }, el('div', { className: 'hidden-title' }, el('span', {}, 'La más larga oculta')), el('div', { className: 'hidden-loading' }, el('i'), ' Analizando todas las rutas del tablero…'));
  $('resultados-caja').replaceChildren(
    el('h2', {}, 'Partida terminada'),
    el('p', {}, `${perfiles.nombreActivo()} · ${J.tam}×${J.tam} · ${J.halladas.length} palabras`),
    ...(online ? [recuento(conectados)] : [el('div', { className: 'bigscore' }, String(J.puntos)), el('div', { className: 'records' }, ...[4, 5, 6].map(n => el('div', { className: 'record' }, el('b', {}, String(perfiles.perfil().best[n])), el('span', {}, `Récord ${n}×${n}`))))]),
    oculta,
    el('button', { type: 'button', className: 'btn primary', onclick: () => { $('resultados').classList.remove('show'); if (J.modo === 'solo') nuevoSolo(); else avisoVacio(); } }, online ? 'Cerrar resultados' : 'Jugar otra vez'),
    el('button', { type: 'button', className: 'btn', onclick: alMenu }, 'Volver al menú'),
  );
  $('resultados').classList.add('show'); $('resultados').scrollTop = 0;
  const { ronda, letras, tam } = J;
  setTimeout(async () => {
    const m = await masLarga(letras, tam);
    if (ronda !== J.ronda) return;
    if (!m) return oculta.lastChild.replaceWith(el('div', { className: 'hidden-loading' }, 'No se encontró ninguna palabra válida.'));
    oculta.replaceChildren(
      el('div', { className: 'hidden-title' }, el('span', {}, 'La más larga oculta'), el('b', {}, `${m.palabra.length} letras`)),
      el('strong', { className: 'hidden-answer' }, m.palabra.toUpperCase()),
      el('div', { className: 'solution-board', style: `grid-template-columns:repeat(${tam},1fr)` }, ...letras.map((l, i) => { const k = m.ruta.indexOf(i); return el('span', { className: k >= 0 ? 'in-path' : '' }, l, k >= 0 && el('i', {}, String(k + 1))); })),
      el('small', {}, 'Sigue las casillas numeradas para ver dónde estaba.'));
  }, 350);
}

// Recuento online: primero las palabras comunes, después las exclusivas (×2), y al final el podio.
function recuento(js) {
  const de = new Map();
  for (const j of js) for (const p of j.foundWords || []) de.set(p, [...(de.get(p) || []), j]);
  const palabras = [...de].map(([p, quien]) => ({ p, quien, unica: js.length > 1 && quien.length === 1 })).sort((a, b) => a.unica - b.unica);
  const total = new Map(js.map(j => [j.id, 0])), yo = J.sala.sesion.playerId, ronda = J.ronda;
  const actual = el('div', { className: 'reveal-word' }, el('span', {}, 'Preparando palabras comunes…'));
  const barras = js.map(j => ({ j, num: el('b', {}, '0'), barra: el('span', { style: 'width:0%' }), pie: el('small', {}, 'Recuento en curso…') }));
  for (const b of barras) b.caja = el('div', { className: `bar-player${b.j.id === yo ? ' me' : ''}` }, el('div', { className: 'bar-head' }, el('strong', {}, b.j.name), b.num), el('div', { className: 'bar-track' }, b.barra), b.pie);
  const grafico = el('div', { className: 'bar-chart' }, ...barras.map(b => b.caja));
  const zona = el('div', { className: 'score-reveal' }, actual, grafico, el('div', { className: 'unique-rule' }, '✦ Exclusiva de un jugador = puntos ×2'));
  const pinta = valor => { const max = Math.max(1, ...js.map(valor)); for (const b of barras) { const v = valor(b.j); b.num.textContent = v; b.barra.style.width = `${v ? Math.max(4, v / max * 100) : 0}%`; } };
  const final = () => {
    pinta(j => j.score);
    const mejor = js[0]?.score ?? 0, ganan = js.filter(j => j.score === mejor), empate = ganan.length > 1;
    for (const b of barras) { const g = b.j.score === mejor; b.pie.textContent = `${b.j.words} palabras${g ? (empate ? ' · Empate' : ' · Ganador') : ''}`; b.caja.classList.toggle('winner', g); }
    if (!js.length) return;
    zona.prepend(el('div', { className: `winner-reveal${empate ? ' tie' : ''}`, role: 'status' }, el('span', {}, empate ? 'RESULTADO FINAL' : '🏆 VICTORIA'), el('strong', {}, empate ? '¡EMPATE!' : `¡GANA ${ganan[0].name.toUpperCase()}!`), el('small', {}, empate ? `${ganan.length} jugadores igualados` : `${mejor} puntos`), el('div', { className: 'winner-sparks' }, ...Array.from({ length: 14 }, () => el('i')))));
    grafico.after(el('div', { className: 'podium' }, ...js.slice(0, 3).map(j => { const pos = js.findIndex(o => o.score === j.score) + 1; return el('div', { className: `podium-place place-${pos}` }, el('span', {}, ['🏆', '🥈', '🥉'][pos - 1]), el('strong', {}, j.name), el('b', {}, String(j.score)), el('small', {}, `${pos}º puesto`)); })));
    suena('victoria'); vibra([45, 35, 65, 35, 110]);
  };
  let k = 0;
  const cada = Math.max(130, Math.min(380, Math.floor(8000 / (palabras.length || 1))));
  const paso = () => {
    if (ronda !== J.ronda || !$('resultados').classList.contains('show')) return;
    if (k >= palabras.length) return final();
    const { p, quien, unica } = palabras[k++], v = puntos(p.length) * (unica ? 2 : 1);
    for (const j of quien) total.set(j.id, total.get(j.id) + v);
    actual.className = `reveal-word${unica ? ' unique' : ''}`;
    actual.replaceChildren(el('span', {}, `${unica ? 'EXCLUSIVA · ×2' : 'PALABRA COMÚN'} · ${quien.map(j => j.name).join(' + ')}`), el('strong', {}, p.toUpperCase()), el('b', {}, `+${v}${unica ? '' : ' c/u'}`));
    pinta(j => total.get(j.id)); suena('letra', unica ? 8 : 1 + k % 5);
    setTimeout(paso, cada);
  };
  setTimeout(paso, 500);
  return zona;
}

// ================= Salas =================
async function api(metodo, cuerpo, consulta = '') {
  const r = await fetch(`/api/boggle/rooms${consulta}`, { method: metodo, cache: 'no-store', ...(cuerpo ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) } : {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo completar la operación.');
  return d;
}
const credencial = () => ({ roomId: J.sala.id, playerId: J.sala.sesion.playerId, token: J.sala.sesion.token });
async function entraEn(peticion, espera) {
  const botones = [...document.querySelectorAll('#menu button')];
  botones.forEach(b => { b.disabled = true; }); avisaMenu(espera);
  try {
    const { room, session } = await peticion();
    J.modo = 'online';
    J.sala = { id: room.id, sesion: session, anfitrion: !!room.players.find(p => p.id === session.playerId)?.isHost, finEn: 0, terminada: 0, sondeo: null };
    avisaMenu(''); abreJuego(); ponTablero([...'BOGGLEARMOVILNDO'], 4); // tablero de muestra hasta que empiece
    recibe(room); sondea(J.sala);
  } catch (e) { avisaMenu(e instanceof TypeError ? 'No se pudo conectar con el servidor.' : e.message, true); }
  finally { botones.forEach(b => { b.disabled = false; }); }
}
async function sondea(sala) {
  if (J.sala !== sala) return;
  try {
    const { room } = await api('GET', null, `?${new URLSearchParams({ id: sala.id, playerId: sala.sesion.playerId, token: sala.sesion.token })}`);
    if (J.sala === sala) recibe(room);
  } catch { if (J.sala === sala) $('sala-estado').textContent = 'Reconectando…'; }
  if (J.sala === sala) sala.sondeo = setTimeout(sondea, 900, sala);
}
function recibe(room) {
  const s = J.sala, dentro = room.players.filter(p => p.connected);
  $('sala-codigo').textContent = s.id;
  $('sala-estado').textContent = `${dentro.length} ${dentro.length === 1 ? 'jugador' : 'jugadores'} · sala estable`;
  $('sala-jugadores').replaceChildren(...dentro.map(p => el('div', { className: `scorechip${p.id === s.sesion.playerId ? ' me' : ''}` }, el('b', {}, p.name), el('span', {}, p.id === s.sesion.playerId ? 'Tú' : room.phase === 'playing' ? 'En juego' : 'Lista'))));
  $('anfitrion').classList.toggle('show', s.anfitrion && room.phase !== 'playing');
  $('espera').hidden = room.phase === 'playing';
  $('espera').textContent = s.anfitrion ? 'Comparte el código y empieza cuando quieras.' : 'Esperando a que el anfitrión empiece…';
  if (room.phase === 'playing' && s.finEn !== room.endAt) {
    s.finEn = room.endAt; $('resultados').classList.remove('show');
    ponTablero(room.board, room.size);
    arrancar(room.endAt + Date.now() - room.now); // corrige la diferencia entre relojes
    avisoVacio();
  } else if (room.phase === 'finished' && s.finEn === room.endAt && s.terminada !== room.endAt) {
    s.terminada = room.endAt;
    if (J.jugando) { pararReloj(); J.jugando = false; J.arrastre = null; J.ruta = []; pintaRuta(); $('tablero').classList.add('parado'); }
    terminar(room.players);
  }
}
async function enviaPuntos() {
  try { await api('PUT', { action: 'score', ...credencial(), foundWords: J.halladas }); } catch { if (J.sala) $('sala-estado').textContent = 'Reconectando…'; }
}

// ================= Navegación, perfiles y botones =================
const avisaMenu = (t, mal) => { $('menu-aviso').textContent = t; $('menu-aviso').className = `message${mal ? ' bad' : ''}`; };
function abreJuego() {
  const solo = J.modo === 'solo';
  $('menu').classList.remove('show'); $('juego').hidden = false;
  $('sala').hidden = solo; $('campo-tamano').hidden = !solo; $('ajustes').classList.toggle('single', !solo);
  $('principal').textContent = solo ? 'Nuevo tablero' : 'Copiar código';
  pintaPerfiles();
}
const nuevoSolo = (tam = J.tam) => ponTablero(creaTablero(tam), tam);
function alMenu() {
  if (J.sala) { clearTimeout(J.sala.sondeo); if (J.jugando) enviaPuntos(); }
  pararReloj(); J.ronda++; J.jugando = false; J.sala = null; J.modo = 'solo';
  $('resultados').classList.remove('show'); $('juego').hidden = true; $('menu').classList.add('show'); avisaMenu('');
}
function pintaPerfiles() {
  const activo = perfiles.nombreActivo(), varios = perfiles.todos().length > 1;
  $('perfil').replaceChildren(...perfiles.todos().map(([n]) => el('option', { value: n, selected: n === activo }, n)));
  $('record').textContent = perfiles.perfil().best[J.tam];
  $('perfil-lista').replaceChildren(...perfiles.todos().map(([n, p]) => el('div', { className: `pcard${n === activo ? ' active' : ''}` },
    el('div', {}, el('b', {}, n), el('small', {}, `${p.games} partidas · ${p.words} palabras · ${p.total} puntos`)),
    el('div', { className: 'pactions' }, el('button', { type: 'button', className: 'mini', onclick: () => cambiaPerfil(n) }, n === activo ? 'Activo' : 'Usar'),
      varios && el('button', { type: 'button', className: 'mini del', ariaLabel: `Borrar ${n}`, onclick: () => { perfiles.borra(n); $('nombre').value = perfiles.nombreActivo(); pintaPerfiles(); } }, '×')))));
  $('perfil-resumen').replaceChildren(el('div', { className: 'profile-summary-head' }, el('span', {}, 'Estadísticas'), el('strong', {}, activo)),
    el('div', { className: 'profile-stats' }, ...perfiles.resumen().map(([t, v, c]) => el('div', { className: `profile-stat ${c || ''}` }, el('b', {}, String(v)), el('span', {}, t)))));
}
function cambiaPerfil(n) {
  if (n === perfiles.nombreActivo()) return;
  perfiles.usa(n); $('nombre').value = n; pintaPerfiles();
  if (J.modo === 'solo' && !$('juego').hidden) nuevoSolo();
}
function anadePerfil() {
  const n = $('perfil-nuevo').value.trim().replace(/\s+/g, ' ').slice(0, 18);
  if (!n) return;
  if (!perfiles.anade(n)) { $('perfil-aviso').textContent = 'Ese perfil ya existe.'; return; }
  $('perfil-aviso').textContent = ''; $('perfil-nuevo').value = ''; $('nombre').value = n; pintaPerfiles();
  if (J.modo === 'solo' && !$('juego').hidden) nuevoSolo();
}
let conSonido = localStorage.getItem('boggle_sound') !== 'off';
function pintaSonido() { activa(conSonido); $('sonido').textContent = conSonido ? '🔊' : '🔇'; $('sonido').ariaLabel = conSonido ? 'Desactivar sonidos' : 'Activar sonidos'; }

const entrar = () => {
  const roomId = $('codigo').value.trim().toUpperCase();
  if (!roomId) return avisaMenu('Escribe el código de sala.', true);
  entraEn(() => api('PUT', { action: 'join', roomId, name: $('nombre').value }), 'Entrando en la sala…');
};
const ACCIONES = {
  solo: () => { vibra(12); J.modo = 'solo'; abreJuego(); nuevoSolo(); },
  crear: () => entraEn(() => api('POST', { name: $('nombre').value }), 'Creando sala…'),
  entrar,
  menu: alMenu,
  sonido: () => { conSonido = !conSonido; localStorage.setItem('boggle_sound', conSonido ? 'on' : 'off'); pintaSonido(); },
  perfiles: () => { pintaPerfiles(); $('perfiles').classList.add('show'); },
  'perfiles-cerrar': () => $('perfiles').classList.remove('show'),
  'perfil-anadir': anadePerfil,
  empezar: async () => {
    const size = Number($('sala-tamano').value);
    try { recibe((await api('PUT', { action: 'start', ...credencial(), size, board: creaTablero(size) })).room); } catch (e) { aviso('', 'mal', 1800, el('small', {}, e.message)); }
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-accion]'); if (b) ACCIONES[b.dataset.accion](); });
$('principal').onclick = async () => {
  if (J.modo === 'solo') return nuevoSolo();
  try { await navigator.clipboard.writeText(J.sala.id); $('principal').textContent = '✓ Copiado'; } catch { $('principal').textContent = `Código: ${J.sala.id}`; }
  setTimeout(() => { $('principal').textContent = J.modo === 'solo' ? 'Nuevo tablero' : 'Copiar código'; }, 1600);
};
$('perfiles').onpointerdown = e => { if (e.target === e.currentTarget) ACCIONES['perfiles-cerrar'](); };
$('perfil').onchange = e => cambiaPerfil(e.target.value);
$('tamano').onchange = e => nuevoSolo(Number(e.target.value));
$('codigo').oninput = e => { e.target.value = e.target.value.toUpperCase(); };
$('codigo').onkeydown = e => { if (e.key === 'Enter') entrar(); };
$('perfil-nuevo').onkeydown = e => { if (e.key === 'Enter') anadePerfil(); };

$('nombre').value = perfiles.nombreActivo();
pintaSonido();
